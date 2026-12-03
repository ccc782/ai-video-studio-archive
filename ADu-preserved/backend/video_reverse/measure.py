"""The measurements a blueprint is made of, each on the decoded frames (frames.py).

Times are seconds of the reference (frame / fps); boxes are fractions of the picture (x0, y0, x1, y1).
What the third-party analyzers we compared got wrong on a flash-cut opening is what these are built around
(video-clone comparison 11-11): cuts as short as 2–4 frames are kept (FableCut drops < 0.15 s, rea-video merged
them), cuts are judged only inside the picture that is still visible,
overlays are found by what survives a cut (their colours measured from the pixels, not guessed), and a letterbox is
fitted as a move with a start, an end and a curve.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

BLOCK = 8                 # cut and overlay maps are judged on BLOCK×BLOCK cells
CELL_CHANGED = 18.0       # mean absolute difference (0–255) a cell must change by to count as changed
CUT_SHARE = 0.55          # share of visible cells changed for a cut …
CUT_SPIKE = 0.30          # … and that much above the frames around it (motion inside a shot is not a cut)
BLACK = 28                # a pixel no channel of which is above this is black (bars, a black end card)


CHUNK = 128   # frames taken at a time where a stage converts them (the whole film at once took several times its memory)


def _gray(frames: np.ndarray) -> np.ndarray:
    return frames.astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


# ── letterbox ────────────────────────────────────────────────────────────────────────────────────────────────────

def visible_rows(frames: np.ndarray) -> np.ndarray:
    """[n, 2]: the first and last row (fractions) of the picture that is not black bars, each frame; a frame black
    all through gives (0.5, 0.5). Rows are judged on their middle 70 % (a corner logo or watermark is not picture)."""
    n, h, w, _ = frames.shape
    x0, x1 = int(w * 0.15), int(w * 0.85)
    lit = np.concatenate([(frames[s:s + CHUNK, :, x0:x1].max(axis=3) > BLACK).mean(axis=2)   # [n, h] share of lit
                          for s in range(0, n, CHUNK)]) if n else np.zeros((0, h))           # pixels per row
    out = np.full((n, 2), 0.5, dtype=np.float32)
    for i in range(n):
        rows = np.where(lit[i] > 0.5)[0]
        if len(rows):
            out[i] = (rows[0] / h, (rows[-1] + 1) / h)
    return out


@dataclass
class MaskMove:
    kind: str                 # 'letterbox'
    start: float
    end: float
    top: tuple[float, float]  # bar heights (fractions) at start and end
    bottom: tuple[float, float]
    curve: str                # 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out'
    closes_to: float | None   # the line the bars meet on, when they close
    _from: float = 0.0        # the first frame's time the fit used (for merging a split move)


def letterbox_moves(rows: np.ndarray, fps: float) -> list[MaskMove]:
    """Bars that grow or shrink over a stretch, fitted as one move each (a title passing over them is an outlier)."""
    top, bottom = rows[:, 0], 1 - rows[:, 1]
    bar = np.minimum(top, bottom)
    moving = np.abs(np.gradient(np.convolve(bar, np.ones(5) / 5, mode="same"))) > 0.0015
    moves: list[MaskMove] = []
    i, n = 0, len(bar)
    while i < n:
        if not moving[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and (moving[j + 1] or (j + 3 < n and moving[j + 3])):
            j += 1
        if (j - i + 1) / fps >= 0.4:
            if moves and i / fps - moves[-1].end < 0.6 and np.sign(bar[j] - bar[i]) == np.sign(moves[-1].top[1] - moves[-1].top[0]):
                first = int(round(moves.pop()._from * fps))  # a title over the bars split one move in two
                moves.append(_fit_move(top, bottom, first, j, fps))
            else:
                moves.append(_fit_move(top, bottom, i, j, fps))
        i = j + 1
    return moves


def _fit_move(top: np.ndarray, bottom: np.ndarray, i: int, j: int, fps: float) -> MaskMove:
    t = np.arange(i, j + 1) / fps
    y = (top[i:j + 1] + bottom[i:j + 1]) / 2
    # robust line: fit, drop the points a title over the bars pushed off, fit again
    k, c = np.polyfit(t, y, 1)
    keep = np.abs(y - (k * t + c)) < max(0.01, 2.5 * np.median(np.abs(y - (k * t + c))))
    k, c = np.polyfit(t[keep], y[keep], 1)
    resid = y[keep] - (k * t[keep] + c)
    span = max(1e-6, float(np.ptp(y[keep])))
    curve = "linear" if np.sqrt(np.mean(resid ** 2)) / span < 0.06 else _ease_of(t[keep], y[keep])
    start, end = float(t[0]), float(t[-1])
    if k > 0:  # closing: where it starts from rest and reaches the meeting line
        start, end = max(0.0, -c / k), (0.5 - c) / k if top[j] + bottom[j] > 0.9 else end
    closes = top[j] + bottom[j] > 0.9
    centre = float(top[max(i, j - 3)] / max(1e-6, top[max(i, j - 3)] + bottom[max(i, j - 3)])) if closes else None
    return MaskMove("letterbox", round(float(start), 3), round(float(end), 3),
                    (round(float(top[i]), 3), round(float(top[j]), 3)), (round(float(bottom[i]), 3), round(float(bottom[j]), 3)),
                    curve, round(centre, 3) if centre is not None else None, i / fps)


def _ease_of(t: np.ndarray, y: np.ndarray) -> str:
    p = (t - t[0]) / max(1e-6, t[-1] - t[0])
    v = (y - y[0]) / (y[-1] - y[0]) if y[-1] != y[0] else p
    shapes = {"ease-in": p ** 2, "ease-out": 1 - (1 - p) ** 2, "ease-in-out": np.where(p < 0.5, 2 * p * p, 1 - 2 * (1 - p) ** 2)}
    return min(shapes, key=lambda s: float(np.mean((shapes[s] - v) ** 2)))


# ── cuts ─────────────────────────────────────────────────────────────────────────────────────────────────────────

class _Int16:
    """frames[...] as int16, converted where it is read (f[t], f[t, y0:y1, x0:x1]), never the whole film at once."""

    def __init__(self, frames: np.ndarray):
        self.frames = frames

    def __getitem__(self, key):
        return self.frames[key].astype(np.int16)


def cell_changes(frames: np.ndarray, rows: np.ndarray) -> tuple[np.ndarray, list[np.ndarray]]:
    """Per frame t ≥ 1: the share of visible cells that changed from t−1, and the changed-cell map itself."""
    n, h, w = frames.shape[:3]
    gh, gw = h // BLOCK, w // BLOCK
    share = np.zeros(n, dtype=np.float32)
    maps: list[np.ndarray] = [np.zeros((gh, gw), bool)]
    prev = None
    for s in range(0, n, CHUNK):
        g = _gray(frames[s:s + CHUNK])
        cells = g[:, : gh * BLOCK, : gw * BLOCK].reshape(len(g), gh, BLOCK, gw, BLOCK)
        for k in range(len(g)):
            t = s + k
            if t > 0:
                _cell_step(t, cells[k], prev, rows, gh, share, maps)
            prev = cells[k]
    return share, maps


def _cell_step(t: int, cur: np.ndarray, last: np.ndarray, rows: np.ndarray, gh: int, share: np.ndarray, maps: list) -> None:
    """Frame t against frame t−1 (their grey cells): which cells changed, and their share of the visible rows."""
    d = np.abs(cur - last).mean(axis=(1, 3))
    r0 = int(np.ceil(max(rows[t - 1, 0], rows[t, 0]) * gh)); r1 = int(np.floor(min(rows[t - 1, 1], rows[t, 1]) * gh))
    changed = d > CELL_CHANGED
    maps.append(changed)
    visible = changed[r0:r1] if r1 - r0 >= 2 else changed[0:0]
    share[t] = float(visible.mean()) if visible.size else 0.0


def cuts(share: np.ndarray, fps: float) -> list[float]:
    out = []
    n = len(share)
    for t in range(1, n):
        around = np.concatenate([share[max(1, t - 3):t], share[t + 1:t + 4]])
        base = float(np.median(around)) if len(around) else 0.0
        if share[t] >= CUT_SHARE and share[t] - base >= CUT_SPIKE:
            out.append(round(t / fps, 4))
    return out


# ── overlays (titles) ────────────────────────────────────────────────────────────────────────────────────────────

@dataclass
class Overlay:
    box: tuple[float, float, float, float]
    color: tuple[int, int, int]
    appear: float
    disappear: float
    kind: str = "title"                                  # 'title' | 'watermark' (never drawn by a template)
    changes: list[float] = field(default_factory=list)   # times its glyphs change while it stays (a font cycling)
    cadence: list[dict] = field(default_factory=list)    # stretches of regular change: {from, to, every}
    ends_on_black: bool = False
    found_by: str = "survives-cuts"                      # 'survives-cuts' | 'local-change' | 'text' (text.py)
    draw: bool = True                                    # False for a watermark / logo: measured, never drawn
    stroke: tuple[int, int, int] | None = None           # the words' dark outline, when they have one
    lines: list[dict] = field(default_factory=list)      # a caption track's lines: {start, end, box}
    line_height: float | None = None                     # the words' height (fraction of the picture's)
    runs: list[dict] = field(default_factory=list)       # a title's words by colour, left to right: {x0, x1, color}


def overlays(frames: np.ndarray, cut_times: list[float], fps: float, rows: np.ndarray, maps: list[np.ndarray] | None = None) -> list[Overlay]:
    """Things drawn over the picture, found two ways: pixels that stay the same across cuts while the picture under
    them changes (a title over a montage), and small local changes inside a shot (a title appearing, its glyphs
    changing). Grouped into boxes, each with its colour; then when it is there and when its glyphs change. A small
    box at the picture's edge is a watermark or logo (kind 'watermark': a template never draws it)."""
    n, h, w, _ = frames.shape
    cut_frames = sorted({int(round(c * fps)) for c in cut_times if 1 <= round(c * fps) < n})
    boxes: list[tuple[tuple[int, int, int, int], tuple[int, int, int] | None]] = []
    f = _Int16(frames)   # frames as int16, one at a time (the whole film at once was twice its size again)
    # (1) what survives the cuts
    if len(cut_frames) >= 3:
        survived = [(np.abs(f[t - 1] - f[t]).max(axis=2) < 22) & (f[t - 1].max(axis=2) > 90) for t in cut_frames]
        mask = (np.sum(survived, axis=0) / len(cut_frames)) > 0.35
        lab = cv2.connectedComponentsWithStats(cv2.dilate(mask.astype(np.uint8), np.ones((5, 11), np.uint8)), 8)
        for k in range(1, lab[0]):
            x, y, bw, bh, _ = lab[2][k]
            if bw >= w * 0.04 and bh >= h * 0.02:
                sel = mask[y:y + bh, x:x + bw]
                # its colour from the cuts it actually survived (a logo only over the first montage is not there
                # over the last one)
                there = [t for t, sv in zip(cut_frames, survived) if sv[y:y + bh, x:x + bw][sel].mean() > 0.5] or cut_frames
                samples = np.concatenate([frames[t, y:y + bh, x:x + bw][sel] for t in there[-8:]])
                boxes.append(((x, y, x + bw, y + bh), tuple(int(v) for v in np.median(samples, axis=0)), "survives-cuts"))
    # (2) local changes inside shots: a title appears, its glyphs change
    if maps is not None:
        near_cut = set()
        for t in cut_frames:
            near_cut.update((t - 1, t, t + 1))
        gh, gw = maps[0].shape
        events = []
        for t in range(1, n):
            if t in near_cut:
                continue
            m = maps[t]
            share = float(m.mean())
            if not 0.002 < share < 0.25:
                continue
            # the largest compact group of changed cells: a title is a tight block of change, motion is scattered
            lab = cv2.connectedComponentsWithStats(cv2.dilate(m.astype(np.uint8), np.ones((1, 3), np.uint8)), 8)
            if lab[0] < 2:
                continue
            k = 1 + int(np.argmax(lab[2][1:, 4]))
            x0, y0, bw, bh, area = lab[2][k]
            fill = m[y0:y0 + bh, x0:x0 + bw].mean()
            if bw * bh > 0.15 * gh * gw or fill < 0.3 or bw < 2:
                continue
            events.append((t, (x0 * BLOCK, y0 * BLOCK, (x0 + bw) * BLOCK, (y0 + bh) * BLOCK)))
        for box, ts in _cluster(events):
            if len(ts) < 2:
                continue
            x0, y0, x1, y1 = box
            new = []
            for t in ts:
                d = np.abs(f[t, y0:y1, x0:x1] - f[t - 1, y0:y1, x0:x1]).max(axis=2) > 60
                new.append(frames[t, y0:y1, x0:x1][d])
            px = np.concatenate(new) if new else np.zeros((0, 3), np.uint8)
            if len(px) < 20:
                continue
            q = (px // 24).astype(np.int32)
            key = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]
            vals, counts = np.unique(key, return_counts=True)
            top = vals[np.argmax(counts)]
            boxes.append(((x0, y0, x1, y1), tuple(int(v) for v in np.median(px[key == top], axis=0)), "local-change"))
    out: list[Overlay] = []
    boxes = [(_tighten(frames, b, c), c, by) for b, c, by in boxes if c is not None and max(c) > 60]  # black is the bars' (masks)
    for box, color, by in _merge_lines(_dedupe(boxes)):
        o = _track(frames, box, color, fps, (w, h), cut_frames)
        o.found_by = by
        x0, y0, x1, y1 = o.box
        if (y1 < 0.14 or y0 > 0.86 or x1 < 0.14 or x0 > 0.86) and (x1 - x0) * (y1 - y0) < 0.03:
            o.kind, o.draw = "watermark", False
        out.append(o)
    return sorted(out, key=lambda o: (o.kind != "title", o.box[1]))


def _tighten(frames: np.ndarray, box: tuple[int, int, int, int], color: tuple[int, int, int]) -> tuple[int, int, int, int]:
    """The box shrunk to where its colour actually is, over the frames it shows most."""
    x0, y0, x1, y1 = box
    region = frames[:, y0:y1, x0:x1]
    hits = _near(region, color, 40)
    cover = hits.mean(axis=(1, 2))
    if not cover.any():
        return box
    best = hits[np.argsort(cover)[-max(3, len(cover) // 10):]].mean(axis=0) > 0.3
    ys, xs = np.where(best)
    if len(ys) < 10:
        return box
    return (x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1)


def _merge_lines(boxes):
    """Words of one line (same colour, side by side) are one title."""
    out = []
    for box, color, by in sorted(boxes, key=lambda b: b[0][0]):
        for i, (ob, oc, oby) in enumerate(out):
            oy = min(box[3], ob[3]) - max(box[1], ob[1])
            gap = box[0] - ob[2]
            if oy > 0.5 * min(box[3] - box[1], ob[3] - ob[1]) and gap < 6 * max(box[3] - box[1], ob[3] - ob[1]) \
                    and max(abs(a - b) for a, b in zip(color, oc)) < 40:
                out[i] = ((min(box[0], ob[0]), min(box[1], ob[1]), max(box[2], ob[2]), max(box[3], ob[3])), oc,
                          "survives-cuts" if "survives-cuts" in (by, oby) else oby)
                break
        else:
            out.append((box, color, by))
    return out


def _cluster(events: list[tuple[int, tuple[int, int, int, int]]]) -> list[tuple[tuple[int, int, int, int], list[int]]]:
    groups: list[list] = []
    for t, (x0, y0, x1, y1) in events:
        for g in groups:
            gx0, gy0, gx1, gy1 = g[0]
            ov_y = min(y1, gy1) - max(y0, gy0)
            ov_x = min(x1, gx1) - max(x0, gx0)
            if ov_y > 0.5 * min(y1 - y0, gy1 - gy0) and ov_x > 0:
                g[0] = (min(x0, gx0), min(y0, gy0), max(x1, gx1), max(y1, gy1)); g[1].append(t)
                break
        else:
            groups.append([(x0, y0, x1, y1), [t]])
    return [(g[0], g[1]) for g in groups]


def _dedupe(boxes):
    out = []
    for box, color, by in sorted(boxes, key=lambda b: -(b[0][2] - b[0][0]) * (b[0][3] - b[0][1])):
        dup = False
        for i, (ob, oc, oby) in enumerate(out):
            ix = max(0, min(box[2], ob[2]) - max(box[0], ob[0])); iy = max(0, min(box[3], ob[3]) - max(box[1], ob[1]))
            small = min((box[2] - box[0]) * (box[3] - box[1]), (ob[2] - ob[0]) * (ob[3] - ob[1]))
            if ix * iy > 0.5 * small and color is not None and oc is not None and max(abs(a - b) for a, b in zip(color, oc)) < 40:
                dup = True; break
        if not dup:
            out.append((box, color, by))
    return out


def _near(region: np.ndarray, color: tuple[int, int, int], within: int) -> np.ndarray:
    """Pixels whose every channel is within `within` − 1 of `color` (|x − c| < within), as booleans, any leading shape:
    OpenCV's range test, the same answer as the per-channel difference and many times quicker."""
    flat = np.ascontiguousarray(region).reshape(-1, region.shape[-2], 3)
    c = np.array(color, np.int16)   # as the difference took it (a fractional colour truncated)
    lo, hi = tuple(float(v) for v in c - within + 1), tuple(float(v) for v in c + within - 1)
    return (cv2.inRange(flat, lo, hi) > 0).reshape(region.shape[:-1])


def _color_mask(region: np.ndarray, color: tuple[int, int, int]) -> np.ndarray:
    return _near(region, color, 48)


def _track(frames: np.ndarray, box: tuple[int, int, int, int], color: tuple[int, int, int], fps: float, size: tuple[int, int],
           cut_frames: list[int] | None = None) -> Overlay:
    x0, y0, x1, y1 = box
    n = len(frames)
    w, h = size
    pad_x, pad_y = max(4, (x1 - x0) // 4), max(4, (y1 - y0) // 2)
    X0, Y0, X1, Y1 = max(0, x0 - pad_x), max(0, y0 - pad_y), min(w, x1 + pad_x), min(h, y1 + pad_y)
    masks, cover, ring = [], np.zeros(n), np.zeros(n)
    for t in range(n):
        big = _color_mask(frames[t, Y0:Y1, X0:X1], color)
        inner = big[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0]
        masks.append(inner)
        cover[t] = inner.mean()
        ring[t] = (big.sum() - inner.sum()) / max(1, big.size - inner.size)
    ref = float(np.percentile(cover[cover > 0], 75)) if (cover > 0).any() else 0.0
    # there: enough of its colour inside the box, and much less of it around (a bright sky is not a white title)
    present = (cover > max(0.006, ref * 0.12)) & (ring < cover * 0.5)
    appear, disappear = _longest_run(present, gap=int(round(0.5 * fps)))  # a title does not blink; a bright frame hides it
    # a title that comes in on a cut: the stray frames just before it (a bright shot of its colour) are not it
    window = int(round(0.5 * fps))
    for c in sorted(cut_frames or []):
        if c <= appear:
            continue
        if c > appear + window:
            break
        # where its glyphs are after the cut, over all the faces it cycles through, a little grown: a title whose
        # font changes is still the same title before the cut
        grow = np.ones((3, 3), np.uint8)
        after = cv2.dilate((np.mean([masks[t] for t in range(c, min(n, c + window))], axis=0) > 0.2).astype(np.uint8), grow) > 0
        def iou(m, ref=after):
            m = cv2.dilate(m.astype(np.uint8), grow) > 0
            u = (m | ref).sum()
            return (m & ref).sum() / u if u else 0.0
        if np.mean([iou(masks[t]) for t in range(appear, c)]) < 0.4:
            appear = c  # and look at the next cut too: a run of flash shots before it
    cuts = set(cut_frames or [])
    changes, away = [], 0
    for t in range(max(appear + 1, 1), disappear):
        if not (present[t] and present[t - 1]):
            continue
        inter = (masks[t] & masks[t - 1]).sum(); union = (masks[t] | masks[t - 1]).sum()
        if union and 1 - inter / union > 0.35:
            at_cut = t in cuts or (t - 1) in cuts or (t + 1) in cuts
            away += not at_cut
            changes.append((round(t / fps, 4), at_cut))
    # glyphs that change only where the picture cuts are the picture showing through; one that also changes inside
    # shots is cycling, and then its changes on the cuts are real too
    kept = [c for c, at_cut in changes if away >= 2 or not at_cut]
    return Overlay(box=(round(x0 / w, 3), round(y0 / h, 3), round(x1 / w, 3), round(y1 / h, 3)), color=color,
                   appear=round(appear / fps, 4), disappear=round(disappear / fps, 4), changes=kept,
                   cadence=_cadence(kept), ends_on_black=_on_black(frames[-1], box))


def _longest_run(flags: np.ndarray, gap: int) -> tuple[int, int]:
    best, start, last = (0, 0), None, None
    for t, f in enumerate(flags):
        if f:
            if start is None or t - last > gap + 1:
                start = t
            last = t
            if last + 1 - start > best[1] - best[0]:
                best = (start, last + 1)
    return best


def _split_lines(found: list[Overlay]) -> list[Overlay]:
    return sorted(found, key=lambda o: o.box[1])


def _on_black(frame: np.ndarray, box: tuple[int, int, int, int]) -> bool:
    lit = frame.max(axis=2) > BLACK
    lit[box[1]:box[3], box[0]:box[2]] = False
    return float(lit.mean()) < 0.03


def _cadence(times: list[float]) -> list[dict]:
    """Stretches where changes come at a steady interval (a font cycling every 10 frames, then every 4)."""
    if len(times) < 3:
        return []
    gaps = np.diff(times)
    out, i = [], 0
    while i < len(gaps):
        j = i
        while j + 1 < len(gaps) and abs(gaps[j + 1] - np.median(gaps[i:j + 2])) < 0.045:
            j += 1
        if j - i + 1 >= 2:
            out.append({"from": times[i], "to": times[j + 1], "every": round(float(np.median(gaps[i:j + 1])), 4), "count": j - i + 2})
        i = j + 1
    return out


# ── camera moves inside a shot ───────────────────────────────────────────────────────────────────────────────────

def shot_motion(frames: np.ndarray, a: int, b: int, exclude: list[tuple[float, float, float, float]], fps: float) -> dict | None:
    """Scale and drift from a shot's first frame to its last (ORB features, a similarity transform), sampled on the way
    so the curve can be told: push-in / pull-out / pan, linear or eased. None for shots too short to tell."""
    if (b - a) / fps < 0.8:
        return None
    g = _gray(frames[a:b]).astype(np.uint8)
    h, w = g.shape[1:]
    m = np.full((h, w), 255, np.uint8)
    for x0, y0, x1, y1 in exclude:
        m[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = 0
    for x0, y0, x1, y1 in exclude:  # titles and a margin round them
        mx, my = (x1 - x0) * 0.3, (y1 - y0) * 0.6
        m[max(0, int((y0 - my) * h)):int((y1 + my) * h), max(0, int((x0 - mx) * w)):int((x1 + mx) * w)] = 0
    orb = cv2.ORB_create(1000)
    bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    picks = np.unique(np.linspace(0, len(g) - 1, max(5, int((b - a) / fps / 0.25) + 1)).astype(int))
    feats = [orb.detectAndCompute(g[i], m) for i in picks]
    samples, scale, dx, dy = [(0.0, 1.0, 0.0, 0.0)], 1.0, 0.0, 0.0
    for (i0, (k0, d0)), (i1, (k1, d1)) in zip(zip(picks, feats), zip(picks[1:], feats[1:])):
        if d0 is None or d1 is None:
            return None
        mt = bf.match(d0, d1)
        if len(mt) < 20:
            return None
        p0 = np.float32([k0[x.queryIdx].pt for x in mt]); p1 = np.float32([k1[x.trainIdx].pt for x in mt])
        M, inl = cv2.estimateAffinePartial2D(p0, p1, method=cv2.RANSAC, ransacReprojThreshold=1.5)
        if M is None or inl is None or inl.mean() < 0.3:
            return None
        step = float(np.hypot(M[0, 0], M[1, 0]))
        if not 0.9 < step < 1.1:
            return None  # one step this large is not a camera move inside a shot
        scale *= step; dx += float(M[0, 2]) / w; dy += float(M[1, 2]) / h
        samples.append((i1 / (len(g) - 1), scale, dx, dy))
    p, s = np.array([x[0] for x in samples]), np.array([x[1] for x in samples])
    total, dx, dy = s[-1], samples[-1][2], samples[-1][3]
    # a strong drift is the footage's own camera moving (a pan or a drone); a zoom under it cannot be told apart
    if max(abs(dx), abs(dy)) > 0.12:
        kind = "pan-left" if abs(dx) >= abs(dy) and dx < 0 else "pan-right" if abs(dx) >= abs(dy) else ("pan-up" if dy < 0 else "pan-down")
    else:
        kind = "push-in" if total > 1.02 else "pull-out" if total < 0.98 else ("pan" if max(abs(dx), abs(dy)) > 0.03 else "still")
    v = (s - 1) / (total - 1) if abs(total - 1) > 1e-3 else p
    lin = float(np.mean((v - p) ** 2))
    curve = "linear" if lin < 0.01 else _ease_of(np.concatenate([[0], p]), np.concatenate([[1.0], s]))
    return {"kind": kind, "scale": round(total, 4), "drift": [round(dx, 4), round(dy, 4)], "curve": curve,
            "source": "footage" if kind.startswith("pan") else "footage-or-template"}


def fitted_rows(rows: np.ndarray, moves: list[MaskMove], fps: float) -> np.ndarray:
    """The visible rows with each letterbox move's fitted curve in place of the measured rows while it runs (a title
    passing over the bars makes the measured edge jump; the fitted one moves as the bars do)."""
    out = rows.copy()
    shapes = {"linear": lambda p: p, "ease-in": lambda p: p * p, "ease-out": lambda p: 1 - (1 - p) ** 2,
              "ease-in-out": lambda p: np.where(p < 0.5, 2 * p * p, 1 - 2 * (1 - p) ** 2)}
    for m in moves:
        if m.kind != "letterbox" or m.end <= m.start:
            continue
        f0, f1 = max(0, int(np.floor(m.start * fps))), min(len(rows), int(np.ceil(m.end * fps)) + 1)
        t = np.arange(f0, f1) / fps
        e = shapes.get(m.curve, shapes["linear"])(np.clip((t - m.start) / (m.end - m.start), 0, 1))
        top = m.top[0] + (m.top[1] - m.top[0]) * e
        bottom = m.bottom[0] + (m.bottom[1] - m.bottom[0]) * e
        out[f0:f1, 0] = np.maximum(top, 0.0)
        out[f0:f1, 1] = np.minimum(1 - bottom, 1.0)
        if f1 < len(rows) and m.closes_to is not None and m.top[1] + m.bottom[1] > 0.9:
            out[f1:] = 0.5  # closed: nothing visible after
    return out
