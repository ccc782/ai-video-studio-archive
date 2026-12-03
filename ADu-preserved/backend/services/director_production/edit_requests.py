"""Stable native-edit identity, committed in the existing edit journal/state.

Missing receipts mean unconfirmed, never proof that a concurrent call did not run.
A committed receipt describes a historical operation, not that its effect is still
active after later edits or undo.
"""
from __future__ import annotations

import json
import re
from typing import Any
from services.director_production.workspace import DirectorWorkspace, digest, fail


def identity(request_id: str | None, intent: dict[str, Any]) -> tuple[str, str] | None:
    if request_id is None:
        return None
    if not isinstance(request_id, str) or not re.fullmatch(r"[A-Za-z0-9_:.-]{1,160}", request_id):
        fail(422, "invalid_edit_request", "原生修改需要有效的稳定请求标识。")
    return request_id, digest(json.dumps(intent, sort_keys=True, ensure_ascii=False,
        separators=(",", ":"), allow_nan=False).encode())


def receipt(workspace: DirectorWorkspace, project_id: str, state: dict[str, Any],
            request: tuple[str, str] | None) -> dict[str, Any] | None:
    if request is None:
        return None
    saved = state.get("edit_requests", {}).get(request[0])
    if saved is None:
        return None
    if saved["fingerprint"] != request[1]:
        fail(409, "edit_request_conflict", "相同请求标识对应不同修改；未重新执行。")
    from services.director_production.edits import history_status, history_stacks
    stacks = history_stacks(state)
    operation = saved["operation_id"]
    position = "undo" if operation in stacks["undo"] else "redo" if operation in stacks["redo"] else "not_in_stack"
    return {"request_id": request[0], "status": "committed", "recovered": True,
        "operation_id": operation, "committed_revision": saved["revision"],
        "revision": state["revision"], "workspaceRevision": workspace.fingerprint(project_id),
        "history": history_status(state), "history_position": position,
        "changed": operation is not None,
        "catalog_sync_pending": (state.get("pending_catalog_sync") or {}).get("operation_id") == operation}


def read(workspace: DirectorWorkspace, project_id: str, request_id: str) -> dict[str, Any]:
    identity(request_id, {})  # Validate before looking up a caller-provided key.
    with workspace.locked(project_id):
        state = workspace.state(project_id)
        saved = state.get("edit_requests", {}).get(request_id)
        if saved is None:
            return {"request_id": request_id, "status": "unconfirmed"}
        result = receipt(workspace, project_id, state, (request_id, saved["fingerprint"]))
        assert result is not None
        return result
