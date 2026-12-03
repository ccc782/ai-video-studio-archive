"""Resolve only main-created Vlog demo leases; never accept a renderer path."""
from __future__ import annotations

import json
import re
from pathlib import Path

from _routes._errors import HTTPError
from services.app_paths import app_data_root

_DEMO = re.compile(r"demo-preview-[a-f0-9]{32}")


def is_demo_project(project_id: str) -> bool:
    return isinstance(project_id, str) and project_id.startswith("demo-preview-")


def checked_demo_child(root: Path, relative: str) -> Path:
    current = root
    for part in relative.split("/"):
        current = current / part
        if current.is_symlink():
            raise HTTPError(403, "不沿符号链接读取样例工程。")
    return current


def resolve_vlog_demo(project_id: str, projects_root: Path) -> tuple[Path, str] | None:
    """Return (project root, lease status), or None for an ordinary project.

    Even a missing/malformed demo id must fail closed instead of letting
    get-or-create create an empty ordinary project with this reserved id.
    """
    if not is_demo_project(project_id):
        return None
    if not _DEMO.fullmatch(project_id):
        raise HTTPError(422, "样例工程标识无效。")
    app_root = app_data_root().expanduser()
    if app_root.is_symlink():
        raise HTTPError(403, "不沿符号链接读取样例工程。")
    container = checked_demo_child(app_root, f"demo-projects/{project_id}")
    marker = checked_demo_child(container, "PREVIEW.json")
    try:
        if not marker.is_file() or marker.stat().st_size > 65536:
            raise HTTPError(404, "样例会话不存在，请重新打开示例。")
        value = json.loads(marker.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPError(409, "样例记录无效，请重新打开示例。") from exc
    if (not isinstance(value, dict) or value.get("schema") != "adudir.demo-preview/1"
            or value.get("id") != project_id or value.get("kind") != "vlog"
            or value.get("status") not in ("preview", "materialized")):
        raise HTTPError(409, "样例记录与当前工程不匹配。")
    status = value["status"]
    root = (checked_demo_child(projects_root, project_id) if status == "materialized"
            else checked_demo_child(container, "project"))
    record = checked_demo_child(root, "vlog/project.json")
    if not record.is_file():
        raise HTTPError(404, "样例阶段数据尚未准备完成，请重新打开示例。")
    return root, status
