"""Deterministic ASR timestamp validation and speech-coverage helpers.

Model timestamps are advisory.  This module is the single boundary that turns
them into timeline-safe values: each provider response is validated against the
audio window it actually heard, then offset into source coordinates.  It never
rescales an entire transcript because one bad tail timestamp would move every
otherwise-correct cue.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from services.subtitle_service.multilang_asr_service import (
    MultilangAsrSegment,
    MultilangAsrWord,
)


IntervalMs = tuple[int, int]
TimingAdjustmentAction = Literal["clamped", "rejected"]


@dataclass(frozen=True)
class TimingAdjustment:
    """One provider segment changed or rejected at the audio-window boundary."""

    segment_index: int
    action: TimingAdjustmentAction
    reason: str
    original_start_ms: int
    original_end_ms: int
    normalized_start_ms: int | None = None
    normalized_end_ms: int | None = None


@dataclass(frozen=True)
class TimingNormalizationResult:
    segments: list[MultilangAsrSegment] = field(
        default_factory=list[MultilangAsrSegment],
    )
    adjustments: list[TimingAdjustment] = field(
        default_factory=list[TimingAdjustment],
    )


def normalize_segments_to_window(
    segments: list[MultilangAsrSegment],
    *,
    window_duration_ms: int,
    absolute_offset_ms: int = 0,
) -> TimingNormalizationResult:
    """Validate provider-local timestamps and return source-absolute segments.

    A segment wholly outside the clip or with a reversed/empty interval is
    rejected.  A segment crossing a clip edge is clamped locally.  No scale
    factor is applied, so an anomalous final cue cannot shift earlier speech.
    When the source duration is unknown (``<= 0``), valid non-negative values
    are retained and only the requested absolute offset is applied.
    """

    normalized: list[MultilangAsrSegment] = []
    adjustments: list[TimingAdjustment] = []
    has_upper_bound = window_duration_ms > 0

    for index, segment in enumerate(segments):
        original_start = int(segment.start_ms)
        original_end = int(segment.end_ms)
        if original_end <= original_start:
            adjustments.append(TimingAdjustment(
                segment_index=index,
                action="rejected",
                reason="non_positive_duration",
                original_start_ms=original_start,
                original_end_ms=original_end,
            ))
            continue
        if original_end <= 0 or (has_upper_bound and original_start >= window_duration_ms):
            adjustments.append(TimingAdjustment(
                segment_index=index,
                action="rejected",
                reason="outside_audio_window",
                original_start_ms=original_start,
                original_end_ms=original_end,
            ))
            continue

        local_start = max(0, original_start)
        local_end = original_end
        if has_upper_bound:
            local_end = min(window_duration_ms, local_end)
        if local_end <= local_start:
            adjustments.append(TimingAdjustment(
                segment_index=index,
                action="rejected",
                reason="empty_after_clamp",
                original_start_ms=original_start,
                original_end_ms=original_end,
            ))
            continue

        words: list[MultilangAsrWord] = []
        for word in segment.words:
            word_start = max(local_start, int(word.start_ms))
            word_end = min(local_end, int(word.end_ms))
            if word_end <= word_start:
                continue
            words.append(MultilangAsrWord(
                text=word.text,
                start_ms=word_start + absolute_offset_ms,
                end_ms=word_end + absolute_offset_ms,
            ))

        if local_start != original_start or local_end != original_end:
            reasons: list[str] = []
            if local_start != original_start:
                reasons.append("start_before_window")
            if local_end != original_end:
                reasons.append("end_after_window")
            adjustments.append(TimingAdjustment(
                segment_index=index,
                action="clamped",
                reason="+".join(reasons),
                original_start_ms=original_start,
                original_end_ms=original_end,
                normalized_start_ms=local_start,
                normalized_end_ms=local_end,
            ))

        normalized.append(MultilangAsrSegment(
            start_ms=local_start + absolute_offset_ms,
            end_ms=local_end + absolute_offset_ms,
            text=segment.text,
            lang=segment.lang,
            words=words,
            needs_review=segment.needs_review,
        ))

    return TimingNormalizationResult(
        segments=normalized,
        adjustments=adjustments,
    )


def merge_intervals(intervals: list[IntervalMs]) -> list[IntervalMs]:
    """Return sorted, non-overlapping positive intervals."""

    ordered = sorted((start, end) for start, end in intervals if end > start)
    merged: list[IntervalMs] = []
    for start, end in ordered:
        if not merged or start > merged[-1][1]:
            merged.append((start, end))
            continue
        previous_start, previous_end = merged[-1]
        merged[-1] = (previous_start, max(previous_end, end))
    return merged


def interval_overlap_ms(left: IntervalMs, right: IntervalMs) -> int:
    return max(0, min(left[1], right[1]) - max(left[0], right[0]))


def speech_coverage_ratio(
    speech_ranges_ms: list[IntervalMs],
    subtitle_ranges_ms: list[IntervalMs],
) -> float:
    """Measure how much VAD-detected speech has subtitle timeline coverage."""

    speech = merge_intervals(speech_ranges_ms)
    subtitles = merge_intervals(subtitle_ranges_ms)
    speech_ms = sum(end - start for start, end in speech)
    if speech_ms <= 0:
        return 1.0

    covered_ms = 0
    subtitle_index = 0
    for speech_start, speech_end in speech:
        while subtitle_index < len(subtitles) and subtitles[subtitle_index][1] <= speech_start:
            subtitle_index += 1
        cursor = subtitle_index
        while cursor < len(subtitles) and subtitles[cursor][0] < speech_end:
            covered_ms += interval_overlap_ms(
                (speech_start, speech_end),
                subtitles[cursor],
            )
            cursor += 1
    return min(1.0, covered_ms / speech_ms)


def uncovered_speech_ranges(
    speech_ranges_ms: list[IntervalMs],
    subtitle_ranges_ms: list[IntervalMs],
) -> list[IntervalMs]:
    """Return VAD speech portions that are not covered by any subtitle cue."""

    speech = merge_intervals(speech_ranges_ms)
    subtitles = merge_intervals(subtitle_ranges_ms)
    gaps: list[IntervalMs] = []
    for speech_start, speech_end in speech:
        cursor = speech_start
        for subtitle_start, subtitle_end in subtitles:
            if subtitle_end <= cursor:
                continue
            if subtitle_start >= speech_end:
                break
            if subtitle_start > cursor:
                gaps.append((cursor, min(subtitle_start, speech_end)))
            cursor = max(cursor, min(subtitle_end, speech_end))
            if cursor >= speech_end:
                break
        if cursor < speech_end:
            gaps.append((cursor, speech_end))
    return gaps
