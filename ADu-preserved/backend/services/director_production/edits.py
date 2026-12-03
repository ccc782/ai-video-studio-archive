"""Recoverable native-source transactions owned by the existing Adu project.

The journal is outside the production's working tree. A crash before journal removal
rolls back on the next project read; unrelated external writes are never erased.
"""
from __future__ import annotations

import json
import time
import uuid
from typing import Any

from services.director_production.workspace import (
    DirectorWorkspace, DirectorWorkspaceError, TEXT_LIMIT, atomic_write, digest, fail, json_bytes, read_bytes, within,
)
from services.director_production.file_resources import (
    inspect_resource, store_resource, resource_path, copy_resource, payload_digest,
)

JOURNAL_LIMIT = 4 * TEXT_LIMIT  # Same 8 MiB structured-file limit as .adudir archives.


def history_stacks(state: dict[str, Any]) -> dict[str, list[str]]:
    value = state.get("editor_history")
    if value is None:
        previous = state.get("last_editor_operation")
        return {"undo": [previous] if previous else [], "redo": []}
    return {"undo": list(value["undo"]), "redo": list(value["redo"])}


def history_status(state: dict[str, Any]) -> dict[str, Any]:
    stacks = history_stacks(state)
    return {"undo_operation": stacks["undo"][-1] if stacks["undo"] else None,
            "redo_operation": stacks["redo"][-1] if stacks["redo"] else None,
            "undo_count": len(stacks["undo"]), "redo_count": len(stacks["redo"])}


def optional_text(path) -> str | None:
    try:
        return read_bytes(path).decode("utf-8")
    except DirectorWorkspaceError as exc:
        if exc.code != "file_missing":
            raise
        return None


def write_optional_text(path, text: str | None) -> None:
    if text is None:
        path.unlink(missing_ok=True)
    else:
        atomic_write(path, text.encode("utf-8"))


def optional_resource(path, folder=None):
    if not path.exists():
        return None
    return store_resource(path, folder) if folder is not None else inspect_resource(path)


def write_payload(path, value, folder):
    if isinstance(value, dict):
        copy_resource(resource_path(folder, value), path, value)
    else:
        write_optional_text(path, value)


def recover(workspace: DirectorWorkspace, project_id: str) -> None:
    """Caller holds the project lock. Validate everything before restoring anything."""
    project = workspace.project_dir(project_id)
    journal_path = within(project, "director/pending-edit.json")
    if not journal_path.exists():
        return
    journal = json.loads(read_bytes(journal_path, JOURNAL_LIMIT))
    if journal.get("format") not in {"adu-director-edit-journal/1", "adu-director-edit-journal/2", "adu-director-edit-journal/3", "adu-director-edit-journal/4"}:
        fail(409, "edit_recovery", "编辑恢复记录版本不匹配。")
    targets = []
    for entry in journal["files"]:
        relative = entry["path"]
        resource = entry.get('encoding') == 'resource'
        if not (workspace.package_resource(relative) if resource else workspace.editable(relative)):
            fail(409, "edit_recovery", "编辑恢复记录包含不可写文件。")
        targets.append((within(workspace.root(project_id), relative), entry["before"], entry["after"], resource))
    targets.append((workspace.record_path(project_id), journal["state_before"], journal["state_after"], False))
    folder = within(project, 'director/edit-resources')
    for path, before, after, resource in targets:
        current = optional_resource(path) if resource else optional_text(path)
        if current not in (before, after):
            fail(409, "edit_recovery_conflict", "未完成编辑与外部修改冲突；保留恢复记录及当前文件，未覆盖。")
        if isinstance(before, dict) and inspect_resource(resource_path(folder, before)) != before:
            fail(409, 'edit_recovery', '恢复所需组件资源不完整。')
    for path, before, _, _ in targets:
        write_payload(path, before, folder)
    journal_path.unlink()


def commit(workspace: DirectorWorkspace, project_id: str, baseline: str,
           edits: list[dict[str, Any]], *, run_change: tuple[str | None, str | None] | None = None,
           _history_move: tuple[str, str] | None = None, request: tuple[str, str] | None = None, catalog_change: dict[str, Any] | None = None, activity: dict[str, Any] | None = None,
           result_adoption: bool = False) -> dict[str, Any]:
    with workspace.locked(project_id):
        state = workspace.state(project_id)
        from services.director_production.edit_requests import receipt
        existing = receipt(workspace, project_id, state, request)
        if existing is not None:
            return existing
        from services.director_production.catalog_sync import require_synced, validate
        require_synced(state)
        catalog = validate(catalog_change)
        if catalog and catalog["before_digest"] == catalog["after_digest"]:
            catalog = None
        if state.get("execution_trusted") is not True:
            fail(403, "execution_untrusted", "工程尚未信任。")
        if (state.get("build_request") or {}).get("status") in {"submitting", "running", "uncertain", "result_pending"}:
            fail(409, "production_active", "制作执行未结束，暂不能修改原生文件。")
        if workspace.fingerprint(project_id) != baseline:
            fail(409, "source_conflict", "工程已更新，本次编辑未覆盖新内容。")
        if run_change is not None:
            old_run, new_run = run_change
            if state.get("active_run") != old_run:
                fail(409, "source_conflict", "当前制作版本已改变，未覆盖。")
            if new_run is not None and (not isinstance(new_run, str) or not new_run.endswith(".svrun") or not workspace.editable(new_run)):
                fail(422, "invalid_run", "制作版本需要工程内可编辑的Run文件。")
        files, seen = [], set()
        resource_folder = within(workspace.project_dir(project_id), 'director/edit-resources')
        for edit in edits:
            relative = edit["path"]
            resource = 'resource' in edit
            if relative in seen or not (workspace.package_resource(relative) if resource else workspace.editable(relative)):
                fail(422, "invalid_edit", "编辑计划包含重复或不可写路径。")
            seen.add(relative)
            target = within(workspace.root(project_id), relative)
            before = optional_resource(target, resource_folder) if resource else optional_text(target)
            after = edit['resource'] if resource else edit["text"]
            if resource and after is not None:
                if inspect_resource(resource_path(resource_folder, after)) != after:
                    fail(409, 'resource_changed', '组件资源与保存记录不一致。')
            elif after is not None and not isinstance(after, str):
                fail(422, "invalid_edit", "编辑内容需要文本或明确删除标记。")
            if isinstance(after, str) and len(after.encode("utf-8")) > TEXT_LIMIT:
                fail(413, "text_limit", "编辑结果超过文件大小限制。")
            if payload_digest(before) != edit["expected_sha256"]:
                fail(409, "source_conflict", "编辑源文件已改变。")
            if before != after:
                files.append({"path": relative, "before": before, "after": after, **({'encoding': 'resource'} if resource else {})})
        target_run = run_change[1] if run_change is not None else state.get("active_run")
        if target_run is not None:
            planned_run = next((edit for edit in edits if edit["path"] == target_run), None)
            if ((planned_run is not None and planned_run["text"] is None)
                    or (planned_run is None and optional_text(within(workspace.root(project_id), target_run)) is None)):
                fail(422, "invalid_run", "当前制作版本不能指向不存在的Run文件。")
        if not files and catalog is None and (run_change is None or run_change[0] == run_change[1]):
            if request is not None:
                state.setdefault("edit_requests", {})[request[0]] = {"fingerprint": request[1], "operation_id": None, "revision": state["revision"]}
                atomic_write(workspace.record_path(project_id), json_bytes(state))
            return {"operation_id": None, "revision": state["revision"], "workspaceRevision": baseline, "history": history_status(state),
                **({"request_id": request[0], "status": "committed", "changed": False, "recovered": False} if request else {})}
        operation_id = uuid.uuid4().hex
        state_before = read_bytes(workspace.record_path(project_id)).decode("utf-8")
        if result_adoption:
            completed = state.get("build_request") or {}
            if completed.get("status") != "complete" or any(entry["path"] != state.get("active_run") or entry["after"] is None for entry in files):
                fail(409, "adoption_changed", "结果采用只能更新当前制作版本的复用声明。")
            completed["result_adoption"] = {"operation_id": operation_id, "run": state.get("active_run"),
                "source_snapshot": completed.get("snapshot"),
                "snapshot": workspace.fingerprint(project_id, include_conversation=completed.get("snapshot_version", 1) < 2,
                    text_replacements={entry["path"]: entry["after"] for entry in files})}
        if run_change is not None:
            state["active_run"] = run_change[1]
        pending = state.get("build_request")
        if pending and pending.get("status") in {"awaiting_confirmation", "configuration_required"}:
            pending["status"] = "stale"
        state["revision"] += 1
        state["updated_at"] = time.time()
        stacks = history_stacks(state)
        state["last_editor_operation"] = operation_id
        if _history_move:
            direction, original_id = _history_move
            if not stacks[direction] or stacks[direction][-1] != original_id:
                fail(409, "edit_order", "编辑历史已改变，请刷新。")
            stacks[direction].pop()
            stacks["redo" if direction == "undo" else "undo"].append(original_id)
        else:
            stacks["undo"].append(operation_id)
            stacks["redo"] = []
        state["editor_history"] = stacks
        if request is not None:
            state.setdefault("edit_requests", {})[request[0]] = {"fingerprint": request[1], "operation_id": operation_id, "revision": state["revision"]}
        if catalog is not None:
            state["pending_catalog_sync"] = {**catalog, "operation_id": operation_id, "run": target_run,
                "native_after": [{"path": entry["path"], "sha256": payload_digest(entry['after']),
                                  **({'encoding': 'resource'} if entry.get('encoding') == 'resource' else {})} for entry in files]}
        if activity is not None:
            if catalog is not None:
                from services.director_production.catalog_sync import changed_targets
                activity = {**activity, "target_refs": [*activity.get("target_refs", []), *changed_targets(catalog)]}
            state.setdefault("pending_edit_activities", {})[operation_id] = {
                **activity, "operation_id": operation_id, "created_at": state["updated_at"],
                "revision": state["revision"], "before_revision": baseline,
                "paths": [entry["path"] for entry in files],
                **({"original_operation_id": _history_move[1]} if _history_move else {}),
            }
        workspace.observe_accumulation(state)
        journal = {"format": "adu-director-edit-journal/4" if any(entry.get('encoding') == 'resource' for entry in files) else "adu-director-edit-journal/3" if catalog is not None else "adu-director-edit-journal/2" if run_change is not None or any(
                       entry["before"] is None or entry["after"] is None for entry in files) else "adu-director-edit-journal/1", "files": files,
                   **({"run_change": list(run_change)} if run_change is not None else {}),
                   "state_before": state_before, "state_after": json_bytes(state).decode("utf-8"),
                   **({"catalog_change": {"before": catalog["before"], "after": catalog["after"]}} if catalog else {})}
        data = json_bytes(journal)
        if len(data) > JOURNAL_LIMIT:
            fail(413, "edit_limit", "本次编辑涉及内容过大，未提交。")
        project = workspace.project_dir(project_id)
        journal_path = within(project, "director/pending-edit.json")
        history_path = within(project, f"director/edits/{operation_id}.json", create_parents=True)
        atomic_write(history_path, data)
        atomic_write(journal_path, data)
        try:
            for entry in files:
                write_payload(within(workspace.root(project_id), entry["path"]), entry["after"], resource_folder)
            atomic_write(workspace.record_path(project_id), journal["state_after"].encode("utf-8"))
            journal_path.unlink()
        except Exception:
            recover(workspace, project_id)
            raise
        workspace.accumulation_committed(project_id, state)
        return {"operation_id": operation_id, "revision": state["revision"],
                "workspaceRevision": workspace.fingerprint(project_id), "history": history_status(state),
                **({"catalog_sync_pending": True} if catalog else {}),
                **({"request_id": request[0], "status": "committed", "changed": True, "recovered": False} if request else {})}


def undo(workspace: DirectorWorkspace, project_id: str, operation_id: str, baseline: str, *, activity: dict[str, Any] | None = None) -> dict[str, Any]:
    return move_history(workspace, project_id, operation_id, baseline, "undo", activity=activity)


def redo(workspace: DirectorWorkspace, project_id: str, operation_id: str, baseline: str, *, activity: dict[str, Any] | None = None) -> dict[str, Any]:
    return move_history(workspace, project_id, operation_id, baseline, "redo", activity=activity)


def move_history(workspace: DirectorWorkspace, project_id: str, operation_id: str, baseline: str, direction: str, *, activity: dict[str, Any] | None = None) -> dict[str, Any]:
    if len(operation_id) != 32 or any(c not in "0123456789abcdef" for c in operation_id):
        fail(422, "invalid_operation", "编辑操作标识无效。")
    with workspace.locked(project_id):
        state = workspace.state(project_id)
        stacks = history_stacks(state)
        if not stacks[direction] or stacks[direction][-1] != operation_id:
            fail(409, "edit_order", "编辑历史顺序已改变，请刷新。")
        history = json.loads(read_bytes(within(workspace.project_dir(project_id),
            f"director/edits/{operation_id}.json"), JOURNAL_LIMIT))
        before, after = ("after", "before") if direction == "undo" else ("before", "after")
        run_change = history.get("run_change")
        if run_change is not None:
            run_change = tuple(reversed(run_change)) if direction == "undo" else tuple(run_change)
        catalog = history.get("catalog_change")
        if catalog is not None:
            catalog = {"before": catalog[before], "after": catalog[after]}
        return commit(workspace, project_id, baseline, [
            {"path": entry["path"], "expected_sha256": payload_digest(entry[before]),
             'resource' if entry.get('encoding') == 'resource' else 'text': entry[after]}
            for entry in history["files"]], run_change=run_change, _history_move=(direction, operation_id), catalog_change=catalog, activity=activity)
