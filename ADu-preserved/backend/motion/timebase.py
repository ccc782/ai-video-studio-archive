"""Single 60fps quantization boundary and explicit source-to-output edit mapping."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any
from motion.contracts import MotionValidationError


def seconds_to_frame(seconds: str | int | float, fps: int = 60) -> int:
    if fps != 60 or isinstance(seconds, bool):
        raise MotionValidationError("invalid_timebase", "Motion output uses 60fps.")
    try:
        value = Decimal(str(seconds))
        if not value.is_finite() or value < 0:
            raise InvalidOperation
        return int((value * fps).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError) as exc:
        raise MotionValidationError("invalid_time", "Time must be finite and nonnegative.") from exc


def source_clock_duration_ms(seconds: str | int | float) -> int:
    """Expose the once-quantized source video clock to millisecond UI consumers.

    Ceiling the integer frame clock avoids losing its last frame when a display
    clip consumer converts milliseconds back with floor instead of half-up.
    Container/audio duration must not create selectable extra video frames.
    """
    frames = seconds_to_frame(seconds)
    if frames <= 0:
        raise MotionValidationError("invalid_time", "Source contains no complete output frame.")
    return (frames * 1000 + 59) // 60


def validate_edit_map(spans: list[dict[str, int]], source_frames: int) -> int:
    cursor = 0
    for span in spans:
        values = [span.get(key) for key in ("source_start_frame", "source_end_frame", "output_start_frame")]
        if any(not isinstance(value, int) or isinstance(value, bool) for value in values):
            raise MotionValidationError("invalid_edit_map", "EditMap uses integer source and output frames.")
        start, end, output = span["source_start_frame"], span["source_end_frame"], span["output_start_frame"]
        if start < 0 or end <= start or end > source_frames or output != cursor:
            raise MotionValidationError("invalid_edit_map", "EditMap must be in bounds and produce contiguous output.")
        cursor += end - start
    return cursor


def map_source_anchor(source_frame: int, spans: list[dict[str, int]]) -> int:
    matches = [span["output_start_frame"] + source_frame - span["source_start_frame"]
               for span in spans if span["source_start_frame"] <= source_frame < span["source_end_frame"]]
    if len(matches) != 1:
        raise MotionValidationError("anchor_rebind_required", "A deleted or duplicated word anchor must be rebound explicitly.")
    return matches[0]


def preview_receipt_matches(request: dict[str, Any], receipt: dict[str, Any]) -> bool:
    """Stale seeks, wrong builds and media-not-ready frames must never be displayed."""
    return (isinstance(request.get("output_frame"), int)
            and not isinstance(request.get("output_frame"), bool)
            and request.get("output_frame", -1) >= 0
            and bool(request.get("build_id"))
            and request.get("build_id") == receipt.get("build_id")
            and request.get("seek_seq") == receipt.get("seek_seq")
            and request.get("output_frame") == receipt.get("output_frame")
            and receipt.get("media_ready") is True
            and receipt.get("fonts_ready") is True
            and receipt.get("status") == "ready")
