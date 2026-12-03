"""The music library's mirror (总负责 11-14: archive.org is slow or blocked in China): each song of the catalog also on
Cloudflare R2 at media.openaicut.com, by its SHA-256. ``mirror.json`` (written by scripts/bgm_mirror.py stage, shipped
beside this file) maps a song's own address to its key there; a song is fetched from the mirror first, checked against
its SHA-256, and from its own address only when the mirror does not answer or does not match.

The manifest is also put into the library folder (``<app data>/bgm-library/mirror.json``, as categories.json is), where
the engine's ``adu-motion get music --library`` (阿杜's music tool) reads it.
"""

from __future__ import annotations

import json
import logging
import os
import tempfile
from pathlib import Path
from typing import Any

_logger = logging.getLogger(__name__)

MIRROR_FILE = "mirror.json"
SCHEMA = "adudir.bgm-mirror/1"
SHIPPED = Path(__file__).resolve().parent / MIRROR_FILE


def read_mirror(path: Path = SHIPPED) -> dict[str, Any] | None:
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(doc, dict) or doc.get("schema") != SCHEMA or not str(doc.get("base", "")).startswith(("https://", "http://127.0.0.1")):
        return None
    return doc


def mirror_of(remote_url: str, doc: dict[str, Any] | None) -> tuple[str, str] | None:
    """(the mirror's address, the song's SHA-256) for a song's own address, or None when it is not mirrored."""
    if not doc or not remote_url:
        return None
    f = (doc.get("files") or {}).get(remote_url)
    if not isinstance(f, dict) or not f.get("key") or not f.get("sha256"):
        return None
    return str(doc["base"]) + str(f["key"]), str(f["sha256"])


def install_mirror(library_dir: Path, shipped: Path = SHIPPED) -> bool:
    """Put the shipped manifest into the library folder when it differs. Never raises."""
    doc = read_mirror(shipped)
    if doc is None:
        return False
    target = library_dir / MIRROR_FILE
    text = json.dumps(doc, ensure_ascii=False, indent=1) + "\n"
    try:
        if target.is_file() and target.read_text(encoding="utf-8") == text:
            return False
        library_dir.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=str(library_dir), prefix=".mirror-", suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, target)
        return True
    except OSError as exc:
        _logger.warning("[BgmLibrary] mirror manifest not installed: %s", exc)
        return False
