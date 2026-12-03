"""Words drawn over the picture, found without reading them: titles, captions, corner marks.

What sets drawn words apart from the picture under them, whatever the footage does: their edges stay exactly where
they are from frame to frame (a hand-held picture's edges never do for long), they are packed in a line (strokes side
by side, a line far wider than tall), and the line keeps its place while what it says changes. So, per frame (every
STEP-th): the strong edges (morphological gradient) that are there also STABLE frames before and after, closed along
the line, and kept as boxes of text shape. Boxes are joined over time into tracks (the same band, overlapping), and a
track's content is followed by its edge map: when it changes, a new line has come (a caption's next line, a title's
next word). What is kept is the measurement only: boxes, times, colours, sizes. No picture and no letters.

Kinds (`classify`): a small mark at the picture's edge is a watermark / logo / UI (never drawn); a centred line low in
the picture that changes several times is a caption track (each line's start and end kept); the rest are titles.

A frame's boxes on one row are one line (`join_row`: by where the still strokes are, not by colour), so a title in
two colours, or with a wide colon in it, is one title; its colours are kept per run of words (`runs`). Words typed in
one by one are one line. A caption track's lines are measured again on every frame of its band (`caption_lines`):
a line holds while its glyph pixels keep their values and edges, and the next line starts where the band's stable
glyph set changes, so lines back to back are never merged and each in and out is to a frame. Colours are measured on
the pixels that keep their colour while the words are settled, less any still picture round them (`word_mask`).
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

STEP = 2               # frames between the frames looked at (at 60 fps: every third)
STABLE = 3             # an edge counts when it is there this many frames before and after too
EDGE = 48              # morphological gradient (0–255) of a stroke
MIN_H, MAX_H = 0.012, 0.10   # a line's height as a share of the picture's height
GAP_S = 0.3            # a track missing this long is a new appearance
SAME = 7               # … and the pixels on them within this (0–255) of each other
CHANGE = 0.45          # edge-map distance (1 − IoU) between looks that means new words …
GROWN = 0.8            # … unless this much of the last look is still there in a bigger one (words typed in)
ROW_GAP = 1.5          # boxes on one row this many heights apart or closer are one line


@dataclass
class Track:
    box: list[float]                                     # union box (fractions x0, y0, x1, y1)
    looks: list[tuple[int, tuple[int, int, int, int]]] = field(default_factory=list)   # (frame, pixel box)

    @property
    def frames(self) -> list[int]:
        return [t for t, _ in self.looks]


def _edges(gray: np.ndarray) -> np.ndarray:
    return cv2.morphologyEx(gray, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > EDGE


def stable_edges(gray: np.ndarray, t: int, cache: dict) -> np.ndarray:
    n = len(gray)
    def e(i: int) -> np.ndarray:
        i = min(max(i, 0), n - 1)
        if i not in cache:
            cache[i] = _edges(gray[i])
        return cache[i]
    a, b, c = (gray[min(max(i, 0), n - 1)].astype(np.int16) for i in (t - STABLE, t, t + STABLE))
    # drawn words keep their pixels exactly; the picture's own edges, however still the camera, shimmer a little
    same = (np.abs(a - b) < SAME) & (np.abs(c - b) < SAME)
    return e(t) & e(t - STABLE) & e(t + STABLE) & same


def line_boxes(stable: np.ndarray, ratio: float = 2.2, min_w: float = 0.04) -> list[tuple[int, int, int, int]]:
    """Boxes (pixels) of text-shaped groups of stable edges in one frame (at least `ratio` times as wide as tall and
    `min_w` of the picture wide: a word or two)."""
    h, w = stable.shape
    joined = cv2.morphologyEx(stable.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((max(2, h // 120), max(5, w // 40)), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(joined, connectivity=8)
    out = []
    for k in range(1, n):
        x, y, bw, bh, _ = stats[k]
        if not (MIN_H * h <= bh <= MAX_H * h) or bw < ratio * bh or bw < min_w * w:
            continue
        dens = float(stable[y:y + bh, x:x + bw].mean())
        if dens < 0.12:
            continue
        out.append((int(x), int(y), int(x + bw), int(y + bh)))
    return out


def join_row(boxes: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int]]:
    """Boxes of one frame that sit on one row as one line: the same height, overlapping in height, a gap of no more
    than ROW_GAP heights between them (a title's words apart, a wide colon or space between them, words in other
    colours). Grouped by where the still strokes are, not by colour."""
    out = [list(b) for b in boxes]
    merged = True
    while merged:
        merged = False
        for i in range(len(out)):
            for j in range(i + 1, len(out)):
                a, b = out[i], out[j]
                ha, hb = a[3] - a[1], b[3] - b[1]
                over = min(a[3], b[3]) - max(a[1], b[1])
                gap = max(a[0], b[0]) - min(a[2], b[2])
                if over >= 0.6 * min(ha, hb) and max(ha, hb) <= 1.6 * min(ha, hb) and gap <= ROW_GAP * max(ha, hb):
                    out[i] = [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])]
                    del out[j]
                    merged = True
                    break
            if merged:
                break
    return [tuple(b) for b in out]


def tracks(gray: np.ndarray, fps: float) -> list[Track]:
    """Text boxes over the film, joined into lines by row (join_row) and into tracks by place."""
    n, h, w = gray.shape
    cache: dict = {}
    found: list[Track] = []
    for t in range(0, n, STEP):
        # a short word (two letters, two characters) is text-shaped only beside the rest of its line: words are
        # taken loosely, joined into rows, and the rows kept that are text-shaped
        rows = join_row(line_boxes(stable_edges(gray, t, cache), ratio=1.2, min_w=0.0))
        for b in (r for r in rows if r[2] - r[0] >= 2.2 * (r[3] - r[1]) and r[2] - r[0] >= 0.04 * w):
            x0, y0, x1, y1 = b
            best = None
            for tr in found:
                if t - tr.looks[-1][0] > 30 * fps:   # a track long gone is not continued
                    continue
                X0, Y0, X1, Y1 = tr.looks[-1][1]   # where it was last seen (its union only grows)
                oy = min(y1, Y1) - max(y0, Y0)
                ox = min(x1, X1) - max(x0, X0)
                if oy > 0.5 * min(y1 - y0, Y1 - Y0) and (ox > 0 or abs((x0 + x1) - (X0 + X1)) < 0.2 * w):
                    best = tr
                    break
            if best is None:
                best = Track([x0 / w, y0 / h, x1 / w, y1 / h])
                found.append(best)
            elif best.looks[-1][0] == t:   # a second box of the same line in this frame: widen the look
                lt, (a0, b0, a1, b1) = best.looks.pop()
                b = (min(a0, x0), min(b0, y0), max(a1, x1), max(b1, y1))
            best.looks.append((t, b))
            bx = best.box
            best.box = [min(bx[0], b[0] / w), min(bx[1], b[1] / h), max(bx[2], b[2] / w), max(bx[3], b[3] / h)]
        if len(cache) > 4 * STABLE + 8:  # keep only the edge maps still needed
            for k in [k for k in cache if k < t - STABLE - 1]:
                del cache[k]
    return [tr for tr in found if len(tr.looks) * STEP / fps >= 0.4]


def lines(tr: Track, gray: np.ndarray, fps: float) -> list[dict]:
    """The track's appearances split where its words change: [{start, end, box}] (seconds, fractions)."""
    n, h, w = gray.shape
    gap = int(round(GAP_S * fps))
    out: list[dict] = []
    prev_map = None
    cur = None
    cache: dict = {}
    for t, b in tr.looks:
        x0, y0, x1, y1 = b
        band = (max(0, int(tr.box[1] * h) - 1), min(h, int(np.ceil(tr.box[3] * h)) + 1))
        m = stable_edges(gray, t, cache)[band[0]:band[1], int(tr.box[0] * w):int(np.ceil(tr.box[2] * w))]
        m = cv2.dilate(m.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0
        new = cur is None or t - cur["_last"] > gap
        if not new and prev_map is not None:
            u = (m | prev_map).sum()
            new = bool(u) and 1 - (m & prev_map).sum() / u > CHANGE
            if new and m.sum() > prev_map.sum() and (m & prev_map).sum() >= GROWN * prev_map.sum():
                new = False   # the words so far all still there, more beside them: typed in, the same line
        if new:
            if cur is not None:
                out.append(cur)
            cur = {"_first": t, "_last": t, "_boxes": [b]}
        else:
            cur["_last"] = t
            cur["_boxes"].append(b)
        prev_map = m
        if len(cache) > 8:
            cache.clear()
    if cur is not None:
        out.append(cur)
    res = []
    for c in out:
        if (c["_last"] - c["_first"] + STEP) / fps < 0.25:  # a flicker while the words change, not a line
            continue
        bx = np.median(np.array(c["_boxes"][len(c["_boxes"]) // 2:], float), axis=0)   # where it ends up (typed in: whole)
        res.append({"start": round(c["_first"] / fps, 4), "end": round(min(n, c["_last"] + STEP) / fps, 4),
                    "box": [round(bx[0] / w, 3), round(bx[1] / h, 3), round(bx[2] / w, 3), round(bx[3] / h, 3)]})
    # two looks of the same words split by a flicker: joined
    merged: list[dict] = []
    for r in res:
        if merged and r["start"] - merged[-1]["end"] < 0.15 and abs(r["box"][2] - r["box"][0] - (merged[-1]["box"][2] - merged[-1]["box"][0])) < 0.02:
            merged[-1]["end"] = r["end"]
        else:
            merged.append(r)
    return merged


LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def settled(start: float, end: float) -> tuple[float, float]:
    """The part of a line's time its words are all there and not yet going: past the first 40% (typed in, popped
    in), before the last 10% (fading out)."""
    d = end - start
    return start + 0.4 * d, end - 0.1 * d


def word_mask(frames: np.ndarray, box: list[float], start: float, end: float, fps: float):
    """The words in a box while they are up: (the box's colours, a median over those frames; which of its pixels are
    words; the box's left edge in pixels), or None. Words' pixels keep their colour over frames spread through the
    time they are up (the picture behind moves; hand-held footage never holds still that long); a still colour that
    reaches the box's edge is a still picture round the words, not them."""
    n, h, w, _ = frames.shape
    x0, y0 = max(0, int(box[0] * w) - 2), max(0, int(box[1] * h) - 2)
    x1, y1 = min(w, int(np.ceil(box[2] * w)) + 2), min(h, int(np.ceil(box[3] * h)) + 2)
    a, b = max(0, int(round(start * fps))), min(n, max(int(round(start * fps)) + 1, int(round(end * fps))))
    if x1 - x0 < 3 or y1 - y0 < 3 or b <= a:
        return None
    ks = sorted({int(round(v)) for v in np.linspace(a, b - 1, min(6, b - a))})
    stack = frames[ks, y0:y1, x0:x1].astype(np.int16)
    still = (stack.max(axis=0) - stack.min(axis=0)).max(axis=2) < 16
    ref = np.median(stack, axis=0).astype(np.uint8)
    q = (ref // 24).astype(np.int32)
    cell = q[..., 0] * 10000 + q[..., 1] * 100 + q[..., 2]
    keep = still.copy()
    for c in np.unique(cell[still]):
        m = (still & (cell == c)).astype(np.uint8)
        k, lab = cv2.connectedComponents(m, connectivity=8)
        edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        for e in edge_labels:
            keep[lab == e] = False
    return ref, keep, x0


def word_pixels(frames: np.ndarray, box: list[float], start: float, end: float, fps: float) -> np.ndarray:
    """The words' pixels (RGB, [k, 3]) in a box while they are up (word_mask)."""
    got = word_mask(frames, box, start, end, fps)
    return got[0][got[1]] if got is not None else np.zeros((0, 3), np.uint8)


RUN_APART = 60         # a run of words whose fill differs this much (RGB distance) from the run before is its own
RUN_MIN = 0.03         # … when it is at least this wide (share of the picture's width)


def runs(frames: np.ndarray, ln: dict, fps: float) -> list[dict]:
    """A line's words split where their fill colour changes, left to right: [{x0, x1, color}] (fractions, RGB).
    One run when the words are all one colour. Each column's fill is its word pixels that are not outline (luma 70
    or more); a run is cut where the fill moves RUN_APART away from the run's for three columns, and runs whose
    words measure alike (fill_and_stroke over all their pixels) are joined again."""
    n, h, w, _ = frames.shape
    got = word_mask(frames, ln["box"], *settled(ln["start"], ln["end"]), fps)
    if got is None:
        return []
    ref, keep, left = got
    lum = ref.astype(np.float32) @ LUMA
    fill = keep & (lum >= 70)
    cols = [(x, np.median(ref[:, x][fill[:, x]].astype(float), axis=0)) for x in range(ref.shape[1]) if fill[:, x].sum() >= 2]
    if not cols:
        return []
    spans = [[cols[0][0], cols[0][0], [cols[0][1]]]]
    pending: list = []
    for x, c in cols[1:]:
        if np.linalg.norm(c - np.median(spans[-1][2], axis=0)) > RUN_APART:
            pending.append((x, c))
            # three columns away from the run: a new one starts (runs measured alike are joined again below)
            if len(pending) >= 3:
                spans.append([pending[0][0], x, [q for _, q in pending]])
                pending = []
            continue
        spans[-1][2] += [q for _, q in pending] + [c]   # a stray column or two: the run goes on
        spans[-1][1] = x
        pending = []

    def colour(a: int, b: int) -> np.ndarray:
        sub = ref[:, a:b + 1][keep[:, a:b + 1]]
        return np.array(fill_and_stroke(sub)["color"], float)

    merged: list[list] = []
    for a, b, _ in spans:
        if merged and ((b - a + 1) / w < RUN_MIN or np.linalg.norm(colour(a, b) - colour(*merged[-1])) <= RUN_APART):
            merged[-1][1] = b
        elif len(merged) == 1 and (merged[0][1] - merged[0][0] + 1) / w < RUN_MIN:
            merged[0][1] = b      # a sliver before the first run: part of it
        else:
            merged.append([a, b])
    return [{"x0": round((left + a) / w, 3), "x1": round((left + b + 1) / w, 3), "color": [int(v) for v in colour(a, b)]} for a, b in merged]


def fill_and_stroke(px: np.ndarray) -> dict:
    """Words' fill colour, and their outline's when they have a dark one, from their pixels. Small words' strokes are
    blended with their outline a pixel or two in, so the fill is what the brightest fifth of them shows and the
    outline what the darkest fifth shows, when that is dark (luma under 70) and well under the fill."""
    if len(px) < 6:
        return {"color": [255, 255, 255], "stroke": None}
    lum = px.astype(np.float32) @ LUMA
    lo = px[lum <= np.percentile(lum, 20)]
    # the fill: the commonest hue of the lighter pixels (a still picture showing between the strokes is fewer; a
    # stroke's blended edge keeps its hue but not its brightness), then the brightest fifth of that hue (the cores)
    light = px[lum >= max(70.0, float(np.percentile(lum, 30)))]
    if len(light) < 6:
        light = px
    lf = light.astype(np.float32)
    chroma = lf - (lf @ LUMA)[:, None]                      # colour less its brightness
    q = np.round(chroma[:, [0, 2]] / 24).astype(np.int32)
    key = q[:, 0] * 1000 + q[:, 1]
    vals, counts = np.unique(key, return_counts=True)
    centre = np.median(chroma[key == vals[np.argmax(counts)]], axis=0)
    hue = light[np.linalg.norm(chroma - centre, axis=1) < 36]
    hl = hue.astype(np.float32) @ LUMA
    color = [int(v) for v in np.median(hue[hl >= np.percentile(hl, 80)], axis=0)]
    dark = [int(v) for v in np.median(lo, axis=0)]
    l_fill, l_dark = float(np.dot(color, LUMA)), float(np.dot(dark, LUMA))
    return {"color": color, "stroke": dark if l_dark < 70 and l_fill - l_dark >= 40 else None}


def colours(frames: np.ndarray, tr: Track | None, ls: list[dict], fps: float) -> dict:
    """The words' fill colour, and their outline's when they have one, over (up to twelve of) their lines."""
    px = [word_pixels(frames, ln["box"], *settled(ln["start"], ln["end"]), fps) for ln in ls[:12]]
    return fill_and_stroke(np.concatenate(px) if px else np.zeros((0, 3), np.uint8))


def classify(tr: Track, ls: list[dict], duration: float) -> str:
    x0, y0, x1, y1 = tr.box
    on = sum(l["end"] - l["start"] for l in ls)
    if (y1 < 0.12 or y0 > 0.9 or x1 < 0.16 or x0 > 0.84) and (x1 - x0) * (y1 - y0) < 0.03:
        return "watermark"
    if (x0 > 0.75 or x1 < 0.25) and (y1 < 0.2 or y0 > 0.8) and (x1 - x0) * (y1 - y0) < 0.02:
        return "watermark"   # a corner's small words: a channel's name under its logo
    if on > 0.6 * duration and (x1 - x0) * (y1 - y0) < 0.01:
        return "watermark"   # a small mark there all film long: a channel's tag, a timecode
    cx = float(np.median([(l["box"][0] + l["box"][2]) / 2 for l in ls])) if ls else (x0 + x1) / 2
    cy = (y0 + y1) / 2
    held = [l["end"] - l["start"] for l in ls]
    if cy > 0.6 and abs(cx - 0.5) < 0.12 and len(ls) >= 3 and float(np.median(held)) >= 0.5:
        return "caption"
    return "title"


def find(frames: np.ndarray, gray: np.ndarray, fps: float) -> list[dict]:
    """Every text track: kind, box, colour (and outline), size, its lines."""
    n, h, w = gray.shape
    out = []
    for tr in tracks(gray, fps):
        ls = lines(tr, gray, fps)
        if not ls:
            continue
        if sum(l["end"] - l["start"] for l in ls) < 0.5:  # a moment's still edge in the footage, not words put there
            continue
        lb = np.array([l["box"] for l in ls], float)  # the box its lines keep (a stray box once joined does not count)
        tr.box = [float(np.percentile(lb[:, 0], 10)), float(np.percentile(lb[:, 1], 10)),
                  float(np.percentile(lb[:, 2], 90)), float(np.percentile(lb[:, 3], 90))]
        kind = classify(tr, ls, n / fps)
        heights = [l["box"][3] - l["box"][1] for l in ls]
        entry = {"kind": kind, "box": [round(v, 3) for v in tr.box], "line_height": round(float(np.median(heights)), 4),
                 "appear": ls[0]["start"], "disappear": ls[-1]["end"], "lines": ls}
        entry.update(colours(frames, tr, ls, fps))
        out.append(entry)
    found = merge_captions(out)
    # a caption track's lines measured again on every frame of its band: each line its own (two lines back to back
    # are not one), each in and out to a frame, each line's colour
    for f in found:
        if f["kind"] != "caption":
            continue
        ls = caption_lines(gray, fps, f["box"])
        if not ls:
            continue
        for ln in ls:
            c = colours(frames, None, [ln], fps)
            ln["color"] = c["color"]
            if c["stroke"]:
                ln["stroke"] = c["stroke"]
        # the track's colour: the one its lines show longest (lines within 48 of each other count as one colour)
        near = lambda a, b: float(np.linalg.norm(np.subtract(a, b, dtype=float))) < 48
        main = max((ln["color"] for ln in ls), key=lambda c: sum(l["end"] - l["start"] for l in ls if near(l["color"], c)))
        f.update(lines=ls, appear=ls[0]["start"], disappear=ls[-1]["end"], color=list(main),
                 line_height=round(float(np.median([l["box"][3] - l["box"][1] for l in ls])), 4))
    # a title's lines: their ends to the frame (looked at every STEP-th frame, and words typed in are text-shaped only
    # once a few are there), and the colour of each run of words in them
    for f in found:
        if f["kind"] != "title":
            continue
        for i, ln in enumerate(f["lines"]):
            lo = f["lines"][i - 1]["end"] if i else 0.0
            hi = f["lines"][i + 1]["start"] if i + 1 < len(f["lines"]) else n / fps
            ln["seen"] = round(ln["end"] - ln["start"], 4)     # how long it was seen, before its ends were pushed out
            ln["start"], ln["end"] = line_ends(gray, ln, fps, lo, hi)
            ln["runs"] = runs(frames, ln, fps)
            ln["ring_still"] = ring_still(frames, ln, fps)
        f["appear"], f["disappear"] = f["lines"][0]["start"], f["lines"][-1]["end"]
    return found


def ring_still(frames: np.ndarray, ln: dict, fps: float) -> float:
    """How much of the picture round a line (a band a line's height wide) keeps its colour while the line is settled:
    near 0 for words over moving footage, near 1 for writing in a still picture (a sign, a bar on a ceiling)."""
    n, h, w, _ = frames.shape
    a, b = settled(ln["start"], ln["end"])
    a, b = int(round(a * fps)), int(round(b * fps))
    b = min(n, max(a + 1, b))
    box = ln["box"]
    x0, y0, x1, y1 = int(box[0] * w), int(box[1] * h), int(np.ceil(box[2] * w)), int(np.ceil(box[3] * h))
    m = int(max(3, (box[3] - box[1]) * h))
    X0, Y0, X1, Y1 = max(0, x0 - m), max(0, y0 - m), min(w, x1 + m), min(h, y1 + m)
    if b - a < 2 or X1 <= X0 or Y1 <= Y0:
        return 0.0
    ks = sorted({int(round(v)) for v in np.linspace(a, b - 1, min(6, b - a))})
    st = frames[ks, Y0:Y1, X0:X1].astype(np.int16)
    still = (st.max(axis=0) - st.min(axis=0)).max(axis=2) < 16
    ring = np.ones(still.shape, bool)
    ring[max(0, y0 - Y0):y1 - Y0, max(0, x0 - X0):x1 - X0] = False
    return round(float(still[ring].mean()), 3) if ring.any() else 0.0


def line_ends(gray: np.ndarray, ln: dict, fps: float, lo: float, hi: float) -> tuple[float, float]:
    """A line's first and last frame, pushed out from those it was seen on while the frames still show its words
    (LINE_KEEP of the stable glyph pixels of its first / last look keep their values), within (lo, hi) s."""
    n, h, w = gray.shape
    x0, y0, x1, y1 = int(ln["box"][0] * w), int(ln["box"][1] * h), int(np.ceil(ln["box"][2] * w)), int(np.ceil(ln["box"][3] * h))
    if x1 - x0 < 3 or y1 - y0 < 3:
        return ln["start"], ln["end"]
    a, b = int(round(ln["start"] * fps)), min(n - 1, int(round(ln["end"] * fps)) - 1)
    lo_f, hi_f = int(round(lo * fps)), min(n - 1, int(round(hi * fps)) - 1)
    cache: dict = {}

    def held(t0: int, step: int, stop: int) -> int:
        m = stable_edges(gray, t0, cache)[y0:y1, x0:x1]
        if m.sum() < 12:
            return t0
        ref = gray[t0, y0:y1, x0:x1].astype(np.int16)
        t = t0
        while (t + step - stop) * step <= 0 and float(((np.abs(gray[t + step, y0:y1, x0:x1].astype(np.int16) - ref) < LINE_TOL)
                                                         & _edges(gray[t + step, y0:y1, x0:x1]))[m].mean()) >= LINE_KEEP:
            t += step
        return t

    a = held(a, -1, max(0, lo_f))
    b = held(b, 1, hi_f)
    return round(a / fps, 4), round((b + 1) / fps, 4)


LINE_KEEP = 0.6        # a caption line is still up while this share of its glyph pixels keep their values and edges
                       # (values alone: on a still, flat background the dark side of a glyph's edge stays dark after
                       # the words go)
LINE_TOL = 14          # … each within this (0–255) of the line's first frame
LINE_IOU = 0.3         # a stable glyph set this unlike the line's (IoU) over the same place: new words came
LINE_MIN_S = 0.2       # a caption line shorter than this is a flicker (a two-word line can last 0.3 s)


def caption_lines(gray: np.ndarray, fps: float, box: list[float]) -> list[dict]:
    """A caption band's lines, every frame looked at: [{start, end, box}] (seconds, the end exclusive; fractions).

    A line starts on a frame whose glyphs (strong edges in the band that keep their values for the next two frames,
    in a text-shaped group near the band's middle) are there; it holds while its glyph pixels keep their values (a cut
    under it changes only the picture round them); it ends on the first frame they do not. Two lines one after the
    other with no gap are told apart when the band's stable glyph set changes while the band stays (`LINE_IOU`), so
    a line that follows another on the very next frame, in another colour or not, is its own. Each line's ends are
    then pushed out while frames still show its glyphs (a frame of it is never left to the line before or after)."""
    n, h, w = gray.shape
    lh = (box[3] - box[1]) * h
    y0, y1 = max(0, int((box[1] - 0.4 * (box[3] - box[1])) * h)), min(h, int(np.ceil((box[3] + 0.4 * (box[3] - box[1])) * h)))
    x0, x1 = max(0, int((box[0] - 0.15) * w)), min(w, int(np.ceil((box[2] + 0.15) * w)))
    Y0, Y1, X0, X1 = max(0, y0 - 2), min(h, y1 + 2), max(0, x0 - 2), min(w, x1 + 2)
    crop = gray[:, Y0:Y1, X0:X1].astype(np.int16)
    E = np.stack([_edges(c.astype(np.uint8)) for c in crop])
    inside = np.zeros(crop.shape[1:], bool)
    inside[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = True
    cx = (box[0] + box[2]) / 2
    kernel = np.ones((max(2, h // 120), max(5, w // 40)), np.uint8)

    def glyphs(t: int):
        """The stable glyph pixels at t (there for t, t+1, t+2) of a text-shaped group, and its box (pixels)."""
        if t + 2 >= n:
            return None
        b = crop[t]
        F = E[t] & E[t + 1] & E[t + 2] & (np.abs(crop[t + 1] - b) < SAME) & (np.abs(crop[t + 2] - b) < SAME) & inside
        k, _, st, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(F.astype(np.uint8), cv2.MORPH_CLOSE, kernel), connectivity=8)
        parts = []
        for i in range(1, k):
            x, y, bw, bh, _ = st[i]
            if 0.5 * lh <= bh <= 1.8 * lh and bw >= 1.3 * bh and F[y:y + bh, x:x + bw].mean() >= 0.12 \
                    and abs((X0 + x + bw / 2) / w - cx) < 0.15:
                parts.append((x, y, x + bw, y + bh))
        if not parts:
            return None
        bx = (min(p[0] for p in parts), min(p[1] for p in parts), max(p[2] for p in parts), max(p[3] for p in parts))
        M = np.zeros_like(F)
        M[bx[1]:bx[3], bx[0]:bx[2]] = True
        M &= F
        return (M, bx) if M.sum() >= 12 else None

    def new_line(t: int, g) -> dict:
        return {"first": t, "last": t, "T": crop[t].copy(), "M": g[0], "core": None, "box": g[1], "count": np.zeros(g[0].shape, int), "seen": 0}

    def agree(c: dict, t: int) -> float:
        M = c["core"] if c["core"] is not None else c["M"]
        return float(((np.abs(crop[t] - c["T"]) < LINE_TOL) & E[t])[M].mean())

    found, cur = [], None
    for t in range(n):
        if cur is not None:
            if agree(cur, t) >= LINE_KEEP:
                g = glyphs(t)
                if g is not None and (g[0] & cur["M"]).sum() < LINE_IOU * (g[0] | cur["M"]).sum() \
                        and float((np.abs(crop[t] - cur["T"]) < LINE_TOL)[g[0]].mean()) < 0.5:
                    found.append(cur)          # other glyphs, stable, where the line was: the next line
                    cur = new_line(t, g)
                    continue
                cur["last"] = t
                cur["count"] += (np.abs(crop[t] - cur["T"]) < LINE_TOL) & E[t] & cur["M"]
                cur["seen"] += 1
                if cur["seen"] >= 6:   # the line's own pixels: those that kept their values (not picture caught at its start)
                    core = cur["M"] & (cur["count"] >= 0.8 * cur["seen"])
                    if core.sum() >= 0.3 * cur["M"].sum():
                        cur["core"] = core
                continue
            found.append(cur)
            cur = None
        g = glyphs(t)
        if g is not None:
            cur = new_line(t, g)
    if cur is not None:
        found.append(cur)
    for c in found:
        while c["first"] > 0 and agree(c, c["first"] - 1) >= LINE_KEEP:
            c["first"] -= 1
        while c["last"] + 1 < n and agree(c, c["last"] + 1) >= LINE_KEEP:
            c["last"] += 1
    kept: list[dict] = []
    for c in sorted(found, key=lambda c: c["last"] - c["first"], reverse=True):   # overlaps: the longer line keeps them
        for k in kept:
            if c["first"] <= k["last"] and k["first"] <= c["last"]:
                if c["first"] < k["first"]:
                    c["last"] = min(c["last"], k["first"] - 1)
                else:
                    c["first"] = max(c["first"], k["last"] + 1)
        if c["last"] >= c["first"]:
            kept.append(c)
    out = []
    for c in sorted(kept, key=lambda c: c["first"]):
        if (c["last"] - c["first"] + 1) / fps < LINE_MIN_S:
            continue
        bx = c["box"]
        out.append({"start": round(c["first"] / fps, 4), "end": round((c["last"] + 1) / fps, 4),
                    "box": [round((X0 + bx[0]) / w, 3), round((Y0 + bx[1]) / h, 3), round((X0 + bx[2]) / w, 3), round((Y0 + bx[3]) / h, 3)]})
    return out


def merge_captions(found: list[dict]) -> list[dict]:
    """Caption tracks in the same low band (a line one row lower when it wraps) are one caption track."""
    caps = sorted([f for f in found if f["kind"] == "caption"], key=lambda f: f["appear"])
    rest = [f for f in found if f["kind"] != "caption"]
    merged: list[dict] = []
    for c in caps:
        m = next((m for m in merged if min(c["box"][3], m["box"][3]) - max(c["box"][1], m["box"][1]) > -0.03), None)
        if m is None:
            merged.append(c)
            continue
        m["lines"] = sorted(m["lines"] + c["lines"], key=lambda l: l["start"])
        m["box"] = [min(m["box"][0], c["box"][0]), min(m["box"][1], c["box"][1]), max(m["box"][2], c["box"][2]), max(m["box"][3], c["box"][3])]
        m["appear"], m["disappear"] = min(m["appear"], c["appear"]), max(m["disappear"], c["disappear"])
    # titles found inside a caption band are its lines seen apart (a short line, a word that pops)
    keep = []
    for f in rest:
        inside = any(f["kind"] == "title" and f["box"][1] >= m["box"][1] - 0.01 and f["box"][3] <= m["box"][3] + 0.01 for m in merged)
        if not inside:
            keep.append(f)
    return merged + keep


def _area(b) -> float:
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def _inter(a, b) -> float:
    return max(0.0, min(a[2], b[2]) - max(a[0], b[0])) * max(0.0, min(a[3], b[3]) - max(a[1], b[1]))


def reconcile(found_overlays: list, found_text: list[dict], fps: float, montage: bool = True) -> list:
    """measure.overlays' boxes and this module's tracks made one list of measure.Overlay.

    What survives the cuts of a montage (measure, method 1) stands when the film has a montage (`montage`: a flash
    section); in a film without one it gives way to the words found here (held phone footage cut back and forth
    survives cuts as well, and its times are the colour's, not the words').
    What measure found by local change inside shots stands where it changes on a steady beat a frame or more apart (a
    font cycling over a montage, which no still-edge test sees); one without that, over words found here, gives way to
    them (their colour and times are measured on the words themselves). Anything taller than a title is the picture
    moving. Changes a frame
    apart are words being typed or animated in, not a font cycling, and are dropped from the cadence. A text track not
    already covered is added: a caption track whole (its lines kept), a title once per line (each a text slot), a
    watermark as a box (never drawn)."""
    from .measure import Overlay  # noqa: PLC0415 (measure imports nothing from here)

    min_every = 2.5 / fps
    texts = [f for f in found_text]
    kept = []
    for o in found_overlays:
        b = o.box
        if _area(b) > 0.12 or b[3] - b[1] > 0.2:
            continue
        supported = any(_inter(b, f["box"]) > 0.3 * min(_area(b), _area(f["box"])) for f in texts)
        cad = [c for c in o.cadence if c["every"] >= min_every and c["count"] >= 3]
        if o.found_by == "local-change" and o.kind != "watermark" and not cad:
            continue
        if o.found_by == "survives-cuts" and o.kind != "watermark" and not montage:
            continue
        if o.changes and not cad:
            o.changes, o.cadence = [], []
        elif cad:
            o.cadence = cad
            o.changes = [t for t in o.changes if any(c["from"] - 1e-6 <= t <= c["to"] + 1e-6 for c in cad)]
        if o.kind == "watermark":
            o.draw, o.changes, o.cadence = False, [], []
        kept.append(o)
    # a caption track takes its band: what measure saw there is its lines
    caps = [f for f in texts if f["kind"] == "caption"]
    kept = [o for o in kept if not any(_inter(o.box, c["box"]) > 0.5 * _area(o.box) for c in caps) or o.kind == "watermark"]
    for f in texts:
        # (a watermark measure found where a title's first words were typed in does not cover the title)
        covered = any(_inter(o.box, f["box"]) > 0.3 * min(_area(o.box), _area(f["box"])) for o in kept if o.kind != "watermark" or f["kind"] != "title")
        if f["kind"] == "caption":
            kept.append(Overlay(box=tuple(f["box"]), color=tuple(f["color"]), appear=f["appear"], disappear=f["disappear"],
                                kind="caption", found_by="text", stroke=tuple(f["stroke"]) if f["stroke"] else None,
                                lines=f["lines"], line_height=f["line_height"]))
        elif covered:
            continue
        elif f["kind"] == "watermark":
            kept.append(Overlay(box=tuple(f["box"]), color=tuple(f["color"]), appear=f["appear"], disappear=f["disappear"],
                                kind="watermark", found_by="text", draw=False))
        else:
            # a short look at plain grey words is writing in the footage (a sign the camera passes); a title that
            # comes for a moment is drawn to be seen: bright, outlined
            c = f["color"]
            loud = f["stroke"] is not None and (max(c) > 230 or max(c) - min(c) > 90)
            plain = max(c) <= 210 and max(c) - min(c) <= 40     # greyish words, neither white nor coloured
            for ln in f["lines"]:
                if ln.get("seen", ln["end"] - ln["start"]) < (0.4 if loud else 1.0):
                    continue
                # grey writing that keeps still with the picture round it is in the picture (a sign, a bar on a
                # ceiling, in a shot held still): words drawn over footage stand still while it moves. (Graphics
                # over a still background are white or coloured, and kept.)
                if plain and ln.get("ring_still", 0.0) >= 0.2:
                    continue
                kept.append(Overlay(box=tuple(ln["box"]), color=tuple(f["color"]), appear=ln["start"], disappear=ln["end"],
                                    kind="title", found_by="text", stroke=tuple(f["stroke"]) if f["stroke"] else None,
                                    line_height=round(ln["box"][3] - ln["box"][1], 4), runs=ln.get("runs") or []))
    order = {"title": 0, "caption": 1, "watermark": 2}
    return sorted(kept, key=lambda o: (order.get(o.kind, 3), round(o.appear, 2), o.box[1]))
