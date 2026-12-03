"""How the camera moves inside a shot, measured with ReelMimic's tracker and ease fitter (third_party/reelmimic, MIT).

Per frame: ReelMimic `camera.estimate` (Shi–Tomasi corners → pyramidal LK → forward–backward check → RANSAC similarity,
verified on the pixels) between neighbouring frames, with corners kept off what is not picture: the bars as they are
on each frame, the titles and watermarks with a margin. Slow moves (an 8 % push over six seconds is ≈ 0.0004 log-scale
a frame, the size of the per-frame noise) drift when the steps are summed, so the shot is also measured k frames at a
time and each k-frame block's steps are corrected to add up to that direct estimate. The trajectory is then described
by ReelMimic `curves.describe_shot`: kind, amount, start and length, and the ease as a GSAP name, a CSS cubic-bezier
and a spring.

What the template needs from that: is the move the footage's own (a pan, a drone, a walk — the person's footage brings
its own) or one a template draws over still footage (a pure scale about the middle, no parallax, a clean ease), and
for the second, the engine's `data-adudir-loop` value (`push-in 6`) and the ease to give it.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

from .frames import WORKERS   # threads tracking shots, processes fitting their eases
from .third_party.reelmimic import camera, curves

STRIDE = 5                 # frames between the direct estimates the per-frame steps are corrected to
MIN_SHOT_S = 0.8           # shorter shots: no move is told
TEMPLATE_MAX_SHIFT = 0.02  # a template push moves the picture this little sideways (frame widths) …
TEMPLATE_MAX_LOCAL = 0.002  # … and leaves almost nothing unexplained (no parallax: every point scales together)
TEMPLATE_MAX_RMSE = 0.06   # … and follows a named ease closely

# engine loop kinds by ReelMimic axis and sign (camera terms: + is right / down / in)
LOOP_KIND = {("x", 1): "pan-right", ("x", -1): "pan-left", ("y", 1): "pan-down", ("y", -1): "pan-up",
             ("z", 1): "push-in", ("z", -1): "pull-out"}


def engine_ease(gsap: str | None) -> str:
    """The nearest of the engine's own eases (adudir-clip-motion.mjs `ease`) to a GSAP name."""
    if not gsap or gsap == "none":
        return "linear"
    if gsap.startswith("back."):
        return "backOut" if gsap.endswith(".out") else "backIn"
    return "inOut" if gsap.endswith(".inOut") else "out" if gsap.endswith(".out") else "in"


def _gray(frames: np.ndarray) -> np.ndarray:
    return np.stack([cv2.cvtColor(f, cv2.COLOR_RGB2GRAY) for f in frames])


def picture_mask(shape: tuple[int, int], rows_a, rows_b, boxes) -> np.ndarray:
    """255 where a corner may be tracked: inside the picture on both frames (bars excluded) and off every overlay."""
    h, w = shape
    m = np.zeros((h, w), np.uint8)
    r0 = int(math.ceil(max(rows_a[0], rows_b[0]) * h)) + 2
    r1 = int(math.floor(min(rows_a[1], rows_b[1]) * h)) - 2
    if r1 - r0 < 8:
        return m
    m[r0:r1] = 255
    for x0, y0, x1, y1 in boxes:
        mx, my = (x1 - x0) * 0.15 + 0.01, (y1 - y0) * 0.4 + 0.01
        m[max(0, int((y0 - my) * h)):int(math.ceil((y1 + my) * h)), max(0, int((x0 - mx) * w)):int(math.ceil((x1 + mx) * w))] = 0
    return m


def _step(g0, g1, mask) -> camera.Step:
    if mask is not None and not mask.any():
        return camera.Step()
    return camera.estimate(g0, g1, mask)


def trajectory(gray: np.ndarray, rows: np.ndarray, boxes, a: int, b: int) -> tuple[dict[str, np.ndarray], float, float]:
    """Cumulative camera position over frames a…b-1 (x, y in frame widths, z log-scale, r radians, all from 0), the
    share of steps that tracked, and the median unexplained motion (frame widths per frame)."""
    n = b - a
    inc = {k: np.zeros(n) for k in "xyzr"}
    ok = np.zeros(n, bool)
    local = []
    for i in range(1, n):
        f = a + i
        s = _step(gray[f - 1], gray[f], picture_mask(gray.shape[1:], rows[f - 1], rows[f], boxes))
        if s.ok:
            inc["x"][i], inc["y"][i], inc["z"][i], inc["r"][i] = s.dx, s.dy, s.dz, s.dr
            ok[i] = True
            local.append(s.local)
    # direct k-frame estimates: the per-frame steps of each block are shifted evenly to add up to them
    for j in range(0, n - 1, STRIDE):
        k = min(j + STRIDE, n - 1)
        if k - j < 2 or not ok[j + 1:k + 1].all():
            continue
        s = _step(gray[a + j], gray[a + k], picture_mask(gray.shape[1:], rows[a + j], rows[a + k], boxes))
        if not s.ok:
            continue
        for key, direct in zip("xyzr", (s.dx, s.dy, s.dz, s.dr)):
            summed = float(inc[key][j + 1:k + 1].sum())
            inc[key][j + 1:k + 1] += (direct - summed) / (k - j)
    traj = {key: np.cumsum(v) for key, v in inc.items()}
    return traj, float(ok[1:].mean()) if n > 1 else 0.0, float(np.median(local)) if local else 0.0


def shot_camera(frames: np.ndarray, a: int, b: int, fps: float, rows: np.ndarray, boxes, gray: np.ndarray | None = None) -> dict | None:
    """The camera move of shot [a, b) (frame indices), or None when the shot is too short or could not be tracked."""
    if (b - a) / fps < MIN_SHOT_S:
        return None
    if gray is None:
        gray = _gray(frames)
    traj, tracked, local = trajectory(gray, rows, boxes, a, b)
    if tracked < 0.5:
        return {"kind": "unknown", "tracked": round(tracked, 3), "source": "footage"}
    return _camera_of(_describe(traj, b - a, fps), tracked, local, a, b, fps)


def _describe(traj: dict[str, np.ndarray], n: int, fps: float) -> dict:
    """ReelMimic's description of one trajectory: kind, amount, timing and the ease fits (the costly part)."""
    return curves.describe_shot(np.arange(n) / fps, {k: traj[k] for k in curves.AXES})


# started as the app starts video_reverse itself (adudir-reverse.mjs pythonArgs: -u -c, the backend first on sys.path;
# the same on Windows' embedded Python, whose ._pth file leaves the current folder off sys.path)
_BOOT = "import sys; sys.path.insert(0, {!r}); from video_reverse.fit_worker import main; main()"
_LIVE: set[subprocess.Popen] = set()   # the fit workers running now: stop_workers() ends them


def stop_workers() -> None:
    """Kill every fit worker this process started (the CLI calls it when it is told to stop)."""
    for p in list(_LIVE):
        try:
            p.kill()
        except OSError:
            pass


def stop_on_term() -> None:
    """Told to stop (adu-motion reverse passes SIGTERM on when a tool call is cancelled): the fit workers end with
    this process at once, then it does, without waiting for the threads still measuring. The CLI's, set once."""
    import signal

    def stop(signum, frame):  # noqa: ARG001
        stop_workers()
        os._exit(128 + signum)

    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, stop)


class _Fitters:
    """Worker processes for the ease fits (fit_worker.py), started before the tracking so their imports overlap it.
    JSON carries the trajectories exactly (a float's repr reads back as the same float): the answers are this
    process's. They end with this process: killed by stop_workers on SIGTERM, and on their own when it is gone (they
    watch their parent; on Windows the closed pipe ends them). Not one starting (a sandbox without child processes,
    a Python that cannot import them) leaves its shots to be fitted here, the same answers, only slower."""

    def __init__(self, k: int):
        backend = str(Path(__file__).resolve().parents[1])
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
        self.procs = []
        for _ in range(k):
            try:
                p = subprocess.Popen([sys.executable, "-u", "-c", _BOOT.format(backend)], stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                                     creationflags=flags)
            except OSError:
                break
            self.procs.append(p)
            _LIVE.add(p)

    def run(self, jobs: list[dict]) -> list[dict | None]:
        """Each job's answer ({"ok": …} or {"error": …}), None where no worker gave one (they are then fitted here).
        Longest shots first, each to the worker with the least to do."""
        out: list[dict | None] = [None] * len(jobs)
        if not self.procs:
            return out
        share: list[list[int]] = [[] for _ in self.procs]
        load = [0] * len(self.procs)
        for i in sorted(range(len(jobs)), key=lambda i: -jobs[i]["n"]):
            w = load.index(min(load))
            share[w].append(i)
            load[w] += jobs[i]["n"]

        def one(w: int) -> None:
            if not share[w]:
                self.procs[w].communicate("")
                return
            try:
                text, _ = self.procs[w].communicate("".join(json.dumps(jobs[i]) + "\n" for i in share[w]), timeout=600)
            except (OSError, subprocess.TimeoutExpired, ValueError):
                self.procs[w].kill()
                return
            for i, line in zip(share[w], text.splitlines()):
                try:
                    out[i] = json.loads(line)
                except ValueError:
                    pass

        with ThreadPoolExecutor(len(self.procs)) as pool:
            list(pool.map(one, range(len(self.procs))))
        return out

    def close(self) -> None:
        for p in self.procs:
            if p.poll() is None:
                p.kill()
            p.wait()
            _LIVE.discard(p)


def shot_cameras(gray: np.ndarray, spans: list[tuple[int, int]], fps: float, rows: np.ndarray, boxes,
                 workers: int = WORKERS) -> list[dict | Exception | None]:
    """shot_camera for every span [a, b) at once, the same answers: the tracking on threads (OpenCV lets go of the
    interpreter while it tracks), the ease fits in worker processes (they would hold it). A shot that fails gives its
    exception in its place."""
    out: list[dict | Exception | None] = [None] * len(spans)
    todo = [i for i, (a, b) in enumerate(spans) if (b - a) / fps >= MIN_SHOT_S]
    if not todo:
        return out
    fitters = _Fitters(min(workers, len(todo))) if workers > 1 and len(todo) > 1 else None
    try:
        def track(i):
            a, b = spans[i]
            try:
                return trajectory(gray, rows, boxes, a, b)
            except Exception as exc:  # noqa: BLE001 — said in the shot's place
                return exc

        with ThreadPoolExecutor(max(1, min(workers, len(todo)))) as pool:
            tracks = dict(zip(todo, pool.map(track, todo)))
        fit = []
        for i in todo:
            r = tracks[i]
            if isinstance(r, Exception):
                out[i] = r
            elif r[1] < 0.5:
                out[i] = {"kind": "unknown", "tracked": round(r[1], 3), "source": "footage"}
            else:
                fit.append(i)
        jobs = [{"n": spans[i][1] - spans[i][0], "fps": fps, "traj": {k: tracks[i][0][k].tolist() for k in curves.AXES}} for i in fit]
        answers = fitters.run(jobs) if fitters else [None] * len(jobs)
    finally:
        if fitters:
            fitters.close()
    for i, job, ans in zip(fit, jobs, answers):
        a, b = spans[i]
        if ans is None:
            try:
                ans = {"ok": _describe(tracks[i][0], b - a, fps)}
            except Exception as exc:  # noqa: BLE001
                out[i] = exc
                continue
        if "ok" in ans:
            out[i] = _camera_of(ans["ok"], tracks[i][1], tracks[i][2], a, b, fps)
        else:
            out[i] = RuntimeError(ans.get("error") or "the ease fit failed")
    return out


def _camera_of(move: dict, tracked: float, local: float, a: int, b: int, fps: float) -> dict:
    amount = move["amount"]
    out: dict = {"moves": move["kind"], "amount": amount, "scale": round(math.exp(amount["z"]), 4),
                 "drift": [round(amount["x"], 4), round(amount["y"], 4)], "tracked": round(tracked, 3),
                 "local": round(local, 5)}
    if "axis" not in move:
        out.update(kind="shake" if "shake" in move["kind"] else "still", source="footage" if "shake" in move["kind"] else "none")
        return out
    axis = move["axis"]
    sign = 1 if amount[axis] > 0 else -1
    kind = LOOP_KIND.get((axis, sign), "roll")
    ease = move.get("ease") or {}
    gsap = ease.get("named")
    out.update({
        "kind": kind, "axis": axis, "start": move.get("start"), "end": move.get("end"), "duration": move.get("duration"),
        "ease": {"gsap": gsap, "css": "cubic-bezier({})".format(", ".join(f"{v:g}" for v in ease["bezier"])) if ease.get("bezier") else None,
                 "engine": engine_ease(gsap), "rmse": ease.get("named_rmse"), "overshoot": ease.get("overshoot")},
        "cut_off": bool(move.get("cut_off")), "lead_in": move.get("lead_in"),
    })
    # A template's push scales the picture about its middle: no sideways travel, no parallax, a clean named curve.
    # Anything else is the footage's own camera (the person's footage brings its own move; the template draws none).
    pure_zoom = axis == "z" and max(abs(amount["x"]), abs(amount["y"])) < TEMPLATE_MAX_SHIFT
    clean = local < TEMPLATE_MAX_LOCAL and (ease.get("named_rmse") or 1) < TEMPLATE_MAX_RMSE
    out["source"] = "template" if pure_zoom and clean else "footage"
    if out["source"] == "template":
        seconds = min(10.0, max(0.2, (b - a) / fps))
        out["loop"] = f"{kind} {seconds:g}"
    return out
