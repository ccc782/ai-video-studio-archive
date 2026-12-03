"""FakeSilenceDetectService — 测试/embedded 用,不 spawn ffmpeg;按路径返回预置静音区间。"""

from __future__ import annotations

from pathlib import Path

from timeline_ai.finishing_silencecut import Interval


class FakeSilenceDetectService:
    def __init__(
        self,
        *,
        by_path: dict[str, list[Interval]] | None = None,
        default: list[Interval] | None = None,
    ) -> None:
        self._by_path = by_path or {}
        self._default: list[Interval] = default or []

    def measure(
        self, media_path: Path, *, noise_db: float = -35.0, min_silence_sec: float = 0.8
    ) -> list[Interval]:
        return self._by_path.get(str(media_path), self._default)
