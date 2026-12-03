"""响度测量 service — ffmpeg loudnorm 实测 LUFS + 真峰(纯 DSP,无 AI)。

最后一公里「统一响度」的测量端:给一条音轨/音频文件,用 ffmpeg 的
``loudnorm`` filter(ITU-R BS.1770)单 pass print 出 measured_I(综合响度
LUFS)和 measured_TP(真峰 dBTP)。其上的归一决策在
``timeline_ai.finishing_loudness.plan_loudness_batch``(纯确定性、可单测)。

按仓库约定,这是个"重副作用"(spawn ffmpeg),封成 Protocol + real + Fake;
测试/embedded 注入 Fake,不碰真 ffmpeg。
"""

from __future__ import annotations

import math

import json
import logging
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

_logger = logging.getLogger(__name__)


@dataclass
class MeasuredLoudness:
    """一条音轨的实测响度。"""
    measured_lufs: float          # 综合响度 (integrated LUFS),loudnorm 的 input_i
    measured_true_peak_dbtp: float  # 真峰 dBTP,loudnorm 的 input_tp
    measured_lra: float | None = None  # 响度范围 LRA(动态范围),loudnorm 的 input_lra;缺失=None


class LoudnessMeasureService(Protocol):
    def measure(self, media_path: Path) -> MeasuredLoudness:
        """测一个音频/视频文件的整体响度 + 真峰。失败抛异常(由调用方逐轨兜底)。"""
        ...


def _ffmpeg_binary() -> str | None:
    return os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")


def _extract_last_json(stderr: str) -> dict[str, object] | None:
    """从 ffmpeg loudnorm 的 stderr 里抠出最后一个完整 JSON 对象。

    loudnorm print_format=json 会把测量结果以 JSON 打到 stderr 末尾,但前后混着
    ffmpeg 的普通日志。从最后一个 ``}`` 往前找配对的 ``{`` 逐个 parse。
    """
    end = stderr.rfind("}")
    if end < 0:
        return None
    # 从每个 '{' 起点尝试 parse 到 end,取第一个能 parse 成功的(最外层对象)
    starts = [i for i, c in enumerate(stderr) if c == "{" and i < end]
    for start in starts:
        chunk = stderr[start:end + 1]
        try:
            obj = json.loads(chunk)
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(obj, dict):
            return obj  # pyright: ignore[reportUnknownVariableType]
    return None


def measured_or_none(value: object) -> float | None:
    """A number ffmpeg measured, or None when it measured none: missing, not a number, or -inf / inf / nan (a clip
    shorter than loudnorm's 400 ms window, or silent, says ``-inf``; 总指挥 11-16)."""
    try:
        number = float(str(value))
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


class LoudnessMeasureServiceImpl:
    """生产实现 — spawn ffmpeg loudnorm 测量。"""

    def __init__(self, *, timeout_sec: int = 120) -> None:
        self._timeout = timeout_sec

    def measure(self, media_path: Path) -> MeasuredLoudness:
        if not media_path.exists():
            raise FileNotFoundError(f"media not found: {media_path}")
        ffmpeg = _ffmpeg_binary()
        if not ffmpeg:
            raise RuntimeError("ffmpeg 不可用(设 FFMPEG_BIN 或装 ffmpeg)")
        cmd = [
            ffmpeg, "-hide_banner", "-nostats", "-i", str(media_path),
            "-af", "loudnorm=I=-16:TP=-1:LRA=11:print_format=json",
            "-f", "null", "-",
        ]
        try:
            proc = subprocess.run(
                cmd, capture_output=True, text=True, timeout=self._timeout,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError(f"ffmpeg loudnorm 超时: {media_path.name}") from exc
        data = _extract_last_json(proc.stderr)
        if data is None:
            raise RuntimeError(
                f"ffmpeg loudnorm 未输出测量 JSON({media_path.name});"
                f"该文件可能无音轨或解码失败"
            )
        try:
            measured_lufs = float(str(data["input_i"]))
            measured_tp = float(str(data["input_tp"]))
        except (KeyError, ValueError, TypeError) as exc:
            raise RuntimeError(f"loudnorm JSON 字段缺失/非法: {exc}") from exc
        # LRA 是附加信号:同一次 loudnorm 已输出 input_lra;缺失(极短/纯静音轨)只降级 None,
        # 不让一条能测响度的轨整体失败。
        measured_lra = measured_or_none(data.get("input_lra"))
        return MeasuredLoudness(
            measured_lufs=measured_lufs,
            measured_true_peak_dbtp=measured_tp,
            measured_lra=measured_lra,
        )
