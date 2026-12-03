"""Kernel-owned subtitle execution claims and short ledger transactions.

The files are stable synchronization objects, never completion records. They
are not unlinked on release: replacing a locked inode could admit two owners.
"""
from __future__ import annotations

import errno
import os
import stat
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator, Literal


class SubtitleProcessBusy(ValueError):
    pass


def _directory(root: Path, project_id: str) -> Path:
    if (not project_id or len(project_id) > 200 or project_id in (".", "..")
            or any(char in project_id for char in '/\\\x00:*?"<>|')
            or any(ord(char) < 32 for char in project_id)):
        raise ValueError("project_id must be a valid project directory name")
    root.mkdir(parents=True, exist_ok=True)
    canonical = root.resolve(strict=True)
    current = canonical
    for part in (project_id, "production_runs"):
        current = current / part
        current.mkdir(mode=0o700, exist_ok=True)
        info = current.lstat()
        if not stat.S_ISDIR(info.st_mode) or current.is_symlink() or current.resolve(strict=True) != current:
            raise ValueError("字幕制作记录目录已改变，请重新打开工程。")
    return current


def _try_lock(fd: int) -> bool:
    try:
        if os.name == "nt":
            import msvcrt
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError as exc:
        if exc.errno in (errno.EACCES, errno.EAGAIN, errno.EDEADLK):
            return False
        raise


def _unlock(fd: int) -> None:
    if os.name == "nt":
        import msvcrt
        os.lseek(fd, 0, os.SEEK_SET)
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
    else:
        import fcntl
        fcntl.flock(fd, fcntl.LOCK_UN)


@contextmanager
def subtitle_process_lock(
    root: Path, project_id: str, purpose: Literal["execution", "state"], *, timeout: float = 0,
) -> Iterator[int]:
    directory = _directory(root, project_id)
    path = directory / f".adudir-subtitle-{purpose}.lock"
    fd = os.open(path, os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0), 0o600)
    held = False
    try:
        opened = os.fstat(fd)
        current = path.lstat()
        if (not stat.S_ISREG(opened.st_mode) or opened.st_nlink != 1 or opened.st_size > 128
                or path.is_symlink() or (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino)):
            raise ValueError("字幕任务同步文件无法核对，请检查工程后重试。")
        deadline = time.monotonic() + timeout
        while not (held := _try_lock(fd)):
            if time.monotonic() >= deadline:
                raise SubtitleProcessBusy("字幕任务正在另一个后台进程中执行，请等待该任务完成或先取消。")
            time.sleep(.01)
        # Windows also locks a range beyond EOF; initialize only while owned.
        current = path.lstat()
        if (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino) or path.is_symlink():
            raise ValueError("字幕任务同步文件在打开期间改变。")
        yield fd
        current = path.lstat()
        if (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino) or path.is_symlink():
            raise ValueError("字幕任务同步文件在执行期间改变。")
    finally:
        try:
            if held:
                _unlock(fd)
        finally:
            os.close(fd)
