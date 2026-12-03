"""Music categories the app ships beside its library (02 / 用户 11-12: 「流行 Vlog」 background music).

The catalog's own tags come and go with the curated / remote sync (each entry's ``mood_tags`` are rewritten there), so a
category lives in its own file: shipped here as ``categories.json``, put into the library folder
(``<app data>/bgm-library/categories.json``) when newer, and read from there by the app's list (the music panel) and by
the engine's ``adu-motion get music --library`` (阿杜's music tool). Members are entry ids.
"""

from __future__ import annotations

import json
import logging
import os
import tempfile
from pathlib import Path
from typing import Any, cast

_logger = logging.getLogger(__name__)

VLOG_POP = "vlog-pop"
CATEGORIES_FILE = "categories.json"
SHIPPED = Path(__file__).resolve().parent / CATEGORIES_FILE


def _read(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return cast(dict[str, Any], data) if isinstance(data, dict) else None


def install_categories(library_dir: Path, shipped: Path = SHIPPED) -> bool:
    """Put the shipped categories into the library folder when they are newer. Never raises."""
    source = _read(shipped)
    if source is None:
        return False
    target = library_dir / CATEGORIES_FILE
    installed = _read(target)
    if installed is not None and int(installed.get("version", 0)) >= int(source.get("version", 0)):
        return False
    try:
        library_dir.mkdir(parents=True, exist_ok=True)
        fd, temporary = tempfile.mkstemp(dir=library_dir, prefix=".categories-", suffix=".json")
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(source, handle, ensure_ascii=False, indent=1)
        os.replace(temporary, target)
    except OSError as exc:
        _logger.warning("[BgmLibrary] categories not installed: %s", exc)
        return False
    return True


def category_members(library_dir: Path) -> dict[str, set[str]]:
    """Each category's entry ids, as installed in the library folder."""
    data = _read(library_dir / CATEGORIES_FILE) or {}
    raw = data.get("categories")
    if not isinstance(raw, dict):
        return {}
    out: dict[str, set[str]] = {}
    for name, value in cast(dict[str, Any], raw).items():
        ids = cast(dict[str, Any], value).get("ids") if isinstance(value, dict) else None
        if isinstance(ids, list):
            out[str(name)] = {str(item) for item in cast(list[Any], ids)}
    return out
