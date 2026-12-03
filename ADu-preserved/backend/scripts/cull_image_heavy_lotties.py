"""One-shot cull: move Lotties with all/mostly image-only layers.

Lottie-web's canvas + svg renderers have well-known issues with image
layers (asset loading order, base64 quirks, CORS in some contexts). The
result is "black screen" in shot cards and renders. These animations
are typically 3D-rendered sequences exported as PNG frame stacks; they
look fine in After Effects but flake in browser-side lottie-web.

Threshold: 80% or more of layers being type=2 (image). Files moved to
/Volumes/2T USB/Animations/R_image_heavy/.

Run from repo root: python backend/scripts/cull_image_heavy_lotties.py
"""
from __future__ import annotations
import json, re, shutil, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent.parent
LOTTIE_DIR = REPO / "resources/lottie"
ANNOT = LOTTIE_DIR / "_annotations.json"
TS_META = REPO / "frontend/lib/lottie-preset-meta.ts"
QUARANTINE = Path("/Volumes/2T USB/Animations/R_image_heavy")

THRESHOLD_PCT = 0.80


def is_image_heavy(d: dict) -> bool:
    layers = d.get("layers", []) or []
    if not layers:
        return False
    img = sum(1 for L in layers if L.get("ty") == 2)
    return img / len(layers) >= THRESHOLD_PCT


def main() -> int:
    if not QUARANTINE.parent.exists():
        print(f"ERROR: external drive missing → {QUARANTINE.parent}", file=sys.stderr)
        return 1
    QUARANTINE.mkdir(exist_ok=True)

    flagged: list[str] = []
    for p in sorted(LOTTIE_DIR.glob("*.json")):
        if p.name == "_annotations.json":
            continue
        try:
            d = json.loads(p.read_text())
        except Exception:
            continue
        if is_image_heavy(d):
            flagged.append(p.stem)

    print(f"flagged {len(flagged)} image-heavy presets")
    if not flagged:
        return 0

    moved = 0
    for stem in flagged:
        src = LOTTIE_DIR / f"{stem}.json"
        if not src.exists():
            continue
        dst = QUARANTINE / f"{stem}.json"
        shutil.move(str(src), str(dst))
        moved += 1
    print(f"moved {moved} → {QUARANTINE}")

    annot = json.loads(ANNOT.read_text())
    n_before = len(annot)
    for stem in flagged:
        annot.pop(stem, None)
    ANNOT.write_text(json.dumps(annot, ensure_ascii=False))
    print(f"_annotations.json: {n_before} → {len(annot)}")

    src = TS_META.read_text()
    flagged_set = set(flagged)
    pat = re.compile(r"^\s*\{\s*preset:\s*'([^']+)',[^\n]*\},?\s*\n", re.M)
    def repl(m: re.Match[str]) -> str:
        return "" if m.group(1) in flagged_set else m.group(0)
    new_src, n_removed = pat.subn(repl, src)
    TS_META.write_text(new_src)
    print(f"lottie-preset-meta.ts: {n_removed} substitutions (incl. keeps)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
