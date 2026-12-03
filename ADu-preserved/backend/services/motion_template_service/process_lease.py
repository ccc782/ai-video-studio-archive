"""Native-process fences for private Motion work directories.

Disk records never authorize signalling a PID. An inherited kernel lock keeps
recovery from reclaiming bytes until the live supervisor has stopped writing.
"""
from __future__ import annotations

from contextlib import contextmanager
import errno
import os
from pathlib import Path
import re
import stat
import time
from typing import Iterator, Literal
import uuid

LeaseState = Literal["reserved", "started", "stopped"]
_NAME = re.compile(r"\.motion-process-([0-9a-f]{32})\.lease")


def mark_lease(fd: int, path: Path, state: LeaseState) -> None:
    match = _NAME.fullmatch(path.name)
    owned = os.fstat(fd)
    current = path.lstat()
    if (match is None or not stat.S_ISREG(owned.st_mode) or not stat.S_ISREG(current.st_mode)
            or (owned.st_dev, owned.st_ino) != (current.st_dev, current.st_ino)):
        raise OSError(errno.EINVAL, "Motion process lease identity changed")
    data = f"motion-process-v1:{match[1]}:{state}\n".encode("ascii")
    os.lseek(fd, 0, os.SEEK_SET)
    if os.write(fd, data) != len(data):
        raise OSError(errno.EIO, "Could not persist Motion process lease")
    os.ftruncate(fd, len(data))
    os.fsync(fd)


def create_lease(work: Path) -> tuple[int, Path]:
    import fcntl

    path = work / f".motion-process-{uuid.uuid4().hex}.lease"
    fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        mark_lease(fd, path, "reserved")
        return fd, path
    except BaseException:
        os.close(fd)
        path.unlink(missing_ok=True)
        raise


def _state(fd: int, path: Path) -> LeaseState:
    match = _NAME.fullmatch(path.name)
    if match is None or not stat.S_ISREG(os.fstat(fd).st_mode):
        raise OSError(errno.EINVAL, "Unrecognized Motion process lease")
    os.lseek(fd, 0, os.SEEK_SET)
    raw = os.read(fd, 512)
    for state in ("reserved", "started", "stopped"):
        if raw == f"motion-process-v1:{match[1]}:{state}\n".encode("ascii"):
            return state
    raise OSError(errno.EINVAL, "Motion process lease is damaged; work retained for inspection")


def remove_stopped_lease(fd: int, path: Path) -> None:
    """Remove our own inode only when it cannot own a writing child."""
    try:
        owned, current = os.fstat(fd), path.lstat()
        if (owned.st_dev, owned.st_ino) != (current.st_dev, current.st_ino) or not stat.S_ISREG(current.st_mode):
            raise OSError(errno.EINVAL, "Motion process lease was replaced; evidence retained")
        if _state(fd, path) not in ("reserved", "stopped"):
            raise OSError(errno.EBUSY, "Cannot prove that the previous Motion process tree stopped; work retained")
        path.unlink()
    except FileNotFoundError:
        pass  # The supervisor already removed this same completed fence.


@contextmanager
def quiescent_work(work: Path, *, timeout: float = 10) -> Iterator[None]:
    """Wait outside shared state locks, then fence known leases during cleanup.

    A stopped App's supervisor observes EOF independently. Recovery only waits
    for its kernel lock; it never trusts a file containing a numeric process ID.
    A separately killed supervisor leaves an ambiguous started record, which
    must be kept for inspection rather than guessed safe to delete.
    """
    root = work.resolve()
    if os.name == "nt":
        # Windows-adapt 11-15: commands there make no lease (process.run_command runs them in a kill-on-close Job
        # Object of this process, stopped before it returns). A lease seen here came from elsewhere: keep a started
        # one's work, as POSIX recovery does.
        for path in sorted(root.rglob(".motion-process-*.lease")):
            if _NAME.fullmatch(path.name) is None or path.is_symlink():
                raise OSError(errno.EINVAL, "Linked or unknown Motion process lease; work retained")
            if path.read_bytes().endswith(b":started\n"):
                raise OSError(errno.EBUSY, "Cannot prove that the previous Motion process tree stopped; work retained")
        yield
        return
    import fcntl

    deadline = time.monotonic() + timeout
    held: list[int] = []
    try:
        for path in sorted(root.rglob(".motion-process-*.lease")):
            if path.is_symlink() or path.resolve() != path or _NAME.fullmatch(path.name) is None:
                raise OSError(errno.EINVAL, "Linked or unknown Motion process lease; work retained")
            try:
                fd = os.open(path, os.O_RDWR | os.O_NOFOLLOW)
            except FileNotFoundError:
                continue
            held.append(fd)
            opened = os.fstat(fd)
            try:
                current = path.lstat()
            except FileNotFoundError:
                current = None
            if current is not None and (not stat.S_ISREG(current.st_mode)
                    or (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino)):
                raise OSError(errno.EINVAL, "Motion process lease changed while opening; work retained")
            while True:
                try:
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError as exc:
                    if time.monotonic() >= deadline:
                        raise OSError(errno.EBUSY, "Motion child cleanup is still running; work retained") from exc
                    time.sleep(.025)
            if _state(fd, path) == "started":
                raise OSError(errno.EBUSY, "Cannot prove that the previous Motion process tree stopped; work retained")
            try:
                current = path.lstat()
            except FileNotFoundError:
                continue  # A completed supervisor may unlink its stopped inode.
            if (not stat.S_ISREG(current.st_mode)
                    or (opened.st_dev, opened.st_ino) != (current.st_dev, current.st_ino)):
                raise OSError(errno.EINVAL, "Motion process lease changed during recovery; work retained")
        yield
    finally:
        # Never LOCK_UN an inherited open-file description: the supervisor
        # must retain its fence even when the App closes its duplicate FD.
        for fd in held:
            os.close(fd)
