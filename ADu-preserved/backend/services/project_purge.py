"""Move a purged project aside so the desktop app can put it in the system trash.

「彻底删除」不再由后端直接 ``rmtree``：后端先把工程目录原子地改名到同一磁盘上的
``<projects_root>/.adudir-purge/<project_id>``（暂存），再由 Electron 主进程用
``shell.trashItem`` 移到 macOS 废纸篓 / Windows 回收站。移不进系统废纸篓时
（外置盘或网络盘没有废纸篓、权限等），前端让用户选择：永久删除（discard）或
取消（restore，改名回原位）。这里绝不静默退回永久删除。

暂存目录名以 ``.`` 开头，``_VALID_PROJECT_ID_RE`` 不允许这种工程 ID，因此不会与
真实工程目录冲突。Electron 侧 ``electron/project-trash.ts`` 使用同一个目录名。
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path

PURGE_STAGING_DIRNAME = ".adudir-purge"


class ProjectPurgeConflict(Exception):
    """The staged copy and the live project directory disagree; nothing was moved."""


def staging_path(projects_root: Path, project_id: str) -> Path:
    return projects_root / PURGE_STAGING_DIRNAME / project_id


def _present(path: Path) -> bool:
    return path.is_symlink() or path.exists()


def stage_directory(source: Path, staged: Path) -> bool:
    """Atomically move ``source`` to ``staged``.

    Returns ``False`` when there is nothing on disk to stage. A staged copy left
    by an earlier attempt (the app quit before the trash step) is reused when the
    live directory is gone, so the purge can be retried.
    """
    if _present(staged):
        if _present(source):
            raise ProjectPurgeConflict("该工程上次的删除尚未完成，且工程目录又被重新创建；请重启应用后再试")
        return True
    if not _present(source):
        return False
    staged.parent.mkdir(parents=True, exist_ok=True)
    # Same parent volume → rename is atomic and never copies data.
    os.rename(source, staged)
    return True


def discard_staged(staged: Path) -> bool:
    """Permanently delete a staged project (only after the user chose 永久删除)."""
    if staged.is_symlink():
        staged.unlink()
        return True
    if not staged.exists():
        return False
    # Motion 制作尝试里冻结的引擎副本路径可能超过 Windows 的 MAX_PATH，删除要走扩展路径。
    from services.motion_template_service.longpath import io_path
    shutil.rmtree(io_path(staged))
    return True


def restore_staged(staged: Path, target: Path) -> bool:
    """Put a staged project back where it was (the user cancelled)."""
    if not _present(staged):
        return False
    if _present(target):
        raise ProjectPurgeConflict("原工程位置已有同名目录，无法放回；暂存的工程文件仍保留在工程素材目录的 .adudir-purge 中")
    os.rename(staged, target)
    return True
