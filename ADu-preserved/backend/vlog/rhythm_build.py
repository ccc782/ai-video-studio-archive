"""The 阿杜导演 side of a generator template (September): the footage, and the media jobs.

A generator template's plan and prepare run where its generator is (MotionGit's server, for a template used only in
阿杜导演); the clips never leave the person's machine. What runs here: reading the footage (load_footage: the
camera's shooting time and place, video_reverse's content scan, the camera's travel, a wood ceiling, scenes that show
the same pictures, speech, faces — vlog.footage_analysis turns it into the analysis sent), and doing the media jobs
prepare left (materialize: copy a clip and set a phone clip's in-points to its frames' middles, conform a 4K/HDR one,
grab the freeze's still, put the music in).

No template and no generator here: their source and the authors' build tool are in the template repository.
"""

from __future__ import annotations

import os
import datetime as dt
import hashlib
import json
import pickle
import re
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

VIDEO_EXT = {".mov", ".mp4", ".m4v"}


def mid_frame(path: Path, t: float) -> float:
    """t moved to the middle of the source frame showing at t (the last one starting at or before it). Phone footage
    has a variable frame rate: a time a millisecond from a frame's start is drawn as that frame by one decode and as
    the one before by another (a render played through vs a moment drawn afresh). In the middle, every decode
    agrees and the picture is the same."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-read_intervals", f"{max(0.0, t - 1.0)}%{t + 0.5}",
                          "-show_entries", "frame=best_effort_timestamp_time", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True).stdout
    pts = sorted({float(f) for f in (line.split(",")[0].strip() for line in out.splitlines()) if f and f != "N/A"})
    for a, b in zip(pts, pts[1:]):
        if a <= t + 1e-9 < b:
            return round((a + b) / 2, 4)
    return t


_VDUR: dict = {}


HDR_TO_SDR = "colorspace=all=bt709:iall=bt2020:itrc=bt2020-10:fast=0:format=yuv420p"


def _hdr(path: Path) -> bool:
    """Shot in HDR (an iPhone's HLG, a camera's PQ): a still or a conformed copy is brought to SDR first."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True).stdout.strip()
    return out in ("arib-std-b67", "smpte2084")


def video_length(path: Path) -> float:
    """The picture's own length (a file's sound can run longer than its picture)."""
    if path not in _VDUR:
        out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration:format=duration",
                              "-of", "json", str(path)], capture_output=True, text=True).stdout
        d = json.loads(out or "{}")
        _VDUR[path] = float((d.get("streams") or [{}])[0].get("duration") or d.get("format", {}).get("duration") or 1e9)
    return _VDUR[path]


def fmt(x: float) -> str:
    return f"{x:.6f}".rstrip("0").rstrip(".") if x else "0"


# ── the track ──────────────────────────────────────────────────────────────────────────────────────────────────────

# ── the footage ────────────────────────────────────────────────────────────────────────────────────────────────────

@dataclass
class Clip:
    path: Path
    name: str
    duration: float
    width: int
    height: int
    clock: float | None            # seconds from the first shooting day's midnight it starts at (place_in_time), None: no time
    date: str | None
    gps: tuple[float, float, float] | None
    when: dt.datetime | None = None   # the camera's local start time
    order: float = 0.0             # its place in the trip: the clock, or estimated from file names (place_in_time)
    days: int = 1                  # how many days the footage covers
    times: np.ndarray = field(default_factory=lambda: np.zeros(0))
    sky: np.ndarray = field(default_factory=lambda: np.zeros(0))
    faces: np.ndarray = field(default_factory=lambda: np.zeros(0))
    face_area: np.ndarray = field(default_factory=lambda: np.zeros(0))
    bright: np.ndarray = field(default_factory=lambda: np.zeros(0))
    colour: np.ndarray = field(default_factory=lambda: np.zeros(0))
    texture: np.ndarray = field(default_factory=lambda: np.zeros(0))
    cam: np.ndarray = field(default_factory=lambda: np.zeros(0))
    local: np.ndarray = field(default_factory=lambda: np.zeros(0))
    flow: np.ndarray = field(default_factory=lambda: np.zeros(0))
    forward: np.ndarray = field(default_factory=lambda: np.zeros(0))
    dx: np.ndarray = field(default_factory=lambda: np.zeros(0))       # horizontal camera travel per sample (+ right)
    grid: np.ndarray = field(default_factory=lambda: np.zeros((0, 0)))
    roof: np.ndarray = field(default_factory=lambda: np.zeros(0))     # warm wood across the top of the frame: indoors
    scene: int = 0
    slug: str = ""

    def idx(self, t: float) -> int:
        return int(np.clip(round(t * 4), 0, len(self.times) - 1))

    def win(self, t0: float, t1: float) -> dict:
        a, b = self.idx(t0), max(self.idx(t0) + 1, self.idx(t1) + 1)
        sl = slice(a, b)
        g = self.grid[sl]
        return {"sky": float(self.sky[sl].mean()), "faces": float(self.faces[sl].mean()), "face_area": float(self.face_area[sl].mean()),
                "bright": float(self.bright[sl].mean()), "colour": float(self.colour[sl].mean()), "texture": float(self.texture[sl].mean()),
                "cam": float(np.median(self.cam[sl])), "local": float(np.median(self.local[sl])), "flow": float(np.median(self.flow[sl])),
                "forward": float(np.median(self.forward[sl])), "dx": float(np.median(self.dx[sl])),
                "roof": float(self.roof[sl].mean()) if len(getattr(self, "roof", ())) else 0.0,
                "steady": float(1 - min(1.0, 4 * np.abs(g - g.mean(axis=0)).mean())) if len(g) else 1.0}

    def at_clock(self, t: float) -> float | None:
        return None if self.clock is None else self.clock + t


_NAME_TIME = re.compile(r"(?<!\d)(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[ _T-]?(\d{2})[-_.:]?(\d{2})[-_.:]?(\d{2})(?:\d{1,3})?(?!\d)")


_REENCODED = re.compile(r"^(Lavf|HandBrake|CapCut|Jianying|剪映|Premiere|Adobe|DaVinci|Final Cut|iMovie|Shotcut|kdenlive|VideoProc)", re.I)


def shot_at(path: Path, tags: dict, zone: dt.tzinfo | None = None) -> dt.datetime | None:
    """The local wall-clock time the camera started the clip, whichever camera made it:
    iPhone's creationdate (local, with its offset); a time in the file name (DJI_20240716143000, VID_20240716_143000,
    PXL_…, Screen Recording 2024-07-16 at 14.30.00 — phones and drones name files by local time); the container's
    creation_time — true UTC from Apple's and Android's own files (moved into `zone`: the zone the rest of the footage
    was shot in, else this machine's), local time mislabelled UTC from action and mirrorless cameras (taken as it is).
    A file an editor or converter wrote (encoder Lavf, HandBrake, CapCut…) carries the time it was written, not shot:
    none."""
    made = tags.get("com.apple.quicktime.creationdate")
    if made:
        try:
            return dt.datetime.fromisoformat(made.replace("Z", "+00:00")).replace(tzinfo=None)
        except ValueError:
            pass
    m = _NAME_TIME.search(path.stem)
    if m:
        try:
            return dt.datetime(*map(int, m.groups()))
        except ValueError:
            pass
    ct = tags.get("creation_time")
    if ct and not _REENCODED.match(str(tags.get("encoder") or tags.get("software") or tags.get("com.apple.quicktime.software") or "")):
        try:
            d = dt.datetime.fromisoformat(ct.replace("Z", "+00:00"))
            if d.year < 2005:                                      # an unset camera clock (1970, 2000-01-01)
                return None
            utc_true = any(k.startswith(("com.android", "com.apple")) for k in tags) or "Core Media" in str(tags.get("handler_name", ""))
            if d.tzinfo is not None and utc_true:
                d = d.astimezone(zone) if zone is not None else d.astimezone()
            return d.replace(tzinfo=None)
        except ValueError:
            pass
    return None


def _strong(path: Path, tags: dict) -> bool:
    """the time comes from the camera's own record of it (creationdate) or the file's name, not the container"""
    return bool(tags.get("com.apple.quicktime.creationdate")) or bool(_NAME_TIME.search(path.stem))


def _tags(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags:stream_tags", "-of", "json", str(path)], capture_output=True, text=True).stdout
    j = json.loads(out or "{}")
    tags = {}
    for st in j.get("streams") or []:
        for k, v in (st.get("tags") or {}).items():
            tags.setdefault(k, v)
    tags.update((j.get("format") or {}).get("tags") or {})
    return tags


def _meta(path: Path) -> tuple[dt.datetime | None, tuple | None]:
    tags = _tags(path)
    gps = None
    loc = tags.get("com.apple.quicktime.location.ISO6709") or tags.get("location") or ""
    m = re.match(r"([+-]\d+\.\d+)([+-]\d+\.\d+)([+-]\d+\.\d+)?", loc)
    if m:
        gps = (float(m.group(1)), float(m.group(2)), float(m.group(3) or 0))
    return shot_at(path, tags), gps


def reconcile_times(clips: list) -> None:
    """Times from a container (weaker than the camera's own) put in the zone the camera-dated clips were shot in, and
    dropped when they fall more than a day outside those clips' span (a re-saved copy's date)."""
    info = {c.path: _tags(c.path) for c in clips}
    offsets = []
    for c in clips:
        made = info[c.path].get("com.apple.quicktime.creationdate")
        if made:
            try:
                offsets.append(dt.datetime.fromisoformat(made.replace("Z", "+00:00")).utcoffset())
            except ValueError:
                pass
    zone = dt.timezone(max(set(offsets), key=offsets.count)) if offsets and offsets[0] is not None else None
    strong = [c for c in clips if _strong(c.path, info[c.path]) and c.when is not None]
    lo = min((c.when for c in strong), default=None)
    hi = max((c.when for c in strong), default=None)
    for c in clips:
        if _strong(c.path, info[c.path]):
            continue
        c.when = shot_at(c.path, info[c.path], zone)
        if c.when is not None and lo is not None and not (lo - dt.timedelta(days=1) <= c.when <= hi + dt.timedelta(days=1)):
            c.when = None


def place_in_time(clips: list) -> None:
    """Every clip's place in the trip. `clock`: seconds from midnight of the first day the camera saw (the second
    day's 9 a.m. is 86400 + 32400), None when the camera left no time; `date`: that day's printed date. `order`:
    always set — the clock, or for a clip with no time, just after the clip before it in file-name order (cameras
    number their files in the order they shot them), so an exported or re-saved clip still lands near its
    neighbours. When no clip has a time, the file names alone set the order and no clock is shown anywhere."""
    known = [c for c in clips if c.when is not None]
    first = min((c.when for c in known), default=None)
    day0 = first.date() if first else None
    for c in clips:
        if c.when is None:
            c.clock, c.date = None, None
        else:
            c.clock = (c.when.date() - day0).days * 86400 + c.when.hour * 3600 + c.when.minute * 60 + c.when.second
            c.date = c.when.strftime("%Y.%m.%d · %a").upper()
    prev = None
    by_name = sorted(clips, key=lambda c: (c.path.stem.lower(), c.name))   # "IMG_0001 copy" right after IMG_0001
    for i, c in enumerate(by_name):
        if c.clock is not None:
            c.order = float(c.clock)
        elif prev is not None:
            c.order = prev.order + prev.duration + 1.0 + 1e-3 * i
        else:
            later = next((x for x in by_name if x.clock is not None), None)
            c.order = (later.clock - 600.0 + i) if later is not None else 60.0 * i
        prev = c
    days = {c.clock // 86400 for c in clips if c.clock is not None}
    for c in clips:
        c.days = len(days)


def _direction(path: Path, n: int) -> np.ndarray:
    """The camera's horizontal travel per sample (4 a second, 160 px wide): + the picture moves right."""
    import cv2

    from video_reverse import content
    frames = content._decode(path, content.SAMPLE_FPS)
    g = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY).astype(np.float32) for f in frames]
    win = cv2.createHanningWindow(g[0].shape[::-1], cv2.CV_32F) if g else None
    dx = [0.0]
    for i in range(1, len(g)):
        (sx, _), resp = cv2.phaseCorrelate(g[i - 1], g[i], win)
        dx.append(float(sx) if resp > 0.05 else 0.0)
    dx = (dx + [0.0] * n)[:n]
    if len(dx) > 1:
        dx[0] = dx[1]
    return np.array(dx)


def _roof(path: Path, n: int) -> np.ndarray:
    """How much of the top third of the frame is warm wood (a van's or a cabin's ceiling and cupboards), every two
    seconds, spread over the clip's 4-a-second samples. Sky shows through a window indoors too: this tells them apart."""
    import cv2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-vf", "fps=0.5,scale=160:90",
                          "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    k = len(raw) // (160 * 90 * 3)
    vals = []
    for f in np.frombuffer(raw[: k * 160 * 90 * 3], np.uint8).reshape(k, 90, 160, 3):
        hsv = cv2.cvtColor(f[:32], cv2.COLOR_BGR2HSV).astype(np.float32)
        h, sat, v = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
        vals.append(float(((h >= 12) & (h <= 45) & (sat > 0.3) & (v > 0.3)).mean()))
    if not vals:
        return np.zeros(n)
    return np.interp(np.arange(n) / 4.0, np.arange(len(vals)) * 2.0 + 1.0, vals)


def footage_files(folder: Path) -> list[Path]:
    """The folder's videos, in the order they are scanned."""
    return [p for p in sorted(folder.iterdir()) if not p.name.startswith(".") and p.suffix.lower() in VIDEO_EXT]


def scan_clip(p: Path, cache: Path) -> "Clip | None":
    """One video scanned (content.scan + the camera's direction + the roof), or read from its cache file; written to it
    the first time. None: not a clip (unreadable, or shorter than a second). load_footage reads every clip with it; the
    analysis scans a folder's clips with it in parallel first (footage_analysis.warm), so the pass after reads them."""
    from video_reverse import content
    st = p.stat()
    key = hashlib.sha1(f"{p.resolve()}|{st.st_size}|{int(st.st_mtime)}|v2".encode()).hexdigest()[:16]
    cp = cache / f"{key}.pkl"
    if cp.exists():
        got = pickle.loads(cp.read_bytes())
        c = Clip.__new__(Clip)
        c.__dict__.update(got if isinstance(got, dict) else vars(got))
        if not len(getattr(c, "roof", ())):
            c.roof = _roof(p, len(c.times))
        if not isinstance(got, dict) or not len(got.get("roof", ())):
            cp.write_bytes(pickle.dumps(dict(vars(c))))   # plain data: readable whichever module name ran the build
        c.path, c.name = p, p.name                        # the folder may have moved since it was scanned
        c.when, c.gps = _meta(p)                          # read every time: cheap, and the rules for it improve
        return c
    s = content.scan(p, "video", faces_hi=False)   # its faces are faces640 (and layout, footage_analysis --layout)
    if s is None or s.duration < 1.0:
        return None
    when, gps = _meta(p)
    c = Clip(p, p.name, s.duration, s.width, s.height, None, None, gps, when)
    c.times = np.array(s.times)
    for k, src in (("sky", "sky"), ("faces", "faces"), ("face_area", "face_area"), ("bright", "brightness"),
                   ("colour", "colourful"), ("texture", "texture")):
        setattr(c, k, np.array([f[src] for f in s.feats], float))
    c.cam, c.local, c.flow, c.forward = (np.array(x, float) for x in (s.speed, s.local, s.flow, s.forward))
    c.grid = np.stack([f["_grid"] for f in s.feats]).astype(np.float32)
    c.dx = _direction(p, len(c.times))
    c.roof = _roof(p, len(c.times))
    tmp = cp.with_name(f"{cp.name}.{os.getpid()}.tmp")   # whole or not at all: a scan cut off leaves no half file
    tmp.write_bytes(pickle.dumps(dict(vars(c))))
    os.replace(tmp, cp)
    return c


def load_footage(folder: Path, cache: Path) -> list[Clip]:
    """Every video of the folder, scanned once (video_reverse.content.scan + the camera's direction), cached by file."""
    cache.mkdir(parents=True, exist_ok=True)
    clips: list[Clip] = []
    for p in footage_files(folder):
        c = scan_clip(p, cache)
        if c is not None:
            clips.append(c)
    reconcile_times(clips)
    place_in_time(clips)
    _scenes(clips)
    for i, c in enumerate(clips):
        stem = re.sub(r"[^A-Za-z0-9._-]+", "_", c.path.stem).strip("_") or f"clip{i + 1:02d}"
        c.slug = f"{stem}{c.path.suffix.lower()}"
    seen: dict[str, int] = {}
    for c in clips:
        if c.slug in seen:
            seen[c.slug] += 1
            c.slug = f"{Path(c.slug).stem}-{seen[c.slug]}{Path(c.slug).suffix}"
        else:
            seen[c.slug] = 0
    return clips


def _scenes(clips: list[Clip]) -> None:
    """Clips that show the same pictures (an excerpt or trimmed copy of another, two takes of one locked-off view)
    share a scene: two of them are never cut together, and neither is shown twice running."""
    parent = list(range(len(clips)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    gist = [c.grid.mean(axis=0) if len(c.grid) else None for c in clips]
    for i, a in enumerate(clips):
        for j in range(i + 1, len(clips)):
            b = clips[j]
            if gist[i] is None or gist[j] is None or float(np.abs(gist[i] - gist[j]).mean()) > 0.12:
                continue                                       # nothing alike on average: no shared stretch either
            short, long_ = (a, b) if len(a.grid) <= len(b.grid) else (b, a)
            sg = short.grid[:: max(1, len(short.grid) // 40)]
            lg = long_.grid[:: max(1, len(long_.grid) // 400)]
            d = np.abs(sg[:, None, :] - lg[None, :, :]).mean(axis=2).min(axis=1)
            if (d < 0.035).mean() >= 0.3:
                parent[find(i)] = find(j)
    for i, c in enumerate(clips):
        c.scene = find(i)


# ── what a slot wants ──────────────────────────────────────────────────────────────────────────────────────────────

def speech(c: Clip, cache: Path | None) -> dict:
    """What is said in a clip: whisper (local, openai-whisper `small`, no network) on its sound, the language it
    heard and the sentences with their times. Cached by file."""
    import tempfile
    key = cache / f"speech-{hashlib.sha1(f'{c.path.resolve()}|{c.duration}|w'.encode()).hexdigest()[:16]}.json" if cache else None
    if key and key.exists():
        return json.loads(key.read_text())
    # 用户反馈 B261121-35: the default install has no local whisper (torch is the optional local-gen extra): not heard —
    # said (`unheard`), never kept, never the whole analysis failing on a missing program
    whisper = shutil.which("whisper")
    if not whisper:
        return {"language": None, "segments": [], "unheard": "no_local_whisper"}
    out = {"language": None, "segments": []}
    with tempfile.TemporaryDirectory(dir=str(cache) if cache else None) as tmp:
        wav = Path(tmp) / "a.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(c.path), "-vn", "-ac", "1", "-ar", "16000", str(wav)], check=False)
        if wav.exists():
            subprocess.run([whisper, str(wav), "--model", "small", "--output_format", "json", "--output_dir", tmp,
                            "--fp16", "False", "--condition_on_previous_text", "False", "--word_timestamps", "True", "--initial_prompt", "以下是普通话的句子。"],
                           capture_output=True, text=True, env={**os.environ, "TMPDIR": tmp})
            j = Path(tmp) / "a.json"
            if j.exists():
                d = json.loads(j.read_text())
                out = {"language": d.get("language"), "segments": [
                    {"start": round(x["start"], 2), "end": round(x["end"], 2), "text": x["text"].strip(),
                     "no_speech": round(x.get("no_speech_prob", 0), 2), "logprob": round(x.get("avg_logprob", -9), 2)}
                    for x in d.get("segments", []) if x["text"].strip()]}
    if key:
        key.write_text(json.dumps(out, ensure_ascii=False))
    return out


def _faces_640(c: Clip, cache: Path | None) -> list[tuple[float, int, float, float]]:
    """(t, faces, largest face's share, sharpness) of a clip's frames at 640 px: 2 a second (½ for long clips)."""
    import cv2

    from video_reverse import content
    key = cache / f"faces-{hashlib.sha1(f'{c.path.resolve()}|{c.duration}'.encode()).hexdigest()[:16]}.json" if cache else None
    if key and key.exists():
        return [tuple(x) for x in json.loads(key.read_text())]
    rate = 2.0 if c.duration <= 60 else 0.5
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(c.path), "-map", "0:v:0", "-vf", f"fps={rate},scale=640:-2",
                          "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True).stdout
    h = int(round(640 * c.height / c.width / 2)) * 2
    n = len(raw) // (640 * h * 3)
    frames = np.frombuffer(raw[: n * 640 * h * 3], np.uint8).reshape(n, h, 640, 3)
    out = []
    for i, fr in enumerate(frames):
        gray = cv2.cvtColor(fr, cv2.COLOR_BGR2GRAY)
        faces = content._faces().detectMultiScale(gray, scaleFactor=1.1, minNeighbors=6, minSize=(36, 36))
        fa = max((w * hh for _, _, w, hh in faces), default=0) / float(640 * h)
        out.append((round(i / rate, 3), int(len(faces)), round(float(fa), 5), round(float(cv2.Laplacian(gray, cv2.CV_64F).var()), 1)))
    if key:
        key.write_text(json.dumps(out))
    return out


def _shift_envelope(tag: str, by: float, end: float) -> str:
    """A clip tag's volume envelope (data-adudir-volume-envelope, source seconds) moved by `by`, kept inside its new
    out point and rising."""
    m = re.search(r"data-adudir-volume-envelope='([^']*)'", tag)
    if not m or not by:
        return tag
    env = json.loads(m.group(1))
    pts, last = [], -1.0
    for t, g in env["points"]:
        t = round(min(max(0.0, t + by), end), 4)
        if t > last:
            pts.append([t, g])
            last = t
    if len(pts) < 2:
        return tag[:m.start()] + tag[m.end():].lstrip()
    env["points"] = pts
    return tag[:m.start()] + f"data-adudir-volume-envelope='{json.dumps(env, separators=(',', ':'))}'" + tag[m.end():]


def out_path(project: Path, out: object, forbid: tuple[str, ...] = ()) -> Path:
    """A job's `out` (adudir.media-jobs/1, 66 11-12): a POSIX path relative to the project's root, where composition.html
    is — never absolute, never `..`, no backslash, not under .adudir-motion/ nor under a template's mount (`forbid`)."""
    if not isinstance(out, str) or not out or out.startswith("/") or "\\" in out or ":" in out.split("/")[0]:
        raise ValueError(f"media job out: not a relative POSIX path: {out!r}")
    parts = out.split("/")
    if any(p in ("", ".", "..") for p in parts):
        raise ValueError(f"media job out: {out!r}")
    for root in (".adudir-motion", *forbid):
        root = root.strip("/")
        if root and (out == root or out.startswith(root + "/")):
            raise ValueError(f"media job out: {out!r} is under {root}/")
    dst = (project / out).resolve()
    if project.resolve() not in dst.parents:
        raise ValueError(f"media job out: {out!r} leaves the project")
    return dst


def materialize(project: Path, assets: dict[str, str], music: dict[str, Path], copy_media: bool = True,
                jobs: list | None = None, forbid: tuple[str, ...] = ()) -> None:
    """The media jobs prepare left (media-jobs.json), done here where the person's clips are: copy a clip (and set the
    in-points of one with a varying frame rate to its frames' middles), conform a 4K/HDR one, grab the freeze's still,
    put the music in. assets: clip id → the person's file; music: a music job's `file` → the file to put there (the
    template's own track, or the person's). jobs: given by the caller (a closed template's, read from its instance in
    the desktop's memory), else the project's media-jobs.json; forbid: the template mounts no `out` may fall under.
    A closed template's jobs carry no snap (its generator sets the in-points): composition.html is then not touched."""
    if jobs is None:
        jobs = json.loads((project / "media-jobs.json").read_text())["jobs"]
    outs = [out_path(project, j.get("out"), forbid) for j in jobs]
    comp = project / "composition.html"
    snapping = any(j.get("snap") for j in jobs)
    doc = comp.read_text() if snapping else ""
    n = len(jobs)
    for i, (j, dst) in enumerate(zip(jobs, outs)):
        # 开放前清单 ③ (23 11-13: 理小路's 4K HLG clips took 7.5 min here while the home page said 「不到 1 分钟」): how far,
        # for the app (closed-bridge analysisProgress)
        print(f"@progress prepare {i} {n}", flush=True)
        dst.parent.mkdir(parents=True, exist_ok=True)
        if j["kind"] == "footage":
            src = Path(assets[j["clip"]])
            if j.get("conform"):
                W, H = j["conform"]["cover"]
                if copy_media and not dst.exists():
                    vf = f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2"
                    if j["conform"].get("sdr"):
                        vf = HDR_TO_SDR + "," + vf
                    # the first sound track only (23 11-13, 理小路 4K HLG: an iPhone's second track is Apple Positional Audio,
                    # which an mp4 cannot hold — copying every track failed the whole making); voice_activity reads it too
                    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-map", "0:v:0", "-map", "0:a:0?", "-vf", vf,
                                    "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-g", str(j["conform"].get("gop", 15)), "-pix_fmt", "yuv420p",
                                    "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                                    "-map_metadata", "0", "-movflags", "use_metadata_tags", "-c:a", "copy", str(dst)], check=True)
                continue
            if copy_media and not (dst.exists() and dst.stat().st_size == src.stat().st_size):
                shutil.copy2(src, dst)
            if j.get("snap"):
                # a phone's varying frame rate: each in-point to the middle of the frame really showing there (and the
                # clip's sound envelope, in source time, moved with it)
                src_t = re.compile(r'(src="' + re.escape(j["out"]) + r')#t=([0-9.]+),([0-9.]+)"')

                def fix(tag: re.Match) -> str:
                    t = tag.group(0)
                    m = src_t.search(t)
                    if not m:
                        return t
                    a, b = float(m.group(2)), float(m.group(3))
                    a2 = mid_frame(src, a)
                    b2 = min(b + (a2 - a), video_length(src) - 0.05)
                    t = t[:m.start()] + f'{m.group(1)}#t={fmt(a2)},{fmt(b2)}"' + t[m.end():]
                    return _shift_envelope(t, a2 - a, b2)
                doc = re.sub(r"<video\b[^>]*>", fix, doc)
        elif j["kind"] == "still":
            src = Path(assets[j["clip"]])
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{j['at']:.4f}", "-i", str(src), "-frames:v", "1",
                            *(["-vf", HDR_TO_SDR] if j.get("sdr") else []), "-q:v", "2", str(dst)], check=True)
        elif j["kind"] == "music":
            shutil.copy2(music[j["file"]], dst)
    print(f"@progress prepare {n} {n}", flush=True)
    if snapping:
        comp.write_text(doc)


def main(argv: list[str] | None = None) -> int:
    """`python -m vlog.rhythm_build materialize <project> --jobs <file> --assets <file> [--music FILE=PATH …]
    [--forbid <mount> …]`: the desktop (a closed template) runs the media jobs it read from the instance in memory."""
    import argparse
    a = argparse.ArgumentParser(prog="python -m vlog.rhythm_build")
    sub = a.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("materialize")
    m.add_argument("project", type=Path)
    m.add_argument("--jobs", type=Path, default=None, help="a media-jobs.json (default: the project's)")
    m.add_argument("--assets", type=Path, required=True, help="clip id → the person's file (footage_analysis --assets)")
    m.add_argument("--music", action="append", default=[], metavar="FILE=PATH")
    m.add_argument("--forbid", action="append", default=[], metavar="MOUNT")
    ns = a.parse_args(argv)
    jobs = json.loads(ns.jobs.read_text())["jobs"] if ns.jobs else None
    assets = json.loads(ns.assets.read_text())
    music = {}
    for pair in ns.music:
        name, _, path = pair.partition("=")
        if not name or not path:
            a.error(f"--music {pair!r}: FILE=PATH")
        music[name] = Path(path)
    materialize(ns.project, assets, music, jobs=jobs, forbid=tuple(ns.forbid))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())



