"""Managed working files inside one existing Adu project, not a second project DB.

Users open .adudir. Source/Recipe/Run are implementation files in director/work.
Creating a project never requires a pre-existing Run or starts a model call.
"""
from __future__ import annotations

from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import tempfile
import threading
import time
import uuid
from typing import Any, Iterator, NoReturn

class DirectorWorkspaceError(Exception):
    """Typed project operation failure shared with the HTTP boundary."""
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code = status, code

_LOCKS = tuple(threading.RLock() for _ in range(64))
_ID = re.compile(r"^[A-Za-z0-9_-]{4,128}$")
_DEMO_PREVIEW_ID = re.compile(r"^demo-preview-[a-f0-9]{32}$")
TEXT_LIMIT = 2 * 1024 * 1024
DOC_NAMES = {"BRIEF.md", "TREATMENT.md", "ANALYSIS.md", "TIMELINE.md", "PROGRESS.md", "FEEDBACK.json"}
SOURCE_SUFFIXES = {".svml", ".svs", ".svrun", ".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".css", ".html", ".svg"}
RESOURCE_SUFFIXES = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.ttf', '.otf', '.woff', '.woff2',
                     '.mp4', '.mov', '.m4v', '.webm', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg', '.wasm'}
INTERNAL_DIRS = {".git", "node_modules", ".venv", "__pycache__"}


def fail(status: int, code: str, message: str) -> NoReturn:
    raise DirectorWorkspaceError(status, code, message)


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def json_bytes(value: Any) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode()


def safe_relative(name: str) -> str:
    if not isinstance(name, str) or not name or len(name) > 2048:
        fail(422, "invalid_path", "需要项目内相对路径。")
    parts = name.split("/")
    if "\\" in name or ":" in name or any(ord(c) < 32 for c in name) or any(p in {"", ".", ".."} for p in parts):
        fail(422, "invalid_path", "项目路径不得包含绝对路径、上级目录或控制字符。")
    return name


def within(root: Path, name: str, *, create_parents: bool = False) -> Path:
    name = safe_relative(name)
    root = root.resolve()
    current = root
    for part in PurePosixPath(name).parts:
        current = current / part
        if current.is_symlink():
            fail(403, "symlink_denied", "不沿符号链接读写工程。")
    if not current.resolve().is_relative_to(root):
        fail(403, "outside_project", "文件必须留在当前工程。")
    if create_parents:
        current.parent.mkdir(parents=True, exist_ok=True)
    return current


def read_bytes(path: Path, limit: int = TEXT_LIMIT) -> bytes:
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    try:
        fd = os.open(path, flags)
    except FileNotFoundError as exc:
        raise DirectorWorkspaceError(404, "file_missing", f"文件不存在：{path.name}") from exc
    with os.fdopen(fd, "rb") as stream:
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_size > limit:
            fail(413, "file_limit", "文件不是普通文件或超过本操作大小限制。")
        data = stream.read(limit + 1)
        after = os.fstat(stream.fileno())
    if len(data) > limit or (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
        fail(409, "file_changed", "读取期间文件改变，请重试。")
    return data


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".adu-write-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data); stream.flush(); os.fsync(stream.fileno())
        if path.exists():
            os.chmod(temporary, stat.S_IMODE(path.stat(follow_symlinks=False).st_mode))
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


class DirectorWorkspace:
    def __init__(self, projects_root: Path, *, template_sync: Any = None):
        self.projects_root = projects_root.expanduser().resolve()
        self.template_sync = template_sync

    # Template statistics count from their official launch on (template_library/launch.py; the person, 11-09):
    # until then a project records none, is bound to no installation, and keeps what it already has untouched.
    def observe_accumulation(self, state: dict[str, Any]) -> None:
        from services.director_production.template_accumulation import observe_state
        from services.template_library.launch import launched
        if not launched():
            return
        if self.template_sync is not None:
            self.template_sync.prepare(self, state['project_id'], state)
        scope, credential = self.template_sync.capture_identity() if self.template_sync else (None, None)
        observe_state(state, scope=scope, credential=credential)

    def record_accumulation(self, state: dict[str, Any], stream: str, facts: dict[str, Any]) -> None:
        from services.director_production.template_accumulation import record
        from services.template_library.launch import launched
        if not launched():
            return
        if self.template_sync is not None:
            self.template_sync.prepare(self, state['project_id'], state)
        scope, credential = self.template_sync.capture_identity() if self.template_sync else (None, None)
        record(state, stream, facts, scope=scope, credential=credential)

    def accumulation_committed(self, project_id: str, state: dict[str, Any]) -> None:
        from services.template_library.launch import launched
        if self.template_sync is not None and launched():
            self.template_sync.committed(self, project_id, state)

    def project_dir(self, project_id: str) -> Path:
        if not _ID.fullmatch(project_id):
            fail(422, "invalid_project", "工程标识无效。")
        if _DEMO_PREVIEW_ID.fullmatch(project_id):
            return self._demo_preview_dir(project_id)
        return within(self.projects_root, project_id)

    def _demo_preview_dir(self, project_id: str) -> Path:
        # ADuDir: Electron supplies its actual userData through the existing
        # ADUDIR_APP_DATA_DIR bridge. Only main-created, marked demo copies
        # may live here; the renderer never supplies a directory or registry.
        from services.app_paths import app_data_root

        app_root = app_data_root().expanduser()
        if app_root.is_symlink():
            fail(403, "symlink_denied", "不沿符号链接读取样例工程。")
        container = within(app_root, f"demo-projects/{project_id}")
        marker_path = within(container, "PREVIEW.json")
        # Check from the trusted app root before resolving the container as a
        # new boundary, so links in demo-projects/<id> cannot become trusted.
        if not container.is_dir():
            fail(404, "demo_preview_missing", "样例副本不存在，请重新打开示例。")
        try:
            marker = json.loads(read_bytes(marker_path))
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise DirectorWorkspaceError(409, "invalid_demo_preview", "样例记录无效，请重新打开示例。") from exc
        if (not isinstance(marker, dict) or marker.get("schema") != "adudir.demo-preview/1"
                or marker.get("id") != project_id or marker.get("kind") != "studio"
                or marker.get("status") not in ("preview", "materialized")):
            fail(409, "invalid_demo_preview", "样例记录与当前工程不匹配。")
        if marker["status"] == "materialized":
            return within(self.projects_root, project_id)
        project = within(container, "project")
        record = within(project, "director/project.json")
        if not project.is_dir() or not record.is_file():
            fail(404, "demo_preview_missing", "样例工程尚未准备完成，请重新打开示例。")
        return project

    def root(self, project_id: str) -> Path:
        return within(self.project_dir(project_id), "director/work")

    def record_path(self, project_id: str) -> Path:
        return within(self.project_dir(project_id), "director/project.json")

    @contextmanager
    def locked(self, project_id: str) -> Iterator[None]:
        lock = _LOCKS[int(digest(project_id.encode())[:8], 16) % len(_LOCKS)]
        with lock:
            yield

    def state(self, project_id: str) -> dict[str, Any]:
        from services.director_production.edits import recover
        with self.locked(project_id):
            recover(self, project_id)
            value = json.loads(read_bytes(self.record_path(project_id)))
        if value.get("schema") != "adu-director-project/1" or value.get("project_id") != project_id:
            fail(409, "wrong_project", "制作记录与当前工程不匹配，未修改。")
        return value

    def save(self, project_id: str, state: dict[str, Any]) -> None:
        state["revision"] = int(state.get("revision", 0)) + 1
        state["updated_at"] = time.time()
        self.observe_accumulation(state)
        atomic_write(self.record_path(project_id), json_bytes(state))
        self.accumulation_committed(project_id, state)

    def ensure(self, project_id: str, objective: str = "") -> dict[str, Any]:
        """An existing record wins; mounting the view cannot overwrite the Brief."""
        with self.locked(project_id):
            if self.record_path(project_id).exists():
                state = self.state(project_id)
                # Legacy archive imports used a blanket execution gate. Opening
                # those projects follows the same direct-open policy as new imports.
                imported = ((state.get("agent") or {}).get("status") == "imported"
                    or (state.get("build_request") or {}).get("status") == "imported"
                    or str(state.get("last_message", "")).startswith("工程已恢复，素材与原生制作文件保留。"))
                if imported and state.get("execution_trusted") is False:
                    state["execution_trusted"] = True
                    self.save(project_id, state)
                return state
            root = self.root(project_id)
            root.mkdir(parents=True, exist_ok=True)
            for name in ("references", "assets", "sources", "runs", "packages", "deliveries", "evidence"):
                (root / name).mkdir(exist_ok=True)
            initial = {
                "package.json": json_bytes({"name": f"adu-production-{project_id.lower()}", "private": True, "type": "module"}),
                "BRIEF.md": ("# 制作目标\n\n" + objective.strip() + "\n\n## 当前范围\n\n以用户当前制作要求为准；素材导入、脚本分析、图片生成与视频导出分别记录进度。\n").encode(),
                "PROGRESS.md": "# 制作进度\n\n已建立阿杜工程。等待导演理解目标与素材；尚未创作或执行视频。\n".encode(),
            }
            for name, data in initial.items():
                path = within(root, name)
                if not path.exists():
                    atomic_write(path, data)
            state = {"schema": "adu-director-project/1", "project_id": project_id,
                "revision": 0, "created_at": time.time(), "updated_at": time.time(),
                "references": [], "active_run": None, "agent": None, "execution_trusted": True,
                "build_request": None, "selected_output": None, "last_message": "工程已建立，可以开始创作。"}
            self.save(project_id, state)
            return state

    def trust_execution(self, project_id: str, approved: bool) -> dict[str, Any]:
        with self.locked(project_id):
            state = self.state(project_id)
            if (state.get("agent") or {}).get("status") == "running" or (state.get("build_request") or {}).get("status") in {"submitting", "running", "uncertain", "result_pending"}:
                fail(409, "production_active", "先停止当前执行，再改变工程信任。")
            state["execution_trusted"] = approved
            self.save(project_id, state)
            return state

    def inventory(self, project_id: str) -> list[dict[str, Any]]:
        root = self.root(project_id)
        found = []
        for parent, directories, names in os.walk(root, followlinks=False):
            directories[:] = [d for d in directories if not d.startswith(".") and d not in INTERNAL_DIRS and not (Path(parent)/d).is_symlink()]
            for name in sorted(names):
                # Finder folder layout is not a native production dependency.
                # Revealing an exported file must not invalidate a completed Build.
                if name == ".DS_Store":
                    continue
                path = Path(parent)/name
                if name.startswith(".adu-") or path.is_symlink() or not path.is_file():
                    continue
                relative = path.relative_to(root).as_posix()
                if path.suffix not in SOURCE_SUFFIXES and not self.editable(relative):
                    continue
                found.append({"path": relative, "size": path.stat().st_size,
                    "editable": self.editable(relative)})
                if len(found) >= 1000:
                    return found
        return found

    @staticmethod
    def package_resource(relative: str) -> bool:
        parts = PurePosixPath(safe_relative(relative)).parts
        return (len(parts) >= 3 and parts[0] == 'packages'
                and not any(part.startswith('.') or part in INTERNAL_DIRS for part in parts)
                and PurePosixPath(relative).suffix.lower() in RESOURCE_SUFFIXES)

    @staticmethod
    def editable(relative: str) -> bool:
        parts = PurePosixPath(safe_relative(relative)).parts
        if any(part.startswith(".") or part in INTERNAL_DIRS for part in parts):
            return False
        if relative in DOC_NAMES:
            return True
        if parts[0] not in {"sources", "runs", "recipes", "packages"}:
            return False
        if parts[0] == 'packages' and re.fullmatch(r'(?:LICENSE|LICENCE|NOTICE|NOTICES|COPYING)(?:\.[a-z0-9-]+)?', parts[-1], flags=re.I):
            return True
        return PurePosixPath(relative).suffix in SOURCE_SUFFIXES

    def read_file(self, project_id: str, relative: str) -> dict[str, Any]:
        with self.locked(project_id):
            self.state(project_id)  # Recover interrupted source edits before exposing files.
            if relative not in {entry["path"] for entry in self.inventory(project_id)}:
                fail(403, "file_not_visible", "这不是可供导演读取的制作文件。")
            raw = read_bytes(within(self.root(project_id), relative))
            try:
                text = raw.decode("utf-8")
            except UnicodeError as exc:
                raise DirectorWorkspaceError(422, "not_text", "该文件不能作为文本读取。") from exc
            return {"path": relative, "text": text, "sha256": digest(raw)}


    def write_file(self, project_id: str, relative: str, text: str, expected_sha256: str | None) -> dict[str, Any]:
        if not self.editable(relative):
            fail(403, "file_not_editable", "仅可编辑制作文档、Source、Recipe、Run与项目组件。")
        review_only = relative == "FEEDBACK.json"
        data = text.encode("utf-8")
        if len(data) > TEXT_LIMIT:
            fail(413, "text_limit", "制作文件超过2MiB，未写入。")
        with self.locked(project_id):
            state = self.state(project_id)
            from services.director_production.catalog_sync import require_synced
            if not review_only:
                require_synced(state)
            if not review_only and (state.get("build_request") or {}).get("status") in {"submitting", "running", "uncertain", "result_pending"}:
                fail(409, "production_active", "执行尚未结束；先查看当前结果，再创建新的修改版本。")
            path = within(self.root(project_id), relative, create_parents=True)
            old = read_bytes(path) if path.exists() else None
            if (digest(old) if old is not None else None) != expected_sha256:
                fail(409, "source_conflict", "制作文件已更新，草稿未覆盖；请重新读取。")
            atomic_write(path, data)
            if relative.endswith(".svrun"):
                state["active_run"] = relative
            pending = state.get("build_request")
            if not review_only and pending and pending.get("status") in {"awaiting_confirmation", "configuration_required"}:
                pending["status"] = "stale"
            if old != data and Path(relative).suffix in {'.svml', '.svs', '.svrun', '.svkit', '.ts', '.tsx', '.js', '.mjs'}:
                from services.template_library.contracts import content_digest
                state['_accumulation_source_change'] = {
                    'identity_digest': content_digest({'path': relative, 'sha256': digest(data)}),
                    'status': 'changed', 'source_digest': digest(data)}
            self.save(project_id, state)
            return {"path": relative, "sha256": digest(data), "revision": state["revision"]}

    def add_reference(self, project_id: str, *, asset_id: str, path: str, role: str = "reference") -> dict[str, Any]:
        """Only files already imported through Adu's file permission boundary."""
        if role not in {"reference", "identity", "footage", "audio", "image"}:
            fail(422, "invalid_role", "素材用途无效。")
        if not _ID.fullmatch(asset_id):
            fail(422, "invalid_asset", "素材标识无效。")
        project = self.project_dir(project_id).resolve()
        src = Path(path)
        if not src.is_absolute() or not src.resolve().is_relative_to(project):
            fail(403, "reference_not_imported", "请先使用阿杜的素材导入，不接受工程外任意路径。")
        # Resolve only the project-root alias (e.g. /tmp -> /private/tmp on
        # macOS). Keep the suffix lexical so within() still rejects links
        # inside the project, including links to other in-project files.
        source_root = next((parent for parent in src.parents if parent.resolve() == project), None)
        if source_root is None:
            fail(403, "reference_not_imported", "请先使用阿杜的素材导入，不接受工程外任意路径。")
        source = within(project, src.relative_to(source_root).as_posix())
        if not source.is_file() or source.stat().st_size > 2 * 1024**3:
            fail(413, "reference_limit", "素材不存在或超过2GiB。")
        extension = source.suffix.lower()
        if extension not in {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".png", ".jpg", ".jpeg", ".webp"}:
            fail(422, "unsupported_media", "暂不支持该素材格式。")
        relative = f"references/{asset_id}{extension}"
        destination = within(self.root(project_id), relative, create_parents=True)
        with self.locked(project_id):
            existing = next((dict(x) for x in self.state(project_id)["references"] if x["id"] == asset_id), None)
        if existing:
            if existing["role"] != role:
                fail(409, "reference_intent_conflict", "该素材标识已用于不同用途；未改变已保存素材。")
            # Retry verification can read large local files. Do not hold the
            # shared project lock while hashing them.
            with source.open("rb") as stream:
                source_digest = hashlib.file_digest(stream, "sha256").hexdigest()
            with self.locked(project_id):
                current = next((x for x in self.state(project_id)["references"] if x["id"] == asset_id), None)
                if current != existing or source_digest != existing["sha256"]:
                    fail(409, "reference_intent_conflict", "该素材标识的内容或登记已改变；未覆盖已保存素材。")
                return current
        with self.locked(project_id):
            state = self.state(project_id)
            existing = next((x for x in state["references"] if x["id"] == asset_id), None)
            if existing:
                fail(409, "reference_registration_changed", "素材登记已由其它操作完成，请读取已有回执再继续。")
            # Copy is local and not an upload. Never modify the original.
            if destination.exists():
                fail(409, "reference_collision", "该素材位置已有内容，未覆盖。")
            temporary = destination.with_name(".import-"+uuid.uuid4().hex)
            hasher = hashlib.sha256()
            try:
                with source.open("rb") as source_stream, temporary.open("xb") as target:
                    for chunk in iter(lambda: source_stream.read(1024*1024), b""):
                        target.write(chunk); hasher.update(chunk)
                os.replace(temporary, destination)
            finally:
                temporary.unlink(missing_ok=True)
            item = {"id": asset_id, "path": relative, "name": source.name,
                "role": role, "sha256": hasher.hexdigest(), "size": destination.stat().st_size}
            state["references"].append(item)
            self.save(project_id, state)
            return item

    def fingerprint(self, project_id: str, *, include_conversation: bool = False,
                    text_replacements: dict[str, str] | None = None) -> str:
        """Conservative local dependency snapshot; native plan remains the graph authority."""
        root = self.root(project_id)
        replacements = dict(text_replacements or {})
        values = []
        count = 0
        for parent, dirs, names in os.walk(root, followlinks=False):
            dirs[:] = sorted(d for d in dirs if d not in INTERNAL_DIRS and d not in {"deliveries", "evidence"} and not d.startswith("."))
            for name in sorted(names):
                # Finder folder layout is not a native production dependency.
                # Revealing an exported file must not invalidate a completed Build.
                if name == ".DS_Store":
                    continue
                path = Path(parent)/name
                rel = path.relative_to(root).as_posix()
                if rel == "FEEDBACK.json" or (rel == "CONVERSATION.json" and not include_conversation):
                    continue  # Review notes and host history are not native production inputs.
                if path.is_symlink():
                    fail(403, "symlink_dependency", "制作输入包含链接，无法固定本次执行范围。")
                if not path.is_file() or name.startswith(".adu-"):
                    continue
                info = path.stat()
                # Large media are fingerprinted by metadata plus digest registered on import.
                if rel in replacements:
                    # Journal callers may predict replacements of existing text
                    # files without briefly exposing uncommitted author content.
                    text = replacements.pop(rel)
                    if not self.editable(rel) or not isinstance(text, str) or len(text.encode()) > TEXT_LIMIT:
                        fail(422, "snapshot_replacement", "制作快照替换需要可编辑文本文件。")
                    signature = digest(text.encode())
                else:
                    signature = digest(read_bytes(path)) if info.st_size <= TEXT_LIMIT else f"{info.st_size}:{info.st_mtime_ns}"
                values.append([rel, signature]); count += 1
                if count > 10000:
                    fail(413, "project_limit", "工程文件过多，尚未完成执行快照。")
        if replacements:
            fail(422, "snapshot_replacement", "制作快照不能替换未登记的输入文件。")
        return digest(json_bytes(values))

    def resolve_media(self, project_id: str, relative: str) -> Path:
        path = within(self.root(project_id), relative)
        if relative.split("/")[0] not in {"references", "assets", "deliveries", "evidence"} or not path.is_file():
            fail(403, "invalid_media", "只处理当前工程的媒体。")
        return path
