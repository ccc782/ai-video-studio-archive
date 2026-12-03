#!/usr/bin/env python3
"""Physically delete the lotties flagged as render-fail by scan_lottie_image_health.py.

Cleans 3 places:
  1. `resources/lottie/<preset>.json` — the actual file
  2. `resources/lottie/_annotations.json` — drops the entry
  3. `frontend/lib/lottie-preset-meta.ts` — removes the line

After cull, resets `_render_health.json` to {} (the static-scan failures are
now physically removed; the file stays in place as a sink for future UI
load-failure reports).

Usage:
    .venv/bin/python scripts/cull_broken_image_lotties.py [--dry-run]
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
LOTTIE_DIR = REPO_ROOT / "resources/lottie"
ANN_PATH = LOTTIE_DIR / "_annotations.json"
HEALTH_PATH = LOTTIE_DIR / "_render_health.json"
META_TS_PATH = REPO_ROOT / "frontend/lib/lottie-preset-meta.ts"


def load_fail_set() -> set[str]:
    if not HEALTH_PATH.is_file():
        return set()
    data = json.load(HEALTH_PATH.open())
    if not isinstance(data, dict):
        return set()
    return {p for p, e in data.items() if isinstance(e, dict) and e.get("dotlottie_preview") == "fail"}


def cull_json_files(presets: set[str], dry: bool) -> int:
    n = 0
    for p in presets:
        f = LOTTIE_DIR / f"{p}.json"
        if f.is_file():
            n += 1
            if not dry:
                f.unlink()
    return n


def cull_annotations(presets: set[str], dry: bool) -> int:
    if not ANN_PATH.is_file():
        return 0
    data = json.load(ANN_PATH.open())
    if not isinstance(data, dict):
        return 0
    before = len(data)
    removed = [k for k in data if k in presets]
    if not dry:
        for k in removed:
            del data[k]
        ANN_PATH.write_text(
            json.dumps(data, indent=2, ensure_ascii=False, sort_keys=True),
        )
    print(f"  annotations: {before} -> {before - len(removed)} (-{len(removed)})")
    return len(removed)


def cull_preset_meta_ts(presets: set[str], dry: bool) -> int:
    if not META_TS_PATH.is_file():
        return 0
    text = META_TS_PATH.read_text()
    # Match e.g.  `  { preset: 'rocket_launch', category: 'hero', ...},`
    # We delete the entire line for each preset in the fail set.
    line_re = re.compile(r"^\s*\{\s*preset:\s*'([^']+)'[^}]*\},?\s*\n", re.MULTILINE)
    removed: list[str] = []
    def repl(m: re.Match[str]) -> str:
        if m.group(1) in presets:
            removed.append(m.group(1))
            return ""
        return m.group(0)
    new_text = line_re.sub(repl, text)
    if not dry and removed:
        META_TS_PATH.write_text(new_text)
    print(f"  preset-meta.ts: removed {len(removed)} lines")
    return len(removed)


def reset_health(dry: bool) -> None:
    if dry:
        return
    HEALTH_PATH.write_text("{}\n")


def main() -> int:
    dry = "--dry-run" in sys.argv
    fails = load_fail_set()
    if not fails:
        print("nothing flagged in _render_health.json — run scan_lottie_image_health.py first")
        return 0
    print(f"about to {'(dry-run) ' if dry else ''}delete {len(fails)} broken-image lotties\n")
    n_json = cull_json_files(fails, dry)
    print(f"  .json files: removed {n_json}")
    cull_annotations(fails, dry)
    cull_preset_meta_ts(fails, dry)
    reset_health(dry)
    print(f"\n{'(dry-run) ' if dry else ''}done.")
    if not dry:
        print(f"\n_render_health.json reset to {{}} — future UI failures will repopulate.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
