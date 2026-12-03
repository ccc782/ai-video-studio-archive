"""Windows-adapt 11-15: the backend's own child processes open no console window.

Electron starts the backend hidden and without a console (windowsHide), so on Windows every console program the
backend starts (ffmpeg, ffprobe, git, a Python helper) would otherwise get a new console window of its own, flashing
over the app. `hide_child_consoles()` makes CREATE_NO_WINDOW the default for subprocess.Popen, and so for
subprocess.run / check_output / call. A caller that asks for a new console or a detached process keeps its flags.
Nothing changes on macOS or Linux.
"""
from __future__ import annotations

import os
import subprocess

CREATE_NO_WINDOW = 0x08000000
DETACHED_PROCESS = 0x00000008
CREATE_NEW_CONSOLE = 0x00000010


def with_no_window(creationflags: int) -> int:
    """`creationflags` with CREATE_NO_WINDOW added, unless the caller chose a console arrangement itself."""
    if creationflags & (DETACHED_PROCESS | CREATE_NEW_CONSOLE):
        return creationflags
    return creationflags | CREATE_NO_WINDOW


def hide_child_consoles() -> bool:
    """Install the default once (Windows only). Returns whether it is in place."""
    if os.name != "nt":
        return False
    if getattr(subprocess.Popen, "_adudir_no_window", False):
        return True
    original = subprocess.Popen

    class _NoWindowPopen(original):  # type: ignore[misc, valid-type]
        _adudir_no_window = True

        def __init__(self, *args, creationflags: int = 0, **kwargs) -> None:  # type: ignore[no-untyped-def]
            super().__init__(*args, creationflags=with_no_window(creationflags), **kwargs)

    subprocess.Popen = _NoWindowPopen  # type: ignore[misc]
    return True
