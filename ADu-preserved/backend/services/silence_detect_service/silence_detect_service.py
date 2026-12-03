"""静音检测 service — spawn ffmpeg -af silencedetect(纯阈值 DSP,无 AI)。

重副作用(spawn ffmpeg 解码音轨),按仓库约定封成 Protocol + real + Fake;测试/embedded 注 Fake。
区间解析在 ``timeline_ai.finishing_silencecut``(纯函数、可单测);本 service 只管跑 ffmpeg。
形态与 freeze_black_service / loudness_measure_service 对称。
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path
from typing import Protocol

from timeline_ai.finishing_silencecut import Interval, build_silence_filter, parse_silence


class SilenceDetectService(Protocol):
    def measure(
        self, media_path: Path, *, noise_db: float = -35.0, min_silence_sec: float = 0.8
    ) -> list[Interval]:
        """检测一个媒体文件的静音区间(源内秒)。失败抛异常(调用方逐 clip 兜底)。"""
        ...


def _ffmpeg_binary() -> str | None:
    return os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")


class SilenceDetectServiceImpl:
    """生产实现 — spawn ffmpeg + silencedetect,解析 stderr。"""

    def __init__(self, *, timeout_sec: int = 180) -> None:
        self._timeout = timeout_sec

    def measure(
        self, media_path: Path, *, noise_db: float = -35.0, min_silence_sec: float = 0.8
    ) -> list[Interval]:
        if not media_path.exists():
            raise FileNotFoundError(f"media not found: {media_path}")
        ffmpeg = _ffmpeg_binary()
        if not ffmpeg:
            raise RuntimeError("ffmpeg 不可用(设 FFMPEG_BIN 或装 ffmpeg)")
        af = build_silence_filter(noise_db=noise_db, min_silence_sec=min_silence_sec)
        try:
            proc = subprocess.run(
                [ffmpeg, "-hide_banner", "-nostats", "-i", str(media_path),
                 "-af", af, "-f", "null", "-"],
                capture_output=True, text=True, timeout=self._timeout,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError(f"静音检测超时: {media_path.name}") from exc
        # silencedetect metadata 打在 stderr;部分构建走 stdout,两者都喂解析器兜底。
        return parse_silence((proc.stderr or "") + "\n" + (proc.stdout or ""))
