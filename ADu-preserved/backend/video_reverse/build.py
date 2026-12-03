"""Blueprint + the person's footage and words → an ADuDir engine project (composition.html + pages/overlay.html).

`python -m video_reverse build <blueprint.json> --assets <dir> --text "Welcome to" --text "SICHUAN" --out <project>`

What is kept from the reference is its rhythm and structure: the shot lengths and sections, dissolves and fades
where it had them, when each title and caption line comes, its colour and size, how often a title's look changes,
the masks and their timing, a camera move where the reference had one, the film's shape (wide or upright). The
pictures, words, fonts and music are the person's own (the music is chosen with --music; none by default).
Watermarks and logos of the reference are never drawn (overlay `draw: false`; only titles and captions are).

A hold longer than any clip can serve is split into pieces joined by short dissolves (said in picks.json), never
filled by a clip played past its end. A dissolve needs footage past both sides of its cut: where a clip has none,
its in point moves; where it cannot, the dissolve becomes a cut (said in picks.json).
"""

from __future__ import annotations

import html
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np

from . import content

VIDEO_EXT = {".mov", ".mp4", ".m4v"}
STILL_EXT = {".jpg", ".jpeg", ".png", ".heic"}
FPS = 30

# fonts on every Mac (the page names them with local(); a bundled set replaces this list when it ships)
STATIC_FONTS = {"serif": ['"Hoefler Text"', '"Times New Roman"', "serif"], "sans": ['"Avenir Next"', '"Helvetica Neue"', "sans-serif"]}
CYCLE_FONTS = ["Didot", "Avenir Next Heavy Italic", "Bodoni 72 Bold", "Brush Script MT Italic", "Futura Condensed ExtraBold",
               "Silom", "Snell Roundhand Bold", "Phosphate Inline", "Impact", "Chalkduster", "Copperplate Bold",
               "American Typewriter Bold", "Rockwell Bold", "Herculanum", "Trattatello", "DIN Condensed Bold", "Luminari"]
FINAL_FONT = "Arial Black"
CAPTION_FONTS = ['"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', '"Noto Sans CJK SC"', "sans-serif"]
LONG_SIDE = 1920
SPLIT_DISSOLVE = 0.5   # the dissolve between the pieces of a hold split for want of a long enough clip
END_MARGIN = 0.1       # never play a clip closer than this to its end (a decoder's last frames are not always there)


def frame_size(source: dict) -> tuple[int, int]:
    """The project's picture: the reference's shape, the long side 1920 (a 1280×720 or 1080×1920 reference keeps it)."""
    w, h = int(source.get("width") or 1920), int(source.get("height") or 1080)
    even = lambda x: max(2, int(round(x / 2)) * 2)
    return (LONG_SIDE, even(LONG_SIDE * h / w)) if w >= h else (even(LONG_SIDE * w / h), LONG_SIDE)


def _black(s: dict) -> bool:
    """A shot of the reference that is black (before a fade in, after a fade out): it stays black."""
    d = s.get("descriptor")
    return d is None or (d.get("brightness", 100) < 3 and not d.get("faces"))


def split_long(shots: list[dict], scans: list[content.Scan], music: dict | None) -> list[dict]:
    """Holds longer than the longest clip can serve, as pieces (a dissolve between each); every shot renumbered, its
    reference shot kept in `ref_shot`. With stills in the pool nothing needs splitting (a photo lasts any time)."""
    videos = [s.duration for s in scans if s.kind == "video"]
    longest = max(videos, default=0.0) - 0.3 - END_MARGIN - SPLIT_DISSOLVE
    out: list[dict] = []
    beats = [b for b in ((music or {}).get("downbeats") or []) if isinstance(b, (int, float))]
    for s in shots:
        d = s["duration"]
        if not videos or d <= longest or any(x.kind == "still" for x in scans) or longest < 1.0 or _black(s):
            out.append({**s, "ref_shot": s["index"]})
            continue
        k = int(np.ceil(d / longest))
        cuts = [s["start"] + d * i / k for i in range(1, k)]
        if beats:  # on the nearest bar, when one is close
            cuts = [min(beats, key=lambda b: abs(b - c)) if min(abs(b - c) for b in beats) < 0.25 * d / k else c for c in cuts]
        edges = [s["start"], *sorted(cuts), s["end"]]
        for i in range(k):
            a, b = round(edges[i], 4), round(edges[i + 1], 4)
            piece = {**s, "start": a, "end": b, "duration": round(b - a, 4), "frames": max(1, int(round((b - a) * s["frames"] / d))),
                     "ref_shot": s["index"], "split": f"{i + 1}/{k}"}
            if i:
                piece["transition_in"] = {"kind": "dissolve", "duration": SPLIT_DISSOLVE}
            out.append(piece)
    for i, s in enumerate(out):
        s["index"] = i
    return out


def pool(footage: Path) -> list[content.Scan]:
    """Every usable clip and photo, scanned (content.scan); a file that is a copy of another (same length, the same
    pictures) is left out, so the copy can never follow its original."""
    scans: list[content.Scan] = []
    for p in sorted(footage.iterdir()):
        ext = p.suffix.lower()
        kind = "video" if ext in VIDEO_EXT else "still" if ext in STILL_EXT and ext != ".heic" else None
        if kind is None or p.name.startswith("."):
            continue
        s = content.scan(p, kind)
        if s is None or (kind == "video" and s.duration < 1.0):
            continue
        if any(o.kind == s.kind and abs(o.duration - s.duration) < 0.05 and len(o.feats) == len(s.feats)
               and np.mean([content.distance(a, b) for a, b in zip(o.feats, s.feats)]) < 0.02 for o in scans):
            continue
        scans.append(s)
    return scans


DUPLICATE = 0.08   # content.distance below this: the same picture to the eye (a copy, or a moment half a second on)
STEP = 0.5         # candidate moments are this far apart in each clip


def _feat_at(s: content.Scan, t: float) -> dict:
    return s.feats[min(range(len(s.times)), key=lambda i: abs(s.times[i] - t))]


def best_hold(scans: list[content.Scan], d: float, want: dict, taken: set[Path], words: list[dict] | None = None,
              frame: tuple[int, int] = (1920, 1080)) -> tuple[content.Scan, float, float, dict] | None:
    """The stretch of footage that best serves a long shot: its scan, start, score and window descriptor. `words`:
    the titles and captions laid over it (content.words_over): a face under them, or a ground they cannot be read on,
    costs (adudir-66 11-14: 三亚, a white title on bright blinds and a yellow one over a woman's mouth)."""
    best = None
    for s in scans:
        if s.kind != "video" or s.path in taken or s.duration < d + 0.3:
            continue
        for t0 in np.arange(0.15, s.duration - d - 0.1, STEP / 2):
            win = content.window(s, float(t0), float(t0) + d)
            sc = content.hold_score(win, want)
            if want.get("people") is False:
                sc -= 0.8 * min(1.0, win["faces"])  # the reference rested on an empty view
            py = content.crop_y(win, (s.width, s.height), frame)
            win = {**win, "crop_y": py}
            if words:
                over = content.words_over(win, (s.width, s.height), frame, words, py)
                sc = round(sc - over, 4)
                win = {**win, "words_over": over}
            if best is None or sc > best[2]:
                best = (s, round(float(t0), 3), sc, win)
    return best


def words_during(overlays: list[dict], a: float, b: float) -> list[dict]:
    """The titles and captions drawn over [a, b) of the film (the reference's boxes and colours; watermarks are never
    drawn): what footage there must leave readable and must not hide a face under."""
    return [{"box": o["box"], "color": o.get("color")} for o in overlays
            if o.get("draw") and o.get("kind") in ("title", "caption") and o.get("appear", 0) < b and o.get("disappear", 0) > a]


def assign(shots: list[dict], sections: list[dict], scans: list[content.Scan], portrait: bool = False,
           overlays: list[dict] | None = None, frame: tuple[int, int] = (1920, 1080)) -> list[dict]:
    """Which footage each shot shows.

    A hold (a long shot) gets the stretch that best matches what the reference's shot asks for (shot['wish']:
    a calm wide view, sky, no one in front; never a camera looking out of a moving car). Flash shots walk through
    the rest, the least-used clip first, each moment unlike the two shots before it (content.distance), never the
    same clip twice running and never a moment already shown."""
    out: list[dict] = []
    holds: dict[int, tuple] = {}
    taken: set[Path] = set()
    for s in sorted(shots, key=lambda s: -s["duration"]):
        sec = next((x for x in sections if x["start"] - 1e-6 <= s["start"] < x["end"] - 1e-6), None)
        if sec and sec["kind"] == "hold" and s["duration"] > 1.0 and not _black(s):
            want = s.get("wish") or {"scale": "wide", "pace": "calm", "people": False, "orientation": "portrait" if portrait else "landscape"}
            pick = best_hold(scans, s["duration"], want, taken, words_during(overlays or [], s["start"], s["start"] + s["duration"]), frame)
            if pick:
                holds[s["index"]] = pick
                taken.add(pick[0].path)
    shown: dict[Path, list[float]] = {}
    for idx, (sc, t0, _, _) in holds.items():  # a flash shot never shows a moment of a hold's stretch
        d = next(x["duration"] for x in shots if x["index"] == idx)
        shown.setdefault(sc.path, []).extend(float(t) for t in np.arange(t0, t0 + d + 0.01, 0.5))
    uses: dict[Path, int] = {}
    recent: list[dict] = []
    last: Path | None = None
    for s in shots:
        d = s["duration"]
        if _black(s):
            out.append({**s, "src": None, "kind": "black", "in": 0.0})
            continue
        if s["index"] in holds:
            sc, t0, score, win = holds[s["index"]]
            out.append({**s, "src": sc.path, "kind": "video", "in": t0, "hold": True, "pick": {"score": score, **win},
                        "still_footage": win["camera_speed"] < 0.03 and win["flow"] < 0.3, "crop_y": win.get("crop_y", 0.5)})
            last = sc.path
            recent.append(_feat_at(sc, t0 + d / 2))
            continue
        best = None
        # a hold's clip stays out of the three shots on either side of it (the montage would preview or echo it)
        near_hold = {holds[k][0].path for k in holds if abs(k - s["index"]) <= 3}
        flash_words = words_during(overlays or [], s["start"], s["start"] + d)
        for sc in scans:
            if sc.path == last or sc.path in near_hold or (sc.kind == "video" and sc.duration < d + 0.2 + END_MARGIN):
                continue  # a clip shorter than the shot would run out
            times = [0.0] if sc.kind == "still" else list(np.arange(0.2, max(0.21, sc.duration - d - END_MARGIN), STEP))
            for t in times:
                if any(abs(t - u) < 1.5 for u in shown.get(sc.path, [])):
                    continue
                f = _feat_at(sc, t + d / 2)
                ahead = [_feat_at(holds[s["index"] + 1][0], holds[s["index"] + 1][1])] if s["index"] + 1 in holds else []
                novelty = min((content.distance(f, r) for r in recent[-2:] + ahead), default=1.0)
                if novelty < DUPLICATE:
                    continue
                # and unlike anything shown so far, a little: six steering wheels in one montage read as one shot
                seen = min((content.distance(f, r) for r in recent), default=1.0)
                score = min(novelty, 0.3) + 0.5 * min(seen, 0.15) - 0.15 * uses.get(sc.path, 0) \
                    - (0.1 if sc.kind == "still" else 0.0) - (0.2 if sc.landscape == portrait else 0.0)
                if flash_words:  # never a face under a title; words that cannot be read there cost a little (a flash is short)
                    py = content.crop_y(f, (sc.width, sc.height), frame)
                    if content.face_under(f, (sc.width, sc.height), frame, flash_words, py):
                        continue
                    score -= 0.15 * content.words_over(f, (sc.width, sc.height), frame, flash_words, py)
                if best is None or score > best[0]:
                    best = (score, sc, float(t), f, novelty)
        if best is None:  # nothing new enough: the least-used other clip long enough, from its start
            fits = [x for x in scans if x.path != last and (x.kind == "still" or x.duration >= d + END_MARGIN)] \
                or [x for x in scans if x.kind == "still" or x.duration >= d + END_MARGIN] or scans
            sc = min(fits, key=lambda x: (uses.get(x.path, 0), -x.duration))
            best = (0.0, sc, 0.0, _feat_at(sc, 0.0), 0.0)
        _, sc, t, f, novelty = best
        uses[sc.path] = uses.get(sc.path, 0) + 1
        shown.setdefault(sc.path, []).append(t)
        recent.append(f)
        last = sc.path
        out.append({**s, "src": sc.path, "kind": sc.kind, "in": round(t, 3), "novelty": round(novelty, 3),
                    "crop_y": content.crop_y(f, (sc.width, sc.height), frame)})
    return out


def _r(x: float) -> str:
    return f"{x:.6f}".rstrip("0").rstrip(".")


def handles(shots: list[dict], scans: dict[Path, content.Scan]) -> list[str]:
    """Each dissolve or fade the engine can draw from the footage it has: a dissolve plays both clips half its length
    past the cut. A clip without the footage moves its in point; when it cannot, the transition becomes a cut. Returns
    what was changed, for picks.json; sets `transition` on the shots that keep one."""
    notes = []
    for i, s in enumerate(shots):
        tr = s.get("transition_in")
        if not tr:
            continue
        if i == 0:   # the film comes up from black at its very start
            if tr["kind"] == "fade-in" and s["kind"] != "black":
                s["transition"] = {"kind": "fade-in", "duration": tr["duration"]}
            continue
        left, half = shots[i - 1], tr["duration"] / 2
        kind = tr["kind"]
        if kind == "fade-in" or left["kind"] == "black":
            if s["kind"] != "black":
                s["transition"] = {"kind": "fade-in", "duration": tr["duration"]}
            continue
        if kind == "fade-out" or s["kind"] == "black":
            left["fade_out"] = tr["duration"]
            continue
        ok = True
        for side, sh, need_head, need_tail in (("in", s, half, 0.0), ("out", left, 0.0, half)):
            if sh["kind"] != "video":
                continue
            dur = scans[sh["src"]].duration - END_MARGIN
            # to the millisecond, inward: a handle rounded down by a hair is one the engine refuses
            lo, hi = np.ceil(need_head * 1000 - 1e-6) / 1000, np.floor((dur - sh["duration"] - need_tail) * 1000 + 1e-6) / 1000
            if hi < lo:
                ok = False
                break
            if not lo <= sh["in"] <= hi:
                new = float(min(max(sh["in"], lo), hi))
                notes.append(f"shot {sh['index']}: in point {sh['in']} → {new} for the dissolve's {side} side")
                sh["in"] = new
        if ok:
            s["transition"] = {"kind": "dissolve", "duration": tr["duration"]}
        else:
            notes.append(f"shot {s['index']}: the dissolve ({tr['duration']} s) became a cut: a clip has no footage past the cut")
    return notes


def title_assist(bp: dict, shots: list[dict], scans: dict, frame: tuple[int, int]) -> dict[int, list[list[float]]]:
    """Per title (its index among the drawn titles), the stretches of the film where the footage under its box is too
    near its brightness to read it (content.READABLE): there the overlay gives it a shadow; elsewhere it is as the
    reference drew it (adudir-66 11-14: a white title on a pale sky, on snow)."""
    drawn = [o for o in bp["overlays"] if o.get("draw", o.get("kind") != "watermark") and o.get("kind", "title") in ("title", "caption")]
    titles = [o for o in drawn if o.get("kind", "title") == "title"]
    out: dict[int, list[list[float]]] = {}
    for s in shots:
        sc = scans.get(s.get("src"))
        if sc is None:
            continue
        a, b = s["start"], s["start"] + s["duration"]
        win = content.window(sc, float(s.get("in", 0.0)), float(s.get("in", 0.0)) + s["duration"])
        for i, o in enumerate(titles):
            if o.get("stroke") or not (o.get("appear", 0) < b and o.get("disappear", 0) > a):
                continue
            g = content.ground(win, (sc.width, sc.height), frame, o["box"], s.get("crop_y") or 0.5, content.ink_l(o.get("color")))
            if not content.unreadable(g):
                continue
            spans = out.setdefault(i, [])
            if spans and abs(spans[-1][1] - a) < 1e-3:
                spans[-1][1] = round(b, 4)
            else:
                spans.append([round(a, 4), round(b, 4)])
    return out


def overlay_page(bp: dict, texts: list[str], captions: list[str], size: tuple[int, int] = (1920, 1080),
                 assist: dict[int, list[list[float]]] | None = None) -> str:
    W, H = size
    # only titles and captions are ever drawn: a watermark / logo of the reference (draw: false) never is
    drawn = [o for o in bp["overlays"] if o.get("draw", o.get("kind") != "watermark") and o.get("kind", "title") in ("title", "caption")]
    titles = [o for o in drawn if o.get("kind", "title") == "title"]
    spec = []
    for i, o in enumerate(titles):
        x0, y0, x1, y1 = o["box"]
        cycling = len(o.get("changes") or []) >= 3
        spec.append({
            "text": texts[i] if i < len(texts) else "",
            "cx": (x0 + x1) / 2, "cy": (y0 + y1) / 2, "cap": (y1 - y0) * 0.86, "maxW": min(0.9, max((x1 - x0) * 1.6, 0.3)),
            "color": "#%02x%02x%02x" % tuple(o["color"]),
            "stroke": "#%02x%02x%02x" % tuple(o["stroke"]) if o.get("stroke") else None,
            # words in more than one colour: each run's share of the line and its colour (the person's words are
            # split by length in the same shares)
            "runs": [{"share": round((r["x1"] - r["x0"]) / max(1e-6, sum(q["x1"] - q["x0"] for q in o["runs"])), 4),
                      "color": "#%02x%02x%02x" % tuple(r["color"])} for r in o["runs"]] if len(o.get("runs") or []) > 1 else None,
            "appear": o["appear"], "until": o["disappear"], "assist": (assist or {}).get(i, []),
            # a title measured over a montage keeps a second after its last measured frame (it went under a cut or
            # the black end); one found by its edges is up exactly while it was seen
            "linger": 0 if o.get("found_by") == "text" else 1,
            "changes": o.get("changes") or [] if cycling else [],
            "fonts": CYCLE_FONTS if cycling else None,
            "font": None if cycling else ("serif" if i == 0 and o.get("found_by") != "text" else "sans"),
            "final": FINAL_FONT if cycling and o.get("ends_on_black") else None,
        })
    caps = []
    k = 0
    for o in (o for o in drawn if o.get("kind") == "caption"):
        x0, y0, x1, y1 = o["box"]
        for ln in o.get("lines") or []:
            if k >= len(captions):
                break
            bx = ln.get("box") or o["box"]
            caps.append({"text": captions[k], "from": ln["start"], "to": ln["end"], "cx": (x0 + x1) / 2, "cy": (bx[1] + bx[3]) / 2,
                         "px": round(max(0.012, o.get("line_height") or (bx[3] - bx[1])) * H * 0.92, 1),
                         "color": "#%02x%02x%02x" % tuple(ln.get("color") or o["color"]),   # each line its own colour
                         "stroke": "#%02x%02x%02x" % tuple(ln.get("stroke") or o["stroke"]) if (ln.get("stroke") or o.get("stroke")) else None})
            k += 1
    masks = [m for m in bp["masks"] if m["kind"] == "letterbox"]
    data = json.dumps({"titles": spec, "captions": caps, "masks": masks, "duration": bp["source"]["duration"]}, ensure_ascii=False)
    faces = "\n".join(f'  @font-face {{ font-family: "C{i}"; src: local("{f}"), local("{f.replace(" ", "")}"), local("{f.replace(" ", "-")}"); }}'
                      for i, f in enumerate([*CYCLE_FONTS, FINAL_FONT]))
    return f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>overlay · titles, captions and masks from the blueprint</title>
<style>
{faces}
  html, body {{ margin: 0; width: {W}px; height: {H}px; background: transparent; overflow: hidden; }}
  .bar {{ position: absolute; left: 0; right: 0; background: #000; height: 0; }}
  .title {{ position: absolute; transform: translateX(-50%); text-align: center; white-space: nowrap; line-height: 1; opacity: 0;
            paint-order: stroke fill; text-shadow: 0 1px 3px rgba(0,0,0,.4), 0 2px 16px rgba(0,0,0,.35); }}
  .caption {{ position: absolute; left: 4%; right: 4%; text-align: center; white-space: nowrap; line-height: 1.15; opacity: 0;
              font-family: {", ".join(CAPTION_FONTS)}; font-weight: 700; paint-order: stroke fill; }}
  #veil {{ position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse {W * 0.47:.0f}px {H * 0.35:.0f}px at 50% 38%, rgba(0,0,0,.34), rgba(0,0,0,.1) 60%, transparent 85%); }}
</style>
</head>
<body>
<div id="veil"></div>
<div id="layers"></div>
<script type="module">
/* Made by video_reverse/build.py from a blueprint: when each title and caption line comes, how often a title's look
   changes, the masks. Watermarks and logos of the reference are not here: they are never drawn. */
const SPEC = {data};
const W = {W}, H = {H}, STATIC = {json.dumps(STATIC_FONTS)};
/* a dark halo hugging the letters, then a soft one: words read on snow, a pale sky, bright sand (title_assist) */
const ASSIST = '0 0 0.03em rgba(0,0,0,.9), 0 0 0.1em rgba(0,0,0,.75), 0 0.03em 0.4em rgba(0,0,0,.55)';
const CYCLE = {json.dumps([f"C{i}" for i in range(len(CYCLE_FONTS))])}, FINAL = "C{len(CYCLE_FONTS)}";
const root = document.getElementById('layers');
const bars = SPEC.masks.map(() => {{ const t = document.createElement('div'), b = document.createElement('div'); t.className = b.className = 'bar';
  t.style.top = '0'; b.style.bottom = '0'; document.body.insertBefore(b, root); document.body.insertBefore(t, root); return [t, b]; }});
/* the outline drawn under the fill (paint-order): half its width shows round each letter */
const outline = (el, color, px) => {{ if (!color) return; el.style.webkitTextStroke = `${{Math.max(2, px * 0.14).toFixed(1)}}px ${{color}}`; }};
/* a title in several colours: the words cut into the runs' shares by length, each run its colour */
const spans = (s) => {{ const chars = [...s.text]; let at = 0, used = 0;
  return s.runs.map((r, i) => {{ used += r.share; const to = i === s.runs.length - 1 ? chars.length : Math.round(used * chars.length);
    const sp = document.createElement('span'); sp.textContent = chars.slice(at, to).join(''); sp.style.color = r.color; at = to; return sp; }}); }};
const els = SPEC.titles.map((s) => {{ const el = document.createElement('div'); el.className = 'title';
  if (s.runs) el.append(...spans(s)); else el.textContent = s.text;
  el.style.color = s.color; root.append(el); return el; }});
const capEls = SPEC.captions.map((c) => {{ const el = document.createElement('div'); el.className = 'caption'; el.textContent = c.text;
  Object.assign(el.style, {{ color: c.color, fontSize: `${{c.px}}px`, top: `${{c.cy * H - c.px * 0.6}}px` }}); outline(el, c.stroke, c.px);
  if (!c.stroke) el.style.textShadow = '0 1px 3px rgba(0,0,0,.55)'; root.append(el); return el; }});
const fits = new Map();
function measure(family, text, px) {{ const c = document.createElement('canvas').getContext('2d'); c.font = `${{px}}px ${{family}}`;
  const m = c.measureText(text); return {{ w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent }}; }}
function fit(family, s) {{
  const key = family + '|' + s.text; if (fits.has(key)) return fits.get(key);
  const b = measure(family, s.text, 200); let px = 200 * (s.cap * H) / Math.max(1, b.asc);
  if (b.w * px / 200 > s.maxW * W) px = 200 * s.maxW * W / Math.max(1, b.w);
  const m = measure(family, s.text, px), w = m.w;
  /* centred where the reference's words were, kept inside the picture */
  const left = Math.min(W - 0.03 * W - w / 2, Math.max(0.03 * W + w / 2, s.cx * W));
  const r = {{ px, left, top: s.cy * H - (m.desc - m.asc) / 2 - px * 0.8 }}; fits.set(key, r); return r;
}}
function familyAt(s, t) {{
  if (!s.fonts) return STATIC[s.font].join(', ');
  if (s.final && t >= (s.changes.at(-1) ?? s.until)) return FINAL;
  let k = 0; for (const c of s.changes) if (t >= c) k++;
  return CYCLE[k % CYCLE.length];
}}
const film = {{
  ready: (async () => {{
    await Promise.all([...CYCLE, FINAL].map((f) => document.fonts.load(`100px ${{f}}`, 'Welcome')));
    await document.fonts.ready;
  }})(),
  frame(t) {{
    SPEC.masks.forEach((m, i) => {{
      const p = Math.max(0, Math.min(1, (t - m.start) / Math.max(1e-6, m.end - m.start)));
      const e = m.curve === 'ease-in' ? p * p : m.curve === 'ease-out' ? 1 - (1 - p) ** 2 : m.curve === 'ease-in-out' ? (p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2) : p;
      bars[i][0].style.height = `${{(m.top[0] + (m.top[1] - m.top[0]) * e) * H}}px`;
      bars[i][1].style.height = `${{(m.bottom[0] + (m.bottom[1] - m.bottom[0]) * e) * H}}px`;
    }});
    let anyOnPicture = false;
    SPEC.titles.forEach((s, i) => {{
      const el = els[i], on = !!s.text && t >= s.appear && t < s.until + s.linger;
      el.style.opacity = on ? 1 : 0; if (!on) return;
      const fam = familyAt(s, t), f = fit(fam, s);
      Object.assign(el.style, {{ fontFamily: fam, fontSize: `${{f.px}}px`, top: `${{f.top}}px`, left: `${{f.left}}px` }});
      outline(el, s.stroke, f.px);
      /* what lies under it is near its own brightness here: a shadow to read it by (title_assist) */
      el.style.textShadow = !s.stroke && s.assist.some(([a, b]) => t >= a && t < b) ? ASSIST : '';
      if (!s.stroke && !SPEC.masks.some((m) => t >= m.start)) anyOnPicture = true;
    }});
    SPEC.captions.forEach((c, i) => {{ capEls[i].style.opacity = t >= c.from && t < c.to ? 1 : 0; }});
    document.getElementById('veil').style.opacity = anyOnPicture ? 1 : 0;
  }},
}};
window.film = film;
</script>
</body>
</html>
"""


def choose(bp: dict, scans: list[content.Scan]) -> tuple[list[dict], list[str], dict, tuple[int, int]]:
    """Which footage each shot of the blueprint shows (shots), what was moved to make it fit (notes), where a title needs
    a shadow to be read (assist) and the frame's size. The footage is scans of the person's files (here) or of a footage
    analysis (a template's generator: content.scans_from_analysis); nothing here reads a file."""
    W, H = frame_size(bp["source"])
    shots = split_long(bp["shots"], scans, bp.get("music"))
    shots = assign(shots, bp["sections"], scans, H > W, bp.get("overlays") or [], (W, H))
    by_path = {s.path: s for s in scans}
    notes = handles(shots, by_path)
    return shots, notes, title_assist(bp, shots, by_path, (W, H)), (W, H)


def film_html(bp: dict, shots: list[dict], src_of, texts: list[str], music: str | None, size: tuple[int, int]) -> tuple[str, int, float]:
    """composition.html of the chosen shots: (its text, how many clips, its length). `src_of(shot)`: the shot's footage
    as the film names it (assets/footage/…); `music`: the film's music the same way, or None."""
    W, H = size
    duration = bp["source"]["duration"]
    # the reference's frames, on our 30 fps grid: each shot from the frame nearest its start to the next's
    edges = [round(s["start"] * FPS) for s in shots] + [round(duration * FPS)]
    clips = []
    ids: dict[int, str] = {}
    for i, s in enumerate(shots):
        a, b = edges[i], edges[i + 1]
        if b <= a or s["kind"] == "black":
            continue
        d, at = (b - a) / FPS, a / FPS
        src = src_of(s)
        attrs = ""
        cam = s.get("camera") or {}
        if cam.get("source") == "template" and cam.get("loop"):  # the reference's template drew this move: draw it too
            attrs += f' data-adudir-loop="{cam["loop"].split()[0]} {_r(min(10, d))}"'
        elif s.get("hold") and s.get("still_footage") and cam.get("kind") not in (None, "still", "unknown"):
            # the reference's own footage moved here; ours stands still, so a slow push keeps the shot alive
            attrs += f' data-adudir-loop="push-in {_r(min(10, d))}"'
        tr = s.get("transition")
        prev = ids.get(i - 1)
        if tr and tr["kind"] == "dissolve" and prev:
            attrs += f' data-adudir-dissolve-from="{prev}" data-adudir-dissolve-duration="{_r(tr["duration"])}"'
        elif tr and tr["kind"] == "fade-in":
            attrs += f' data-adudir-in="fade {_r(min(10, max(0.05, tr["duration"])))}"'
        if s.get("fade_out"):
            attrs += f' data-adudir-out="fade {_r(min(10, max(0.05, s["fade_out"])))}"'
        ids[i] = f"s{i:02d}"
        # an upright clip in a wide frame is cut where its faces are (content.crop_y), not through the middle
        py = s.get("crop_y", 0.5)
        fit = "object-fit:cover" + (f"; object-position:50% {_r(py * 100)}%" if abs(py - 0.5) > 0.005 else "")
        if s["kind"] == "still":
            clips.append(f'  <img id="s{i:02d}" src="{src}#t=0,{_r(d)}" at="{_r(at)}" style="{fit}"{attrs}>')
        else:
            clips.append(f'  <video id="s{i:02d}" src="{src}#t={_r(s["in"])},{_r(s["in"] + d)}" at="{_r(at)}" volume="0" style="{fit}"{attrs}></video>')
    end = round(duration * FPS) / FPS
    sound = f'<section id="music" title="配乐">\n  <audio id="music-1" src="{music}#t=0,{_r(end)}" at="0"></audio>\n</section>' if music else ""
    title = html.escape(" ".join(t for t in texts if t) or "video_reverse")
    text = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width={W}, height={H}">
<meta name="film-fps" content="{FPS}">
<title>{title}</title>
</head>
<body>
<section id="overlay" title="标题、字幕与遮罩（来自蓝图）">
  <iframe id="overlay-page" src="pages/overlay.html#t=0,{_r(end)}" at="0"></iframe>
</section>
<section id="picture" title="画面（镜头时长与段落来自蓝图）">
{chr(10).join(clips)}
</section>
{sound}
</body>
</html>
"""
    return text, len(clips), end


def picks_of(shots: list[dict], name_of) -> list[dict]:
    """Which footage went where and why (picks.json): `name_of(shot)` names the shot's footage."""
    return [{"shot": s["index"], "ref_shot": s.get("ref_shot", s["index"]), "start": s["start"], "duration": s["duration"],
             "src": name_of(s) if s["src"] is not None else None, "in": s["in"],
             **({"split": s["split"]} if s.get("split") else {}),
             **({"transition": s["transition"]} if s.get("transition") else {}),
             **({"hold_score": s["pick"]["score"], "window": {k: v for k, v in s["pick"].items() if k != "score" and not k.startswith("_")}} if s.get("pick") else {}),
             **({"novelty": s["novelty"]} if "novelty" in s else {})} for s in shots]


def build(bp: dict, footage: Path, texts: list[str], out: Path, music: Path | None, captions: list[str] | None = None) -> dict:
    captions = captions or []
    out.mkdir(parents=True, exist_ok=True)
    (out / "assets" / "footage").mkdir(parents=True, exist_ok=True)
    (out / "pages").mkdir(exist_ok=True)
    scans = pool(footage)
    if not scans:
        raise SystemExit(f"no footage in {footage}")
    shots, notes, assist, (W, H) = choose(bp, scans)
    copied: dict[Path, str] = {}
    for s in shots:
        if s["src"] is not None and s["src"] not in copied:
            dest = out / "assets" / "footage" / s["src"].name.replace(" ", "_")
            if s["src"].suffix.lower() in STILL_EXT and s["src"].stat().st_size > 4_000_000:
                dest = dest.with_suffix(".jpg")
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(s["src"]), "-vf", "scale=2560:-2", "-q:v", "3", str(dest)], check=True)
            elif not dest.exists():
                shutil.copy2(s["src"], dest)
            copied[s["src"]] = f"assets/footage/{dest.name}"
    dest = None
    if music:
        dest = out / "assets" / ("music" + music.suffix.lower())
        shutil.copy2(music, dest)
    film, n_clips, end = film_html(bp, shots, lambda s: copied[s["src"]], texts, f"assets/{dest.name}" if dest else None, (W, H))
    (out / "pages" / "overlay.html").write_text(overlay_page(bp, texts, captions, (W, H), assist))
    (out / "composition.html").write_text(film)
    (out / "blueprint.json").write_text(json.dumps(bp, ensure_ascii=False, indent=2))
    (out / "picks.json").write_text(json.dumps({"picks": picks_of(shots, lambda s: s["src"].name), "notes": notes}, ensure_ascii=False, indent=1))
    n_titles = sum(1 for o in bp["overlays"] if o.get("kind", "title") == "title")
    n_lines = sum(len(o.get("lines") or []) for o in bp["overlays"] if o.get("kind") == "caption")
    return {"ok": True, "project": str(out), "composition": str(out / "composition.html"), "overlay": str(out / "pages" / "overlay.html"),
            "size": [W, H], "fps": FPS, "duration": end, "shots": n_clips,
            "black": sum(1 for s in shots if s["kind"] == "black"),
            "split_holds": sorted({s["ref_shot"] for s in shots if s.get("split")}),
            "transitions": sum(1 for s in shots if s.get("transition")) + sum(1 for s in shots if s.get("fade_out")),
            "titles": {"slots": n_titles, "filled": min(n_titles, len([t for t in texts if t]))},
            "captions": {"lines": n_lines, "filled": min(n_lines, len(captions))},
            "watermarks_drawn": 0, "music": dest.name if dest else None, "notes": notes,
            "footage": sorted({s["src"].name for s in shots if s["src"]})}


def main(argv: list[str] | None = None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="video_reverse build")
    ap.add_argument("blueprint", type=Path)
    ap.add_argument("--assets", "--footage", dest="assets", type=Path, required=True, help="a folder of your clips and photos")
    ap.add_argument("--text", action="append", default=[], help="each title's words, in the blueprint's order")
    ap.add_argument("--caption", action="append", default=[], help="each caption line, in order")
    ap.add_argument("--music", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    from .analyze import load_blueprint
    bp = load_blueprint(a.blueprint)
    print(json.dumps(build(bp, a.assets, a.text, a.out, a.music, a.caption), ensure_ascii=False, indent=1))
    return 0
