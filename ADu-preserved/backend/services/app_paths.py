"""Centralized app data root resolution for ADu Director backend.

Two distinct roots — keep them straight:

  1. **app_data_root** — internal program state. Logs, cache, model weights,
     cookies, runtime config. Owned by the app, safe to wipe on uninstall.
     Resolved from (in priority order):
       • ``$ADUDIR_APP_DATA_DIR``
       • platform default (macOS: ``~/Library/Application Support/ADuDir``,
         Linux: ``$XDG_DATA_HOME/ADuDir`` or ``~/.local/share/ADuDir``,
         Windows: ``%LOCALAPPDATA%/ADuDir``)

  2. **projects_root** — user data. Per-project trees (voiceover/, assets/,
     storyboard/, rendered mp4s, source video, shot media). Lives in a path
     the **user can pick** because these files can be tens of GB and people
     want them on a media drive, NOT inside Application Support.
     Resolved from (in priority order):
       • ``$ADUDIR_PROJECT_DATA_DIR`` (set by Electron from the user's
         "工程素材保存目录" preference, defaulting to ``~/Movies/ADu Director Assets``)
       • fallback to ``app_data_root() / "projects"`` so headless / test /
         admin-panel callers without Electron still resolve a stable path
     A test instance (``app_data_root`` is not the person's own) never gets the
     person's projects folder: ``PersonProjectsProtectedError`` (11-09).

Historically projects were stored under ``app_data_root/projects`` — that
was conflating program state with user data and is the bug being corrected.
``~/.popcut`` is dead, do not reintroduce.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def _default_app_data_root() -> Path:
    """The person's own ADuDir data folder: where their app keeps its state when no test profile is chosen."""
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "ADuDir"
    if sys.platform == "win32":
        local = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
        return Path(local) / "ADuDir"
    xdg = os.environ.get("XDG_DATA_HOME")
    if xdg:
        return Path(xdg) / "ADuDir"
    return Path.home() / ".local" / "share" / "ADuDir"


def app_data_root() -> Path:
    """Return the directory where all app-writable state lives.

    Everything under this root is owned by the app and safe to delete when
    the user wants a clean slate. Subdirectories (populated lazily by each
    module): ``projects/`` ``logs/`` ``cache/`` ``cookies/`` ``downloads/``
    ``videos/`` ``images/``.
    """
    env = os.environ.get("ADUDIR_APP_DATA_DIR")
    if env:
        return Path(env)
    return _default_app_data_root()


class PersonProjectsProtectedError(PermissionError):
    """A test instance was given the person's own projects folder: it reads and writes none of it."""


def _same_place(path: Path) -> str:
    resolved = os.path.realpath(os.path.expanduser(str(path)))
    return resolved.casefold() if sys.platform in ("darwin", "win32") else resolved


def person_project_dirs() -> list[Path]:
    """The person's own projects folders: the default one, and the one their own app's settings name."""
    videos = Path.home() / ("Movies" if sys.platform == "darwin" else "Videos")
    dirs = [videos / "ADu Director Assets"]
    try:
        chosen = json.loads((_default_app_data_root() / "app_state.json").read_text(encoding="utf-8")).get("projectAssetsPath")
    except (OSError, ValueError, AttributeError):
        chosen = None
    if isinstance(chosen, str) and chosen.strip():
        dirs.append(Path(chosen))
    return dirs


def is_test_profile() -> bool:
    """Whether this backend keeps its state outside the person's own ADuDir folder (a test's profile)."""
    return _same_place(app_data_root()) != _same_place(_default_app_data_root())


def _check_projects_root(root: Path) -> Path:
    """11-09: a test install's backend was given ~/Movies/ADu Director Assets and its template sync rebound every
    director project there to itself. A test instance never uses the person's projects folder, or anything in it."""
    if not is_test_profile():
        return root
    place = _same_place(root)
    for person in person_project_dirs():
        theirs = _same_place(person)
        if place == theirs or place.startswith(theirs.rstrip(os.sep) + os.sep):
            raise PersonProjectsProtectedError(
                f"This test instance (data in {app_data_root()}) was given the person's own projects folder "
                f"{root}: it reads and writes nothing there. Give it a folder of its own: projectAssetsPath in "
                f"{app_data_root() / 'app_state.json'}."
            )
    return root


def projects_root() -> Path:
    """Per-project user data directory.

    Honors ``$ADUDIR_PROJECT_DATA_DIR`` first — Electron sets this to the
    user-configurable "工程素材保存目录" so projects end up on the user's
    chosen drive (default ``~/Movies/ADu Director Assets``) rather than
    polluting ``~/Library/Application Support/ADuDir`` with multi-GB
    media. Falls back to ``app_data_root() / "projects"`` for headless
    callers (CLI scripts, tests, the admin-panel deploy) so behavior
    stays predictable when no Electron sets the env.
    """
    env = os.environ.get("ADUDIR_PROJECT_DATA_DIR")
    return _check_projects_root(Path(env) if env else app_data_root() / "projects")


import re as _re

# Allowed shape for project IDs: ``project-<digits>-<base36-alnum>`` (the
# ProjectContext constructor's format) OR plain alphanumeric+dash with
# 4-128 chars. Reject any path-separator or dot-dot sequence so a
# crafted ``project_id="../../.."`` can't escape projects_root().
_VALID_PROJECT_ID_RE = _re.compile(r"^[A-Za-z0-9_-]{4,128}$")


def _validate_project_id(project_id: str) -> None:
    """Raise ValueError if ``project_id`` could be a path-traversal vector.

    SECURITY (H-5): ``Path / ".."`` does NOT normalize, so a downstream
    ``shutil.rmtree(project_dir(pid))`` with pid="../../foo" deletes
    paths outside projects_root. Validate at the gate.
    """
    if not project_id:
        raise ValueError("project_id must be a non-empty string")
    if not _VALID_PROJECT_ID_RE.match(project_id):
        raise ValueError(
            f"invalid project_id (must be 4-128 alphanumeric/_/-, got {project_id!r})"
        )


def project_dir(project_id: str) -> Path:
    """Per-project root. Callers mkdir subdirs as needed.

    Validates ``project_id`` against ``_VALID_PROJECT_ID_RE`` to block
    path-traversal (../../etc/passwd / nested-slash / hidden-dot). Any
    invalid input raises ValueError BEFORE filesystem access.
    """
    _validate_project_id(project_id)
    return projects_root() / project_id


# ── v2.1 §B-1 — 用户输入路径白名单校验 ──────────────────────────────────
# /api/timeline-ai/detect-bpm 和 /analyze-similarity 等路由接受 audio_path
# / video_path 字符串。这些必须限制在 ADuDir 用户素材根（projects_root /
# app_data_root）下，否则攻击者可读 /etc/passwd 之类（librosa 试图打开
# 任何路径，文件存在即至少泄露信息；hang risk 在 /dev 系列特殊文件）。

def _allowed_user_media_roots() -> list[Path]:
    """用户上传的素材文件允许出现的根目录列表。"""
    return [
        projects_root().resolve(),
        (app_data_root() / "media-cache").resolve(),  # Pexels/Pixabay 缓存
        (app_data_root() / "bgm-library").resolve(),
        (app_data_root() / "sfx-library").resolve(),
        # 用户素材 / 临时上传
        (app_data_root() / "uploads").resolve(),
        (app_data_root() / "temp").resolve(),
        *opened_project_folders(),
    ]


# ── 用文件打开的 Motion 工程文件夹（总指挥 11-16） ──────────────────────────
# 用户直接打开一个不在阿杜导演工作区里的工程文件夹是正常用法：它的素材就在那个文件夹里，AI 字幕、口播粗剪等
# 都要能读。只有桌面主进程（持有 ADUDIR_ADMIN_TOKEN，页面拿不到）能告诉后端「现在打开着哪些工程文件夹」，
# 页面自己报的路径不算；关掉工程，它的文件夹也随之不再放行。只收里面有 composition.html 的文件夹。

_opened_project_folders_now: tuple[Path, ...] = ()
OPENED_PROJECT_FOLDERS_MAX = 64
_FILM_FILE = "composition.html"


def set_opened_project_folders(folders: list[str]) -> list[Path]:
    """Replace the open project folders with these (each absolute, a folder holding a film); returns those kept."""
    global _opened_project_folders_now
    kept: list[Path] = []
    for raw in folders[:OPENED_PROJECT_FOLDERS_MAX]:
        p = Path(raw)
        if not p.is_absolute():
            continue
        try:
            resolved = p.resolve(strict=True)
        except (OSError, RuntimeError):
            continue
        if resolved.parent == resolved or not resolved.is_dir() or not (resolved / _FILM_FILE).is_file():
            continue
        if resolved not in kept:
            kept.append(resolved)
    _opened_project_folders_now = tuple(kept)
    return kept


def opened_project_folders() -> list[Path]:
    """The project folders open in the desktop app now, as its main process last said."""
    return list(_opened_project_folders_now)


def validate_user_media_path(raw_path: str) -> Path:
    """校验用户输入的素材文件路径，返回 resolved Path。

    拒绝以下：
      - 空字符串 / None / 类路径分隔符攻击
      - 软链接逃逸（resolve 后不在 allowed root 下）
      - 不存在的文件（防 oracle 攻击 — file existence 信息泄露）
      - 特殊文件（socket / fifo / 设备）

    抛 ValueError 描述拒绝原因；callers（route 层）翻译成 400/404。
    """
    if not raw_path or not isinstance(raw_path, str):  # pyright: ignore[reportUnnecessaryIsInstance]
        raise ValueError("path must be a non-empty string")

    p = Path(raw_path)
    # 先 resolve 防符号链接绕过
    try:
        resolved = p.resolve(strict=True)
    except FileNotFoundError as exc:
        raise ValueError("file does not exist") from exc
    except OSError as exc:
        raise ValueError(f"cannot resolve path: {exc}") from exc

    # 必须在 allowed roots 之一下
    allowed = _allowed_user_media_roots()
    in_allowed = any(
        _is_under(resolved, root) for root in allowed
    )
    if not in_allowed:
        raise ValueError(
            f"path not in allowed roots (must be under "
            f"projects_root or app_data_root/media-cache|bgm-library|sfx-library|uploads|temp)"
        )

    # 必须是普通文件（拒绝目录、设备、socket、fifo）
    if not resolved.is_file():
        raise ValueError("path is not a regular file (directory/device/socket rejected)")

    return resolved


def _is_under(child: Path, parent: Path) -> bool:
    """child 是否在 parent 子树下（resolved 路径）。"""
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


__all__ = [
    "app_data_root",
    "projects_root",
    "project_dir",
    "_validate_project_id",
    "opened_project_folders",
    "set_opened_project_folders",
]
