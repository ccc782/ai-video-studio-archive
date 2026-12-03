"""A worker process for camera_motion.shot_cameras: one shot's ease fits (ReelMimic `curves.describe_shot`, plain
Python and SciPy, which keep one interpreter busy) per line of JSON in, one line of JSON out. Started on its own
(`python -c`, the backend put on sys.path), so nothing of the program that asked is imported again."""

from __future__ import annotations

import json
import os
import sys
import threading
import time

import numpy as np

from .third_party.reelmimic import curves


def _plain(x):
    if isinstance(x, np.generic):
        return x.item()
    if isinstance(x, np.ndarray):
        return x.tolist()
    raise TypeError(f"{type(x).__name__} is not JSON")


def describe(job: dict) -> dict:
    """{"n": frames, "fps": …, "traj": {axis: [cumulative position per frame]}} → describe_shot's answer."""
    traj = {k: np.asarray(v, float) for k, v in job["traj"].items()}
    return curves.describe_shot(np.arange(job["n"]) / job["fps"], {k: traj[k] for k in curves.AXES})


def _watch_parent() -> None:
    """Gone with the process that started us: killed outright (SIGKILL), it cannot stop us itself."""
    parent = os.getppid()
    while True:
        time.sleep(0.5)
        if os.getppid() != parent:   # adopted: the parent has ended
            os._exit(0)


def main() -> None:
    if os.name == "posix":
        threading.Thread(target=_watch_parent, daemon=True).start()
    for line in sys.stdin:
        try:
            out = {"ok": describe(json.loads(line))}
        except Exception as exc:  # noqa: BLE001 — that shot's failure, said in its place
            out = {"error": f"{type(exc).__name__}: {exc}"}
        sys.stdout.write(json.dumps(out, default=_plain) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
