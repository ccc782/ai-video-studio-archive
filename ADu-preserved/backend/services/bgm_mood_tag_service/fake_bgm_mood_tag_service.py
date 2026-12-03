"""Test fake for BgmMoodTagService — returns a configured result without Gemini."""

from __future__ import annotations

from pathlib import Path

from services.bgm_mood_tag_service.bgm_mood_tag_service import BgmMoodTag, BgmMoodTagError


class FakeBgmMoodTagService:
    def __init__(self, result: BgmMoodTag | None = None, *, raise_error: bool = False) -> None:
        self._result = result if result is not None else BgmMoodTag(mood_tags=["calm"], style="ambient", bpm=90)
        self._raise = raise_error
        self.calls: list[Path] = []

    def infer_tags(self, audio_path: Path) -> BgmMoodTag:
        self.calls.append(audio_path)
        if self._raise:
            raise BgmMoodTagError("forced failure")
        return self._result


__all__ = ["FakeBgmMoodTagService"]
