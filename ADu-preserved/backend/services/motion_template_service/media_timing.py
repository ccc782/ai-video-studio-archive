"""Registered display-video capacity; no files, user text or code are read."""
from __future__ import annotations

from typing import Any, cast

from motion.catalog_labels import catalog_slot_labels
from motion.contracts import plan_engine_profile, resolve_group
from motion.media_edit import source_frames, validate_binding


def registered_media(snapshot: dict[str, Any]) -> tuple[list[dict[str, dict[str, float]]], list[dict[str, Any]]]:
    plan = snapshot["film_plan"]
    profile = plan_engine_profile(plan)
    assets = {asset["asset_id"]: asset for asset in snapshot.get("assets", [])}
    if snapshot.get("source"):
        assets[snapshot["source"]["asset_id"]] = snapshot["source"]
    groups: list[dict[str, dict[str, float]]] = []
    issues: list[dict[str, Any]] = []
    for index, group in enumerate(plan["groups"]):
        definition = resolve_group(group["package_id"], group["package_version"], group["group_id"], engine_version=profile.version)
        labels = catalog_slot_labels(definition["slots"])
        media: dict[str, dict[str, float]] = {}
        for slot in definition["slots"]:
            if slot["type"] != "video" or not slot.get("playback"):
                continue
            identity = slot["id"]
            try:
                value = group.get("slots", {}).get(identity)
                if not isinstance(value, dict):
                    raise ValueError("请关联已导入的视频素材")
                value = cast(dict[str, Any], value)
                if value.get("asset_id") not in assets:
                    raise ValueError("请关联已导入的视频素材")
                asset = assets[value["asset_id"]]
                if asset["kind"] != "video":
                    raise ValueError("这个展示位置需要视频素材")
                duration_ms = asset.get("duration_ms")
                source_frames(duration_ms)  # reject absent, boolean, nonpositive or noninteger metadata
                binding = validate_binding(value, asset_id=asset["asset_id"], kind="video", duration_ms=duration_ms)
                edit = binding.get("media_edit")
                # The adapter normalizes the selected range to exactly these
                # 60fps frames, with offset zero. Crop does not alter duration.
                media[identity] = ({"duration": (edit["source_end_frame"] - edit["source_start_frame"]) / 60, "offset": 0.0}
                    if edit else {"duration": duration_ms / 1000, "offset": binding.get("offset_seconds", 0.0)})
            except ValueError as exc:
                issues.append({"code": "motion.display-video-metadata", "severity": "error",
                    "group_instance_id": group["id"], "group_index": index, "slot_id": identity,
                    "path": f"groups[{index}].slots.{identity}",
                    "message": f"分镜 {index + 1} · {labels[identity]}：{exc}。"})
        groups.append(media)
    return groups, issues
