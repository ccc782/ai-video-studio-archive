# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false, reportUnknownArgumentType=false, reportMissingImports=false
"""PySceneDetect-backed StoryboardService implementation."""

from __future__ import annotations

import logging
import uuid
from pathlib import Path
from typing import Any, cast

from services.storyboard_service.storyboard_service import Shot
from services.transcription_service.transcription_service import TranscriptSegment

_logger = logging.getLogger(__name__)


class StoryboardServiceImpl:
    """Concrete segmentation service."""

    def segment_by_scene(
        self,
        *,
        video_path: Path,
        transcript: list[TranscriptSegment],
        min_shot_ms: int = 400,
    ) -> list[Shot]:
        if not video_path.is_file():
            raise FileNotFoundError(f"video not found: {video_path}")

        boundaries_ms = _detect_scene_boundaries(video_path)
        if not boundaries_ms:
            # No cuts detected — treat entire clip as one shot.
            duration_ms = _probe_duration_ms(video_path)
            return [_mk_shot(0, duration_ms, transcript)]

        # boundaries_ms is a list of (start, end) tuples covering the full video.
        merged = _merge_short_shots(boundaries_ms, min_shot_ms)
        return [_mk_shot(start, end, transcript) for start, end in merged]

    def segment_by_transcript(
        self,
        *,
        transcript: list[TranscriptSegment],
        video_duration_ms: int,
        max_gap_ms: int = 600,
        max_shot_ms: int = 8000,
    ) -> list[Shot]:
        if not transcript:
            return []

        # Sort defensively; Gemini occasionally emits out-of-order lines.
        sorted_tx = sorted(transcript, key=lambda s: s["start_ms"])

        # Merge adjacent segments separated by small gaps and under the max
        # shot length, carrying their combined text forward.
        merged: list[tuple[int, int, str]] = []
        cur_start = sorted_tx[0]["start_ms"]
        cur_end = sorted_tx[0]["end_ms"]
        cur_text = sorted_tx[0]["text"]
        for seg in sorted_tx[1:]:
            gap = seg["start_ms"] - cur_end
            combined_len = seg["end_ms"] - cur_start
            if gap <= max_gap_ms and combined_len <= max_shot_ms:
                cur_end = seg["end_ms"]
                cur_text = f"{cur_text} {seg['text']}".strip()
            else:
                merged.append((cur_start, cur_end, cur_text))
                cur_start = seg["start_ms"]
                cur_end = seg["end_ms"]
                cur_text = seg["text"]
        merged.append((cur_start, cur_end, cur_text))

        # Stretch the first shot to 0 and the last shot to the full video
        # duration so the reference timeline has no gaps.
        if merged:
            s0, e0, t0 = merged[0]
            merged[0] = (0, e0, t0)
            s_last, _e_last, t_last = merged[-1]
            merged[-1] = (s_last, max(video_duration_ms, merged[-1][1]), t_last)

        return [
            {"id": _new_shot_id(), "start_ms": start, "end_ms": end, "caption": text}
            for start, end, text in merged
        ]


# ──────────────────────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────────────────────


def _new_shot_id() -> str:
    return f"shot_{uuid.uuid4().hex[:10]}"


def _mk_shot(start_ms: int, end_ms: int, transcript: list[TranscriptSegment]) -> Shot:
    caption = _caption_for_range(transcript, start_ms, end_ms)
    return {
        "id": _new_shot_id(),
        "start_ms": int(start_ms),
        "end_ms": int(end_ms),
        "caption": caption,
    }


def _caption_for_range(transcript: list[TranscriptSegment], start_ms: int, end_ms: int) -> str:
    """Concatenate all transcript segments whose mid-point falls in [start, end)."""
    parts: list[str] = []
    for seg in transcript:
        midpoint = (seg["start_ms"] + seg["end_ms"]) // 2
        if start_ms <= midpoint < end_ms:
            parts.append(seg["text"])
    return " ".join(parts).strip()


def _detect_scene_boundaries(video_path: Path) -> list[tuple[int, int]]:
    """Return list of (start_ms, end_ms) covering the full video.

    Uses PySceneDetect's content-aware detector. threshold=22 is more
    sensitive than the 27 default so jump cuts in short-form Douyin
    edits (color-graded fashion reels, fast cooking shots, etc.) aren't
    missed. min_scene_len=0.4s keeps quick cuts from being dropped.
    Returns [] if detection fails — caller treats as single shot.
    """
    try:
        from scenedetect import ContentDetector, open_video, SceneManager  # type: ignore[import-untyped]
    except ImportError as exc:
        _logger.warning("scenedetect not available: %s", exc)
        return []

    try:
        video = open_video(str(video_path))
        sm = SceneManager()
        # min_scene_len in frames; 10 ≈ 0.33s at 30fps — allows rapid cuts through.
        sm.add_detector(ContentDetector(threshold=22.0, min_scene_len=10))
        sm.detect_scenes(video=video, show_progress=False)
        scenes: Any = sm.get_scene_list()
    except Exception as exc:
        _logger.warning("scenedetect failed for %s: %s", video_path, exc)
        return []

    out: list[tuple[int, int]] = []
    for start, end in cast(list[tuple[Any, Any]], scenes):
        start_ms = int(float(start.get_seconds()) * 1000)
        end_ms = int(float(end.get_seconds()) * 1000)
        if end_ms > start_ms:
            out.append((start_ms, end_ms))
    return out


def _merge_short_shots(
    boundaries: list[tuple[int, int]], min_shot_ms: int
) -> list[tuple[int, int]]:
    if not boundaries:
        return []
    out: list[tuple[int, int]] = [boundaries[0]]
    for start, end in boundaries[1:]:
        prev_start, prev_end = out[-1]
        if (prev_end - prev_start) < min_shot_ms:
            # Merge short previous shot forward into this one.
            out[-1] = (prev_start, end)
        elif (end - start) < min_shot_ms:
            # Merge short current shot back into previous.
            out[-1] = (prev_start, end)
        else:
            out.append((start, end))
    return out


def _probe_duration_ms(video_path: Path) -> int:
    """Best-effort duration probe via scenedetect's video opener."""
    try:
        from scenedetect import open_video  # type: ignore[import-untyped]
        video = open_video(str(video_path))
        duration: Any = video.duration
        return int(float(duration.get_seconds()) * 1000)
    except Exception as exc:
        _logger.warning("duration probe failed: %s", exc)
        return 0
