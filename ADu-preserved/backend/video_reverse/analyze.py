"""Reference video → blueprint (JSON). `python -m video_reverse analyze <video> --out <dir>`."""

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
from pathlib import Path

import cv2
import numpy as np

from . import camera_motion, content, measure, music, shot_vote, slots, text, transitions
from .frames import WORKERS, decode

BLUEPRINT = "reverse-blueprint/1"   # SCHEMA.md lists every field
FLASH_MAX = 0.25  # a shot this short or shorter is part of a flash run


def sections(shots: list[dict]) -> list[dict]:
    """Runs of flash shots and the holds between them, the structure a template keeps."""
    out: list[dict] = []
    for s in shots:
        kind = "flash" if s["duration"] <= FLASH_MAX else "hold"
        if out and out[-1]["kind"] == kind == "flash":
            out[-1]["end"] = s["end"]; out[-1]["shots"] += 1
        else:
            out.append({"kind": kind, "start": s["start"], "end": s["end"], "shots": 1})
    for sec in out:
        sec["duration"] = round(sec["end"] - sec["start"], 4)
        if sec["kind"] == "flash":
            sec["every"] = round(sec["duration"] / sec["shots"], 4)
            # the rule behind the list: the most common shot length in frames (a 2-frame opener or a 3-frame
            # catch-up does not change "one shot every 4 frames")
            lengths = [x["frames"] for x in shots if sec["start"] - 1e-6 <= x["start"] < sec["end"] - 1e-6 and x.get("frames")]
            if lengths:
                sec["every_frames"] = int(np.bincount(lengths).argmax())
    return out


def _cameras(frames, gray, spans, fps, rows, boxes) -> list[dict | None]:
    """Every shot's camera (camera_motion, all shots at once); a shot the tracker fails on is measured the old way."""
    out = []
    for (a, b), cam in zip(spans, camera_motion.shot_cameras(gray, spans, fps, rows, boxes)):
        if isinstance(cam, Exception):  # the tracker failing on one shot must not lose the blueprint
            old = measure.shot_motion(frames, a, b, boxes, fps)
            cam = {**old, "fallback": f"measure.shot_motion ({type(cam).__name__})"} if old else None
        out.append(cam)
    return out


def _picture(frames: np.ndarray, rows: np.ndarray, boxes, a: int, b: int, most: int = 5) -> list[np.ndarray]:
    """A few of the shot's frames, cropped to the visible picture, overlays painted grey, as BGR."""
    h, w = frames.shape[1:3]
    out = []
    for t in sorted({int(x) for x in np.linspace(a, b - 1, min(most, b - a))}):
        r0, r1 = int(np.ceil(rows[t, 0] * h)), int(np.floor(rows[t, 1] * h))
        if r1 - r0 < 8:
            continue
        f = frames[t].copy()
        for x0, y0, x1, y1 in boxes:
            f[int(y0 * h):int(np.ceil(y1 * h)), int(x0 * w):int(np.ceil(x1 * w))] = 128
        out.append(cv2.cvtColor(f[r0:r1], cv2.COLOR_RGB2BGR))
    return out


def analyze(video: Path) -> dict:
    # what does not depend on the pictures runs beside them: the music (its own decode), then the words and the titles
    cv2.setNumThreads(WORKERS)   # OpenCV's own threads too: the app renders beside an analysis
    side = ThreadPoolExecutor(min(3, WORKERS))
    try:
        return _analyze(video, side)
    finally:
        side.shutdown(wait=True, cancel_futures=True)


def _analyze(video: Path, side: ThreadPoolExecutor) -> dict:
    tune = side.submit(music.analyze, video)   # its answer is used only when the video has sound
    frames, p = decode(video)
    fps = p.fps
    n = len(frames)
    rows = measure.visible_rows(frames)
    share, maps = measure.cell_changes(frames, rows)
    measured = measure.cuts(share, fps)
    gray = np.stack([cv2.cvtColor(f, cv2.COLOR_RGB2GRAY) for f in frames])
    # titles over a montage (measure) and words found by their still edges (text): one list, watermarks never drawn
    flashes = sum(1 for i in range(1, len(measured)) if measured[i] - measured[i - 1] <= FLASH_MAX + 1e-6) >= 3
    words = side.submit(text.find, frames, gray, fps)
    overlays = text.reconcile(measure.overlays(frames, measured, fps, rows, maps), words.result(), fps, montage=flashes)
    boxes = [o.box for o in overlays]
    mask_moves = measure.letterbox_moves(rows, fps)
    masks = [{k: v for k, v in asdict(m).items() if k != '_from'} for m in mask_moves]
    pic_rows = measure.fitted_rows(rows, mask_moves, fps)
    cut_frames, votes = shot_vote.boundaries(frames, pic_rows, boxes, fps, [int(round(c * fps)) for c in measured])
    # dissolves and fades: a shot change spread over frames; its middle is the shot boundary, and no cut a judge
    # found inside it stands (each frame of a dissolve differs a little from the last: some judges call that a cut)
    gradual = transitions.find(gray, fps, cut_frames)
    # where each one puts its shot boundary, as the engine draws it: a dissolve centred on the cut (its middle); a
    # fade in from the last black frame (the shot comes up over its length); a fade out ending on the first black one
    middles = {}
    for g in gradual:
        a, b = int(round(g["start"] * fps)), int(round(g["end"] * fps))
        cut_frames = [c for c in cut_frames if not a - 1 <= c <= b + 1]
        at = a - 1 if g["kind"] == "fade-in" else b if g["kind"] == "fade-out" else (a + b) // 2
        if 0 <= at < n:
            middles[at] = g
    cut_frames = sorted({*cut_frames, *(m for m in middles if m > 0)})
    bounds = [0, *cut_frames, n]
    title_boxes = [o.box for o in overlays if o.kind == "title"] + [l["box"] for o in overlays if o.kind == "caption" for l in o.lines]
    orientation = "portrait" if p.height > p.width else "landscape"
    spans = list(zip(bounds[:-1], bounds[1:]))
    cams = _cameras(frames, gray, spans, fps, pic_rows, boxes)
    hidden = title_boxes + [o.box for o in overlays if o.kind == "watermark"]

    def describe(i: int) -> dict | None:   # what the shot shows; on threads, OpenCV doing most of it
        pics = _picture(frames, pic_rows, hidden, *spans[i])
        return content.shot_descriptor(pics, cams[i]) if pics else None

    with ThreadPoolExecutor(WORKERS) as pool:
        descs = list(pool.map(describe, range(len(spans))))
    shots = []
    for i, (fa, fb) in enumerate(spans):
        a, b = round(fa / fps, 4), round(fb / fps, 4)
        cam, desc = cams[i], descs[i]
        vote = next((v for v in votes if v["frame"] == fa), None)
        shots.append({"index": i, "start": a, "end": b, "duration": round(b - a, 4), "frames": fb - fa,
                      **({"cut_by": vote["by"]} if vote else {}),
                      **({"transition_in": {"kind": middles[fa]["kind"], "duration": middles[fa]["duration"]}} if fa in middles else {}),
                      "camera": cam, "descriptor": desc,
                      "wish": content.wish(desc, b - a, orientation) if desc else None})
    bp = {
        "profile": BLUEPRINT,
        "source": {"file": video.name, "width": p.width, "height": p.height, "fps": round(fps, 3), "frames": n,
                   "duration": round(n / fps, 4), "orientation": "portrait" if p.height > p.width else "landscape"},
        "shots": shots,
        "sections": sections(shots),
        "overlays": [asdict(o) for o in overlays],
        "masks": masks,
        "transitions": gradual,
        "music": tune.result() if p.has_audio else None,
        "cuts": {"measured": [int(round(c * fps)) for c in measured], "added_by_vote": [v["frame"] for v in votes if v["added"]]},
    }
    bp["slots"] = slots.build_slots(bp)
    bp = json.loads(json.dumps(bp))  # plain JSON values only (tuples and numpy numbers made lists and numbers)
    bad = picture_free(bp)
    if bad:
        raise ValueError("the blueprint would hold more than measurements: " + "; ".join(bad[:5]))
    return bp


PICTURE_KEYS = {"frame", "frames_data", "image", "thumbnail", "thumb", "jpeg", "png", "pixels", "still", "data"}


def picture_free(bp: dict) -> list[str]:
    """What in a blueprint is not a measurement: a string long enough to carry a picture (base64, a data: URL), a
    picture-like key, an array of arrays as big as a frame. Empty when the blueprint holds only times, boxes, colours,
    numbers and short words (it is checked before every write)."""
    bad: list[str] = []

    def walk(x, path: str) -> None:
        if isinstance(x, dict):
            for k, v in x.items():
                if str(k).lower() in PICTURE_KEYS:
                    bad.append(f"{path}.{k}: a picture-like field")
                walk(v, f"{path}.{k}")
        elif isinstance(x, (list, tuple)):
            if len(x) > 20000:
                bad.append(f"{path}: {len(x)} values (a picture's worth)")
            if x and all(isinstance(r, (list, tuple)) and len(r) > 64 for r in x[:4]):
                bad.append(f"{path}: a grid of values (a picture?)")
            for i, v in enumerate(x[:50000]):
                walk(v, f"{path}[{i}]")
        elif isinstance(x, str):
            if len(x) > 300 or x.startswith("data:") or (len(x) > 80 and " " not in x):
                bad.append(f"{path}: a {len(x)}-character string")
        elif not (x is None or isinstance(x, (bool, int, float))):
            bad.append(f"{path}: a {type(x).__name__}")

    walk(bp, "$")
    return bad


def load_blueprint(path: Path) -> dict:
    """A blueprint file, refused when it is not reverse-blueprint/1 (an older one: analyze the reference again)."""
    bp = json.loads(Path(path).read_text())
    if bp.get("profile") != BLUEPRINT:
        raise ValueError(f"{path} is {bp.get('profile')!r}, not {BLUEPRINT}: run analyze on the reference again")
    return bp


def summary(bp: dict, path: Path) -> dict:
    over = bp["overlays"]
    return {
        "ok": True, "blueprint": str(path), "profile": bp["profile"], "source": bp["source"],
        "shots": len(bp["shots"]),
        "sections": [{"kind": s["kind"], "start": s["start"], "end": s["end"], "shots": s["shots"]} for s in bp["sections"]],
        "transitions": bp["transitions"],
        "titles": [{"box": o["box"], "color": o["color"], "appear": o["appear"], "until": o["disappear"], "font_changes": len(o["changes"]),
                    "found_by": o["found_by"]} for o in over if o["kind"] == "title"],
        "captions": [{"box": o["box"], "color": o["color"], "stroke": o["stroke"], "lines": len(o["lines"])} for o in over if o["kind"] == "caption"],
        "watermarks": [{"box": o["box"], "draw": o["draw"]} for o in over if o["kind"] == "watermark"],
        "masks": bp["masks"], "bpm": (bp["music"] or {}).get("bpm"), "added_cuts": bp["cuts"]["added_by_vote"],
        "cameras": [{"shot": s["index"], "kind": (s["camera"] or {}).get("kind"), "source": (s["camera"] or {}).get("source")}
                    for s in bp["shots"] if s["camera"]],
        "slots_valid": not slots.validate(bp["slots"]),
        # what was left out and why (B261117-10: the music analysis when the system stops the library), for 阿杜 to say
        **({"notes": [f"{n}：这次跳过了节拍和音乐分析，镜头、文字、色彩等其余已分析好" for n in dict.fromkeys(music.SKIPPED)]} if music.SKIPPED else {}),
    }


def main(argv: list[str] | None = None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="video_reverse analyze")
    ap.add_argument("video", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    if not a.video.is_file():
        raise FileNotFoundError(f"no reference video at {a.video}")
    a.out.mkdir(parents=True, exist_ok=True)
    bp = analyze(a.video)
    path = a.out / "blueprint.json"
    path.write_text(json.dumps(bp, ensure_ascii=False, indent=2))
    print(json.dumps(summary(bp, path), ensure_ascii=False, indent=1))
    return 0
