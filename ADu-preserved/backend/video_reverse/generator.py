"""A video → template's generator (adudir.generator/1; 总负责 11-14, P3): the blueprint measured from a reference
(reverse-blueprint/1, kept in the template as generator/blueprint.json) and the person's footage as their footage
analysis describes it (adudir.footage-analysis/1, with `layout`) made into their film — the same picking as
`adu-motion reverse build` makes from the files themselves (build.choose), from numbers only.

    main.py plan --params <params.json> --analysis <analysis.json> --out <dir>      → <dir>/plan.json
    main.py prepare --plan <plan.json | dir> --out <project>                        → composition.html, pages/overlay.html,
                                                                                       media-jobs.json (adudir.media-jobs/1)

Deterministic: the same params and analysis give the same files, byte for byte. Nothing it prints quotes the
person's words. The reference's pictures, words, music, watermarks and logos are not in the template: the blueprint
holds measurements only.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

from . import build, content

PLAN_FORMAT = "reverse-plan/1"
SHOT_KEYS = ("index", "ref_shot", "start", "end", "duration", "frames", "kind", "src", "in", "camera", "hold", "still_footage",
             "transition", "fade_out", "crop_y", "split")


def _plain(v):
    """JSON-ready (numpy numbers and paths made plain), floats to the microsecond."""
    if isinstance(v, dict):
        return {str(k): _plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_plain(x) for x in v]
    if isinstance(v, Path):
        return v.name
    if isinstance(v, (np.floating, float)):
        return round(float(v), 6)
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, np.bool_):
        return bool(v)
    return v


def blueprint(tdir: Path) -> dict:
    return json.loads((tdir / "generator" / "blueprint.json").read_text())


def check_params(bp: dict, params: dict) -> dict:
    """The person's words, as many as the blueprint has places for, each within its room (refused otherwise, naming
    the field, never quoting it)."""
    if not isinstance(params, dict):
        raise SystemExit("params: not an object")
    titles = params.get("titles") or []
    captions = params.get("captions") or []
    if not isinstance(titles, list) or not all(isinstance(t, str) for t in titles):
        raise SystemExit("params: titles must be a list of words")
    if not isinstance(captions, list) or not all(isinstance(t, str) for t in captions):
        raise SystemExit("params: captions must be a list of lines")
    return {"titles": [t.strip() for t in titles], "captions": [t.strip() for t in captions]}


def plan(tdir: Path, params: dict, analysis: dict) -> dict:
    """params + analysis → which footage each shot shows (by clip id and in-point), where the titles want a shadow."""
    bp = blueprint(tdir)
    p = check_params(bp, params)
    if not isinstance(analysis, dict) or analysis.get("schema") != "adudir.footage-analysis/1":
        raise SystemExit("analysis: not an adudir.footage-analysis/1")
    scans = content.scans_from_analysis(analysis)
    if not scans:
        raise SystemExit("analysis: no clip to use (each clip a second or longer)")
    shots, notes, assist, size = build.choose(bp, scans)
    clips = {c["name"]: {"id": c["id"], "width": c["width"], "height": c["height"], "hdr": bool(c.get("hdr"))}
             for c in analysis.get("clips") or [] if any(s.get("src") is not None and Path(str(s["src"])).name == c["name"] for s in shots)}
    return _plain({"format": PLAN_FORMAT, "params": p, "size": list(size),
                   "shots": [{k: s[k] for k in SHOT_KEYS if k in s} for s in shots],
                   "assist": {str(k): v for k, v in assist.items()}, "notes": notes, "clips": clips})


def prepare(tdir: Path, plan_: dict, out: Path) -> Path:
    """The plan → the project: composition.html, pages/overlay.html, and media-jobs.json (the person's clips copied, or
    conformed when far larger than the frame — done on their machine; the clip files never leave it)."""
    if plan_.get("format") != PLAN_FORMAT:
        raise SystemExit("plan: not a reverse-plan/1")
    bp = blueprint(tdir)
    W, H = plan_["size"]
    clips = plan_["clips"]
    shots = [{**s, "src": s.get("src")} for s in plan_["shots"]]
    names: dict[str, str] = {}
    jobs = []
    for name in sorted(clips):
        c = clips[name]
        if min(c["width"], c["height"]) > 1.5 * min(W, H) or c.get("hdr"):
            names[name] = f"assets/footage/{Path(name).stem}-{min(W, H)}p.mp4"
            jobs.append({"kind": "footage", "clip": c["id"], "out": names[name], "conform": {"cover": [W, H], "sdr": bool(c.get("hdr")), "gop": 15}})
        else:
            names[name] = f"assets/footage/{name}"
            jobs.append({"kind": "footage", "clip": c["id"], "out": names[name]})
    titles, captions = plan_["params"]["titles"], plan_["params"]["captions"]
    film, _, _ = build.film_html(bp, shots, lambda s: names[s["src"]], titles, None, (W, H))
    assist = {int(k): v for k, v in (plan_.get("assist") or {}).items()}
    out.mkdir(parents=True, exist_ok=True)
    (out / "pages").mkdir(exist_ok=True)
    (out / "assets" / "footage").mkdir(parents=True, exist_ok=True)
    (out / "pages" / "overlay.html").write_text(build.overlay_page(bp, titles, captions, (W, H), assist))
    (out / "composition.html").write_text(film)
    (out / "media-jobs.json").write_text(json.dumps({"format": "adudir.media-jobs/1", "jobs": jobs}, ensure_ascii=False, indent=1) + "\n")
    return out


def main(tdir: Path, argv: list[str] | None = None) -> int:
    """The generator's command line. A refusal says which field is wrong (exit 2); an unexpected failure only its kind
    and where (exit 3) — never a traceback, which could quote the inputs."""
    import argparse
    import traceback
    a = argparse.ArgumentParser(prog="reverse-template")
    sub = a.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("plan")
    p.add_argument("--params", type=Path, required=True)
    p.add_argument("--analysis", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    r = sub.add_parser("prepare")
    r.add_argument("--plan", type=Path, required=True)
    r.add_argument("--out", type=Path, required=True)
    try:
        ns = a.parse_args(argv)
        if ns.cmd == "plan":
            got = plan(tdir, json.loads(ns.params.read_text()), json.loads(ns.analysis.read_text()))
            ns.out.mkdir(parents=True, exist_ok=True)
            (ns.out / "plan.json").write_text(json.dumps(got, ensure_ascii=False, sort_keys=True, separators=(",", ":")))
            print(ns.out / "plan.json")
        else:
            src = ns.plan / "plan.json" if ns.plan.is_dir() else ns.plan
            print(prepare(tdir, json.loads(src.read_text()), ns.out) / "composition.html")
        return 0
    except SystemExit as e:
        if isinstance(e.code, str):
            print(e.code, file=sys.stderr)
            return 2
        raise
    except Exception as e:  # noqa: BLE001 — the boundary
        where = traceback.extract_tb(e.__traceback__)[-1]
        print(f"reverse-template: {type(e).__name__} in {where.name} (line {where.lineno})", file=sys.stderr)
        return 3
