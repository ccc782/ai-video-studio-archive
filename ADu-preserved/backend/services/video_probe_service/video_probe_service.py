"""ffprobe + ffmpeg wrappers for the voiceover uploaded-video pipeline.

Philosophy:
  • Keep this layer dumb — pure subprocess calls, no state.
  • Let callers decide where to put outputs (pass ``out_dir``).
  • Surface errors as a single ``VideoProbeError`` so handlers can convert
    them to 400/500 responses without leaking ffmpeg stderr straight to users.
"""

from __future__ import annotations

import errno
import json
import logging
import re
import shutil
import subprocess
import threading
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol, cast, runtime_checkable

_logger = logging.getLogger(__name__)

_PROBE_TIMEOUT = 30
_EXTRACT_TIMEOUT = 60
HDR_TO_SDR_TONEMAP = ("zscale=t=linear:npl=100,format=gbrpf32le,"
                      "zscale=p=bt709,tonemap=tonemap=hable:desat=0,"
                      "zscale=t=bt709:m=bt709:r=tv,format=yuv420p")


class VideoProbeError(RuntimeError):
    """Raised when ffprobe/ffmpeg is missing, times out, or returns malformed data."""


class VideoProbeCancelled(VideoProbeError):
    """The owned probe process tree has stopped after cancellation."""


@dataclass(frozen=True)
class VideoProbeResult:
    duration_ms: int
    width: int
    height: int
    fps: float
    has_audio: bool
    codec: str
    # Display rotation in degrees: 0 / 90 / 180 / 270. iPhone & Android
    # typically record sensor-native landscape with a ``rotate`` tag or
    # ``displaymatrix`` side-data hint; consumers that render the video
    # to a canvas (vs a raw ``<video>`` element) must apply this manually
    # or the result is sideways / upside-down. 0 when no rotation tag.
    rotation: int = 0
    # Separate video-clock duration from the container (which can include a
    # longer audio tail). Consumers choosing video frame ranges need this.
    video_duration_seconds: float | None = None


class VideoProbeService(Protocol):
    def probe(self, video_path: Path) -> VideoProbeResult: ...
    def extract_keyframe(self, video_path: Path, timestamp_ms: int, out_path: Path) -> Path: ...
    def extract_preview_frame(
        self,
        video_path: Path,
        out_path: Path,
        *,
        preferred_timestamp_ms: int = 1_500,
        width: int = 480,
    ) -> Path: ...
    def extract_keyframes_evenly(
        self, video_path: Path, count: int, out_dir: Path
    ) -> list[tuple[int, Path]]: ...
    def extract_audio(self, video_path: Path, out_path: Path, *, start_ms: int = 0, end_ms: int | None = None) -> Path: ...
    def build_timeline_view(
        self,
        video_path: Path,
        *,
        center_ms: int,
        window_ms: int,
        out_path: Path,
        filmstrip_frames: int = 6,
    ) -> Path: ...
    def detect_scenes(
        self, video_path: Path, *, threshold: float = 0.35, max_results: int = 12,
    ) -> list[float]: ...
    def extract_frame_tonemapped(
        self, video_path: Path, timestamp_ms: int, out_path: Path, *, width: int = 480,
    ) -> Path: ...


@runtime_checkable
class CancellableVideoProbeService(Protocol):
    def probe_cancellable(
        self, video_path: Path, *, cancel_event: threading.Event, work: Path,
    ) -> VideoProbeResult: ...


class VideoProbeServiceImpl:
    """Real implementation — shells out to ffprobe + ffmpeg on PATH.

    Both binaries are expected to be installed system-wide. The electron app
    bundles them via the installer; CI/dev rely on brew/apt.
    """

    def __init__(
        self,
        *,
        ffprobe_binary: str = "ffprobe",
        ffmpeg_binary: str = "ffmpeg",
    ) -> None:
        self._ffprobe = ffprobe_binary
        self._ffmpeg = ffmpeg_binary
        self._filter_names: set[str] | None = None

    def _require_binaries(self) -> None:
        if shutil.which(self._ffprobe) is None:
            raise VideoProbeError(
                f"{self._ffprobe!r} not on PATH — install ffmpeg (e.g. `brew install ffmpeg`)"
            )
        if shutil.which(self._ffmpeg) is None:
            raise VideoProbeError(
                f"{self._ffmpeg!r} not on PATH — install ffmpeg (e.g. `brew install ffmpeg`)"
            )

    def probe(self, video_path: Path) -> VideoProbeResult:
        """Run ffprobe -show_streams and pull video+audio metadata."""
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        cmd = [
            self._ffprobe,
            "-v", "error",
            "-print_format", "json",
            "-show_streams",
            "-show_format",
            str(video_path),
        ]
        try:
            res = subprocess.run(
                cmd, capture_output=True, text=True,
                timeout=_PROBE_TIMEOUT, check=True,
            )
        except subprocess.CalledProcessError as exc:
            raise VideoProbeError(f"ffprobe failed: {exc.stderr or exc.stdout}") from exc
        except subprocess.TimeoutExpired as exc:
            raise VideoProbeError("ffprobe timed out") from exc
        return _parse_probe_result(res.stdout)

    def probe_cancellable(
        self, video_path: Path, *, cancel_event: threading.Event, work: Path,
        timeout: float = _PROBE_TIMEOUT,
    ) -> VideoProbeResult:
        """Bounded metadata transport with the Motion owned-process contract.

        The existing synchronous API and parser remain shared. Only callers
        supplying an execution attempt opt into process-tree cancellation.
        """
        from services.motion_template_service.process import MotionProcessError, run_command
        from services.motion_template_service.process_lease import quiescent_work

        if cancel_event.is_set():
            raise VideoProbeCancelled("ffprobe cancelled before launch")
        if not 0 < timeout <= _PROBE_TIMEOUT:
            raise VideoProbeError("ffprobe timeout must be positive and at most 30 seconds")
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        executable = shutil.which(self._ffprobe)
        if executable is None:
            raise VideoProbeError("configured ffprobe is unavailable")
        executable_path = Path(executable).resolve(strict=True)
        work = work.resolve(strict=True)
        base = work / ".media-probes"
        if base.is_symlink():
            raise VideoProbeError("probe attempt contains a symbolic link")
        base.mkdir(exist_ok=True)
        if base.resolve() != base:
            raise VideoProbeError("probe attempt escapes its work directory")
        attempt = base / uuid.uuid4().hex
        attempt.mkdir(parents=True, exist_ok=False)
        output, log = attempt / "stdout.json", attempt / "stderr.log"
        try:
            argv = [str(executable_path), "-v", "error", "-print_format", "json",
                    "-show_streams", "-show_format", str(video_path)]
            run_command(
                argv, cwd=attempt,
                env={"PATH": str(executable_path.parent), "LANG": "C", "LC_ALL": "C", "TZ": "UTC"},
                cancel_event=cancel_event, timeout=timeout, max_log_bytes=4 * 1024 * 1024,
                stdout_path=output, log_path=log,
            )
            if cancel_event.is_set():
                raise VideoProbeCancelled("ffprobe cancelled; owned process tree stopped")
            if output.is_symlink() or not output.is_file() or output.stat().st_size > 4 * 1024 * 1024:
                raise VideoProbeError("ffprobe structured output is missing, linked or too large")
            if any(item.name not in (output.name, log.name) for item in attempt.iterdir()):
                raise VideoProbeError("ffprobe attempt contains unexpected files; retained for inspection")
            return _parse_probe_result(output.read_text(encoding="utf-8"))
        except MotionProcessError as exc:
            if exc.code == "motion.cancelled":
                raise VideoProbeCancelled("ffprobe cancelled; owned process tree stopped") from exc
            raise VideoProbeError(f"ffprobe failed: {exc.code}") from exc
        finally:
            # Only this call's two files are ours. Unexpected additions remain
            # for the task owner to inspect rather than being recursively lost.
            # A separately crashed guardian can leave native writers alive.
            # Its unproven lease must preserve stdout/stderr as well as media.
            with quiescent_work(attempt):
                output.unlink(missing_ok=True)
                log.unlink(missing_ok=True)
                if not any(attempt.iterdir()):
                    attempt.rmdir()
                try:
                    base.rmdir()
                except OSError as exc:
                    if exc.errno not in (errno.ENOENT, errno.ENOTEMPTY, errno.EEXIST):
                        raise
                    # Another probe may still own a child, or have removed this
                    # empty parent already. Never delete another call's files.

    def extract_keyframe(
        self,
        video_path: Path,
        timestamp_ms: int,
        out_path: Path,
    ) -> Path:
        """Extract a single keyframe at ``timestamp_ms``, save as JPEG.

        Uses ``-ss`` before ``-i`` for fast seeking — accurate to within ~1
        frame, plenty for scene-analysis thumbnail sampling.
        """
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        seek_s = max(0.0, timestamp_ms / 1000.0)
        cmd = [
            self._ffmpeg,
            "-y",           # overwrite
            "-ss", f"{seek_s:.3f}",
            "-i", str(video_path),
            "-frames:v", "1",
            "-q:v", "3",    # high quality JPEG
            str(out_path),
        ]
        try:
            subprocess.run(
                cmd, capture_output=True, text=True,
                timeout=_EXTRACT_TIMEOUT, check=True,
            )
        except subprocess.CalledProcessError as exc:
            raise VideoProbeError(
                f"ffmpeg keyframe extract failed: {exc.stderr or exc.stdout}"
            ) from exc
        except subprocess.TimeoutExpired as exc:
            raise VideoProbeError("ffmpeg keyframe extract timed out") from exc
        if not out_path.is_file():
            raise VideoProbeError(f"ffmpeg exited 0 but {out_path} is missing")
        return out_path

    def extract_preview_frame(
        self,
        video_path: Path,
        out_path: Path,
        *,
        preferred_timestamp_ms: int = 1_500,
        width: int = 480,
    ) -> Path:
        """Render a compact cover image, retrying the first frame when a
        short clip cannot seek to the preferred opener-skipping timestamp.

        Home cards and render-history rows share this policy. Keeping the
        retry and HDR-to-SDR conversion here prevents handlers from growing
        their own subtly different ffmpeg command sequences.
        """
        timestamps = [max(0, preferred_timestamp_ms)]
        if timestamps[0] != 0:
            timestamps.append(0)
        last_error: VideoProbeError | None = None
        for timestamp_ms in timestamps:
            try:
                return self.extract_frame_tonemapped(
                    video_path, timestamp_ms, out_path, width=width,
                )
            except VideoProbeError as exc:
                last_error = exc
                try:
                    out_path.unlink(missing_ok=True)
                except OSError:
                    pass
        assert last_error is not None
        raise last_error

    def extract_audio(
        self,
        video_path: Path,
        out_path: Path,
        *,
        start_ms: int = 0,
        end_ms: int | None = None,
    ) -> Path:
        """Extract the audio track of ``video_path`` as an m4a (AAC) file
        tuned for ASR upload.

        Encoder settings — chosen for "speech-transparent at minimum size":
          • mono — ASR doesn't care about stereo, halves size
          • 16 kHz sample rate — matches what Gemini / Whisper / Scribe
            models were trained on. Anything above gets internally
            downsampled, so we just hand them what they want directly.
            Cuts size another ~3× vs source 48 kHz.
          • 64 kbps AAC-LC — well above the speech-transparency knee
            (~32-48 k for 16 kHz mono). At 64 k a native listener can't
            distinguish from the source. ASR accuracy is flat from ~32 k
            up, so we have headroom for the occasional noisy outdoor take.
          • Net: ~480 KB/min, ~4× smaller than the original 128 k @ source
            sample rate. Upload time and Gemini quota usage drop accordingly.

        Why AAC-in-MP4 and not WAV / MP3 / Opus:
          • Gemini File API + ElevenLabs both accept m4a directly.
          • Opus would be ~30% smaller again at the same quality but the
            ElevenLabs upload path doesn't accept it; AAC is the safe
            common denominator.
          • ``-c:a aac`` is a re-encode (not -c:a copy) because source
            tracks are sometimes AC3 / PCM / 48 kHz stereo — we want a
            consistent output regardless of input.

        Raises ``VideoProbeError`` if the source has no audio track — the
        handler catches this and surfaces a readable "视频无音轨" message.
        """
        if start_ms < 0 or (end_ms is not None and end_ms <= start_ms):
            raise VideoProbeError('Invalid audio extraction range')
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        cmd = [
            self._ffmpeg,
            "-y",            # overwrite
            *(["-ss", f"{start_ms / 1000:.3f}"] if start_ms else []),
            "-i", str(video_path),
            *(["-t", f"{(end_ms - start_ms) / 1000:.3f}"] if end_ms is not None else []),
            "-vn",           # drop video stream
            "-c:a", "aac",
            "-b:a", "64k",   # speech-transparent at 16 kHz mono
            "-ar", "16000",  # ASR-native sample rate
            "-ac", "1",      # mono
            str(out_path),
        ]
        try:
            subprocess.run(
                cmd, capture_output=True, text=True,
                timeout=_EXTRACT_TIMEOUT, check=True,
            )
        except subprocess.CalledProcessError as exc:
            stderr_blob = (exc.stderr or exc.stdout or "").lower()
            if "does not contain any stream" in stderr_blob:
                raise VideoProbeError(
                    "视频无音轨 — 请上传包含语音的视频。"
                ) from exc
            raise VideoProbeError(
                f"ffmpeg audio extract failed: {exc.stderr or exc.stdout}"
            ) from exc
        except subprocess.TimeoutExpired as exc:
            raise VideoProbeError("ffmpeg audio extract timed out") from exc
        if not out_path.is_file():
            raise VideoProbeError(f"ffmpeg exited 0 but {out_path} is missing")
        return out_path

    def build_timeline_view(
        self,
        video_path: Path,
        *,
        center_ms: int,
        window_ms: int,
        out_path: Path,
        filmstrip_frames: int = 6,
    ) -> Path:
        """Produce a review PNG showing a ``window_ms`` window centered on
        ``center_ms``: top row is ``filmstrip_frames`` thumbnails uniformly
        sampled across the window, bottom row is the audio waveform over
        the same window. Used by the Review Agent to let Gemini vision
        spot cut-boundary issues (jump cuts, audio pops, subtitles hidden
        behind overlays).

        Uses two ffmpeg passes (stills + waveform) composed with Pillow
        rather than one huge filter_complex — easier to reason about when
        any frame fails, and the Python tile is exact (ffmpeg tile= breaks
        when select= yields N±1 frames).
        """
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        if filmstrip_frames < 1:
            raise VideoProbeError(f"filmstrip_frames must be ≥ 1, got {filmstrip_frames}")
        if window_ms < 100:
            raise VideoProbeError(f"window_ms must be ≥ 100, got {window_ms}")
        from PIL import Image, ImageDraw

        out_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_dir = out_path.parent / f".tlv_{out_path.stem}"
        tmp_dir.mkdir(parents=True, exist_ok=True)

        start_ms = max(0, center_ms - window_ms // 2)

        # ── Pass 1 — filmstrip frames ─────────────────────────────────────
        # Sample at 1/(N+1), 2/(N+1), ... N/(N+1) of the window so we don't
        # land exactly on the cut itself (which would be a boring frame
        # anyway — we want context either side).
        frame_paths: list[Path] = []
        for i in range(1, filmstrip_frames + 1):
            ts_ms = start_ms + int(window_ms * i / (filmstrip_frames + 1))
            fp = tmp_dir / f"frame_{i:02d}_{ts_ms}.jpg"
            try:
                self.extract_keyframe(video_path, ts_ms, fp)
                frame_paths.append(fp)
            except VideoProbeError as exc:
                _logger.warning(
                    "[timeline_view] frame %d at %dms failed: %s — skipping",
                    i, ts_ms, exc,
                )
                # Soldier on — Gemini can read a filmstrip with a missing
                # tile better than it can read a total failure.

        # ── Pass 2 — waveform PNG ─────────────────────────────────────────
        # ffmpeg showwavespic renders the entire input's audio unless we
        # constrain start+duration ourselves with -ss / -t. Width 1920
        # matches a 1080p-ish inspection image; 200px tall is enough to
        # read a 30ms pop envelope.
        wave_path = tmp_dir / "wave.png"
        wave_cmd = [
            self._ffmpeg, "-y",
            "-ss", f"{start_ms / 1000.0:.3f}",
            "-t", f"{window_ms / 1000.0:.3f}",
            "-i", str(video_path),
            "-filter_complex", (
                "showwavespic=s=1920x200:"
                "colors=0x22d3ee|0x22d3ee:"
                "split_channels=0"
            ),
            "-frames:v", "1",
            "-update", "1",
            str(wave_path),
        ]
        wave_ok = False
        try:
            subprocess.run(
                wave_cmd, capture_output=True, text=True,
                timeout=_EXTRACT_TIMEOUT, check=True,
            )
            wave_ok = wave_path.is_file()
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            _logger.warning(
                "[timeline_view] waveform render failed: %s — continuing without",
                exc,
            )

        if not frame_paths and not wave_ok:
            raise VideoProbeError(
                f"timeline_view for {video_path.name} @ {center_ms}ms produced no panels"
            )

        # ── Compose filmstrip + waveform with Pillow ──────────────────────
        STRIP_HEIGHT = 240
        WAVE_HEIGHT = 200
        # Scale each frame to the same height, preserve aspect.
        strip_tiles: list[Image.Image] = []  # type: ignore[reportUnknownVariableType]
        for fp in frame_paths:
            try:
                img = Image.open(fp).convert("RGB")
            except Exception as exc:
                _logger.warning("[timeline_view] failed to open %s: %s", fp, exc)
                continue
            ratio = STRIP_HEIGHT / float(img.height)
            new_w = max(1, int(img.width * ratio))
            strip_tiles.append(img.resize((new_w, STRIP_HEIGHT)))
        strip_width = sum(t.width for t in strip_tiles) or 1920
        strip = Image.new("RGB", (strip_width, STRIP_HEIGHT), (10, 14, 25))
        x = 0
        for tile in strip_tiles:
            strip.paste(tile, (x, 0))
            x += tile.width

        # Waveform: scale to strip_width wide if loaded, else a flat bar.
        wave_img: Image.Image  # type: ignore[reportUnknownVariableType]
        if wave_ok:
            wave_img = Image.open(wave_path).convert("RGB").resize((strip_width, WAVE_HEIGHT))
        else:
            wave_img = Image.new("RGB", (strip_width, WAVE_HEIGHT), (30, 30, 30))

        combined = Image.new("RGB", (strip_width, STRIP_HEIGHT + WAVE_HEIGHT), (10, 14, 25))
        combined.paste(strip, (0, 0))
        combined.paste(wave_img, (0, STRIP_HEIGHT))
        # Mark the exact editorial boundary. Without this line, a natural
        # expression change across the full ±1.5s strip can be mistaken for
        # a jump at the cut itself.
        cut_x = strip_width // 2
        draw = ImageDraw.Draw(combined)
        draw.line(
            [(cut_x, 0), (cut_x, STRIP_HEIGHT + WAVE_HEIGHT - 1)],
            fill=(251, 191, 36),
            width=4,
        )
        label = " CUT "
        label_box = draw.textbbox((0, 0), label)
        label_w = label_box[2] - label_box[0]
        label_h = label_box[3] - label_box[1]
        label_x = max(0, cut_x - label_w // 2)
        draw.rectangle(
            [label_x - 3, 0, label_x + label_w + 3, label_h + 6],
            fill=(15, 23, 42),
        )
        draw.text((label_x, 2), label, fill=(251, 191, 36))
        combined.save(out_path, format="PNG")

        # Tidy up the scratch directory — keep the combined PNG only.
        for fp in frame_paths:
            try: fp.unlink(missing_ok=True)
            except OSError: pass
        if wave_path.exists():
            try: wave_path.unlink(missing_ok=True)
            except OSError: pass
        try: tmp_dir.rmdir()
        except OSError: pass

        return out_path

    def extract_keyframes_evenly(
        self,
        video_path: Path,
        count: int,
        out_dir: Path,
    ) -> list[tuple[int, Path]]:
        """Extract ``count`` keyframes evenly distributed across the video.
        Returns [(timestamp_ms, file_path), ...] sorted by timestamp.

        Used by SceneAnalysisAgent to give the vision LLM a coverage sample
        without sending the entire video (which is 100x more tokens).
        """
        if count <= 0:
            return []
        probed = self.probe(video_path)
        out_dir.mkdir(parents=True, exist_ok=True)
        # Sample at 1/(n+1), 2/(n+1), ... n/(n+1) of duration — avoids 0ms
        # (may hit a black frame) and duration_ms (may be past final frame).
        results: list[tuple[int, Path]] = []
        for i in range(1, count + 1):
            ts_ms = int(probed.duration_ms * i / (count + 1))
            out_path = out_dir / f"frame_{i:03d}_{ts_ms}.jpg"
            self.extract_keyframe(video_path, ts_ms, out_path)
            results.append((ts_ms, out_path))
        return results

    def _filters(self) -> set[str]:
        """Filter names this ffmpeg build has (cached). Homebrew ffmpeg has no ``zscale``; on macOS it has
        VideoToolbox ``scale_vt`` / ``transpose_vt``."""
        cached = self._filter_names
        if cached is None:
            try:
                out = subprocess.run([self._ffmpeg, "-hide_banner", "-filters"], capture_output=True, text=True,
                                     timeout=10).stdout
                cached = {parts[1] for line in out.splitlines() if len(parts := line.split()) >= 2}
            except Exception:  # noqa: BLE001 — unknown build → no optional filters
                cached = set()
            self._filter_names = cached
        return cached

    def _video_geometry(self, video_path: Path) -> tuple[bool, int, int, int]:
        """(HDR?, coded width, coded height, display rotation degrees) from one ffprobe.

        iPhone footage is HLG/BT.2020 (and Dolby Vision PQ); naive frame extraction interprets it as BT.709 →
        washed-out grey frames. ``-of csv`` appends a trailing separator ("arib-std-b67,"), which an exact match
        silently missed (11-08: every HDR clip took the untonemapped path) — JSON avoids that."""
        try:
            raw = subprocess.run(
                [self._ffprobe, "-v", "error", "-select_streams", "v:0",
                 "-show_entries", "stream=width,height,color_transfer:stream_side_data=rotation", "-of", "json",
                 str(video_path)],
                capture_output=True, text=True, timeout=5,
            ).stdout
            stream = (json.loads(raw).get("streams") or [{}])[0]
        except Exception:  # noqa: BLE001 — probe failure → assume SDR
            return False, 0, 0, 0
        transfer = str(stream.get("color_transfer") or "").lower()
        rotation = next((int(float(d["rotation"])) for d in stream.get("side_data_list") or []
                         if isinstance(d, dict) and "rotation" in d), 0)
        return ("arib-std-b67" in transfer or "smpte2084" in transfer,
                int(stream.get("width") or 0), int(stream.get("height") or 0), rotation % 360)

    def _vt_hdr_command(self, video_path: Path, timestamp_ms: int, out_path: Path, width: int,
                        geometry: tuple[bool, int, int, int]) -> list[str] | None:
        """macOS: decode, convert HDR→BT.709 and turn upright on VideoToolbox (matches how Apple shows the clip,
        about twice as fast as software decode). None when not HDR or this ffmpeg lacks ``scale_vt``."""
        hdr, w, h, rotation = geometry
        if not hdr or not w or not h or not {"scale_vt", "transpose_vt"} <= self._filters():
            return None
        turned = rotation in (90, 270)
        k = width / (h if turned else w)  # display width = coded height when turned
        even = lambda x: max(2, int(round(x / 2)) * 2)  # noqa: E731
        out_w, out_h = even(w * k), even(h * k)
        turn = {90: ",transpose_vt=dir=cclock", 180: ",transpose_vt=dir=reversal", 270: ",transpose_vt=dir=clock"}.get(rotation, "")
        return [self._ffmpeg, "-y", "-loglevel", "error", "-noautorotate",
                "-hwaccel", "videotoolbox", "-hwaccel_output_format", "videotoolbox_vld",
                "-ss", f"{max(0.0, timestamp_ms / 1000.0):.3f}", "-i", str(video_path), "-frames:v", "1",
                "-vf", f"scale_vt=w={out_w}:h={out_h}:color_matrix=bt709:color_primaries=bt709:color_transfer=bt709"
                       f"{turn},hwdownload,format=p010le", str(out_path)]

        if out in ("arib-std-b67", "smpte2084"):  # HLG / PQ
            return ("zscale=t=linear:npl=100,format=gbrpf32le,"
                    "zscale=p=bt709,tonemap=tonemap=hable:desat=0,"
                    "zscale=t=bt709:m=bt709:r=tv,format=yuv420p,")
        return ""

    def detect_scenes(
        self, video_path: Path, *, threshold: float = 0.35, max_results: int = 12,
    ) -> list[float]:
        """Shot-boundary timestamps (seconds) via ffmpeg's content-delta scene
        detector — PySceneDetect-equivalent without the opencv dependency.

        Returns [] on any failure (scene detection is a quality booster, not
        load-bearing). The unified home for what used to be a direct ffmpeg
        call inside vlog_handler (tech-debt ratchet: ffmpeg lives in services).
        """
        self._require_binaries()
        try:
            proc = subprocess.run(
                [self._ffmpeg, "-i", str(video_path),
                 "-vf", f"select='gt(scene,{threshold})',showinfo",
                 "-f", "null", "-"],
                capture_output=True, text=True, timeout=60,
            )
        except Exception:  # noqa: BLE001
            return []
        out: list[float] = []
        for m in re.finditer(r"pts_time:([0-9.]+)", proc.stderr):
            try:
                out.append(round(float(m.group(1)), 2))
            except ValueError:
                continue
        return out[:max_results]

    def extract_frame_tonemapped(
        self, video_path: Path, timestamp_ms: int, out_path: Path, *, width: int = 480,
    ) -> Path:
        """Single frame at ``timestamp_ms`` → JPEG, HDR→SDR tonemapped + scaled
        to ``width``px. Sister of ``extract_keyframe`` for the vision-model
        sampling path (vlog), kept in the service so handlers don't shell out
        to ffmpeg directly.

        HDR tries VideoToolbox first (macOS), then ``zscale``; if neither works the frame is taken as is
        (flat-looking but usable), never failing a cover or a contact sheet over the tonemap."""
        self._require_binaries()
        if not video_path.is_file():
            raise VideoProbeError(f"video file not found: {video_path}")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        plain = [self._ffmpeg, "-y", "-loglevel", "error",
                 "-ss", f"{max(0.0, timestamp_ms / 1000.0):.3f}", "-i", str(video_path),
                 "-frames:v", "1", "-vf", f"scale={width}:-2", str(out_path)]
        attempts: list[list[str]] = []
        geometry = self._video_geometry(video_path)
        if (vt := self._vt_hdr_command(video_path, timestamp_ms, out_path, width, geometry)) is not None:
            attempts.append(vt)
        if geometry[0] and "zscale" in self._filters():
            attempts.append([*plain[:-3], "-vf", f"{HDR_TO_SDR_TONEMAP},scale={width}:-2", str(out_path)])
        attempts.append(plain)
        last = ""
        for cmd in attempts:
            out_path.unlink(missing_ok=True)
            try:
                subprocess.run(cmd, capture_output=True, text=True, timeout=_EXTRACT_TIMEOUT, check=True)
            except subprocess.CalledProcessError as exc:
                last = exc.stderr or exc.stdout or ""
                continue
            except subprocess.TimeoutExpired as exc:
                raise VideoProbeError("ffmpeg tonemapped frame extract timed out") from exc
            if out_path.is_file() and out_path.stat().st_size > 0:
                return out_path
        raise VideoProbeError(f"ffmpeg tonemapped frame extract failed: {last}")


# ── helpers ────────────────────────────────────────────────────────────────

def _parse_probe_result(raw: str) -> VideoProbeResult:
    try:
        decoded: object = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise VideoProbeError(f"ffprobe output not valid JSON: {exc}") from exc
    if not isinstance(decoded, dict):
        raise VideoProbeError("ffprobe JSON root is not an object")
    payload = cast(dict[str, Any], decoded)

    streams_any: Any = payload.get("streams") or []
    streams = cast(list[dict[str, Any]], streams_any if isinstance(streams_any, list) else [])
    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if video_stream is None:
        raise VideoProbeError("no video stream found in file")

    fmt_any: Any = payload.get("format") or {}
    fmt = cast(dict[str, Any], fmt_any if isinstance(fmt_any, dict) else {})
    # duration: prefer the format-level value (covers streams with weird per-stream durations)
    duration_s = _coerce_float(fmt.get("duration"), fallback=_coerce_float(video_stream.get("duration"), 0.0))
    width = int(video_stream.get("width") or 0)
    height = int(video_stream.get("height") or 0)
    fps = _parse_fps(str(video_stream.get("r_frame_rate") or "30/1"))
    codec = str(video_stream.get("codec_name") or "")
    rotation = _read_rotation(video_stream)

    return VideoProbeResult(
        duration_ms=int(duration_s * 1000),
        width=width,
        height=height,
        fps=fps,
        has_audio=audio_stream is not None,
        codec=codec,
        rotation=rotation,
        video_duration_seconds=_coerce_float(video_stream.get("duration"), duration_s),
    )

def _coerce_float(raw: object, fallback: float = 0.0) -> float:
    try:
        return float(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return fallback


def _read_rotation(video_stream: dict[str, Any]) -> int:
    """Return display rotation in degrees: 0/90/180/270.

    iPhone/Android export rotation in TWO formats depending on encoder
    version: legacy ``tags.rotate`` (e.g. ``"90"``) on H.264 MOV, and
    modern ``side_data_list[].displaymatrix.rotation`` (a *negative*
    float in degrees) on HEVC/H.264 from iOS 13+. We accept either.
    """
    # Legacy tag — exact integer string
    tags: Any = video_stream.get("tags") or {}
    if isinstance(tags, dict):
        raw: Any = cast(dict[str, Any], tags).get("rotate")
        if raw is not None:
            try:
                return int(float(str(raw))) % 360
            except (TypeError, ValueError):
                pass
    # Side data displaymatrix — float, may be NEGATIVE (counter-clockwise)
    side_data: Any = video_stream.get("side_data_list") or []
    if isinstance(side_data, list):
        for entry_raw in cast(list[Any], side_data):
            if not isinstance(entry_raw, dict):
                continue
            entry: dict[str, Any] = cast(dict[str, Any], entry_raw)
            if entry.get("side_data_type") != "Display Matrix":
                continue
            rot_raw: Any = entry.get("rotation")
            if rot_raw is None:
                continue
            try:
                # ``rotation: -90.00`` means "rotate 90° clockwise to display
                # correctly" in ffprobe's convention. Normalize to a 0..360
                # clockwise degree count.
                rot_signed = float(rot_raw)
                return int(round(-rot_signed)) % 360
            except (TypeError, ValueError):
                continue
    return 0


def _parse_fps(rate: str) -> float:
    """Parse ffprobe's ``r_frame_rate`` like ``'30000/1001'`` → ``29.97``."""
    if "/" not in rate:
        return _coerce_float(rate, 30.0)
    num_s, _, den_s = rate.partition("/")
    num = _coerce_float(num_s, 30.0)
    den = _coerce_float(den_s, 1.0)
    if den == 0:
        return 30.0
    return num / den
