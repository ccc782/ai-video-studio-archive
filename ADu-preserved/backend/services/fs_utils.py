"""Atomic file-write helpers — write to a unique sibling tmp, then os.replace.

Why a shared helper (not per-handler copies): the codebase had several
hand-rolled ``write_text`` persist sites with NO atomicity (a crash mid-write
truncates project.json → the whole project is lost) and one correct
``tmp→replace`` copy (subtitle_handler). Centralizing kills that drift.

Why a UNIQUE (uuid-suffixed) tmp name and not a fixed ``.tmp``: several
handlers (notably voiceover) call ``_persist`` OUTSIDE the lock from
background-thread callbacks. A fixed ``project.json.tmp`` would let two
concurrent writers clobber the *same* tmp, so ``os.replace`` could publish a
half-written file. A per-write uuid tmp means each writer owns its tmp; the
last ``replace`` wins cleanly (same last-write-wins as a bare write_text, but
never torn). ``os.replace`` is atomic on POSIX and Windows when src/dst are on
the same volume (project data always is).
"""
from __future__ import annotations

import logging
import os
import uuid
from pathlib import Path

_logger = logging.getLogger(__name__)


def _tmp_for(path: Path) -> Path:
    # uuid suffix → collision-free across concurrent / retrying writers.
    return path.with_name(f"{path.name}.tmp.{uuid.uuid4().hex[:8]}")


def atomic_write_text(
    path: str | Path,
    text: str,
    *,
    encoding: str = "utf-8",
    ensure_parent: bool = True,
) -> None:
    """Atomically write ``text`` to ``path`` (tmp in same dir → os.replace).

    On any write error the tmp is best-effort removed and the error re-raised
    (the original file is left untouched — never a partial write).
    """
    path = Path(path)
    if ensure_parent:
        path.parent.mkdir(parents=True, exist_ok=True)
    tmp = _tmp_for(path)
    try:
        tmp.write_text(text, encoding=encoding)
        os.replace(tmp, path)  # atomic on same volume (POSIX + Windows)
    except OSError as exc:
        try:
            if tmp.exists():
                tmp.unlink()
        except OSError:
            pass
        _logger.error("[fs_utils] atomic_write_text failed for %s: %s", path, exc)
        raise


def atomic_write_bytes(
    path: str | Path,
    data: bytes,
    *,
    ensure_parent: bool = True,
) -> None:
    """Binary counterpart of :func:`atomic_write_text`."""
    path = Path(path)
    if ensure_parent:
        path.parent.mkdir(parents=True, exist_ok=True)
    tmp = _tmp_for(path)
    try:
        tmp.write_bytes(data)
        os.replace(tmp, path)
    except OSError as exc:
        try:
            if tmp.exists():
                tmp.unlink()
        except OSError:
            pass
        _logger.error("[fs_utils] atomic_write_bytes failed for %s: %s", path, exc)
        raise


__all__ = ["atomic_write_text", "atomic_write_bytes"]
