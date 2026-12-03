"""Safe director facts from the current, locally published layout inspection."""
from __future__ import annotations

import math
from typing import Any, cast

from state.motion_state import content_fingerprint, project_from_dict


def _mapping(value: Any) -> dict[str, Any] | None:
    return cast(dict[str, Any], value) if isinstance(value, dict) else None


def _rows(value: Any) -> list[dict[str, Any]] | None:
    if not isinstance(value, list):
        return None
    rows: list[dict[str, Any]] = []
    for value in cast(list[Any], value):
        row = _mapping(value)
        if row is None:
            return None
        rows.append(row)
    return rows


def layout_review_context(snapshot: dict[str, Any], contracts: dict[str, dict[str, Any]]) -> dict[str, Any]:
    unavailable = {"available": False, "reason": "请制备当前版本的有声预览后查看实际排版检查。"}
    builds = _rows(snapshot.get("builds"))
    if snapshot.get("executable_trust", "local") != "local" or builds is None:
        return unavailable
    build = next((row for row in builds if row.get("run_id") == snapshot.get("current_build_id")), None)
    if (not build or build.get("status") != "done" or not build.get("applied")
            or build.get("stale") or build.get("imported_history")
            or build.get("operation") not in ("prepare-preview", "build")):
        return unavailable
    try:
        if content_fingerprint(project_from_dict(snapshot)) != build.get("output_fingerprint"):
            return unavailable
    except (ValueError, TypeError, KeyError):
        return unavailable
    result = _mapping(build.get("result"))
    report = _mapping(result.get("text_layout")) if result is not None else None
    master = _mapping(snapshot.get("narration_master"))
    if (report is None or report.get("schema_version") != 1
            or report.get("coverage") not in ("complete", "bounded")
            or (report.get("fps"), report.get("width"), report.get("height")) != (60, 1920, 1080)
            or master is None or report.get("total_frames") != master.get("total_frames")
            or _rows(report.get("slots")) is None):
        return unavailable
    film = _mapping(snapshot.get("film_plan"))
    group_rows = _rows(film.get("groups")) if film is not None else None
    if group_rows is None or any(not isinstance(group.get("id"), str) for group in group_rows):
        return unavailable
    groups = {group["id"]: group for group in group_rows}
    issues: list[dict[str, Any]] = []
    overlap_count, overlap_complete = 0, True
    has_overlap = "overlap_count" in report or "overlap_coverage" in report
    if has_overlap and (type(report.get("overlap_count")) is not int
                        or report.get("overlap_coverage") not in ("sampled", "bounded")):
        return unavailable
    seen: set[tuple[str, str]] = set()
    for row in _rows(report["slots"]) or []:
        instance_id, slot_id = row.get("group_instance_id"), row.get("slot_id")
        if not isinstance(instance_id, str) or not isinstance(slot_id, str):
            return unavailable
        group = groups.get(instance_id)
        if not group or row.get("group_id") != group["group_id"]:
            return unavailable
        slots = {slot["id"] for slot in contracts.get(group["group_id"], {}).get("slots", []) if slot["type"] == "text"}
        identity = (instance_id, slot_id)
        if slot_id not in slots or identity in seen:
            return unavailable
        seen.add(identity)
        status = row.get("status")
        if status not in ("initial_only", "no_overflow_observed", "persistent_overflow", "not_observed", "ambiguous", "complex_geometry", "overflow_review"):
            return unavailable
        overlap = _mapping(row.get("overlap_review"))
        if not has_overlap and ("overlap_review" in row or "overlap_samples_complete" in row):
            return unavailable
        if has_overlap:
            if "overlap_review" not in row or type(row.get("overlap_samples_complete")) is not bool:
                return unavailable
            overlap_complete &= row["overlap_samples_complete"]
            if row["overlap_review"] is not None and overlap is None:
                return unavailable
        safe_overlap: dict[str, Any] | None = None
        if overlap is not None:
            start, end, overlap_frame = (overlap.get(key) for key in ("start_frame", "end_frame", "frame"))
            count, ratio = overlap.get("sample_count"), overlap.get("overlap_ratio")
            if (status in ("initial_only", "ambiguous", "not_observed")
                    or type(start) is not int or type(end) is not int or type(overlap_frame) is not int
                    or any(not group["start_frame"] <= value < group["end_frame"] for value in (start, end, overlap_frame))
                    or not start <= overlap_frame <= end or end - start < 30
                    or type(count) is not int or not 3 <= count <= end - start + 1
                    or not isinstance(ratio, (int, float)) or isinstance(ratio, bool) or not math.isfinite(ratio) or not .05 < ratio <= 1
                    or overlap.get("direction") not in ("mixed", "presenter_in_front", "text_in_front")):
                return unavailable
            safe_overlap = {key: overlap[key] for key in ("frame", "start_frame", "end_frame", "sample_count", "overlap_ratio", "direction")}
            overlap_count += 1
        if status in ("initial_only", "no_overflow_observed") and safe_overlap is None:
            continue
        value: Any = group.get("slots", {}).get(slot_id)
        mapping = _mapping(value)
        text = value if isinstance(value, str) else mapping.get("text") if mapping is not None else None
        frame, ratio = row.get("frame"), row.get("overflow_ratio")
        if (not isinstance(text, str) or (frame is not None and (type(frame) is not int
                or not group["start_frame"] <= frame < group["end_frame"]))
                or (ratio is not None and (type(ratio) not in (int, float) or not math.isfinite(ratio) or not 0 <= ratio <= 1))
                or (status == "persistent_overflow" and frame is None)):
            return unavailable
        # Never forward arbitrary fields, worker logs, paths or claimed quality.
        issues.append({"group_instance_id": group["id"], "group_id": group["group_id"], "slot_id": slot_id,
                       "current_text": text, "status": "overlap_review" if status == "no_overflow_observed" else status,
                       "frame": frame, "overflow_ratio": ratio,
                       **({"overlap_review": safe_overlap} if safe_overlap is not None else {})})
    if has_overlap and (report["overlap_count"] != overlap_count
                        or report["overlap_coverage"] != ("sampled" if overlap_complete else "bounded")):
        return unavailable
    return {"available": True, "run_id": build["run_id"], "coverage": report["coverage"], "issues": issues,
            **({"overlap_coverage": report["overlap_coverage"]} if has_overlap else {}),
            "limitations": ["只描述当前制备画面的抽样结果，不代表整片已验收。",
                            "人物与文字重叠仅为抽样位置提示，可能是有意叠放；不证明字形遮挡，需查看画面。",
                            "复杂变换、重复文字与未观察到的文字需人工核对；不能仅据此认定文案错误。",
                            "字符上限不是像素容量；精简候选采用后必须重新制备，原检查不能证明候选已适配。"]}
