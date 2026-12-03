"""Human tracking review on the exact narration-master frame clock."""
from __future__ import annotations

import math
from typing import Any, Literal, cast

from pydantic import BaseModel, ConfigDict, Field
from motion.person_tracking import TRACKING_PLATFORM_MESSAGE, tracking_platform_unsupported


class TrackingPoint(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    frame: int = Field(ge=0)
    cx: float = Field(gt=0, le=1)
    cy: float = Field(gt=0, le=1)
    h: float = Field(gt=0, le=1)
    w: float | None = Field(default=None, gt=0, le=1)
    # 总指挥 11-15: "yunet" on a system without Vision (services/motion_template_service/yunet_face_track.py)
    origin: Literal["vision", "yunet", "manual"] | None = None


def canonical_points(raw: object, total: int) -> list[dict[str, Any]]:
    if type(total) is not int or total <= 0 or not isinstance(raw, list):
        raise ValueError("人物跟踪需要有效帧数，最多保存 10,000 个点")
    inputs = cast(list[dict[str, Any]], raw)
    if len(inputs) > 10000:
        raise ValueError("人物跟踪需要有效帧数，最多保存 10,000 个点")
    rows = [TrackingPoint.model_validate(row).model_dump(exclude_none=True) for row in inputs]
    if any(row["frame"] >= total for row in rows) or any(a["frame"] >= b["frame"] for a, b in zip(rows, rows[1:])):
        raise ValueError("人物跟踪点必须在主轨范围内，按帧排序且不可重复")
    return rows


def cut_frames(master: dict[str, Any]) -> list[int]:
    spans = cast(list[dict[str, int]], master.get("edit_map") or [])
    return sorted({span["output_start_frame"] for span in spans[1:]})


def sampling_frames(total: int, spans: list[dict[str, int]]) -> list[int]:
    cuts = {span["output_start_frame"] for span in spans[1:]}
    return sorted({*range(0, total, 15), total - 1, *cuts, *(frame - 1 for frame in cuts)})


def tracking_issues(rows: list[dict[str, Any]], master: dict[str, Any]) -> list[dict[str, Any]]:
    total = master["total_frames"]
    rows = canonical_points(rows, total)
    known = {row["frame"] for row in rows}
    cuts = cut_frames(master)
    required = {0, total - 1, *cuts, *(frame - 1 for frame in cuts)}
    issues: list[dict[str, Any]] = []
    missing = sorted(required - known)
    if missing:
        issues.append({"code": "tracking.required-points-missing", "severity": "error", "frames": missing,
                       "message": "开头、结尾或精剪切点两侧缺少实际跟踪点，请核对画面后补点。"})
    gaps = [[a["frame"], b["frame"]] for a, b in zip(rows, rows[1:]) if b["frame"] - a["frame"] > 60]
    if gaps:
        issues.append({"code": "tracking.coverage-gap", "severity": "error", "ranges": gaps,
                       "message": "跟踪间隔超过一秒，需人工补点或重新检测；不会改成默认中心框。"})
    lost = sorted(set(sampling_frames(total, master.get("edit_map") or [])) - known)
    if lost:
        issues.append({"code": "tracking.sample-points-missing", "severity": "warning", "frames": lost,
                       "message": "部分检测采样点缺失，参考框会在已有点之间插值；请检查这些位置。"})
    jumps = [b["frame"] for a, b in zip(rows, rows[1:]) if b["frame"] not in cuts
             and (math.hypot(b["cx"] - a["cx"], b["cy"] - a["cy"]) > .25 or abs(b["h"] - a["h"]) > .25)]
    if jumps:
        issues.append({"code": "tracking.subject-jump", "severity": "warning", "frames": jumps,
                       "message": "人物中心或大小变化较大，请核对是否换了跟踪对象。"})
    return issues


def review_binding(master: dict[str, Any]) -> dict[str, Any]:
    track = master["tracking"]
    return {"schema_version": 1, "kind": "motion-person-tracking-review", "master_sha256": master["sha256"],
            "source_asset_id": master["source_asset_id"], "source_sha256": master.get("source_sha256"),
            "edit_map_sha256": master.get("edit_map_sha256"), "total_frames": master["total_frames"],
            "subject_id": track["subject_id"], "tracking_asset_id": track["asset_id"], "tracking_sha256": track["sha256"]}


def require_review_metadata(master: dict[str, Any]) -> dict[str, Any]:
    if tracking_platform_unsupported(master):
        raise ValueError(TRACKING_PLATFORM_MESSAGE)
    track = cast(dict[str, Any], master.get("tracking") or {})
    receipt = track.get("review_receipt")
    if not isinstance(receipt, dict):
        raise ValueError("请先核对并确认当前人物跟踪与构图，再正式导出；可先制备预览审阅。")
    reference = cast(dict[str, Any], receipt)
    if track.get("review_status") != "confirmed" or not reference.get("asset_id") or not reference.get("sha256"):
        raise ValueError("请先核对并确认当前人物跟踪与构图，再正式导出；可先制备预览审阅。")
    return reference


def validate_receipt(receipt: dict[str, Any], master: dict[str, Any], *, require_confirmation: bool = True) -> None:
    if (type(receipt.get("confirmed")) is not bool or (require_confirmation and receipt["confirmed"] is not True)
            or any(receipt.get(key) != value for key, value in review_binding(master).items())):
        raise ValueError("人物审阅回执与当前主轨、轨迹或精剪不一致，请重新核对。")
