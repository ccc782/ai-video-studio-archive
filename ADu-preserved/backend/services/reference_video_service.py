"""Optional, isolated ReShot runtime. Importing this module never downloads/imports Torch."""
from __future__ import annotations

import hashlib
import json
import os
import platform
import queue
import re
import signal
import shutil
import subprocess
import sys
import threading
import time
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Literal, Protocol

from services.app_paths import app_data_root

Mode = Literal["grayscale", "depth"]
Progress = Callable[[str, float | None], None]
VERSION = "reshot-0.5.0-torch-2.14.0-v1"
MODEL_SHA = "13379300b739e659f076a59d52e9801bd8d38c541a7e71f73bbca4dcfb013609"
MODEL_URL = "https://huggingface.co/depth-anything/Video-Depth-Anything-Small/resolve/main/video_depth_anything_vits.pth"
PIP_URL = "https://files.pythonhosted.org/packages/44/3c/d717024885424591d5376220b5e836c2d5293ce2011523c9de23ff7bf068/pip-25.3-py3-none-any.whl"
PIP_SHA = "9655943313a94722b7774661c21049070f6bbb0a1516bf02f7c8d5d9201514cd"
SOCKS_URL = "https://files.pythonhosted.org/packages/8d/59/b4572118e098ac8e46e399a1dd0f2d85403ce8bbaad9ec79373ed6badaf9/PySocks-1.7.1-py3-none-any.whl"
SOCKS_SHA = "2725bd0a9925919b9b51739eea5f9e2bae91e83288108a9ad338b2e3a4435ee5"


class ReferenceCancelled(RuntimeError):
    pass


class ReferenceVideoService(Protocol):
    def status(self) -> dict[str, object]: ...
    def install(self, progress: Progress, cancel: threading.Event) -> None: ...
    def convert(self, source: Path, output: Path, mode: Mode, start: float,
                duration: float, progress: Progress, cancel: threading.Event) -> None: ...


def check_cancel(cancel: threading.Event) -> None:
    if cancel.is_set():
        raise ReferenceCancelled("已取消")


class LocalReferenceVideoService:
    def __init__(self, root: Path | None = None) -> None:
        # Separate ABI directories survive application updates without modifying signed Python.
        abi = f"{sys.platform}-{platform.machine()}-py{sys.version_info.major}{sys.version_info.minor}"
        self.root = (root or app_data_root() / "extensions" / "reference-video") / abi / VERSION
        self.packages = self.root / "packages"
        self.model = self.root / "video_depth_anything_vits.pth"

    def status(self) -> dict[str, object]:
        ready = (self.root / "ready.json").is_file() and self.model.is_file() and (self.packages / "reshot").is_dir()
        return {"ready": ready, "version": VERSION,
                "download_hint": "首次下载约 300–600 MB，安装后约 1 GB；依平台而异",
                "device_hint": "Apple 芯片自动使用 GPU；Windows / Linux 当前扩展使用 CPU。建议 16 GB 内存。"}

    @staticmethod
    def _download(url: str, path: Path, digest: str, label: str,
                  progress: Progress, cancel: threading.Event) -> None:
        import httpx
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(path.suffix + ".part")
        try:
            with httpx.stream("GET", url, follow_redirects=True, timeout=30) as response:
                response.raise_for_status()
                total = int(response.headers.get("content-length", "0"))
                received = 0
                sha = hashlib.sha256()
                last = 0.0
                with temp.open("wb") as stream:
                    for chunk in response.iter_bytes(1024 * 1024):
                        check_cancel(cancel)
                        stream.write(chunk)
                        sha.update(chunk)
                        received += len(chunk)
                        if time.monotonic() - last > 0.5:
                            progress(f"{label} · {received / 1048576:.0f} MB", min(99, received / total * 100) if total else None)
                            last = time.monotonic()
                if sha.hexdigest() != digest:
                    raise RuntimeError("下载校验失败，请重试")
                check_cancel(cancel)
                temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)

    @staticmethod
    def _process(args: list[str], cancel: threading.Event, on_line: Callable[[str], None],
                 *, env: dict[str, str] | None = None, timeout: int = 1800) -> None:
        """Drain stderr/stdout continuously; cancellation works even during a silent download."""
        check_cancel(cancel)
        process = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   text=True, encoding="utf-8", errors="replace", env=env,
                                   start_new_session=sys.platform != "win32",
                                   creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0)
        lines: queue.Queue[str | None] = queue.Queue()
        def read() -> None:
            assert process.stdout is not None
            try:
                for line in process.stdout:
                    lines.put(line.strip())
            finally:
                lines.put(None)
        reader = threading.Thread(target=read, daemon=True)
        reader.start()
        deadline = time.monotonic() + timeout
        tail: list[str] = []
        try:
            while True:
                check_cancel(cancel)
                if time.monotonic() > deadline:
                    raise RuntimeError("处理超时，请重试或缩短视频片段")
                try:
                    line = lines.get(timeout=0.2)
                except queue.Empty:
                    continue
                if line is None:
                    break
                tail = (tail + [line])[-8:]
                on_line(line)
            if process.wait(timeout=10):
                # Don't expose proxy URLs / signed download URLs from third-party stderr.
                if any("out of memory" in line.lower() for line in tail):
                    raise RuntimeError("可用内存不足，请关闭其他重任务后重试")
                raise RuntimeError("扩展处理失败，请检查网络、磁盘空间及系统兼容性后重试")
        finally:
            if process.poll() is None:
                if sys.platform == "win32":
                    subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"],
                                   capture_output=True, timeout=10, check=False)
                else:
                    try:
                        os.killpg(process.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                if process.poll() is None:
                    process.kill()
                process.wait(timeout=10)
            reader.join(timeout=2)
            if process.stdout:
                process.stdout.close()

    def install(self, progress: Progress, cancel: threading.Event) -> None:
        if self.status()["ready"]:
            return
        self.root.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(self.root).free < 2 * 1024**3:
            raise RuntimeError("安装扩展需要至少 2 GB 可用磁盘空间")
        pip_wheel = self.root / "pip-25.3-py3-none-any.whl"
        socks_wheel = self.root / "PySocks-1.7.1-py3-none-any.whl"
        stage = self.root / f"install-{uuid.uuid4().hex}"
        try:
            progress("下载扩展安装器", None)
            self._download(PIP_URL, pip_wheel, PIP_SHA, "下载安装器", progress, cancel)
            self._download(SOCKS_URL, socks_wheel, SOCKS_SHA, "准备网络组件", progress, cancel)
            stage.mkdir()
            bootstrap = "import sys,runpy;sys.path[:0]=[sys.argv.pop(1),sys.argv.pop(1)];runpy.run_module('pip',run_name='__main__')"
            base = [sys.executable, "-I", "-c", bootstrap, str(pip_wheel), str(socks_wheel), "--isolated", "install",
                    "--disable-pip-version-check", "--no-warn-script-location", "--only-binary=:all:",
                    "--no-compile", "--target", str(stage)]
            progress("下载并安装运行库（首次使用，可能需要几分钟）", None)
            # CPU wheels on Windows/Linux avoid silently pulling several GB of CUDA libraries.
            torch_args = ["torch==2.14.0", "torchvision==0.29.0", "numpy==2.2.6"]
            if sys.platform != "darwin":
                torch_args = ["torch==2.14.0+cpu", "torchvision==0.29.0+cpu", "numpy==2.2.6",
                              "--extra-index-url", "https://download.pytorch.org/whl/cpu"]
            self._process(base + torch_args, cancel, lambda _: None)
            progress("安装深度参考组件", None)
            # Already installed Torch is visible to pip; only install the missing ReShot dependencies.
            env = dict(os.environ)
            bootstrap_with_packages = "import sys,runpy;sys.path[:0]=[sys.argv.pop(1),sys.argv.pop(1),sys.argv.pop(1)];runpy.run_module('pip',run_name='__main__')"
            self._process([sys.executable, "-I", "-c", bootstrap_with_packages, str(pip_wheel), str(socks_wheel), str(stage),
                           "--isolated", "install", "--disable-pip-version-check", "--only-binary=:all:",
                           "--no-compile", "--no-warn-script-location", "--target", str(stage),
                           "--no-deps", "reshot==0.5.0", "einops==0.8.1", "easydict==1.13",
                           "tqdm==4.67.1", "huggingface-hub==0.34.4", "opencv-python-headless==4.12.0.88",
                           "requests==2.32.5", "urllib3==2.5.0", "certifi==2025.8.3", "charset-normalizer==3.4.3",
                           "idna==3.10", "packaging==25.0", "pyyaml==6.0.2", "typing-extensions==4.15.0"],
                          cancel, lambda _: None, env=env)
            progress("下载深度模型", None)
            self._download(MODEL_URL, self.model, MODEL_SHA, "下载深度模型", progress, cancel)
            progress("检查扩展是否可用", None)
            worker = str(Path(__file__).with_name("reference_video_worker.py"))
            self._process([sys.executable, "-I", "-S", worker, str(stage), "check", str(self.model)], cancel, lambda _: None)
            check_cancel(cancel)
            # Only our incomplete version directory is replaced; ready versions are never touched.
            if self.packages.exists():
                shutil.rmtree(self.packages)
            stage.rename(self.packages)
            (self.root / "ready.json").write_text(json.dumps({"version": VERSION}), encoding="utf-8")
            progress("扩展已就绪", 100)
        finally:
            if stage.exists():
                shutil.rmtree(stage)
            pip_wheel.unlink(missing_ok=True)
            socks_wheel.unlink(missing_ok=True)

    def convert(self, source: Path, output: Path, mode: Mode, start: float,
                duration: float, progress: Progress, cancel: threading.Event) -> None:
        import cv2
        if mode == "depth" and not self.status()["ready"]:
            raise RuntimeError("请先下载深度动作参考扩展")
        capture = cv2.VideoCapture(str(source))
        try:
            fps = capture.get(cv2.CAP_PROP_FPS)
            frames = capture.get(cv2.CAP_PROP_FRAME_COUNT)
            if not capture.isOpened() or fps <= 0 or frames <= 0:
                raise ValueError("无法读取参考视频")
            if start + duration > frames / fps + 0.05:
                raise ValueError("所选片段超出原视频，请调整起点或时长")
        finally:
            capture.release()
        output.parent.mkdir(parents=True, exist_ok=True)
        temp = output.with_name(output.stem + ".working.mp4")
        clip = output.with_name(output.stem + ".input.mp4")
        # 依赖精简（总指挥 11-16）：用工具链的 ffmpeg（Electron 放在 PATH 最前，并设了 FFMPEG_BIN），不再用 imageio-ffmpeg 自带的那份
        ffmpeg = os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError("找不到 ffmpeg，请重新安装阿杜导演")
        try:
            progress("准备参考片段", None)
            target = temp if mode == "grayscale" else clip
            # Preserve the selected clip's final frame when resampling (for example 11.5s at 30 → 24 fps).
            filters = "scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=24:eof_action=pass"
            if mode == "grayscale":
                filters += ",hue=s=0"
            def ffmpeg_progress(line: str) -> None:
                if line.startswith("out_time_us="):
                    try:
                        progress("转换灰度视频" if mode == "grayscale" else "准备参考片段",
                                 min(99, int(line.split("=", 1)[1]) / 1e6 / duration * 100))
                    except ValueError:
                        pass
            self._process([ffmpeg, "-nostdin", "-y", "-v", "error", "-ss", str(start), "-i", str(source),
                           "-t", str(duration), "-map", "0:v:0", "-an", "-vf", filters,
                           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart",
                           "-progress", "pipe:1", str(target)], cancel, ffmpeg_progress)
            if mode == "depth":
                progress("加载深度模型", None)
                env = dict(os.environ, PATH=str(Path(ffmpeg).parent) + os.pathsep + os.environ.get("PATH", ""))
                # ReShot uses `ffmpeg` by name. Worker patches its binary resolver to our bundled binary.
                def depth_progress(line: str) -> None:
                    match = re.search(r"(\d+)%\|", line)
                    if match:
                        progress("提取动作与空间深度", min(99, float(match.group(1))))
                    elif "wrote" in line or "size " in line:
                        progress("编码参考视频", None)
                self._process([sys.executable, "-I", "-S", str(Path(__file__).with_name("reference_video_worker.py")),
                               str(self.packages), "convert", str(self.model), str(clip), str(temp), ffmpeg],
                              cancel, depth_progress, env=env)
            check_cancel(cancel)
            if not temp.is_file() or temp.stat().st_size < 100:
                raise RuntimeError("转换未生成有效视频，请重试")
            # Decode check before promoting the file to a selectable artifact.
            progress("校验输出视频", None)
            self._process([ffmpeg, "-nostdin", "-v", "error", "-xerror", "-i", str(temp),
                           "-map", "0:v:0", "-f", "null", "-"], cancel, lambda _: None)
            check_cancel(cancel)
            temp.replace(output)
        finally:
            temp.unlink(missing_ok=True)
            clip.unlink(missing_ok=True)
