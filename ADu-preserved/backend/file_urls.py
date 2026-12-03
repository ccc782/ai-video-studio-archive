"""Windows-adapt 11-15: a file:// URL as a local path, on Windows as well.

The POSIX ways this backend has always used (`unquote(urlparse(u).path)`, `u.removeprefix("file://")` …) give
`\\C:\\x.png` or keep the drive as a URL host on Windows, so every reference image, video and audio the renderer
passed as file:// failed there. `local_path_from_file_url` keeps each call site's own POSIX result byte for byte
(`posix=` names which one) and on Windows understands every form that reaches the backend:

- file:///C:/Users/%E5%BC%A0/a.png   a real URL (percent-encoded)
- file://C:\\Users\\张\\a.png          the f"file://{path}" this backend and the renderer build (not encoded)
- file://C:%5CUsers%5Ca.png          a Windows path passed through encodeURI
- file://nas/share/a.png             a UNC host;  file://localhost/C:/a.png
"""
from __future__ import annotations

import os
import re
from typing import Literal
from urllib.parse import unquote, urlparse

PosixMode = Literal["parsed", "parsed-raw", "unquote", "raw"]
_DRIVE = re.compile(r"[A-Za-z]:")


def windows_path_from_file_url(value: str) -> str:
    """The Windows path of a file:// URL (any of the forms above); anything else as it is."""
    if not value.lower().startswith("file://"):
        return value
    rest = value[7:]
    if rest.lower().startswith("localhost/"):
        rest = rest[len("localhost"):]
    if rest.startswith("/") and _DRIVE.match(rest, 1):
        rest = unquote(rest[1:])
    elif _DRIVE.match(rest):
        # built by string concatenation: encoded only when it went through encodeURI (its \ became %5C)
        rest = unquote(rest) if re.search(r"%5[cC]|%2[fF]", rest) else rest
    elif rest.startswith("/"):
        rest = unquote(rest)
    else:
        rest = "//" + unquote(rest)
    return rest.replace("/", "\\")


def local_path_from_file_url(value: str, *, posix: PosixMode = "parsed") -> str:
    """`value` (a file:// URL) as a local path. Off Windows exactly what the call site computed before:
    parsed = unquote(urlparse(v).path), parsed-raw = urlparse(v).path, unquote = unquote(v.removeprefix("file://")),
    raw = v.removeprefix("file://")."""
    if os.name == "nt":
        return windows_path_from_file_url(value)
    if posix == "parsed":
        return unquote(urlparse(value).path)
    if posix == "parsed-raw":
        return urlparse(value).path
    rest = value.removeprefix("file://")
    return unquote(rest) if posix == "unquote" else rest
