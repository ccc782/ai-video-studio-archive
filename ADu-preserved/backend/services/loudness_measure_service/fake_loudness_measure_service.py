"""FakeLoudnessMeasureService — 测试/embedded 用,不 spawn ffmpeg。

按路径返回预置实测值,缺省返回一个固定 fallback,便于断言 plan 流穿。
"""

from __future__ import annotations

from pathlib import Path

from .loudness_measure_service import MeasuredLoudness


class FakeLoudnessMeasureService:
    def __init__(
        self,
        *,
        by_path: dict[str, MeasuredLoudness] | None = None,
        default: MeasuredLoudness | None = None,
    ) -> None:
        self._by_path = by_path or {}
        self._default = default or MeasuredLoudness(
            measured_lufs=-24.0, measured_true_peak_dbtp=-8.0, measured_lra=7.0,
        )

    def measure(self, media_path: Path) -> MeasuredLoudness:
        return self._by_path.get(str(media_path), self._default)
