# Adapted from rea-video (https://github.com/JuneYaooo/rea-video) @ 3669923, rea_video/motion.py (`_hex` lines 29-31,
# `palette` lines 371-389). Copyright 2026 JuneYaooo. Licensed under the Apache License, Version 2.0 (./LICENSE);
# see ./NOTICE.
# MODIFIED by ADuDir (2026-11-11), per Apache-2.0 §4(b): only these two functions are taken, into a module of their
# own (the rest of motion.py and its imports are not); the function bodies are unchanged.
"""Main colours of a picture and its background colour (rea-video)."""
from __future__ import annotations

import cv2
import numpy as np


def _hex(bgr) -> str:
    b, g, r = (int(x) for x in bgr)
    return f"#{r:02x}{g:02x}{b:02x}"


def palette(bgr: np.ndarray, k: int = 8, min_share: float = 0.01) -> dict:
    """Background colour (most common along the border) and the main colours with their share, as hex."""
    small = cv2.resize(bgr, (96, max(1, int(96 * bgr.shape[0] / bgr.shape[1]))), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    k = min(k, len(np.unique(lab, axis=0)))
    if k < 1:
        return {"background": None, "colours": []}
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0)
    cv2.setRNGSeed(0)  # k-means++ seeding draws from OpenCV's per-thread RNG: fix it so reruns give the same colours
    _, lbl, centers = cv2.kmeans(lab, k, None, crit, 2, cv2.KMEANS_PP_CENTERS)
    lbl = lbl.ravel()
    share = np.bincount(lbl, minlength=k) / len(lbl)
    hexes = [_hex(cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_LAB2BGR)[0, 0]) for c in centers]
    grid = lbl.reshape(small.shape[:2])
    border = np.concatenate([grid[0], grid[-1], grid[:, 0], grid[:, -1]])
    bg = int(np.bincount(border, minlength=k).argmax())
    order = [int(i) for i in np.argsort(-share) if share[i] >= min_share]
    return {"background": hexes[bg], "colours": [{"hex": hexes[i], "share": round(float(share[i]), 2)} for i in order]}

