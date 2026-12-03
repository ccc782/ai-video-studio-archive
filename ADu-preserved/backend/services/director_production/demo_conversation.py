"""Read-only imported Studio discussion; promotion reuses the normal session store."""
from __future__ import annotations

from dataclasses import asdict
import hashlib
import json
from typing import Any, Literal, overload

from services.app_paths import app_data_root, projects_root
from services.director_production.workspace import (
    DirectorWorkspace, DirectorWorkspaceError, _DEMO_PREVIEW_ID, read_bytes, within,
)
from state.creation_session_state import CreationSession, creation_session_from_dict


def archived_demo_conversation(project_id: str) -> tuple[str, CreationSession] | None:
    if not _DEMO_PREVIEW_ID.fullmatch(project_id):
        return None
    app_root = app_data_root().expanduser()
    if app_root.is_symlink():
        raise DirectorWorkspaceError(403, "symlink_denied", "不沿符号链接读取样例历史。")
    try:
        marker = json.loads(read_bytes(within(app_root, f"demo-projects/{project_id}/PREVIEW.json")))
    except (ValueError, TypeError) as exc:
        raise DirectorWorkspaceError(409, "invalid_demo_preview", "样例记录无效。") from exc
    if (isinstance(marker, dict) and marker.get("schema") == "adudir.demo-preview/1"
            and marker.get("id") == project_id and marker.get("kind") in ("vlog", "screenplay")
            and marker.get("status") in ("preview", "materialized")):
        return None  # Other demo products retain their own existing conversation adapters.
    workspace = DirectorWorkspace(projects_root())
    root = workspace.project_dir(project_id)  # validates trusted marker, roots and symlinks
    path = within(root, "director/work/CONVERSATION.json")
    if not path.exists():
        raise DirectorWorkspaceError(404, "demo_conversation_missing", "样例历史对话缺失，请重新打开示例，未创建空白会话。")
    try:
        value = json.loads(read_bytes(path, 8 * 1024 * 1024))
        if not isinstance(value, dict):
            raise ValueError("conversation must be an object")
        source = creation_session_from_dict(value)
        if len({message.id for message in source.messages}) != len(source.messages):
            raise ValueError("duplicate archived message identity")
        if source.selected_type != "director-production":
            raise ValueError("wrong conversation type")
    except (ValueError, TypeError, KeyError) as exc:
        raise DirectorWorkspaceError(409, "invalid_demo_conversation", "样例历史对话无效，未创建空白会话。") from exc
    payload = asdict(source)
    def identity(prefix: str, old: str) -> str:
        return prefix + hashlib.sha256(f"{project_id}\0{old}".encode()).hexdigest()[:24]
    mapping = {source.id: identity("cs_", source.id), source.thread_id: identity("ct_", source.thread_id)}
    if source.bound_project_id:
        mapping[source.bound_project_id] = project_id
    for message in source.messages:
        mapping[message.id] = identity("cm_", message.id)
        for artifact in message.artifacts:
            mapping[artifact.id] = identity("ca_", artifact.id)
    def rebind(item: Any) -> Any:
        if isinstance(item, str):
            return mapping.get(item, item)
        if isinstance(item, list):
            return [rebind(child) for child in item]
        if isinstance(item, dict):
            return {key: rebind(child) for key, child in item.items()}
        return item
    payload = rebind(payload)
    payload.update(bound_project_id=project_id, status="bound", launch=None, idempotency_key=None)
    payload["readiness"]["can_start_model_work"] = False
    for message in payload["messages"]:
        message["idempotency_key"] = None
    return marker["status"], creation_session_from_dict(payload)


@overload
def project_conversation(handler: Any, project_id: str, *, ensure: Literal[True],
                         project_type: str | None = None, route_id: str | None = None) -> CreationSession: ...
@overload
def project_conversation(handler: Any, project_id: str, *, ensure: bool = False,
                         project_type: str | None = None, route_id: str | None = None) -> CreationSession | None: ...
def project_conversation(handler: Any, project_id: str, *, ensure: bool = False,
                         project_type: str | None = None, route_id: str | None = None) -> CreationSession | None:
    """The project's conversation; with ``ensure`` always one (existing, restored from its archive, or bound anew)."""
    existing = handler.get_by_project(project_id)
    if existing is not None and existing.messages:
        if ensure and project_type not in (None, existing.selected_type):
            raise ValueError("project conversation type does not match")
        return existing
    archived = archived_demo_conversation(project_id)
    if archived is not None:
        status, source = archived
        if project_type not in (None, "director-production"):
            raise ValueError("project conversation type does not match")
        if existing is not None and existing.messages:
            return existing
        if status == "preview" or not ensure:
            return source
        return handler.restore_archived_session(project_id, source)
    if ensure:
        return handler.ensure_bound_project(project_id, project_type=project_type, route_id=route_id)
    return existing


def ensure_writable_project_conversation(handler: Any, project_id: str, *,
        project_type: str = "director-production", route_id: str | None = "director-production.hypit") -> CreationSession:
    archived = archived_demo_conversation(project_id)
    if archived is not None:
        status, source = archived
        if status == "preview":
            raise DirectorWorkspaceError(409, "demo_requires_materialization", "请先将样例保存为独立工程，再开始新的制作对话。")
        if project_type != "director-production":
            raise ValueError("project conversation type does not match")
        return handler.restore_archived_session(project_id, source)
    return handler.ensure_bound_project(project_id, project_type=project_type, route_id=route_id)


def prepare_demo_conversation_write(handler: Any, project_id: str) -> None:
    # Ordinary products retain existing missing-session semantics at these routes.
    if archived_demo_conversation(project_id) is not None:
        ensure_writable_project_conversation(handler, project_id)
