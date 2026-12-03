"""Shot boundaries by vote, every judge looking only at the picture that is still visible.

measure.cuts (8×8-cell change share inside the bars) is the authority: what it finds stays, whatever the others say —
it is the one that was built and checked on 2–4-frame flash cuts. Three independent judges can add a boundary it
missed when at least two of them agree within a frame:

- rea-video `detect_shots` (third_party/rea_video, Apache-2.0): HSV-histogram Bhattacharyya distance + pixel change,
  adaptive to local activity, in fast-cut mode (every boundary kept, one frame the shortest shot);
- ReelMimic `looks_like_cut` (third_party/reelmimic, MIT): colour correlation < 0.6 and pixel change together;
- PySceneDetect `ContentDetector` with min_scene_len = 1 (its default of 15 frames drops every flash cut).

Each frame is cropped to its visible rows (the letterbox closing in at the end leaves a band a few cells high, where
the cell share above has nothing left to count), with titles and watermarks painted out, and scaled to one size, so
every judge sees the same picture and none of them is diluted by the black bars.
"""

from __future__ import annotations

import math
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

from .frames import WORKERS
from .third_party.rea_video import shots as rea_shots
from .third_party.reelmimic import camera as rm_camera

THUMB = (96, 54)          # rea-video's thumbnail width; 16:9
SD_SIZE = (192, 108)      # what PySceneDetect looks at
MIN_ROWS = 4              # a band thinner than this many analysis rows shows nothing to judge
SD_THRESHOLD = 27.0       # PySceneDetect's default content threshold


def picture_frames(frames: np.ndarray, rows: np.ndarray, boxes, size: tuple[int, int]) -> tuple[list[np.ndarray | None], np.ndarray]:
    """Each frame's visible rows, overlays painted mid-grey, scaled to `size` (BGR); None where the band is too thin.
    Also the visible height of each frame (fraction)."""
    n, h, w, _ = frames.shape

    def one(t: int) -> np.ndarray | None:
        r0, r1 = int(math.ceil(rows[t, 0] * h)) + 1, int(math.floor(rows[t, 1] * h)) - 1  # off the bars' soft edge
        if r1 - r0 < MIN_ROWS:
            return None
        f = frames[t].copy()
        for x0, y0, x1, y1 in boxes:
            f[int(y0 * h):int(math.ceil(y1 * h)), int(x0 * w):int(math.ceil(x1 * w))] = 128
        return cv2.resize(cv2.cvtColor(f[r0:r1], cv2.COLOR_RGB2BGR), size, interpolation=cv2.INTER_AREA)

    with ThreadPoolExecutor(WORKERS) as pool:   # OpenCV lets go of the interpreter while it scales
        out: list[np.ndarray | None] = list(pool.map(one, range(n)))
    return out, (rows[:, 1] - rows[:, 0]).astype(float)


def rea_track(pics: list[np.ndarray | None], fps: float) -> rea_shots.FrameTrack:
    """rea-video's per-frame track (its `build_track` measurements) on the visible-picture thumbnails."""
    hist_d, pix_d, chg, luma, thumbs, hists = [], [], [], [], [], []
    prev_h = prev_g = None
    for bgr in pics:
        if bgr is None:  # nothing visible: a black frame
            bgr = np.zeros((THUMB[1], THUMB[0], 3), np.uint8)
        g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
        h = rea_shots._hist(bgr)
        if prev_h is None:
            hist_d.append(0.0); pix_d.append(0.0); chg.append(0.0)
        else:
            d = np.abs(g - prev_g)
            hist_d.append(float(cv2.compareHist(prev_h, h, cv2.HISTCMP_BHATTACHARYYA)))
            pix_d.append(float(d.mean() / 255.0))
            thr = max(6.0, 0.35 * float(min(g.std(), prev_g.std())))
            chg.append(float((d > thr).mean()))
        luma.append(float(g.mean()))
        thumbs.append(g.astype(np.uint8))
        hists.append(h)
        prev_h, prev_g = h, g
    return rea_shots.FrameTrack(fps=fps, hist_dist=np.array(hist_d), pix_diff=np.array(pix_d), changed=np.array(chg),
                                luma=np.array(luma), thumbs=thumbs, hists=hists, times=None)


def rea_cuts(pics, fps: float) -> list[int]:
    track = rea_track(pics, fps)
    shots = rea_shots.detect_shots(track, min_shot_s=1 / fps, short_shot_s=1 / fps, fast_cuts=True, dissolve=False)
    return [s.start_frame for s in shots[1:]]


def reelmimic_cuts(pics) -> list[int]:
    out = []
    prev = None
    for t, bgr in enumerate(pics):
        if bgr is None:
            prev = None
            continue
        cur = (rm_camera.hsv_hist(bgr), cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY))
        if prev is not None and rm_camera.looks_like_cut(prev[0], cur[0], prev[1], cur[1]):
            out.append(t)
        prev = cur
    return out


def scenedetect_cuts(pics) -> list[int]:
    try:
        from scenedetect.detectors import ContentDetector
    except ImportError:
        return []
    det = ContentDetector(threshold=SD_THRESHOLD, min_scene_len=1)
    out: list[int] = []
    last = None
    for t, bgr in enumerate(pics):
        if bgr is None:
            last = None
            continue
        if last is not None and last != t - 1:  # a gap (no picture): start the detector afresh
            det = ContentDetector(threshold=SD_THRESHOLD, min_scene_len=1)
        out.extend(int(c) for c in det.process_frame(t, bgr))
        last = t
    return sorted(c for c in set(out) if c > 0)


def vote(authority: list[int], judges: dict[str, list[int]], n: int, near: int = 1) -> tuple[list[int], list[dict]]:
    """Authority frames all stay; another frame joins when two judges agree on it within `near` frames and it is not
    within `near` of a boundary already kept. Returns the frames and, per boundary, who saw it."""
    kept = sorted(set(authority))
    pool = sorted({f for fs in judges.values() for f in fs if 0 < f < n})
    added = []
    for f in pool:
        if any(abs(f - k) <= near for k in kept):
            continue
        who = [name for name, fs in judges.items() if any(abs(f - g) <= near for g in fs)]
        if len(who) >= 2:
            kept.append(f)
            kept.sort()
            added.append(f)
    detail = []
    for f in kept:
        who = [name for name, fs in judges.items() if any(abs(f - g) <= near for g in fs)]
        detail.append({"frame": f, "by": (["measure"] if f in authority else []) + who, "added": f in added})
    return kept, detail


def boundaries(frames: np.ndarray, rows: np.ndarray, boxes, fps: float, authority: list[int]) -> tuple[list[int], list[dict]]:
    small, _ = picture_frames(frames, rows, boxes, THUMB)
    big, _ = picture_frames(frames, rows, boxes, SD_SIZE)
    judges = {"rea-video": rea_cuts(small, fps), "reelmimic": reelmimic_cuts(small), "scenedetect": scenedetect_cuts(big)}
    return vote(authority, judges, len(frames))
