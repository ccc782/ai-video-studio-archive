"""Exact source-frame selection, ordering and conservative semantic remapping."""
from __future__ import annotations

from copy import deepcopy
from typing import Any

from motion.contracts import MotionValidationError
from motion.timebase import map_source_anchor, validate_edit_map


def canonical_edit_map(spans: Any, source_frames: int) -> list[dict[str, int]]:
    if type(source_frames) is not int or source_frames <= 0 or not isinstance(spans, list) or len(spans) > 256:
        raise MotionValidationError("invalid_edit_map", "A known source duration and at most 256 retained clips are required.")
    if not spans:
        spans = [{"source_start_frame": 0, "source_end_frame": source_frames}]
    result, cursor = [], 0
    for span in spans:
        if not isinstance(span, dict) or set(span) - {"source_start_frame", "source_end_frame", "output_start_frame", "output_end_frame"}:
            raise MotionValidationError("invalid_edit_map", "Clip selection accepts only source/output frame boundaries.")
        start, end = span.get("source_start_frame"), span.get("source_end_frame")
        if type(start) is not int or type(end) is not int or not 0 <= start < end <= source_frames:
            raise MotionValidationError("invalid_edit_map", "Each retained clip must have nonempty in-bounds integer source frames.")
        output_end = cursor + end - start
        for key, expected in (("output_start_frame", cursor), ("output_end_frame", output_end)):
            if key in span and (type(span[key]) is not int or span[key] != expected):
                raise MotionValidationError("invalid_edit_map", "Output clips must be contiguous and preserve source speed.")
        result.append({"source_start_frame": start, "source_end_frame": end,
                       "output_start_frame": cursor, "output_end_frame": output_end})
        cursor = output_end
    validate_edit_map(result, source_frames)
    return result


def map_source_interval(start: int, end: int, spans: list[dict[str, int]]) -> tuple[int, int] | None:
    if type(start) is not int or type(end) is not int or not 0 <= start < end:
        raise MotionValidationError("invalid_edit_interval", "A mapped interval must contain at least one source frame.")
    intersections = [s for s in spans if start < s["source_end_frame"] and end > s["source_start_frame"]]
    if not intersections:
        return None
    containers = [s for s in intersections if s["source_start_frame"] <= start < end <= s["source_end_frame"]]
    if len(intersections) != 1 or len(containers) != 1:
        raise MotionValidationError("edit_boundary_rebind_required", "A cut or duplicated subtitle/word needs explicit text and anchor review; text is never guessed.")
    span = containers[0]
    offset = span["output_start_frame"] - span["source_start_frame"]
    return start + offset, end + offset


def source_frame_for_output(frame: int, spans: list[dict[str, int]]) -> int:
    matches = [s["source_start_frame"] + frame - s["output_start_frame"] for s in spans
               if s["output_start_frame"] <= frame < s["output_end_frame"]]
    if type(frame) is not int or len(matches) != 1:
        raise MotionValidationError("anchor_rebind_required", "The previous output anchor has no unique source frame.")
    return matches[0]


def remap_subtitles(cues: list[dict[str, Any]], spans: list[dict[str, int]], source_frames: int) -> dict[str, Any]:
    spans = canonical_edit_map(spans, source_frames)
    retained, deleted, words, ids = [], [], [], set()
    for cue in cues:
        identity, start, end = cue.get("id"), cue.get("start_ms"), cue.get("end_ms")
        if not isinstance(identity, str) or identity in ids or type(start) is not int or type(end) is not int or not 0 <= start < end:
            raise MotionValidationError("invalid_edit_subtitle", "Subtitles require unique IDs and valid exact source intervals.")
        ids.add(identity)
        first, last = (start * 60 + 500) // 1000, (end * 60 + 500) // 1000
        if not 0 <= first < last <= source_frames:
            raise MotionValidationError("invalid_edit_subtitle", "A source subtitle is outside the normalized source frame clock.")
        mapped = map_source_interval(first, last, spans)
        if mapped is None:
            deleted.append(identity)
        else:
            retained.append((deepcopy(cue), {"id": identity, "start_frame": mapped[0], "end_frame": mapped[1]}))
        source_words = cue.get("word_timestamps", [])
        if not isinstance(source_words, list) or any(not isinstance(word, dict) for word in source_words):
            raise MotionValidationError("invalid_edit_words", "Source word timing must be an explicit array of timing records.")
        for word in source_words:
            entry = {**deepcopy(word), "source_cue_id": identity}
            ws, we = word.get("start_ms"), word.get("end_ms")
            if word.get("timing_source") == "needs_review":
                entry.update(status="needs_review", reason="source_word_timing_unverified")
            elif type(ws) is not int or type(we) is not int or not start <= ws < we <= end:
                entry.update(status="needs_review", reason="invalid_source_word_interval")
            else:
                try:
                    interval = map_source_interval((ws * 60 + 500) // 1000, (we * 60 + 500) // 1000, spans)
                    if interval is None:
                        entry.update(status="deleted")
                    else:
                        entry.update(status="mapped", output_start_frame=interval[0], output_end_frame=interval[1])
                except MotionValidationError:
                    entry.update(status="needs_review", reason="cut_or_duplicated_word")
            words.append(entry)
    retained.sort(key=lambda row: row[1]["start_frame"])
    if not retained:
        raise MotionValidationError("edit_subtitles_empty", "Clip selection removed every subtitle; confirm the retained content explicitly.")
    return {"cues": [row[0] for row in retained], "cue_ranges": [row[1] for row in retained],
            "deleted_cue_ids": deleted, "word_timestamps": words}


def remap_plan_anchors(plan: dict[str, Any], previous: list[dict[str, int]], current: list[dict[str, int]]) -> None:
    """Keep user groups and locks; new boundaries still require explicit review."""
    plan["edit_map_review_required"] = True
    for group in plan.get("groups", []):
        if not isinstance(group, dict):
            continue
        for cue in group.get("cues", []):
            if not isinstance(cue, dict):
                continue
            cue["previous_output_frame"] = cue.get("output_frame")
            if cue.get("source") in ("manual_verified", "aligned"):
                cue["previous_source"] = cue["source"]
            cue["source"] = "needs_review"
            try:
                source = source_frame_for_output(cue["output_frame"], previous)
                cue["source_frame"] = source
                cue["output_frame"] = map_source_anchor(source, current)
                cue["remap_status"] = "mapped-review-required"
            except (MotionValidationError, KeyError, TypeError):
                cue["remap_status"] = "rebind-required"
