"""Native ownership proof for trusted commands that detach between snapshots.

The per-execution nonce is inherited by the frozen toolchain's child processes.
Only an exact environment entry is compared; native environment bytes are never
returned, logged, persisted, or used as a command. This is process ownership,
not a sandbox for arbitrary code that deliberately removes its own marker.
"""
from __future__ import annotations

import ctypes
import os
from pathlib import Path
import sys

MARKER = "ADUDIR_MOTION_PROCESS_OWNER"
_LIMIT = 2 * 1024 * 1024


def supported() -> bool:
    return sys.platform == "darwin" or sys.platform.startswith("linux")


def owns_process(pid: int, token: str) -> bool:
    expected = f"{MARKER}={token}".encode("ascii")
    if sys.platform.startswith("linux"):
        try:
            with (Path("/proc") / str(pid) / "environ").open("rb") as stream:
                return expected in stream.read(_LIMIT).split(b"\0")
        except (FileNotFoundError, ProcessLookupError, PermissionError):
            return False
    if sys.platform != "darwin":
        return False
    # XNU sys/sysctl.h: CTL_KERN=1, KERN_PROCARGS2=49. The kernel returns
    # argc, executable path, NUL padding, argc argv strings, then environment.
    libc = ctypes.CDLL(None, use_errno=True)
    query = libc.sysctl
    query.argtypes = [ctypes.POINTER(ctypes.c_int), ctypes.c_uint, ctypes.c_void_p,
                      ctypes.POINTER(ctypes.c_size_t), ctypes.c_void_p, ctypes.c_size_t]
    query.restype = ctypes.c_int
    mib = (ctypes.c_int * 3)(1, 49, pid)
    buffer = ctypes.create_string_buffer(min(_LIMIT, max(262144, os.sysconf("SC_ARG_MAX"))))
    size = ctypes.c_size_t(len(buffer))
    if query(mib, 3, buffer, ctypes.byref(size), None, 0) != 0:
        return False  # Exited or another user's protected process is not ours.
    raw = buffer.raw[:size.value]
    if len(raw) < 5:
        return False
    argc = int.from_bytes(raw[:4], sys.byteorder, signed=True)
    if not 0 < argc <= len(raw):
        return False
    end = raw.find(b"\0", 4)
    if end < 0:
        return False
    offset = end + 1
    while offset < len(raw) and raw[offset] == 0:
        offset += 1
    for _ in range(argc):
        end = raw.find(b"\0", offset)
        if end < 0:
            return False
        offset = end + 1
    return expected in raw[offset:].split(b"\0")
