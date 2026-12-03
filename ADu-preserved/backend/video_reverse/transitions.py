"""Gradual shot changes: dissolves and fades, which measure.cuts (a cut is one frame) cannot see.

A dissolve from picture A to picture B is, frame by frame, (1 − a)·A + a·B with a going from 0 to 1; a fade is the
same with A or B black. So: where the picture a little before and a little after differ a lot but no single frame
step does (no cut), the stretch is tried as such a blend of the frame before it and the frame after it, each frame
getting its own a. It passes one of two ways:

* tight: every frame is close to its blend and the a go up steadily (still pictures, a title card);
* loose, for moving footage: A and B keep moving while they cross, so no frame is exactly a blend of the two ends.
  The blend is judged on blurred frames and loosely, and what decides is the fine detail: two unrelated pictures
  laid over each other carry about (1 − a)² + a² of the edge energy either has alone (half, in the middle), while a
  camera move, however fast or long, keeps its edges. A stretch whose middle keeps no more than DIP of the edge
  energy its two ends would give is a dissolve; one that keeps its edges is the camera moving.

Its ends are then found by fitting a ramp (0, rising straight, 1) to the frames' a: the last frame of A and the first
of B, to a frame or so, however much the footage moves. Measured on small grey frames; the blueprint keeps the
stretch, its kind, its length in frames and in seconds (from the last frame of A to the first of B: the length the
engine's centred dissolve takes).
"""

from __future__ import annotations

import cv2
import numpy as np

SIZE = 96                  # long side of the frames compared
SPAN_S = (0.12, 2.0)       # a dissolve's length: from about 4 frames to 2 seconds
APART = 14.0               # mean grey difference (0–255) of A and B: two different pictures
FIT = 0.12                 # each frame within this share of |A − B| of its blend …
STEP_MAX = 0.45            # … and no single frame step bigger than this share of |A − B| (that is a cut)
LOOSE = 0.35               # moving footage: each frame within this share of |A − B| of its blend, blurred …
DIP = 0.75                 # … and the middle's edge energy at most this share of what its ends would give
BLUR = 2.0                 # the blur (pixels of the small frames) the loose blend is judged on
BLACK = 24


def _small(gray: np.ndarray) -> np.ndarray:
    n, h, w = gray.shape
    s = SIZE / max(h, w)
    size = (max(8, int(round(w * s))), max(8, int(round(h * s))))
    return np.stack([cv2.resize(g, size, interpolation=cv2.INTER_AREA) for g in gray]).astype(np.float32)


def blend_fit(g: np.ndarray, a: int, b: int) -> dict | None:
    """Frames a+1 … b−1 as blends of frame a and frame b: each frame's alpha and how far it is from its blend, judged
    where A and B differ (a card whose words fade out over a still background changes only where the words were)."""
    A, B = g[a], g[b]
    diff = B - A
    where = np.abs(diff) > 10
    if where.mean() < 0.04:
        return None
    apart = float(np.abs(diff[where]).mean())
    if apart < 2 * APART:
        return None
    d = diff[where]
    den = float((d * d).sum()) or 1.0
    G = g[a:b + 1][:, where]           # the frames a … b where A and B differ, one row each
    X = G[1:-1] - G[0]
    al = (X * d).sum(axis=1) / den
    alphas = [float(v) for v in al]
    resid = [float(v) / apart for v in np.abs(X - np.asarray(alphas, np.float32)[:, None] * d).mean(axis=1)]
    steps = [float(v) / apart for v in np.abs(G[1:] - G[:-1]).mean(axis=1)]
    return {"apart": apart, "alphas": alphas, "resid": resid, "max_step": max(steps) if steps else 1.0}


def _good(fit: dict | None) -> bool:
    """A tight blend: every frame on its blend of the two ends, the a rising steadily."""
    if not fit or len(fit["alphas"]) < 2:
        return False
    al = np.array(fit["alphas"])
    rising = np.all(np.diff(al) > -0.08) and al[0] < 0.3 and al[-1] > 0.7 and np.all((al > -0.15) & (al < 1.15))
    return bool(rising and max(fit["resid"]) < FIT and fit["max_step"] < STEP_MAX)


def edge_energy(gray: np.ndarray) -> np.ndarray:
    """Each frame's fine detail: its mean squared Sobel gradient."""
    out = np.empty(len(gray))
    for i, x in enumerate(gray):
        f = x.astype(np.float32)
        gx, gy = cv2.Sobel(f, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(f, cv2.CV_32F, 0, 1, ksize=3)
        out[i] = float((gx * gx + gy * gy).mean())
    return out


def dip(energy: np.ndarray, a: int, b: int) -> float:
    """The middle frames' edge energy over what a straight line between the two ends' would give: about 0.5 for two
    unrelated pictures crossing (or a fade), about 1 for a camera move."""
    n = b - a
    mids = [t for t in range(a + 1, b) if 0.3 <= (t - a) / n <= 0.7] or list(range(a + 1, b))
    if not mids:
        return 1.0
    return float(np.mean([energy[t] / max(1e-6, (1 - (t - a) / n) * energy[a] + (t - a) / n * energy[b]) for t in mids]))


def _loose(fit: dict | None, d: float) -> bool:
    """A blend of moving pictures: the a rising (each frame's a little noisy), every frame near its blend on blurred
    frames, no cut-sized step, and the edges dipping in the middle."""
    if not fit or len(fit["alphas"]) < 2:
        return False
    al = np.array(fit["alphas"])
    k = max(1, len(al) // 4)
    rising = (np.all(np.diff(al) > -0.15) and float(np.mean(al[:k])) < 0.35 and float(np.mean(al[-k:])) > 0.65
              and np.all((al > -0.25) & (al < 1.25)))
    return bool(rising and max(fit["resid"]) < LOOSE and fit["max_step"] < STEP_MAX and d <= DIP)


def ramp(alphas: list[float]) -> tuple[int, int]:
    """The ramp (0, then rising straight, then 1) nearest the a of frames 1 … n: (its last frame at 0, its first at
    1), from 0 (the frame before the first) to n + 1 (the frame after the last)."""
    al = np.asarray(alphas, float)
    n = len(al)
    if n < 1:
        return 0, n + 1
    t = np.arange(1, n + 1, dtype=float)
    s = np.arange(0, n)[:, None, None].astype(float)
    e = np.arange(0, n + 2)[None, :, None].astype(float)
    with np.errstate(divide="ignore", invalid="ignore"):
        model = np.clip((t[None, None, :] - s) / (e - s), 0, 1)
    err = ((model - al) ** 2).sum(axis=2)
    err[e[0, :, 0][None, :] < s[:, 0, 0][:, None] + 2] = np.inf
    i, j = np.unravel_index(int(np.argmin(err)), err.shape)
    return int(i), int(j)


def energy_ends(energy: np.ndarray, a: int, b: int, cuts: set[int]) -> tuple[int, int]:
    """A dissolve's ends from its edge energy: two unrelated pictures crossing carry (1 − a)²·E_A + a²·E_B (+ 2a(1 − a)·C
    where they share detail), a straight on each side, with a rising straight between the ends. The ends whose curve
    fits best near (a, b). Edge energy hardly changes as the camera moves, so these ends do not drift with it the way
    a blend's a does."""
    n = len(energy)
    m = max(3, (b - a) // 3 + 2)
    lo, hi = max(0, a - 2 * m), min(n - 1, b + 2 * m)
    lo = max([lo, *(c for c in cuts if lo < c <= a)])          # never across a cut
    hi = min([hi, *(c - 1 for c in cuts if b <= c - 1 < hi)])
    t = np.arange(lo, hi + 1, dtype=float)
    y = energy[lo:hi + 1] / max(1e-6, float(energy[lo:hi + 1].max()))
    best = None
    for s in range(max(lo, a - m), min(hi, a + m) + 1):
        for e in range(max(s + 2, b - m), min(hi, b + m) + 1):
            al = np.clip((t - s) / (e - s), 0, 1)
            u, v, c = (1 - al) ** 2, al ** 2, 2 * al * (1 - al)
            X = np.stack([u, u * (t - s) / 30, v, v * (t - e) / 30, c], 1)
            coef, *_ = np.linalg.lstsq(X, y, rcond=None)
            r = float(((X @ coef - y) ** 2).sum())
            if best is None or r < best[0]:
                best = (r, s, e)
    return (best[1], best[2]) if best else (a, b)


def black_end(g: np.ndarray, a: int, b: int, after: bool) -> int:
    """A fade's black end: the first frame of the black after it (`after`), or the last of the black before it."""
    n = len(g)
    m = max(3, (b - a) // 3 + 2)
    level = g.reshape(len(g), -1).mean(axis=1)
    if after:
        span = range((a + b) // 2, min(n, b + m))
        floor = min(level[t] for t in span)
        return next(t for t in span if level[t] <= floor + 1.0)
    span = range(max(0, a - m), (a + b) // 2 + 1)
    floor = min(level[t] for t in span)
    return max(t for t in span if level[t] <= floor + 1.0)


def alphas_between(g: np.ndarray, A: int, B: int, lo: int, hi: int) -> list[float] | None:
    """The a of frames lo+1 … hi−1 against frames A and B (which may lie inside: frames outside them get a below 0
    or above 1 only by noise)."""
    diff = g[B] - g[A]
    where = np.abs(diff) > 10
    if where.mean() < 0.04:
        return None
    d = diff[where]
    den = float((d * d).sum()) or 1.0
    if hi - lo < 2:
        return []
    return [float(v) for v in ((g[lo + 1:hi][:, where] - g[A][where]) * d).sum(axis=1) / den]


def refine(g: np.ndarray, a: int, b: int, cuts: set[int], rounds: int = 4) -> tuple[int, int]:
    """The ends again, from the ends found: the a measured against them over the stretch and a few frames past each
    end, a ramp fitted, until the ends stay (the first ends were measured against frames that had moved on)."""
    n = len(g)
    for _ in range(rounds):
        m = max(2, (b - a) // 3)
        lo, hi = max(0, a - m), min(n - 1, b + m)
        lo = max([lo, *(c for c in cuts if lo < c <= a)])          # never past a cut
        hi = min([hi, *(c - 1 for c in cuts if b <= c - 1 < hi)])
        al = alphas_between(g, a, b, lo, hi)
        if not al or len(al) < 3:
            break
        s, e = ramp(al)
        na, nb = lo + s, lo + e
        if (na, nb) == (a, b) or nb - na < 2:
            break
        a, b = na, nb
    return a, b


def find(gray: np.ndarray, fps: float, cut_frames: list[int]) -> list[dict]:
    """Every dissolve or fade: {kind, start, end, frames, duration, fit, dip} (start: its first blended frame, end: the
    first frame of the new picture, in s; frames: blended frames; duration: last frame of A to first of B, in s)."""
    g = _small(gray)
    gb = np.stack([cv2.GaussianBlur(x, (0, 0), BLUR) for x in g])
    energy = edge_energy(gray)
    n = len(g)
    lo, hi = max(3, int(round(SPAN_S[0] * fps))), max(4, int(round(SPAN_S[1] * fps)))
    k = max(2, int(round(0.4 * fps)))
    far = np.zeros(n)
    near = np.zeros(n)
    for t in range(k, n - k):
        big = np.abs(g[t + k] - g[t - k])
        where = big > 10
        far[t] = float(big[where].mean()) if where.mean() >= 0.04 else 0.0
        near[t] = max(float(np.abs(g[t + 1] - g[t])[where].mean()), float(np.abs(g[t] - g[t - 1])[where].mean())) if far[t] else 0.0
    # a cut a judge found where the picture steps no more than on the frames round it is a fade's or dissolve's own
    # step (a judge reads the last frames of a fade to black as a cut): it does not bar a transition there
    step = np.array([0.0, *(float(np.abs(g[i] - g[i - 1]).mean()) for i in range(1, n))])
    cuts = {c for c in cut_frames if 0 < c < n and step[c] > max(6.0, 3.0 * float(np.median(np.r_[step[max(1, c - 4):c], step[c + 1:c + 5]] if c + 1 < n else step[max(1, c - 4):c])))}
    out: list[dict] = []
    t = k
    while t < n - k:
        # a change spread over frames: far apart, every step small
        if far[t] < 1.2 * APART or near[t] > 0.35 * far[t] or any(c in cuts for c in range(t - k, t + k + 1)):
            t += 1
            continue
        best = None
        spans = sorted({min(hi, int(round(lo * 1.3 ** i))) for i in range(40) if lo * 1.3 ** (i - 1) <= hi})
        for span in spans:
            for shift in (0, -span // 4, span // 4):
                a = t - span // 2 - 1 + shift
                b = a + span + 1
                if a < 0 or b >= n or any(a < c <= b for c in cuts):
                    continue
                fit = blend_fit(g, a, b)
                if not _good(fit):
                    fit = blend_fit(gb, a, b)
                    if not _loose(fit, dip(energy, a, b)):
                        continue
                if best is None or (span, -max(fit["resid"])) > (best[0], -max(best[3]["resid"])):
                    best = (span, a, b, fit)
        if best is None:
            t += k
            continue
        span, a, b, fit = best
        # its ends. A first guess from the ramp nearest the frames' a; then, for a fade, its picture side from the a
        # measured against the guessed ends again (the black side does not move) and its black side where the black
        # begins or ends; for a dissolve, from the edge energy (a blend's a drifts with a moving camera, its edge
        # energy does not)
        s0, e0 = ramp((blend_fit(gb, a, b) or fit)["alphas"])
        a, b = a + s0, a + e0
        A_black, B_black = float(g[a].mean()) < BLACK, float(g[b].mean()) < BLACK
        kind = "fade-in" if A_black and not B_black else "fade-out" if B_black and not A_black else "dissolve"
        if kind == "dissolve":
            a, b = energy_ends(energy, a, b, cuts)
        else:
            ra, rb = refine(gb, a, b, cuts)
            a, b = (ra, black_end(g, ra, rb, True)) if kind == "fade-out" else (black_end(g, ra, rb, False), rb)
        if b - a - 1 < 2:
            t += k
            continue
        tight = blend_fit(g, a, b)
        fit = tight if _good(tight) else (blend_fit(gb, a, b) or fit)
        if out and (a + 1) / fps < out[-1]["end"] - 1e-6:  # the same one, found again from a later frame
            t = max(t + 1, b + 1)
            continue
        out.append({"kind": kind, "start": round((a + 1) / fps, 4), "end": round(b / fps, 4), "frames": b - a - 1,
                    "duration": round((b - a) / fps, 4), "fit": round(1 - max(fit["resid"]), 3),
                    "dip": round(dip(energy, a, b), 3)})
        t = max(t + 1, b + 1)
    return out
