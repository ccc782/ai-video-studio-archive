"""Deterministic stub for tests — no Gemini, no I/O."""

from __future__ import annotations

from pathlib import Path

from services.video_caption_service.video_caption_service import (
    ShotCaption,
    VideoCaptionError,
)


class FakeVideoCaptionService:
    """Returns canned ``ShotCaption`` per ``(start_ms, end_ms)`` key.

    Tests pre-set ``self.captions_by_span[(s, e)] = ShotCaption(...)`` to
    inject specific results. Falls back to a generic "镜头 X-Y" caption.

    ``self.fail_for_spans`` makes the matching call raise ``VideoCaptionError``
    so partial-failure paths can be exercised.
    """

    def __init__(self) -> None:
        self.captions_by_span: dict[tuple[int, int], ShotCaption] = {}
        self.fail_for_spans: set[tuple[int, int]] = set()
        self.calls: list[tuple[Path, int, int]] = []

    def caption_shot(
        self,
        video_path: Path,
        *,
        start_ms: int,
        end_ms: int,
    ) -> ShotCaption:
        self.calls.append((video_path, start_ms, end_ms))
        key = (start_ms, end_ms)
        if key in self.fail_for_spans:
            raise VideoCaptionError(f"fake failure for {key}")
        return self.captions_by_span.get(
            key,
            ShotCaption(
                description=f"伪造镜头 {start_ms}ms - {end_ms}ms",
                shot_type="MS",
                camera_movement="fixed",
                lighting="均匀光",
                mood="中性",
                dialogue=None,
            ),
        )
