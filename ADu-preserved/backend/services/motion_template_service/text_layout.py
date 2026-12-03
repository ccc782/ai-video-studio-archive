"""Bounded App-owned inspection of actual compiled text, before video encoding."""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, cast

from motion.contracts import canonical_digest, get_template_catalog, plan_engine_profile
from .service import MotionRuntimeError

MAX_SAMPLES = 6000
MAX_GROUPS = 200
STATUSES = {"initial_only", "no_overflow_observed", "persistent_overflow", "not_observed",
            "ambiguous", "complex_geometry", "overflow_review"}


def inspection_request(plan: dict[str, Any], macro: dict[str, Any], *, capture_thumbnails: bool = False) -> dict[str, Any]:
    layout = plan.get("layout", "landscape")
    width, height = (1080, 1920) if layout == "portrait" else (1920, 1080)
    if ((plan.get("width", width), plan.get("height", height)) != (width, height)
            or (macro.get("width", width), macro.get("height", height)) != (width, height)):
        raise ValueError("Compiled layout dimensions differ from the film plan")
    catalog = get_template_catalog(engine_version=plan_engine_profile(plan).version, layout=layout)
    usages = {(style["package_id"], group["id"], slot["id"]): slot.get("display_usage")
              for template in catalog["templates"] for style in template["styles"]
              for group in style["groups"] for slot in group.get("text_slots", [])}
    groups: list[dict[str, Any]] = []
    count, complete = 0, True
    if len(plan["groups"]) != len(macro["scenes"]):
        raise ValueError("Compiled text groups differ from the film plan")
    for index, (group, scene) in enumerate(zip(plan["groups"], macro["scenes"], strict=True)):
        if scene["id"] != group["id"]:
            raise ValueError("Compiled text group identity differs from the film plan")
        records: list[dict[str, Any]] = []
        for slot_id, text in scene["texts"].items():
            if not isinstance(text, str) or not text:
                continue
            usage: dict[str, Any] = usages.get((group["package_id"], group["group_id"], slot_id)) or {}
            records.append({"group_instance_id": group["id"], "group_id": group["group_id"],
                            "slot_id": slot_id, "text": text, "initial_only": usage.get("kind") == "initial_only",
                            "ambiguous": any(other != slot_id and (text in value or value in text)
                                             for other, value in scene["texts"].items() if isinstance(value, str) and value)})
        start, end = scene["output_start_frame"], scene["output_end_frame"]
        if len(groups) >= MAX_GROUPS or count >= MAX_SAMPLES:
            complete = False
            break
        critical = {start, start + 1, end - 1}
        critical.update(knot["outputFrame"] + delta for knot in scene["knots"] for delta in (-1, 0, 1, 30))
        critical = sorted(frame for frame in critical if start <= frame < end)
        remaining = MAX_SAMPLES - count
        stride = max(15, math.ceil((end - start) / max(1, remaining - len(critical))))
        if stride > 15:
            complete = False
        frames = {*critical, *range(start, end, stride)}
        frames = sorted(frame for frame in frames if start <= frame < end)
        if len(frames) > remaining:
            complete = False
            frames = sorted(set(critical[:remaining] + frames[:max(0, remaining - len(critical))]))
        inspected: dict[str, Any] = {"scene_index": index, "records": records, "frames": frames}
        if capture_thumbnails and frames:
            inspected["thumbnail"] = {"group_instance_id": group["id"],
                "frame": min(frames, key=lambda frame: abs(frame - (start + end - 1) / 2)),
                "filename": f"shot-{index:03d}.jpg", "start_frame": start, "end_frame": end}
        groups.append(inspected)
        count += len(frames)
    content = {"schema_version": 1, "total_frames": plan["total_frames"], "width": width, "height": height, "groups": groups,
               "sample_count": count, "coverage": "complete" if complete else "bounded"}
    if capture_thumbnails:
        content["capture_thumbnails"] = True
    return {**content, "input_sha256": canonical_digest(content)}


def read_inspection(path: Path, request: dict[str, Any]) -> dict[str, Any]:
    """Validate the child receipt against the immutable request, not just its hash."""
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 4 * 1024 * 1024:
        raise ValueError("Invalid layout receipt file")
    report = json.loads(path.read_text(encoding="utf-8"))
    expected = [(r["group_instance_id"], r["group_id"], r["slot_id"])
                for g in request["groups"] for r in g["records"]]
    actual = [(r["group_instance_id"], r["group_id"], r["slot_id"]) for r in report["slots"]]
    if (report.get("schema_version") != 1 or report.get("input_sha256") != request["input_sha256"]
            or report.get("total_frames") != request["total_frames"] or report.get("fps") != 60
            or report.get("width") != request["width"] or report.get("height") != request["height"]
            or report.get("sampled_frames") != request["sample_count"] or report.get("coverage") != request["coverage"]
            or actual != expected):
        raise ValueError("Layout receipt differs from its compiled input")
    rows = dict(zip(expected, report["slots"], strict=True))
    has_overlap = "overlap_count" in report or "overlap_coverage" in report
    overlap_count, overlap_complete = 0, True
    if has_overlap and (type(report.get("overlap_count")) is not int
                        or report.get("overlap_coverage") not in ("sampled", "bounded")):
        raise ValueError("Invalid presenter overlap summary")
    for group in request["groups"]:
        for record in group["records"]:
            row = rows[(record["group_instance_id"], record["group_id"], record["slot_id"])]
            if row["status"] not in STATUSES or row["sampled_frames"] != len(group["frames"]):
                raise ValueError("Invalid layout slot status or sample count")
            if row["frame"] is not None and (type(row["frame"]) is not int or row["frame"] not in group["frames"]):
                raise ValueError("Layout issue frame was not inspected")
            if row["status"] == "persistent_overflow" and row["frame"] is None:
                raise ValueError("Persistent layout issue has no inspected frame")
            if (row["status"] == "initial_only") != record["initial_only"]:
                raise ValueError("Layout receipt changed the declared slot usage")
            if not has_overlap:
                if "overlap_review" in row or "overlap_samples_complete" in row:
                    raise ValueError("Presenter overlap has no summary")
                continue
            if "overlap_review" not in row or type(row.get("overlap_samples_complete")) is not bool:
                raise ValueError("Invalid presenter overlap coverage")
            overlap_complete &= row["overlap_samples_complete"]
            raw_overlap = row["overlap_review"]
            if raw_overlap is None:
                continue
            if not isinstance(raw_overlap, dict):
                raise ValueError("Invalid presenter overlap finding")
            overlap = cast(dict[str, Any], raw_overlap)
            start, end, frame = (overlap.get(key) for key in ("start_frame", "end_frame", "frame"))
            ratio, count = overlap.get("overlap_ratio"), overlap.get("sample_count")
            if (record["initial_only"] or record["ambiguous"] or row["status"] in ("ambiguous", "not_observed")
                    or type(start) is not int or type(end) is not int or type(frame) is not int
                    or any(value not in group["frames"] for value in (start, end, frame))
                    or not start <= frame <= end or end - start < 30
                    or type(count) is not int or count < 3
                    or count != sum(start <= value <= end for value in group["frames"])
                    or not isinstance(ratio, (int, float)) or isinstance(ratio, bool) or not math.isfinite(ratio) or not .05 < ratio <= 1
                    or overlap.get("direction") not in ("mixed", "presenter_in_front", "text_in_front")):
                raise ValueError("Invalid presenter overlap finding")
            overlap_count += 1
    blocking = sum(row["status"] == "persistent_overflow" for row in report["slots"])
    review = sum(row["status"] not in {"persistent_overflow", "no_overflow_observed", "initial_only"} for row in report["slots"])
    if has_overlap and (report["overlap_count"] != overlap_count
                        or report["overlap_coverage"] != ("sampled" if overlap_complete else "bounded")):
        raise ValueError("Presenter overlap summary differs from slot findings")
    status = "needs_text_changes" if blocking else "review_required" if review or overlap_count or not overlap_complete or request["coverage"] != "complete" else "no_overflow_observed"
    if (report.get("blocking_count"), report.get("review_count"), report.get("status")) != (blocking, review, status):
        raise ValueError("Layout receipt summary differs from slot findings")
    canonical_digest(report)  # Reject nonfinite child numbers before publication.
    return report


def require_export_layout(report: dict[str, Any]) -> None:
    blockers = [{"code": "motion.text-layout-overflow", "message":
                 f"分镜 {row['group_instance_id']} 的文字槽 {row['slot_id']} 持续溢出，第 {row['frame']} 帧可定位检查。请精简展示文字并重新制备预览。",
                 "group_instance_id": row["group_instance_id"], "slot_id": row["slot_id"], "frame": row["frame"]}
                for row in report["slots"] if row["status"] == "persistent_overflow"]
    if blockers:
        raise MotionRuntimeError("motion.text-layout-overflow", "制备画面存在持续文字溢出，导出已停止；原文保留，请打开或先制备有声预览，定位后修改。", blockers)
