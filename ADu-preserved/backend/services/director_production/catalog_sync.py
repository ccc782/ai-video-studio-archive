"""Catalog handoff owned by the existing native edit journal.

The renderer owns ProjectContext persistence. Native changes and the exact
catalog before/after images commit together; further production is held until
that renderer persists and acknowledges the expected catalog image.
"""
from __future__ import annotations

import json
from typing import Any
from services.director_production.workspace import (
    DirectorWorkspace, TEXT_LIMIT, atomic_write, digest, fail, json_bytes, read_bytes, within,
)


def catalog_digest(value: dict[str, Any]) -> str:
    return digest(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode())


def validate(change: dict[str, Any] | None) -> dict[str, Any] | None:
    if change is None:
        return None
    if not isinstance(change, dict) or set(change) != {"before", "after"}:
        fail(422, "catalog_change", "联合修改需要完整的目录前像和后像。")
    for snapshot in change.values():
        if not isinstance(snapshot, dict) or set(snapshot) != {"assets", "episodes", "shots", "activeEpisode"}:
            fail(422, "catalog_change", "目录快照格式不匹配。")
        for key in ("assets", "episodes", "shots"):
            items = snapshot[key]
            if not isinstance(items, list) or any(not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"] for item in items):
                fail(422, "catalog_change", "目录对象需要有效身份。")
            if len({item["id"] for item in items}) != len(items):
                fail(422, "catalog_change", "目录对象身份重复。")
        if snapshot["activeEpisode"] is not None and not isinstance(snapshot["activeEpisode"], str):
            fail(422, "catalog_change", "分集身份格式不匹配。")
    if len(json_bytes(change)) > TEXT_LIMIT:
        fail(413, "catalog_change", "本次目录联动内容过大，请拆分修改。")
    return {"before": change["before"], "after": change["after"],
        "before_digest": catalog_digest(change["before"]), "after_digest": catalog_digest(change["after"])}


def require_synced(state: dict[str, Any]) -> None:
    if state.get("pending_catalog_sync"):
        fail(409, "catalog_sync_pending", "目录与制作文件的联合修改尚待同步；请恢复同一操作后继续制作。")


def changed_targets(change: dict[str, Any]) -> list[dict[str, Any]]:
    """Stable catalog navigation targets for a committed joint operation."""
    def entries(snapshot: dict[str, Any]) -> dict[tuple[str, str, str], tuple[dict[str, Any], dict[str, Any]]]:
        result = {}
        for asset in snapshot["assets"]:
            result[("asset", "", asset["id"])] = (asset, {"kind": "asset", "id": asset["id"], "name": asset.get("name", asset["id"])})
        groups = [(None, snapshot["shots"])] + [(episode["id"], episode.get("shotCards", [])) for episode in snapshot["episodes"]]
        for episode_id, shots in groups:
            if not isinstance(shots, list):
                continue
            for index, shot in enumerate(shots):
                if not isinstance(shot, dict) or not isinstance(shot.get("id"), str):
                    continue
                order = shot.get("order", index)
                number = order + 1 if isinstance(order, int) else index + 1
                target = {"kind": "shot", "id": shot["id"], "name": f"分镜 {number}",
                          **({"episode_id": episode_id} if episode_id is not None else {})}
                result[("shot", episode_id or "", shot["id"])] = (shot, target)
        return result
    before, after = entries(change["before"]), entries(change["after"])
    return [target for key, (item, target) in after.items() if key not in before or item != before[key][0]] + [
        {**target, "deleted": True} for key, (_, target) in before.items() if key not in after]


def read(workspace: DirectorWorkspace, project_id: str) -> dict[str, Any]:
    with workspace.locked(project_id):
        state = workspace.state(project_id)
        return {"pending": state.get("pending_catalog_sync")}


def acknowledge(workspace: DirectorWorkspace, project_id: str, operation_id: str, after_digest: str) -> dict[str, Any]:
    with workspace.locked(project_id):
        state = workspace.state(project_id)
        saved = state.get("catalog_sync_receipts", {}).get(operation_id)
        if saved is not None:
            if saved != after_digest:
                fail(409, "catalog_sync_conflict", "目录确认内容与既有回执不一致。")
            return {"operation_id": operation_id, "acknowledged": True, "recovered": True}
        pending = state.get("pending_catalog_sync")
        if not pending or pending["operation_id"] != operation_id or pending["after_digest"] != after_digest:
            fail(409, "catalog_sync_conflict", "目录同步操作或内容已改变，未覆盖。")
        if state.get("active_run") != pending["run"]:
            fail(409, "catalog_sync_conflict", "待同步的制作版本已改变，保留恢复记录。")
        for item in pending["native_after"]:
            target = within(workspace.root(project_id), item["path"])
            from services.director_production.file_resources import inspect_resource
            actual = (inspect_resource(target)['sha256'] if item.get('encoding') == 'resource'
                      else digest(read_bytes(target))) if target.exists() else None
            if actual != item["sha256"]:
                fail(409, "catalog_sync_conflict", "待同步的制作文件已被外部修改，保留恢复记录。")
        state.setdefault("catalog_sync_receipts", {})[operation_id] = after_digest
        del state["pending_catalog_sync"]
        atomic_write(workspace.record_path(project_id), json_bytes(state))
        return {"operation_id": operation_id, "acknowledged": True, "recovered": False}
