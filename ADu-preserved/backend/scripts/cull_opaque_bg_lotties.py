"""One-shot cull: move Lottie presets that have an opaque background.

Detection: any layer of type 1 (Solid) whose dimensions cover ≥95% of the
canvas and whose opacity isn't ~0. Catches the common pattern of a
full-canvas backdrop rectangle rendered by After Effects when the
animator didn't bother making the comp transparent.

Action:
  1. Move <preset>.json to /Volumes/2T USB/Animations/R_opaque_bg/
  2. Remove key from resources/lottie/_annotations.json
  3. Remove the matching line from frontend/lib/lottie-preset-meta.ts

Run from repo root: python backend/scripts/cull_opaque_bg_lotties.py
"""
from __future__ import annotations
import json, os, re, shutil, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
LOTTIE_DIR = REPO / "resources/lottie"
ANNOT = LOTTIE_DIR / "_annotations.json"
TS_META = REPO / "frontend/lib/lottie-preset-meta.ts"
QUARANTINE = Path("/Volumes/2T USB/Animations/R_opaque_bg")


def has_opaque_bg(d: dict) -> bool:
    if d.get("bg") not in (None, "", "#00000000"):
        return True
    w, h = d.get("w", 0), d.get("h", 0)
    if not w or not h:
        return False
    for L in d.get("layers", []) or []:
        if L.get("ty") != 1:
            continue
        sw, sh = L.get("sw", 0), L.get("sh", 0)
        if sw >= w * 0.95 and sh >= h * 0.95:
            ks = L.get("ks", {}) or {}
            op = ks.get("o", {})
            v = op.get("k") if isinstance(op, dict) else None
            if isinstance(v, (int, float)) and v < 5:
                continue
            return True
    return False


def main() -> int:
    if not QUARANTINE.parent.exists():
        print(f"ERROR: external drive missing → {QUARANTINE.parent}", file=sys.stderr)
        return 1
    QUARANTINE.mkdir(exist_ok=True)

    # 1. Detect
    flagged: list[str] = []
    for p in sorted(LOTTIE_DIR.glob("*.json")):
        if p.name == "_annotations.json":
            continue
        try:
            d = json.loads(p.read_text())
        except Exception as e:
            print(f"skip unreadable {p.name}: {e}")
            continue
        if has_opaque_bg(d):
            flagged.append(p.stem)

    print(f"flagged {len(flagged)} presets with opaque background")
    if not flagged:
        return 0

    # 2. Move JSON files
    moved = 0
    for stem in flagged:
        src = LOTTIE_DIR / f"{stem}.json"
        if not src.exists():
            continue
        dst = QUARANTINE / f"{stem}.json"
        shutil.move(str(src), str(dst))
        moved += 1
    print(f"moved {moved} files → {QUARANTINE}")

    # 3. Filter _annotations.json
    annot = json.loads(ANNOT.read_text())
    n_before = len(annot)
    for stem in flagged:
        annot.pop(stem, None)
    ANNOT.write_text(json.dumps(annot, indent=0))
    print(f"_annotations.json: {n_before} → {len(annot)}")

    # 4. Filter LOTTIE_PRESETS in TS file
    src = TS_META.read_text()
    flagged_set = set(flagged)
    pat = re.compile(r"^\s*\{\s*preset:\s*'([^']+)',[^\n]*\},?\s*\n", re.M)
    def repl(m: re.Match[str]) -> str:
        return "" if m.group(1) in flagged_set else m.group(0)
    new_src, n_removed = pat.subn(repl, src)
    TS_META.write_text(new_src)
    print(f"lottie-preset-meta.ts: removed {n_removed} entries")

    return 0


if __name__ == "__main__":
    sys.exit(main())
