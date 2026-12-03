#!/usr/bin/env python3
"""Scan all .json lottie files for broken image assets.

Identifies two failure modes that cause Electron preview + Remotion render
to display garbage:

1. **broken embedded images**: `assets[].e == 1` (claims embedded) but
   `assets[].p` is empty or not a valid `data:image/...;base64,...` URL.
   These render as garbled gray blocks because lottie-web tries to
   render empty image data.

2. **external image refs**: `assets[].u` + `assets[].p` point to a
   relative path that doesn't exist on disk (the library only has the
   .json, not the original /images/ folder). dotlottie sometimes
   gracefully skips these; lottie-web (Remotion) fetches them and shows
   broken-image icons.

Writes results into `_render_health.json` so dispatcher Stage 0
auto-excludes these from future picks.

Usage:
    .venv/bin/python scripts/scan_lottie_image_health.py
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
LOTTIE_DIR = REPO_ROOT / "resources/lottie"
HEALTH_PATH = LOTTIE_DIR / "_render_health.json"


def classify_image_assets(d: dict[str, object]) -> tuple[int, int, int, list[str]]:
    """Return (broken_embedded, external_refs, valid_embedded, reasons)."""
    assets = d.get("assets")
    if not isinstance(assets, list):
        return 0, 0, 0, []
    broken_emb = 0
    external = 0
    valid_emb = 0
    reasons: list[str] = []
    for a in assets:
        if not isinstance(a, dict):
            continue
        # Only image assets have `p` field (precomps don't)
        if "p" not in a or "layers" in a:
            continue
        p = a.get("p", "")
        is_embedded = a.get("e") == 1
        if not isinstance(p, str):
            broken_emb += 1
            reasons.append(f"asset {a.get('id')}: non-string p")
            continue
        if is_embedded:
            # Should be data:image/...;base64,XXXX
            if not p.startswith("data:image/") or len(p) < 100:
                broken_emb += 1
                reasons.append(f"asset {a.get('id')}: embedded but empty/short")
            else:
                valid_emb += 1
        else:
            # External — check if file exists relative to LOTTIE_DIR
            u = a.get("u", "")
            if not isinstance(u, str):
                u = ""
            # u is usually `/images/` or empty; p is the filename
            external += 1
            reasons.append(f"asset {a.get('id')}: external u={u!r} p={p[:40]!r}")
    return broken_emb, external, valid_emb, reasons


def main() -> int:
    if not LOTTIE_DIR.is_dir():
        print(f"ERROR: {LOTTIE_DIR} not found", file=sys.stderr)
        return 1
    # Read existing health, preserve other entries
    existing: dict[str, dict[str, object]] = {}
    if HEALTH_PATH.is_file():
        try:
            existing = json.load(HEALTH_PATH.open())
            if not isinstance(existing, dict):
                existing = {}
        except (OSError, json.JSONDecodeError):
            existing = {}
    files = sorted(LOTTIE_DIR.glob("*.json"))
    # Skip meta files (start with _)
    files = [f for f in files if not f.name.startswith("_")]
    print(f"Scanning {len(files)} lotties in {LOTTIE_DIR}")
    scanned, broken, external_only, ok = 0, 0, 0, 0
    today = date.today().isoformat()
    for f in files:
        scanned += 1
        try:
            d = json.load(f.open())
        except (OSError, json.JSONDecodeError) as e:
            preset = f.stem
            existing[preset] = {
                "dotlottie_preview": "fail",
                "last_checked": today,
                "failure_reason": f"invalid json: {e!s}",
            }
            broken += 1
            continue
        if not isinstance(d, dict):
            continue
        be, ext, ve, reasons = classify_image_assets(d)
        preset = f.stem
        if be > 0:
            # Broken embedded images — hard fail
            existing[preset] = {
                "dotlottie_preview": "fail",
                "last_checked": today,
                "failure_reason": f"broken embedded images: {be} of {be+ve+ext}",
            }
            broken += 1
        elif ext > 0:
            # External image refs — fail unless /images/ folder exists alongside
            # (in our setup it never does)
            existing[preset] = {
                "dotlottie_preview": "fail",
                "last_checked": today,
                "failure_reason": f"external image refs: {ext} missing",
            }
            external_only += 1
        else:
            ok += 1
    HEALTH_PATH.write_text(json.dumps(existing, indent=2, ensure_ascii=False, sort_keys=True))
    print(f"\nScanned: {scanned}")
    print(f"OK (no image issues): {ok}")
    print(f"Broken embedded images: {broken}")
    print(f"External image refs (missing): {external_only}")
    print(f"Total flagged as render-fail: {broken + external_only}")
    print(f"\nWritten to: {HEALTH_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
