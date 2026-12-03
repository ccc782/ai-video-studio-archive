"""Storyboard segmentation — reference video → list of Shot cards.

This service is pure logic: given a video path and/or a transcript, produce
the time-sliced Shot list. It does NOT do transcription (see
TranscriptionService), download, or UI state. The handler orchestrates.

Two strategies, chosen by the caller:
  - ``scene``: PySceneDetect content-aware hard-cut detection. Works on
    anything; best for edited/cinematic reference clips.
  - ``asr``: split on sentence boundaries of a pre-transcribed,
    timestamped transcript. Best for 口播-heavy Douyin content where the
    visuals are one continuous take but the narration has natural breaks.

Callers can resegment at any time. Shot IDs are freshly minted each
segmentation — the handler is responsible for preserving user-attached
state (clip path, generated narration) across resegments when the user
explicitly asks to keep it.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Protocol, TypedDict

from services.transcription_service.transcription_service import TranscriptSegment

SegmentationStrategy = Literal["scene", "asr"]


class Shot(TypedDict):
    """A single reference-video shot card.

    The caption is the portion of the ASR transcript that overlaps this
    shot's time range, joined with spaces. Empty string if no transcript
    was provided or no speech overlapped.
    """
    id: str
    start_ms: int
    end_ms: int
    caption: str


class StoryboardService(Protocol):
    def segment_by_scene(
        self,
        *,
        video_path: Path,
        transcript: list[TranscriptSegment],
        min_shot_ms: int = 1000,
    ) -> list[Shot]:
        """Visual-cut segmentation via PySceneDetect.

        ``transcript`` is used only to populate each shot's caption by
        time-overlap; segmentation itself is purely visual. min_shot_ms
        merges sub-threshold shots into their neighbour so we don't emit
        flash-frame 200ms slivers.
        """
        ...

    def segment_by_transcript(
        self,
        *,
        transcript: list[TranscriptSegment],
        video_duration_ms: int,
        max_gap_ms: int = 600,
        max_shot_ms: int = 8000,
    ) -> list[Shot]:
        """Narrative-sentence segmentation.

        Emits one Shot per transcript segment, but merges consecutive
        segments that are separated by < max_gap_ms of silence AND whose
        combined duration stays under max_shot_ms. The first shot starts
        at 0ms and the last extends to video_duration_ms so the user's
        fill-ins cover the full reference video.

        Returns ``[]`` if transcript is empty — caller should fall back
        to scene detection.
        """
        ...
