"""Private ASR snapshots: remove only directories with matching ownership proof."""
from __future__ import annotations

import json
import os
import stat
import tempfile
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any, cast

_PROFILE = "adudir.subtitle-input-owner/1"
_PREFIX = "adudir-subtitle-input-"
_MARKER = "owner.json"


def _directory_identity(path: Path) -> list[int | None]:
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or path.resolve() != path.absolute():
        raise ValueError("subtitle workspace directory changed")
    return [info.st_dev, info.st_ino, getattr(info, "st_birthtime_ns", None)]


def _read_owner(path: Path) -> dict[str, object] | None:
    try:
        identity = _directory_identity(path)
        marker = path / _MARKER
        info = marker.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_size > 2048:
            return None
        fd = os.open(marker, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
        with os.fdopen(fd, "r") as source:
            raw: object = json.loads(source.read(2049))
        if not isinstance(raw, dict):
            return None
        owner = cast(dict[str, object], raw)
        name = owner.get("input")
        pid = owner.get("pid")
        if (owner.get("profile") != _PROFILE or owner.get("directory") != identity
                or not isinstance(name, str) or not name.startswith("input.")
                or Path(name).name != name or "/" in name or "\\" in name
                or type(pid) is not int or not 0 < pid <= 2**31 - 1
                or not isinstance(owner.get("token"), str)):
            return None
        return owner
    except (OSError, ValueError):
        return None


def _remove(path: Path, owner: dict[str, object]) -> bool:
    if _read_owner(path) != owner:
        return False
    allowed = {_MARKER, str(owner["input"])}
    children = list(path.iterdir())
    if any(child.name not in allowed or not stat.S_ISREG(child.lstat().st_mode) for child in children):
        return False
    if _read_owner(path) != owner:
        return False
    # No recursive removal: unexpected new children prevent rmdir, and a
    # symlink can never redirect deletion into a different directory tree.
    (path / str(owner["input"])).unlink(missing_ok=True)
    (path / _MARKER).unlink()
    path.rmdir()
    return True


def _process_alive(pid: int) -> bool:
    """Probe without signalling; permission/unknown liveness is never proof of death."""
    if os.name == "nt":
        # Windows-adapt 11-16: os.kill(pid, 0) there is GenerateConsoleCtrlEvent(CTRL_C_EVENT), which
        # interrupts every process on this console (the backend included) whatever the pid, and never
        # raises for a dead one. Ask the kernel for the exit code instead.
        import ctypes
        from ctypes import wintypes

        kernel32: Any = getattr(ctypes, "WinDLL")("kernel32", use_last_error=True)
        kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        kernel32.OpenProcess.restype = wintypes.HANDLE
        kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
        kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
        handle = kernel32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not handle:
            # ERROR_INVALID_PARAMETER: no such process; ERROR_ACCESS_DENIED and the rest count as alive.
            return ctypes.get_last_error() != 87  # type: ignore[attr-defined]
        try:
            code = wintypes.DWORD()
            return not kernel32.GetExitCodeProcess(handle, ctypes.byref(code)) or code.value == 259  # STILL_ACTIVE
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except OSError:
        pass
    return True


def recover_subtitle_workspaces() -> int:
    removed = 0
    for path in Path(tempfile.gettempdir()).resolve().glob(f"{_PREFIX}*"):
        owner = _read_owner(path)
        if owner is None or _process_alive(cast(int, owner["pid"])):
            continue
        try:
            removed += int(_remove(path, owner))
        except OSError:
            pass  # A changed or still-open directory remains untouched.
    return removed


@contextmanager
def subtitle_workspace(suffix: str) -> Iterator[Path]:
    # mkdtemp chooses a private 0700 directory; resolve the OS temp root so
    # macOS /var -> /private/var does not look like a changed task directory.
    parent = Path(tempfile.gettempdir()).resolve()
    path = Path(tempfile.mkdtemp(prefix=_PREFIX, dir=parent))
    name = f"input{suffix}" if suffix.startswith(".") else "input.bin"
    if Path(name).name != name or "/" in name or "\\" in name:
        path.rmdir()
        raise ValueError("invalid subtitle input extension")
    owner: dict[str, object] = {
        "profile": _PROFILE, "directory": _directory_identity(path),
        "pid": os.getpid(), "token": uuid.uuid4().hex, "input": name,
    }
    try:
        with (path / _MARKER).open("x") as destination:
            json.dump(owner, destination)
            destination.flush()
            os.fsync(destination.fileno())
    except BaseException:
        # Only remove the exact children created above, without recursing.
        if _directory_identity(path) == owner["directory"]:
            (path / _MARKER).unlink(missing_ok=True)
            path.rmdir()
        raise
    try:
        yield path / name
    finally:
        if not _remove(path, owner):
            raise RuntimeError("字幕临时目录归属已改变，已保留现场，未删除未知文件。")
