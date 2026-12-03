"""What a picture shows, coarsely, so a template's slots can say what footage they want and the build can pick it.

Per frame: brightness, the share of sky (smooth, light or blue, in the top part), faces (OpenCV's bundled Haar
cascade), colourfulness, texture, a CIELAB histogram (ReelMimic `look`, MIT) and the main colours (rea-video
`palette`, Apache-2.0). Over time (sampled 4× a second): how much the camera moves (ReelMimic `camera.estimate`), how
much moves that the camera does not explain (dense flow once the shake is taken out), and how much of that flow
streams outward from the middle — the road coming at a camera in a moving car, or something driving at the lens.
Neither is a calm view, however much sky shows through the windscreen.

`wish(desc)` turns a reference shot's descriptor into what its slot asks for (wide / close, sky, people, calm or
moving); `hold_score` and `distance` are what the build ranks footage by: the stretch that best matches a long
shot's wish, and flash shots that are never near-duplicates of the shot before.
"""

from __future__ import annotations

import json
import subprocess
import threading
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

try:  # looking at pictures needs OpenCV; choosing among footage already described (a template's generator, run from a
    # footage analysis, adudir.footage-analysis/1) needs only numpy: what follows imports where it is used without them
    import cv2
    from .third_party.rea_video.palette import palette
    from .third_party.reelmimic import camera, look
except ImportError:  # pragma: no cover — the generator's environment
    cv2 = camera = look = palette = None  # type: ignore[assignment]

SAMPLE_FPS = 4.0
WIDTH = 160
GRID = (8, 4)             # tiny Lab picture compared between candidate shots (ReelMimic's fingerprint does the same)
AREA = (16, 9)            # where in the picture: brightness and detail per cell, to see what lies under a title's box
READABLE = 35.0           # words this much brighter or darker (L) than what lies under them read without help
_LOCAL = threading.local()   # shots are described on several threads: OpenCV's cascade is not to be shared by them


def load_cascade(path: Path):
    """An OpenCV cascade read from `path`, which may hold any characters.

    OpenCV opens files itself with the narrow C API: on Windows a path with Chinese in it (an app installed under
    D:\\阿杜导演\\…, 用户反馈 B261120-01) is not found, the classifier stays empty and the first detectMultiScale raises
    `!empty()` — every footage analysis failed. Python reads the file; OpenCV is given its text from memory.
    """
    path = Path(path)
    classifier = cv2.CascadeClassifier()
    storage = cv2.FileStorage(path.read_text(encoding="utf-8"), cv2.FILE_STORAGE_READ | cv2.FILE_STORAGE_MEMORY)
    try:
        classifier.read(storage.getFirstTopLevelNode())
    except cv2.error as exc:
        raise RuntimeError(f"OpenCV cascade could not be read: {path.name}") from exc
    finally:
        storage.release()
    if classifier.empty():
        raise RuntimeError(f"OpenCV cascade could not be read: {path.name}")
    return classifier


def _faces():
    if getattr(_LOCAL, "faces", None) is None:
        _LOCAL.faces = load_cascade(Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml")
    return _LOCAL.faces


def sky_share(bgr: np.ndarray) -> float:
    """Share of the frame that is sky: in the top 55 %, smooth, and light-and-pale or blue, connected to the top edge."""
    h, w = bgr.shape[:2]
    top = bgr[: int(h * 0.55)]
    hsv = cv2.cvtColor(top, cv2.COLOR_BGR2HSV).astype(np.float32)
    hue, sat, val = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    gray = cv2.cvtColor(top, cv2.COLOR_BGR2GRAY).astype(np.float32)
    smooth = cv2.blur(np.abs(cv2.Laplacian(gray, cv2.CV_32F)), (7, 7)) < 14.0  # clouds have soft texture; foliage more
    pale = (val > 0.55) & (sat < 0.30)
    blue = (hue > 180) & (hue < 260) & (sat > 0.15) & (val > 0.35)
    dusk = (val > 0.30) & (sat > 0.25) & ((hue < 45) | (hue > 300))  # an orange or pink evening sky
    sky = cv2.morphologyEx((smooth & (pale | blue | dusk)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # only what touches the top edge: a white van or a lit window lower down is not sky
    n, lab, stats, _ = cv2.connectedComponentsWithStats(sky, connectivity=4)
    keep = np.zeros_like(sky, bool)
    for k in range(1, n):
        if stats[k, 1] <= 1 and stats[k, 4] >= 0.01 * top.size / 3:
            keep |= lab == k
    return float(keep.sum()) / float(h * w)


def frame_features(bgr: np.ndarray) -> dict:
    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    lab = look.lab(bgr)
    b, g, r = (bgr[..., i].astype(np.float32) for i in range(3))
    rg, yb = r - g, 0.5 * (r + g) - b
    colourful = float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))  # Hasler–Süsstrunk
    big = cv2.resize(gray, (w * 2, h * 2), interpolation=cv2.INTER_LINEAR) if w < 320 else gray
    faces = _faces().detectMultiScale(big, scaleFactor=1.15, minNeighbors=5, minSize=(18, 18))
    face_area = max((fw * fh for _, _, fw, fh in faces), default=0) / float(big.shape[0] * big.shape[1])
    grid = cv2.resize(lab, GRID, interpolation=cv2.INTER_AREA) / np.array([100, 128, 128], np.float32)
    bh, bw = big.shape[:2]
    return {
        "brightness": round(float(lab[..., 0].mean()), 2),
        "sky": round(sky_share(bgr), 4),
        "faces": int(len(faces)), "face_area": round(float(face_area), 4),
        "colourful": round(colourful, 2),
        "texture": round(float(np.abs(cv2.Laplacian(gray, cv2.CV_32F)).mean()), 2),
        "_hist": look.normalise(look.hist(lab)), "_grid": grid.ravel(),
        # where: brightness (L, 0–100) and detail per cell, and each face's box (0–1), for a title laid over the picture
        "_lg": cv2.resize(np.ascontiguousarray(lab[..., 0]), AREA, interpolation=cv2.INTER_AREA).astype(np.float32),
        "_tg": cv2.resize(np.abs(cv2.Laplacian(gray, cv2.CV_32F)), AREA, interpolation=cv2.INTER_AREA),
        "_fb": [(x / bw, y / bh, (x + fw) / bw, (y + fh) / bh) for x, y, fw, fh in faces][:6],
    }


def public(f: dict) -> dict:
    return {k: v for k, v in f.items() if not k.startswith("_")}


LOOK_K = 0.8 / np.sqrt(96)   # a look distance (footage analysis) → the mean cell difference of the colour grid it stands for


def distance(a: dict, b: dict) -> float:
    """How different two pictures look (0 = the same): the tiny Lab pictures and the Lab histograms (Wasserstein).
    Described by a footage analysis instead (`_look`: that grid on the footage's own 16 main axes, no histogram): the
    grid's difference from it, doubled for the histogram's share it cannot tell."""
    if "_look" in a and "_look" in b:
        return float(2 * LOOK_K * np.linalg.norm(np.asarray(a["_look"]) - np.asarray(b["_look"])))
    grid = float(np.abs(a["_grid"] - b["_grid"]).mean())
    w = look.wasserstein(a["_hist"], b["_hist"])
    return grid + (w[0] / 100 + (w[1] + w[2]) / 128) / 2


# ── footage over time ───────────────────────────────────────────────────────────────────────────────────────────

@dataclass
class Scan:
    path: Path
    kind: str                  # 'video' | 'still'
    width: int
    height: int
    duration: float
    times: list[float] = field(default_factory=list)
    feats: list[dict] = field(default_factory=list)
    speed: list[float] = field(default_factory=list)    # camera speed per sample (frame widths or log-scale per s)
    local: list[float] = field(default_factory=list)    # motion the camera does not explain, per s
    flow: list[float] = field(default_factory=list)     # dense motion left once the frame's shake is removed (px/sample)
    forward: list[float] = field(default_factory=list)  # of that, how much streams outward from the middle (px/sample)

    @property
    def landscape(self) -> bool:
        return self.width >= self.height


def _probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:stream_side_data=rotation:stream_tags=rotate:format=duration", "-of", "json", str(path)],
                         capture_output=True, text=True).stdout
    d = json.loads(out or "{}")
    s = (d.get("streams") or [{}])[0]
    w, h = int(s.get("width") or 0), int(s.get("height") or 0)
    rot = abs(int(float((s.get("tags") or {}).get("rotate") or next((x.get("rotation") for x in s.get("side_data_list") or [] if "rotation" in x), 0) or 0)))
    if rot in (90, 270):
        w, h = h, w
    return {"w": w, "h": h, "duration": float((d.get("format") or {}).get("duration") or 0)}


def _decode(path: Path, fps: float | None, width: int = WIDTH) -> list[np.ndarray]:
    vf = f"fps={fps},scale={width}:-2" if fps else f"scale={width}:-2"
    p = _probe(path)
    if not p["w"]:
        return []
    h = int(round(width * p["h"] / p["w"] / 2)) * 2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"],
                         capture_output=True).stdout
    n = len(raw) // (width * h * 3)
    return [f for f in np.frombuffer(raw[: n * width * h * 3], np.uint8).reshape(n, h, width, 3)]


FACE_WIDTH = 480    # faces are looked for in a larger picture than the rest (at 160 px a face in sunglasses, turned, or
FACE_FPS = 2.0      # small in a group was missed, and a title went over it: 三亚 11-14), twice a second


def _face_finders():
    if getattr(_LOCAL, "finders", None) is None:
        d = Path(cv2.data.haarcascades)
        _LOCAL.finders = [load_cascade(d / n) for n in ("haarcascade_frontalface_alt2.xml", "haarcascade_profileface.xml")]
    return _LOCAL.finders


def face_boxes(bgr: np.ndarray) -> list[tuple[float, float, float, float]]:
    """Each face in a picture (front or side, either way round), as a box 0–1, at most eight."""
    gray = cv2.equalizeHist(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY))
    h, w = gray.shape
    found = []
    for i, finder in enumerate(_face_finders()):
        for flip in ((False, True) if i == 1 else (False,)):
            g = cv2.flip(gray, 1) if flip else gray
            for x, y, fw, fh in finder.detectMultiScale(g, scaleFactor=1.1, minNeighbors=4, minSize=(max(16, w // 40), max(16, w // 40))):
                x = w - x - fw if flip else x
                found.append((x / w, y / h, (x + fw) / w, (y + fh) / h))
    return found[:8]


def _faces_over_time(path: Path, kind: str) -> tuple[list[float], list[list]]:
    frames = _decode(path, None if kind == "still" else FACE_FPS, FACE_WIDTH)
    if kind == "still":
        frames = frames[:1]
    return [round(i / FACE_FPS, 3) for i in range(len(frames))], [face_boxes(f) for f in frames]


def scan(path: Path, kind: str, faces_hi: bool = True) -> Scan | None:
    """`faces_hi`: faces looked for again in a larger picture (face_boxes) for where titles may go; a footage analysis
    for a template that does not lay words over the footage leaves it (September: its scan costs what it did)."""
    info = _probe(path)
    if not info["w"]:
        return None
    if kind == "still":
        frames = _decode(path, None)[:1]
        if not frames:
            return None
        f = frame_features(frames[0])
        if faces_hi:
            _, boxes = _faces_over_time(path, kind)
            f["_fb"] = (boxes[0] if boxes else []) or f["_fb"]
        return Scan(path, kind, info["w"], info["h"], 0.0, [0.0], [f], [0.0], [0.0], [0.0], [0.0])
    frames = _decode(path, SAMPLE_FPS)
    if len(frames) < 2:
        return None
    s = Scan(path, kind, info["w"], info["h"], info["duration"])
    grays = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in frames]
    for i, f in enumerate(frames):
        s.times.append(round(i / SAMPLE_FPS, 3))
        s.feats.append(frame_features(f))
        if i == 0:
            s.speed.append(0.0); s.local.append(0.0)
        else:
            st = camera.estimate(grays[i - 1], grays[i])
            if st.ok:
                s.speed.append(float(np.sqrt(st.dx ** 2 + st.dy ** 2 + st.dz ** 2 + st.dr ** 2)) * SAMPLE_FPS)
                s.local.append(st.local * SAMPLE_FPS)
            else:  # could not be tracked: something big moved (a whip, a passing car right in front)
                s.speed.append(0.5); s.local.append(0.05)
    s.speed[0], s.local[0] = s.speed[min(1, len(frames) - 1)], s.local[min(1, len(frames) - 1)]
    s.flow, s.forward = _flow(grays)
    ft, fb = _faces_over_time(path, kind) if faces_hi else ([], [])
    if ft:
        for t, f in zip(s.times, s.feats):
            j = min(range(len(ft)), key=lambda k: abs(ft[k] - t))
            f["_fb"] = list({*f["_fb"], *fb[j]})[:8] if fb[j] or f["_fb"] else []
    return s


def _flow(grays: list[np.ndarray]) -> tuple[list[float], list[float]]:
    """Per sample (from the one before): Farneback flow with the frame's median shift taken out (hand shake), its
    median size over the middle band, and its median component pointing away from the middle (things coming at
    the camera, or the camera going forward into the picture)."""
    h, w = grays[0].shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    vx, vy = xx - w / 2, yy - h * 0.45
    norm = np.hypot(vx, vy) + 1e-3
    ux, uy = vx / norm, vy / norm
    band = (yy > h * 0.3) & (yy < h * 0.8)
    flow, forward = [0.0], [0.0]
    for i in range(1, len(grays)):
        f = cv2.calcOpticalFlowFarneback(grays[i - 1], grays[i], None, 0.5, 3, 15, 3, 5, 1.2, 0)
        fx, fy = f[..., 0] - np.median(f[..., 0]), f[..., 1] - np.median(f[..., 1])
        flow.append(float(np.median(np.hypot(fx, fy)[band])))
        forward.append(float(np.median((fx * ux + fy * uy)[band])))
    if len(flow) > 1:
        flow[0], forward[0] = flow[1], forward[1]
    return flow, forward


def window(s: Scan, t0: float, t1: float) -> dict:
    """The descriptor of [t0, t1] of a scan: means, the camera's pace, how steady the picture stays."""
    idx = [i for i, t in enumerate(s.times) if t0 - 1e-6 <= t <= t1 + 1e-6] or [min(range(len(s.times)), key=lambda i: abs(s.times[i] - t0))]
    fs = [s.feats[i] for i in idx]
    mean = lambda k: float(np.mean([f[k] for f in fs]))
    if all("_grid" in f for f in fs):
        grids = np.stack([f["_grid"] for f in fs])
        steady = float(1 - min(1.0, 4 * np.abs(grids - grids.mean(axis=0)).mean()))
    else:  # described by a footage analysis: how far each moment's look strays from the stretch's own
        ls = np.stack([np.asarray(f["_look"], float) for f in fs])
        steady = float(1 - min(1.0, 4 * LOOK_K * np.linalg.norm(ls - ls.mean(axis=0), axis=1).mean()))
    return {
        "brightness": round(mean("brightness"), 2), "sky": round(mean("sky"), 4), "faces": round(mean("faces"), 2),
        "face_area": round(mean("face_area"), 4), "colourful": round(mean("colourful"), 2), "texture": round(mean("texture"), 2),
        "camera_speed": round(float(np.median([s.speed[i] for i in idx])), 4),
        "local_motion": round(float(np.median([s.local[i] for i in idx])), 4),
        "flow": round(float(np.median([s.flow[i] for i in idx])), 3),
        "forward": round(float(np.median([s.forward[i] for i in idx])), 3),
        "steadiness": round(steady, 3),
        "landscape": s.landscape,
        **({"_lg": np.mean([f["_lg"] for f in fs], axis=0), "_tg": np.mean([f["_tg"] for f in fs], axis=0)} if all("_lg" in f for f in fs) else {}),
        "_fb": [b for f in fs for b in f.get("_fb", [])][:32],
    }


def crop_y(win: dict, src: tuple[int, int], frame: tuple[int, int]) -> float:
    """Where a source taller than the frame is cut (object-position y, 0 top … 1 bottom; 0.5 the middle): with faces,
    so that they sit a little above the frame's middle — an upright clip in a wide frame cut through the middle keeps
    a chest and loses the head (三亚 11-14). Without faces, or when nothing is cut away up and down: the middle."""
    (sw, sh), (fw, fh) = src, frame
    k = max(fw / sw, fh / sh)
    spare = sh * k - fh
    faces = win.get("_fb") or []
    if spare <= 1 or not faces:
        return 0.5
    cy = float(np.median([(b[1] + b[3]) / 2 for b in faces]))
    return round(min(1.0, max(0.0, (cy * sh * k - 0.4 * fh) / spare)), 3)


def scans_from_analysis(analysis: dict) -> list[Scan]:
    """The person's footage as a footage analysis (adudir.footage-analysis/1, made on their machine) describes it: the
    scans a template's generator picks from — the same picking as a build here, from numbers only. A clip's path is
    its analysis name (c001.mov: its file stays on the person's machine). With `layout` (asked by a template that lays
    words over the footage): where its faces are and how bright each part is, for the titles."""
    out: list[Scan] = []
    for c in analysis.get("clips") or []:
        rate, n = float(c.get("rate") or 4), int(c.get("n") or 0)
        ser = c.get("series") or {}
        if n < 2 or not c.get("width") or not c.get("height"):
            continue
        dup = c.get("dup")
        if dup:   # the same shot taken again: the kept one serves (the analysis says which)
            continue
        col = lambda k, i: float((ser.get(k) or [0] * n)[min(i, len(ser.get(k) or [0]) - 1)]) / 1000
        look = c.get("look") or {}
        lrate, lv = float(look.get("rate") or 2), look.get("v") or []
        lay = c.get("layout") or {}
        yrate = float(lay.get("rate") or 2)
        s = Scan(Path(c["name"]), "video", int(c["width"]), int(c["height"]), float(c.get("video_duration") or c["duration"]))
        for i in range(n):
            t = round(i / rate, 3)
            f = {"brightness": col("bright", i), "sky": col("sky", i), "faces": col("faces", i), "face_area": col("face_area", i),
                 "colourful": col("colour", i), "texture": col("texture", i), "_fb": []}
            if lv:
                f["_look"] = np.asarray(lv[min(len(lv) - 1, int(round(t * lrate)))], float) / 1000
            if lay.get("bright"):
                j = min(len(lay["bright"]) - 1, int(round(t * yrate)))
                f["_lg"] = np.asarray(lay["bright"][j], float).reshape(3, 4) / 10
                f["_tg"] = np.asarray(lay["detail"][j], float).reshape(3, 4) / 10
                f["_fb"] = [tuple(v / 1000 for v in b) for b in (lay.get("faces") or [[]] * (j + 1))[j]]
            s.times.append(t)
            s.feats.append(f)
            s.speed.append(col("cam", i)); s.local.append(col("local", i)); s.flow.append(col("flow", i)); s.forward.append(col("forward", i))
        for a, b in ((x.get("from", 0), x.get("to", 0)) for x in c.get("flags") or []):   # too blurred to show: left out
            for i, t in enumerate(s.times):
                if a <= t <= b:
                    s.feats[i]["brightness"] = -1.0
        out.append(s)
    return out


def _on_source(box, src: tuple[int, int], frame: tuple[int, int], py: float = 0.5):
    """A box of the frame (0–1) as a box of a source filling it (object-fit: cover, centred across, cut at object-position
    y `py` up and down), 0–1 of the source."""
    (sw, sh), (fw, fh) = src, frame
    k = max(fw / sw, fh / sh)
    ox, oy = (fw - sw * k) / 2, (fh - sh * k) * py
    x0, y0, x1, y1 = box
    return ((x0 * fw - ox) / (sw * k), (y0 * fh - oy) / (sh * k), (x1 * fw - ox) / (sw * k), (y1 * fh - oy) / (sh * k))


def ink_l(color) -> float:
    """Words' brightness on L's 0–100 (from their sRGB colour)."""
    r, g, b = (float(v) for v in (color or (255, 255, 255)))
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 2.55


def ground(win: dict, src: tuple[int, int], frame: tuple[int, int], box, py: float = 0.5, ink: float | None = None) -> tuple[float, float, float] | None:
    """What lies under a box of the frame in a stretch of footage: its brightness (L, 0–100), its detail, and the share
    of it (by cell) too near `ink` (the words' brightness) to read them there — a mean hides snow beside dark rock under
    the same white title (理小路 11-14: mean 56 against 97, half the words gone on the snow). None: out of the picture."""
    if "_lg" not in win:
        return None
    gh, gw = np.asarray(win["_lg"]).shape      # 9 × 16 from a scan here; 3 × 4 from a footage analysis's layout
    x0, y0, x1, y1 = _on_source(box, src, frame, py)
    c0, c1 = max(0, int(np.floor(x0 * gw))), min(gw, int(np.ceil(x1 * gw)))
    r0, r1 = max(0, int(np.floor(y0 * gh))), min(gh, int(np.ceil(y1 * gh)))
    if c1 <= c0 or r1 <= r0:
        return None
    cells = np.asarray(win["_lg"])[r0:r1, c0:c1]
    close = float((np.abs(cells - ink) < READABLE).mean()) if ink is not None else 0.0
    return float(cells.mean()), float(np.asarray(win["_tg"])[r0:r1, c0:c1].mean()), close


def unreadable(g: tuple[float, float, float] | None) -> bool:
    """Words over this ground want help to be read (a shadow): a quarter of it near their brightness, or very busy."""
    return g is not None and (g[2] >= 0.25 or g[1] >= 24.0)


def face_under(win: dict, src: tuple[int, int], frame: tuple[int, int], words: list[dict], py: float = 0.5) -> bool:
    """A face under (or just round) any of the words' boxes."""
    for w in words:
        x0, y0, x1, y1 = _on_source(w["box"], src, frame, py)
        px, py_ = 0.06 * (x1 - x0), 0.25 * (y1 - y0)
        if any(fx0 < x1 + px and x0 - px < fx1 and fy0 < y1 + py_ and y0 - py_ < fy1 for fx0, fy0, fx1, fy1 in win.get("_fb") or []):
            return True
    return False


def words_over(win: dict, src: tuple[int, int], frame: tuple[int, int], words: list[dict], py: float = 0.5) -> float:
    """How badly a stretch of footage takes the words laid over it (0 none; higher worse): a face under a title's box
    (the words would cover it), the box's ground too near the words' brightness to read them, or busy with detail.
    `words`: each {box (0–1 of the frame), color [r, g, b]}."""
    if not words or "_lg" not in win:
        return 0.0
    cost = 0.0
    for w in words:
        # a face under the words (or just round them: a title a little longer than the reference's)
        if face_under(win, src, frame, [w], py):
            cost += 2.5
        g = ground(win, src, frame, w["box"], py, ink_l(w.get("color")))
        if g is None:
            continue
        cost += 1.5 * g[2] + 1.0 * min(1.0, max(0.0, g[1] - 6.0) / 14.0)
    return round(cost, 4)


def shot_descriptor(frames_bgr: list[np.ndarray], camera_move: dict | None) -> dict:
    """A reference shot's descriptor (its frames already cropped to the picture)."""
    fs = [frame_features(f) for f in frames_bgr]
    mean = lambda k: float(np.mean([f[k] for f in fs]))
    cv2.setRNGSeed(0x5EED)   # k-means starts from OpenCV's random numbers, one stream per thread: the same each shot
    pal = palette(frames_bgr[len(frames_bgr) // 2], k=5)
    d = {"brightness": round(mean("brightness"), 2), "sky": round(mean("sky"), 4), "faces": round(mean("faces"), 2),
         "face_area": round(mean("face_area"), 4), "colourful": round(mean("colourful"), 2), "texture": round(mean("texture"), 2),
         "palette": [c["hex"] for c in pal["colours"][:4]]}
    if camera_move:
        a = camera_move.get("amount") or {}
        d["camera"] = camera_move.get("kind")
        d["camera_amount"] = round(float(np.sqrt(sum(float(v) ** 2 for v in a.values()))), 4)
    return d


def wish(desc: dict, duration: float, orientation: str = "landscape") -> dict:
    """What a slot asks of the footage, from the reference shot it stands for."""
    people = desc.get("faces", 0) >= 0.5 or desc.get("face_area", 0) > 0.01
    wide = desc.get("sky", 0) >= 0.08 or (not people and desc.get("texture", 0) > 8)
    calm = duration >= 1.0  # a long shot is a view to rest on; its own move (if any) the footage brings
    return {"scale": "wide" if wide else "close", "people": people, "min_sky": round(min(0.25, desc.get("sky", 0) * 0.6), 3),
            "pace": "calm" if calm else "any", "orientation": orientation,
            "words": ("a calm wide view" + (" with sky" if desc.get("sky", 0) >= 0.08 else "") if calm and wide else
                      "people, close" if people else "any moment that differs from the shot before")}


def hold_score(win: dict, want: dict) -> float:
    """How well a stretch of footage serves a long shot's wish (higher is better)."""
    if want.get("orientation", "landscape") != "any" and win["landscape"] != (want.get("orientation", "landscape") == "landscape"):
        return -9.0  # a picture of the other shape would be cropped to a sliver
    score = 0.0
    if want.get("scale") == "wide":
        score += 2.0 * min(win["sky"], 0.45) / 0.45
        score -= 0.6 * min(1.0, win["face_area"] / 0.02)  # a face filling the frame is not a view
    score -= 3.0 * min(1.0, max(0.0, win["forward"]) / 0.08)  # the road coming at a car's camera, a van driving at it
    if want.get("pace") == "calm":
        score -= 1.5 * min(1.0, win["camera_speed"] / 0.25)
        score -= 1.0 * min(1.0, win["local_motion"] / 0.01)
        score -= 1.5 * min(1.0, win["flow"] / 0.8)
        score += 1.0 * win["steadiness"]
    if not 20 <= win["brightness"] <= 90:
        score -= 0.8
    return round(score, 4)
