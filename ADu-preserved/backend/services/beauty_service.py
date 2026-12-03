"""美颜（用户 11-12「用最小路径跑通……尽量复用第三方代码，要求不用太高」）.

A clip's picture retouched into a new file beside it: OpenCV only (already a dependency), faces found by OpenCV's own
YuNet detector (opencv_zoo face_detection_yunet_2023mar.onnx, beauty_models/). Four strengths, each 0–1:

- smooth  磨皮: an edge-keeping blur (bilateral) laid over the skin (YCrCb skin colours inside the faces' ellipses),
           some of the detail added back so the skin keeps texture
- white   美白: the skin lifted by a log curve
- slim    瘦脸: both cheeks pulled toward the face's middle (local translation warp)
- eyes    大眼: each eye magnified around its centre (local scaling warp)

A video is read and written by FFmpeg as raw frames at its own frame rate (its sound copied as it is); the face is
followed from frame to frame with a little smoothing so the warps do not jitter. A picture is read and written whole.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import threading
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from services.video_probe_service.video_probe_service import HDR_TO_SDR_TONEMAP

MODEL = Path(__file__).resolve().parent / "beauty_models" / "face_detection_yunet_2023mar.onnx"
PICTURES = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
VIDEOS = {".mp4", ".mov", ".m4v", ".webm", ".mkv"}


class BeautyError(Exception):
    pass


@dataclass
class Strengths:
    smooth: float = 0.5
    white: float = 0.3
    slim: float = 0.0
    eyes: float = 0.0

    @staticmethod
    def of(raw: dict[str, object]) -> "Strengths":
        def get(name: str, default: float) -> float:
            value = raw.get(name, default)
            if not isinstance(value, (int, float)):
                raise BeautyError(f"美颜参数 {name} 无效")
            return float(min(1.0, max(0.0, value)))
        return Strengths(get("smooth", 0.5), get("white", 0.3), get("slim", 0.0), get("eyes", 0.0))


def _ffmpeg(name: str) -> str:
    found = os.environ.get("FFMPEG_BIN" if name == "ffmpeg" else "FFPROBE_BIN") or shutil.which(name)
    if not found:
        for folder in ("/opt/homebrew/bin", "/usr/local/bin"):
            if Path(folder, name).is_file():
                return str(Path(folder, name))
        raise BeautyError(f"找不到 {name}")
    return found


class _Faces:
    """The largest face of each frame, its 5 points followed with a little smoothing (a video's warps do not jitter)."""

    def __init__(self) -> None:
        if not MODEL.is_file():
            raise BeautyError("美颜的人脸模型缺失")
        import cv2

        # the bytes, not the path: OpenCV cannot open a non-ASCII path on Windows (installed under a Chinese user name)
        self._detector = cv2.FaceDetectorYN.create("onnx", np.fromfile(str(MODEL), dtype=np.uint8), np.empty(0, np.uint8), (320, 320), 0.7, 0.3, 50)
        self._size: tuple[int, int] | None = None
        self._last: np.ndarray | None = None

    def find(self, frame: np.ndarray) -> list[np.ndarray]:
        import cv2

        h, w = frame.shape[:2]
        scale = min(1.0, 640.0 / max(h, w))
        small = cv2.resize(frame, (round(w * scale), round(h * scale))) if scale < 1 else frame
        if self._size != small.shape[1::-1]:
            self._size = small.shape[1::-1]
            self._detector.setInputSize(self._size)
        _, found = self._detector.detect(small)
        if found is None or not len(found):
            self._last = None
            return []
        faces = [row[:14] / scale for row in found]
        faces.sort(key=lambda row: -row[2] * row[3])
        best = faces[0]
        if self._last is not None and abs(best[0] - self._last[0]) < best[2] * 0.3:
            best = self._last * 0.6 + best * 0.4
        self._last = best
        return [best, *faces[1:]]


def _skin_mask(frame: np.ndarray, faces: list[np.ndarray]) -> np.ndarray:
    import cv2

    h, w = frame.shape[:2]
    area = np.zeros((h, w), np.uint8)
    for face in faces:
        x, y, fw, fh = face[:4]
        cv2.ellipse(area, (int(x + fw / 2), int(y + fh * 0.55)), (int(fw * 0.62), int(fh * 0.72)), 0, 0, 360, 255, -1)
    ycrcb = cv2.cvtColor(frame, cv2.COLOR_BGR2YCrCb)
    skin = cv2.inRange(ycrcb, (0, 133, 77), (255, 178, 130))
    mask = cv2.bitwise_and(area, skin)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    blur = max(3, int(min(h, w) * 0.02) | 1)
    return cv2.GaussianBlur(mask, (blur, blur), 0).astype(np.float32) / 255.0


def _smooth_and_whiten(frame: np.ndarray, mask: np.ndarray, s: Strengths) -> np.ndarray:
    out = frame.astype(np.float32)
    if s.smooth > 0:
        import cv2

        size = max(5, int(min(frame.shape[:2]) * 0.012))
        soft = cv2.bilateralFilter(frame, size, 30 + 50 * s.smooth, size * 2).astype(np.float32)
        detail = out - cv2.GaussianBlur(out, (0, 0), 1.2)
        soft = soft + detail * (0.35 - 0.2 * s.smooth)
        a = (mask * min(1.0, 0.25 + 0.75 * s.smooth))[..., None]
        out = out * (1 - a) + soft * a
    if s.white > 0:
        beta = 1.5 + 4.0 * s.white
        lifted = 255.0 * np.log1p(out / 255.0 * (beta - 1)) / np.log(beta)
        a = (mask * s.white)[..., None]
        out = out * (1 - a) + lifted * a
    return np.clip(out, 0, 255).astype(np.uint8)


def _warp(frame: np.ndarray, faces: list[np.ndarray], s: Strengths) -> np.ndarray:
    """Local warps (Gustafsson's interactive image warping, as the common beauty-camera code does)."""
    if not faces or (s.slim <= 0 and s.eyes <= 0):
        return frame
    import cv2

    h, w = frame.shape[:2]
    face = faces[0]
    x, y, fw, fh = face[:4]
    reye, leye, nose, rmouth, lmouth = face[4:6], face[6:8], face[8:10], face[10:12], face[12:14]
    x0, y0 = max(0, int(x - fw * 0.3)), max(0, int(y - fh * 0.2))
    x1, y1 = min(w, int(x + fw * 1.3)), min(h, int(y + fh * 1.2))
    if x1 - x0 < 8 or y1 - y0 < 8:
        return frame
    gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
    mx, my = gx.copy(), gy.copy()
    if s.eyes > 0:
        radius = float(np.linalg.norm(leye - reye)) * 0.42
        for cx, cy in (reye, leye):
            dx, dy = mx - cx, my - cy
            d2 = dx * dx + dy * dy
            inside = d2 < radius * radius
            k = 1 - (1 - d2 / (radius * radius)) ** 2 * (0.35 * s.eyes)
            mx = np.where(inside, cx + dx * k, mx)
            my = np.where(inside, cy + dy * k, my)
    if s.slim > 0:
        mouth_y = (rmouth[1] + lmouth[1]) / 2
        radius = fw * 0.32
        target = np.array([nose[0], mouth_y], np.float32)
        for cheek in (np.array([x + fw * 0.06, mouth_y - fh * 0.08], np.float32), np.array([x + fw * 0.94, mouth_y - fh * 0.08], np.float32)):
            push = (target - cheek) * (0.32 * s.slim)
            dx, dy = mx - cheek[0], my - cheek[1]
            d2 = dx * dx + dy * dy
            r2 = radius * radius
            inside = d2 < r2
            ratio = ((r2 - d2) / (r2 - d2 + float(push @ push) + 1e-6)) ** 2
            mx = np.where(inside, mx - ratio * push[0], mx)
            my = np.where(inside, my - ratio * push[1], my)
    out = frame.copy()
    out[y0:y1, x0:x1] = cv2.remap(frame, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return out


def retouch(frame: np.ndarray, faces: _Faces, s: Strengths) -> np.ndarray:
    found = faces.find(frame)
    if not found:
        return frame
    frame = _warp(frame, found, s)
    if s.smooth > 0 or s.white > 0:
        # only around the faces: nothing else changes (a 4K frame is mostly not face)
        h, w = frame.shape[:2]
        xs = [v for f in found for v in (f[0] - f[2] * 0.4, f[0] + f[2] * 1.4)]
        ys = [v for f in found for v in (f[1] - f[3] * 0.3, f[1] + f[3] * 1.5)]
        x0, x1, y0, y1 = max(0, int(min(xs))), min(w, int(max(xs))), max(0, int(min(ys))), min(h, int(max(ys)))
        if x1 - x0 > 8 and y1 - y0 > 8:
            part = frame[y0:y1, x0:x1]
            shifted = [np.concatenate([f[:1] - x0, f[1:2] - y0, f[2:4], *(f[i:i + 2] - (x0, y0) for i in range(4, 14, 2))]) for f in found]
            frame = frame.copy()
            frame[y0:y1, x0:x1] = _smooth_and_whiten(part, _skin_mask(part, shifted), s)
    return frame


def _probe(path: Path) -> dict[str, object]:
    out = subprocess.run([_ffmpeg("ffprobe"), "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height,r_frame_rate,color_transfer,duration:stream_side_data=rotation", "-of", "json", str(path)],
                         capture_output=True, text=True, timeout=60)
    if out.returncode != 0:
        raise BeautyError("读不了这个视频")
    stream = (json.loads(out.stdout).get("streams") or [{}])[0]
    return stream


def video_length(info: dict[str, object]) -> list[str]:
    """总指挥 11-22（W0285：-shortest 把视频截到音频的长度）：成片以视频为准——音频短，画面照样到最后（音频就短一截，
    播放器在那里是静音）；音频长，截到视频的长度。视频流时长读不出来时，不截（不再用 -shortest）。"""
    try:
        seconds = float(info.get("duration") or 0)
    except (TypeError, ValueError):
        seconds = 0.0
    return ["-t", f"{seconds:.6f}"] if seconds > 0 else []


@dataclass
class Job:
    id: str
    state: str = "running"  # running | done | failed | cancelled
    progress: float = 0.0
    output: str = ""
    error: str = ""
    cancel: threading.Event = field(default_factory=threading.Event)


class BeautyService:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def start(self, source: Path, output: Path, strengths: Strengths) -> Job:
        if not source.is_file():
            raise BeautyError("素材文件不存在")
        kind = source.suffix.lower()
        if kind not in PICTURES | VIDEOS:
            raise BeautyError("只能给视频和图片美颜")
        job = Job(id=uuid.uuid4().hex, output=str(output))
        with self._lock:
            self._jobs[job.id] = job
        threading.Thread(target=self._run, args=(job, source, output, strengths, kind in PICTURES), daemon=True).start()
        return job

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def cancel(self, job_id: str) -> None:
        job = self.get(job_id)
        if job:
            job.cancel.set()

    def _run(self, job: Job, source: Path, output: Path, s: Strengths, picture: bool) -> None:
        partial = output.with_name(f".{output.stem}.partial{output.suffix}")
        try:
            output.parent.mkdir(parents=True, exist_ok=True)
            if picture:
                from services import cv_io

                # 经 cv_io 读写：用户的图片常在中文文件夹里，Windows 上 cv2.imread / imwrite 打不开中文路径
                image = cv_io.imread(source)
                if image is None:
                    raise BeautyError("读不了这张图片")
                if not cv_io.imwrite(partial, retouch(image, _Faces(), s)):
                    raise BeautyError("美颜后的图片没能保存")
            else:
                self._video(job, source, partial, s)
            if job.cancel.is_set():
                raise BeautyError("已取消")
            os.replace(partial, output)
            job.progress, job.state = 1.0, "done"
        except Exception as error:  # noqa: BLE001 — the job says what went wrong; the route reports it
            partial.unlink(missing_ok=True)
            job.state = "cancelled" if job.cancel.is_set() else "failed"
            job.error = str(error) if isinstance(error, BeautyError) else f"美颜没有完成：{error}"

    def _video(self, job: Job, source: Path, partial: Path, s: Strengths) -> None:
        info = _probe(source)
        rate = str(info.get("r_frame_rate") or "30/1")
        # FFmpeg turns the picture as the file says (autorotate), so the frames are the upright picture
        width, height = int(info.get("width") or 0), int(info.get("height") or 0)
        turn = next((int(d.get("rotation", 0)) for d in info.get("side_data_list") or [] if isinstance(d, dict) and "rotation" in d), 0)
        if abs(turn) % 180 == 90:
            width, height = height, width
        if not width or not height:
            raise BeautyError("读不出视频的画面尺寸")
        faces = _Faces()
        # an iPhone HDR (HLG / PQ) picture is brought to BT.709 by VideoToolbox, as the layered render does; turned by
        # hand there (with the hardware decoder FFmpeg does not turn it)
        hdr = str(info.get("color_transfer") or "") in ("arib-std-b67", "smpte2084")
        windows = sys.platform == "win32"
        turn_filter = {90: "transpose=cclock", -270: "transpose=cclock", -90: "transpose=clock", 270: "transpose=clock", 180: "hflip,vflip", -180: "hflip,vflip"}.get(turn, "")
        decode = ([_ffmpeg("ffmpeg"), "-v", "error", "-hwaccel", "videotoolbox", "-hwaccel_output_format", "videotoolbox_vld", "-i", str(source),
                   "-vf", ",".join(f for f in ("scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le", turn_filter, "format=bgr24") if f)]
                  if hdr and not windows else [_ffmpeg("ffmpeg"), "-v", "error", "-i", str(source)])
        if hdr and windows:
            # Software decoding applies display rotation before tone mapping.
            decode += ["-vf", f"{HDR_TO_SDR_TONEMAP},format=bgr24"]
        decoder = subprocess.Popen([*decode, "-map", "0:v:0", "-f", "rawvideo", "-pix_fmt", "bgr24", "-fps_mode", "cfr", "-r", rate, "-"], stdout=subprocess.PIPE)
        duration = subprocess.run([_ffmpeg("ffprobe"), "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(source)],
                                  capture_output=True, text=True, timeout=60).stdout.strip()
        num, _, den = rate.partition("/")
        fps = float(num) / float(den or 1) if float(den or 1) else 30.0
        total = max(1, int(float(duration or 0) * fps))
        scale = "scale=out_color_matrix=bt709:out_range=tv"
        if windows:
            scale += ",setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709"
        encoder = subprocess.Popen([_ffmpeg("ffmpeg"), "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{width}x{height}",
                                    "-r", rate, "-i", "-", "-i", str(source), "-map", "0:v", "-map", "1:a?", "-c:a", "copy",
                                    "-vf", scale, "-c:v", "libx264" if windows else "h264_videotoolbox", "-b:v", "16M", "-pix_fmt", "yuv420p",
                                    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart",
                                    *video_length(info), str(partial)], stdin=subprocess.PIPE, stderr=subprocess.PIPE)
        frame_bytes, done = width * height * 3, 0
        try:
            assert decoder.stdout is not None and encoder.stdin is not None
            while not job.cancel.is_set():
                raw = decoder.stdout.read(frame_bytes)
                if len(raw) < frame_bytes:
                    break
                frame = np.frombuffer(raw, np.uint8).reshape(height, width, 3)
                encoder.stdin.write(retouch(frame, faces, s).tobytes())
                done += 1
                job.progress = min(0.99, done / total)
        finally:
            if encoder.stdin:
                encoder.stdin.close()
            decoder.kill()
            code = encoder.wait()
        if job.cancel.is_set():
            return
        if code != 0 or not done:
            said = (encoder.stderr.read().decode("utf-8", "replace") if encoder.stderr else "").strip().splitlines()[-1:]
            raise BeautyError(f"美颜后的视频没能写出{('：' + said[0][:200]) if said else ''}")


SERVICE = BeautyService()
