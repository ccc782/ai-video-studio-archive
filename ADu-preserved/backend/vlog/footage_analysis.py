"""Footage → analysis (adudir.footage-analysis/1): what a generator template needs to know about a folder of clips,
as plain numbers and words — never pictures or sound.

Runs on the person's machine (阿杜导演's own backend: video_reverse's content scan, local whisper, OpenCV faces). Its
JSON is what a generator template's `plan` step reads (on MotionGit's server for templates only used in 阿杜导演,
or here); the clips themselves stay here and are referred to by id (`assets`, kept apart and never uploaded).

Per clip: an id for a name (c001, c002, … in the order the camera numbered the files, with the file's extension: a
file's own name is never sent), length, frame, frame rate, sound or not, HDR or not, the camera's local start time,
its altitude in whole metres (a chapter card prints it), its scene (clips that show the same pictures share one),
4-a-second descriptors (sky, faces, brightness, colour, texture, camera and subject motion, travel, wood ceiling, how
far from its usual picture), a 16-number "look" twice a second (the 96-cell colour grid projected onto this footage's
own main axes: tells two moments apart, and cannot be turned back into a picture without the axes, which are not
sent), faces at 640 px twice a second, what is said (MotionGit's recognition with the linked account, only where the voice
screen found a voice; the local whisper when no account is linked: language, sentences with times, words), and
when each frame starts (`frames`: a generator puts its in-points in a frame's middle), and the stretches too blurred to
show (`flags`), how loud its own sound is (`sound`: four times a second, dBFS), where a voice is (`voice`: a fast local screen —
its peak probability, the stretches, and what of the clip goes to be heard: nothing, the whole clip, or its padded
stretches), and the clip it repeats (`dup`: the same shot taken again just before or after, the better one kept).
No coordinates per clip. For the whole folder, only for a template that prints a place (`place=True`): ONE place —
the first clip, by shooting time, that has coordinates — to the whole arc-second and metre a film prints. September
prints none (its opening is the reference's), so it gets none.

    python -m vlog.footage_analysis <folder> --out analysis.json --assets assets.json [--cache <dir>]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

SCHEMA = "adudir.footage-analysis/1"
LOOK_DIMS = 16
SERIES = ("sky", "faces", "face_area", "bright", "colour", "texture", "cam", "local", "flow", "forward", "dx", "roof", "away")
MAX_BYTES = 15_000_000         # MotionGit takes an analysis of up to 16 MB
FRAME_RUNS_MAX = 20_000        # a clip's frame times sent as at most this many runs (else none: its nominal rate is used)


def file_order(c) -> tuple[str, str]:
    """The order cameras number their files in ("IMG_0001 copy" right after IMG_0001): the ids follow it, so a template
    that orders clips by name orders them as their files were."""
    return (c.path.stem.lower(), c.name)


def place_shown(clips: list) -> list | None:
    """The one place sent: the first clip by shooting time that has coordinates — the place the opening prints —
    to the whole arc-second (its degrees, minutes and seconds) and the whole metre; None when no timed clip has one."""
    timed = sorted((c for c in clips if c.when is not None and c.gps), key=lambda c: c.when)
    if not timed:
        return None
    lat, lon, alt = timed[0].gps
    return [round(round(lat * 3600) / 3600, 6), round(round(lon * 3600) / 3600, 6), int(round(alt))]


def _fps(path: Path) -> tuple[float, bool]:
    """The clip's frame rate and whether it varies (a phone's footage: its in-points go to a frame's middle)."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate,r_frame_rate",
                          "-of", "json", str(path)], capture_output=True, text=True).stdout
    s = (json.loads(out or "{}").get("streams") or [{}])[0]

    def rate(x: str | None) -> float:
        a, _, b = (x or "0/1").partition("/")
        return float(a) / float(b or 1) if float(b or 1) else 0.0
    avg, r = rate(s.get("avg_frame_rate")), rate(s.get("r_frame_rate"))
    return round(avg or r or 30.0, 3), bool(avg and r and abs(avg - r) > 0.01 * r)


def _frames(path: Path, cache: Path | None) -> dict | None:
    """When each frame of the clip starts, in its own time base (`tb` ticks a second), as the first frame's time and
    runs of equal steps — [step, how many] — from it: a phone's variable frame rate is a few hundred runs a minute,
    a constant one is one. A generator puts an in-point in the middle of the frame really showing there (a moment a hair
    from a frame's start is that frame for one decode and the one before for another), here rather than on the
    person's machine afterwards. Only frames from 0 on; None when the time base is not 1/n or there are too many runs."""
    import hashlib
    st = path.stat()
    key = cache / f"frames-{hashlib.sha1(f'{path.resolve()}|{st.st_size}|{int(st.st_mtime)}'.encode()).hexdigest()[:16]}.json" if cache else None
    if key and key.exists():
        return json.loads(key.read_text())
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=time_base:packet=pts",
                            "-of", "json", str(path)], capture_output=True, text=True).stdout
    d = json.loads(probe or "{}")
    num, _, den = ((d.get("streams") or [{}])[0].get("time_base") or "").partition("/")
    pts = sorted({int(x["pts"]) for x in d.get("packets", []) if x.get("pts") is not None and int(x["pts"]) >= 0})
    out = None
    if num == "1" and den.isdigit() and int(den) > 0 and len(pts) >= 2:
        runs: list[list[int]] = []
        for a, b in zip(pts, pts[1:]):
            if runs and runs[-1][0] == b - a:
                runs[-1][1] += 1
            else:
                runs.append([b - a, 1])
        if len(runs) <= FRAME_RUNS_MAX:
            out = {"tb": int(den), "start": pts[0], "runs": runs}
    if key:
        key.parent.mkdir(parents=True, exist_ok=True)
        key.write_text(json.dumps(out))
    return out


# a stretch too blurred to show (calibrated on two trips' footage against a picture check: every stretch it marked was
# unusable, no usable one marked): sharpness at 640 px (faces640, twice a second) on a 3-sample running median under
# BLUR_SHARP for at least BLUR_MIN_S, while the picture moves (flow: motion blur) in a lit scene (night pictures are soft
# by nature); a clip blurred over most of its lit length is marked whole. Covered lenses and short whips are not seen
# from these numbers (a picture check's to find).
BLUR_SHARP, BLUR_MIN_S, BLUR_DARK, BLUR_MOVING, BLUR_WHOLE = 60.0, 1.5, 40.0, 1.0, 0.6


def blur_flags(faces640: list, bright: np.ndarray, flow: np.ndarray, rate: float) -> list[dict]:
    """[{kind: "blur", from, to}] (seconds of the clip): where it is too blurred to show."""
    if len(faces640) < 3 or not len(bright):
        return []
    t = np.array([f[0] for f in faces640], float)
    sh = np.array([f[3] for f in faces640], float)
    med = np.array([np.median(sh[max(0, i - 1): i + 2]) for i in range(len(sh))])

    def near(v: np.ndarray) -> np.ndarray:
        idx = np.clip(np.round(t * rate).astype(int), 0, len(v) - 1)
        return np.array([np.median(v[max(0, i - 2): i + 3]) for i in idx])
    lit = near(bright) >= BLUR_DARK
    bad = (med < BLUR_SHARP) & lit & (near(flow) > BLUR_MOVING)
    if lit.sum() >= 4 and bad[lit].mean() >= BLUR_WHOLE:
        return [{"kind": "blur", "from": 0.0, "to": round(float(t[-1]) + 0.5, 2)}]
    out, i = [], 0
    while i < len(bad):
        if not bad[i]:
            i += 1
            continue
        j = i
        while j + 1 < len(bad) and bad[j + 1]:
            j += 1
        a, b = float(t[i]), float(t[j]) + 0.5
        if b - a >= BLUR_MIN_S:
            out.append({"kind": "blur", "from": round(a, 2), "to": round(b, 2)})
        i = j + 1
    return out


def _loudness(path: Path, cache: Path | None, rate: int = 4) -> list[int] | None:
    """How loud the clip's own sound is, `rate` times a second (dBFS of each stretch, whole numbers, -90 for
    silence): what a generator needs to hear where a moment has its own sound worth playing (a kettle, footsteps,
    water, a dog) and where the music should go down for it. None when the clip has no sound."""
    import hashlib
    st = path.stat()
    key = cache / f"loud-{hashlib.sha1(f'{path.resolve()}|{st.st_size}|{int(st.st_mtime)}|{rate}'.encode()).hexdigest()[:16]}.json" if cache else None
    if key and key.exists():
        return json.loads(key.read_text())
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         capture_output=True).stdout
    out = None
    if raw:
        x = np.frombuffer(raw[: len(raw) // 2 * 2], np.int16).astype(np.float64) / 32768.0
        step = 16000 // rate
        n = len(x) // step
        if n:
            rms = np.sqrt((x[: n * step].reshape(n, step) ** 2).mean(axis=1))
            out = [int(round(max(-90.0, 20 * np.log10(max(r, 1e-9))))) for r in rms]
    if key:
        key.parent.mkdir(parents=True, exist_ok=True)
        key.write_text(json.dumps(out))
    return out


# near-duplicates (calibrated on two trips' footage against a picture check: every pair marked was the same shot taken
# twice or in a burst, none a different angle of the same place): each frame's look against the other clip's nearest
# frame, the median, both ways, the larger, under DUP_LOOK (the colour grid's mean cell difference), the two shot within
# DUP_GAP_S of each other. Never chained: a clip is marked only against a clip that is itself kept.
DUP_LOOK, DUP_GAP_S = 0.030, 60.0
_LOOK_K = 0.8 / 96 ** 0.5


def duplicates(clips: list[dict], when: dict[str, float | None], source: dict[str, tuple] | None = None) -> dict[str, dict]:
    """{id: {of, d}} for each clip that repeats a better one shot just before or after it (clips: the analysis's
    entries, `look` as sent; when: id → shooting time in seconds; source: id → (file stem without a copy mark, the
    camera's make, model, software) — what tells a copy of a file from another camera's take of the same second).
    Better: more clearly heard talk, then longer, then sharper."""
    source = source or {}

    def one_source(a: str, b: str) -> bool:
        sa, sb = source.get(a), source.get(b)
        if not sa or not sb:
            return False
        return sa[0] == sb[0] or (all(sa[1:]) and sa[1:] == sb[1:])
    looks = {c["id"]: np.array(c["look"]["v"], float).reshape(-1, LOOK_DIMS) / 1000 for c in clips if c.get("look", {}).get("v")}

    def talk(c: dict) -> float:
        return sum(x["end"] - x["start"] for x in c["speech"]["segments"] if x.get("no_speech", 1) <= 0.35 and x.get("logprob", -9) >= -0.75)

    def sharp(c: dict) -> float:
        return float(np.median([f[3] for f in c["faces640"]])) if c.get("faces640") else 0.0
    order = sorted((c for c in clips if c["id"] in looks), key=lambda c: (-talk(c), -c["duration"], -sharp(c), c["id"]))
    kept: list[str] = []
    out: dict[str, dict] = {}
    for c in order:
        best = None
        for k in kept:
            ta, tb = when.get(c["id"]), when.get(k)
            if ta is None or tb is None or abs(ta - tb) > DUP_GAP_S:
                continue
            if abs(ta - tb) < 1.0 and one_source(c["id"], k):
                # the very same second from one source (a copy, an export that kept the original's time: 「IMG_6781 (1)」
                # of IMG_6781, the same phone): their order in the day cannot be told, so they are one moment — 用户
                # 11-13, 老牛山: the dog in the car (c019), then walking back to it (c020, the same 15:37:54) after it.
                # Another camera's take of the same second (a second phone, an action camera) is its own (23 11-13)
                best = (k, 0.0)
                break
            A, B = looks[c["id"]], looks[k]
            D = np.linalg.norm(A[:, None, :] - B[None, :, :], axis=2)
            d = _LOOK_K * max(float(np.median(D.min(axis=1))), float(np.median(D.min(axis=0))))
            if d <= DUP_LOOK and (best is None or d < best[1]):
                best = (k, d)
        if best:
            out[c["id"]] = {"of": best[0], "d": round(best[1], 4)}
        else:
            kept.append(c["id"])
    return out


_COPY_MARK = re.compile(r"\s*\(\d+\)$|[ _-]copy$|[ _-]副本$", re.I)


def _source(path: Path) -> tuple:
    """(the file's stem without a copy mark, make, model, software) — what says two files are one source. Kept here
    (never sent: only whether two clips repeat each other reaches the analysis)."""
    tags = {}
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags", "-of", "json", str(path)], capture_output=True, text=True, timeout=30)
        tags = {k.lower(): v for k, v in (json.loads(r.stdout or "{}").get("format", {}).get("tags", {}) or {}).items()}
    except (OSError, ValueError, subprocess.TimeoutExpired):
        pass
    pick = lambda *ks: next((str(tags[k]) for k in ks if tags.get(k)), "")
    return (_COPY_MARK.sub("", path.stem).lower(), pick("com.apple.quicktime.make", "make"), pick("com.apple.quicktime.model", "model"),
            pick("com.apple.quicktime.software", "software", "encoder"))


def _has_sound(path: Path) -> bool:
    return subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(path)],
                          capture_output=True, text=True).stdout.strip() != ""


LAYOUT_FPS = 2.0     # layout: twice a second (总负责 11-14: video → template P3)
LAYOUT_GRID = (4, 3)  # columns × rows of the brightness and detail grid
LAYOUT_FACES = 6


def layout_of(path: Path, cache: Path | None) -> dict:
    """Where things are in a clip, for a template that lays words over the footage (a video → template's titles keep
    off faces and stay readable): twice a second, each face's box (front or side, at most six; 0–1000 of the picture,
    its place only — no face's picture or features) and a 4 × 3 grid of brightness (L, 0–1000 = 0–100) and detail
    (the 160-px picture's Laplacian, × 10): twelve numbers each, a picture no one can see. Only sent to a template whose
    analysis schema asks for it (--layout); kept beside the scan in the cache."""
    import cv2
    from video_reverse import content
    st = path.stat()
    key = hashlib.sha1(f"{path.resolve()}|{st.st_size}|{int(st.st_mtime)}|layout1".encode()).hexdigest()[:16]
    cp = cache / f"{key}.layout.json" if cache else None
    if cp is not None and cp.exists():
        try:
            return json.loads(cp.read_text())
        except ValueError:
            pass
    faces, bright, detail = [], [], []
    for frame in content._decode(path, LAYOUT_FPS, content.FACE_WIDTH):
        faces.append([[int(round(v * 1000)) for v in b] for b in content.face_boxes(frame)[:LAYOUT_FACES]])
        small = cv2.resize(frame, (content.WIDTH, max(2, int(round(content.WIDTH * frame.shape[0] / frame.shape[1])))), interpolation=cv2.INTER_AREA)
        lab = content.look.lab(small)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        bright.append(_ints(cv2.resize(np.ascontiguousarray(lab[..., 0]), LAYOUT_GRID, interpolation=cv2.INTER_AREA).ravel(), 10))
        detail.append(_ints(cv2.resize(np.abs(cv2.Laplacian(gray, cv2.CV_32F)), LAYOUT_GRID, interpolation=cv2.INTER_AREA).ravel(), 10))
    got = {"rate": LAYOUT_FPS, "faces": faces, "bright": bright, "detail": detail}
    if cp is not None:
        tmp = cp.with_name(f"{cp.name}.{os.getpid()}.tmp")
        tmp.write_text(json.dumps(got, separators=(",", ":")))
        os.replace(tmp, cp)
    return got


def _ints(a, k: int = 1000) -> list[int]:
    return [int(round(float(x) * k)) for x in a]


def _warm_scan(path: str, cache: str) -> None:
    """One clip's scan and its voice screen, into their cache files (what hearing needs first)."""
    from vlog import rhythm_build as rb
    from vlog import voice_activity as va
    p, c_dir = Path(path), Path(cache)
    c = rb.scan_clip(p, c_dir)
    if c is not None and _has_sound(p):
        va.voice(p, c.duration, c_dir)


def _warm_rest(path: str, cache: str, faces: bool, layout: bool = False) -> None:
    """The rest of one clip's own looking (faces, frame times, loudness), into their cache files."""
    from vlog import rhythm_build as rb
    p, c_dir = Path(path), Path(cache)
    c = rb.scan_clip(p, c_dir)
    if c is None:
        return
    if faces:
        rb._faces_640(c, c_dir)
    _frames(p, c_dir)
    if _has_sound(p):
        _loudness(p, c_dir)
    if layout:
        layout_of(p, c_dir)


def warm(folder: Path, cache: Path, *, faces: bool = True, workers: int | None = None, hear_with=None, layout: bool = False) -> None:
    """总负责 11-13 (开放前清单 ③: September 2.1 took 329 s, the analysis ~260 of it; 52 clips looked at one after another
    on one core, mostly waiting on ffmpeg, then the talk heard after all of it): every clip is looked at first in
    parallel processes, each into its own cache files — the scans and voice screens, then faces, frame times and
    loudness — while MotionGit hears the talk (hear_with) in the same order and batch analyse() would send. analyse()
    then reads all of it in order: the path a second analysis of the same folder always took, so the analysis is the
    one a single pass makes, and nothing is heard (or paid) twice. ADUDIR_ANALYSIS_WORKERS=1: no parallel step. A clip
    that fails here is simply looked at again by the pass."""
    import threading
    from concurrent.futures import ProcessPoolExecutor, as_completed
    from vlog import footage_speech as fsp
    from vlog import rhythm_build as rb
    from vlog import voice_activity as va
    n = workers or int(os.environ.get("ADUDIR_ANALYSIS_WORKERS") or 0) or max(1, min(6, (os.cpu_count() or 2) // 2))
    files = rb.footage_files(folder)
    if n <= 1 or len(files) < 2:
        return

    total, finished = 2 * len(files), 0

    def done(futures) -> None:
        """each clip's step waited for; how far it is said on stdout for the app (@progress look <done> <total>)"""
        nonlocal finished
        for f in as_completed(futures):
            try:
                f.result()
            except Exception:  # noqa: BLE001 — the pass looks at it again and says what fails
                pass
            finished += 1
            print(f"@progress look {finished} {total}", flush=True)

    cache.mkdir(parents=True, exist_ok=True)
    hearing = None
    with ProcessPoolExecutor(max_workers=min(n, len(files))) as pool:
        done([pool.submit(_warm_scan, str(p), str(cache)) for p in files])
        if hear_with is not None:
            # exactly the items analyse() hears (same clips, order and pieces: its batch then finds them all kept)
            clips = sorted(rb.load_footage(folder, cache), key=file_order)
            voices = {c.path: va.voice(c.path, c.duration, cache) if _has_sound(c.path) else None for c in clips}
            items = [(str(c.path), c.path, c.duration, va.to_hear(voices[c.path], c.duration) if voices[c.path] else []) for c in clips]

            def hear() -> None:
                try:
                    fsp.hear(items, cache, hear_with)
                except Exception:  # noqa: BLE001 — analyse() hears what is not kept, as before
                    pass
            hearing = threading.Thread(target=hear, name="footage-hearing", daemon=True)
            hearing.start()
        done([pool.submit(_warm_rest, str(p), str(cache), faces, layout) for p in files])
    if hearing is not None:
        if hearing.is_alive():
            print("@progress hear", flush=True)   # the pictures are looked at; MotionGit is still hearing the talk
        hearing.join()


def analyse(folder: Path, cache: Path, *, listen: bool = True, faces: bool = True, place: bool = False, hearing="default",
            layout: bool = False) -> tuple[dict, dict]:
    """(analysis, assets): the analysis to hand a generator; assets = clip id → the file, which stays here. place: send
    the one place (only for a template that prints it). hearing: who hears what is said — MotionGit's recognition with
    the linked account (footage_speech.motiongit(), the default) — or None: the local whisper."""
    from vlog import footage_speech as fsp
    from vlog import rhythm_build as rb
    from vlog import voice_activity as va

    service = (fsp.motiongit() if hearing == "default" else hearing) if listen else None
    warm(folder, cache, faces=faces, hear_with=service, layout=layout)
    clips = rb.load_footage(folder, cache)
    # the look: the colour grid on this footage's own main axes (centre and axes stay here)
    allg = np.concatenate([c.grid for c in clips if len(c.grid)]) if clips else np.zeros((0, 96))
    mu = allg.mean(axis=0) if len(allg) else np.zeros(96)
    axes = np.linalg.svd(allg - mu, full_matrices=False)[2][:LOOK_DIMS] if len(allg) > LOOK_DIMS else np.eye(LOOK_DIMS, allg.shape[1] if allg.ndim == 2 else 96)
    out, assets = [], {}
    unheard = 0   # 用户反馈 B261121-35: clips with a voice no one could hear (no account / MotionGit failed, and no local whisper)
    # 用户 11-13: a fast local screen first (Silero VAD) — where a voice is; only what has one is heard further, by
    # MotionGit (one task for the whole folder, paid by its total minutes); the local whisper when it cannot
    order = sorted(clips, key=file_order)
    voices = {c.path: va.voice(c.path, c.duration, cache) if _has_sound(c.path) else None for c in order}
    heard_by = None
    if listen:
        heard_by = fsp.hear([(str(c.path), c.path, c.duration, va.to_hear(voices[c.path], c.duration) if voices[c.path] else [])
                             for c in order], cache, service)
    for i, c in enumerate(order):
        cid = f"c{i + 1:03d}"
        assets[cid] = str(c.path)
        fps, vfr = _fps(c.path)
        usual = np.median(c.grid, axis=0) if len(c.grid) else np.zeros(96)
        away = np.abs(c.grid - usual).mean(axis=1) if len(c.grid) else np.zeros(len(c.times))
        series = {k: getattr(c, k) for k in SERIES if k != "away"}
        series["away"] = away
        look = (c.grid[::2] - mu) @ axes.T if len(c.grid) else np.zeros((0, LOOK_DIMS))
        vo = voices[c.path]
        heard = vo is not None
        if heard_by is not None:
            sp = heard_by.get(str(c.path)) or {"language": None, "source": "motiongit", "segments": []}
        else:
            sp = dict(rb.speech(c, cache), source="local") if listen and vo and vo["voiced"] else {"language": None, "segments": []}
            if sp.pop("unheard", None):
                unheard += 1
                sp.pop("source", None)
        f640 = rb._faces_640(c, cache) if faces else []
        out.append({
            "id": cid, "name": f"{cid}{c.path.suffix.lower()}", "duration": round(c.duration, 4), "video_duration": round(rb.video_length(c.path), 4),
            "width": c.width, "height": c.height, "fps": fps, "vfr": vfr, "audio": _has_sound(c.path), "hdr": rb._hdr(c.path),
            "when": c.when.isoformat(timespec="seconds") if c.when else None,
            "alt": int(round(c.gps[2])) if c.gps else None,
            "scene": int(c.scene),
            "frames": _frames(c.path, cache),
            "sound": ({"rate": 4, "db": db} if (db := _loudness(c.path, cache)) else None) if heard else None,
            "voice": {"peak": vo["peak"], "spans": vo["spans"], "hear": va.to_hear(vo, c.duration)} if vo else None,
            "rate": 4, "n": int(len(c.times)),
            "series": {k: _ints(v[: len(c.times)]) for k, v in series.items()},
            "look": {"rate": 2, "v": [_ints(row) for row in look]},
            "faces640": [[round(t, 3), int(n), round(fa, 5), round(sh, 1)] for t, n, fa, sh in f640],
            "flags": blur_flags(f640, np.asarray(c.bright, float)[: len(c.times)], np.asarray(c.flow, float)[: len(c.times)], 4.0),
            "speech": {"language": sp.get("language"), **({"source": sp["source"]} if sp.get("source") else {}),
                       "segments": [{k: x[k] for k in ("start", "end", "text", "no_speech", "logprob", "lang", "words") if k in x}
                                    for x in sp.get("segments", [])][:400]},
            **({"layout": layout_of(c.path, cache)} if layout else {}),
        })
    when = {}
    for i, c in enumerate(sorted(clips, key=file_order)):
        when[f"c{i + 1:03d}"] = c.when.timestamp() if c.when else None
    dups = duplicates(out, when, {f"c{i + 1:03d}": _source(c.path) for i, c in enumerate(sorted(clips, key=file_order))})
    for c in out:
        c["dup"] = dups.get(c["id"])
    analysis = {"schema": SCHEMA, "gps": place_shown(clips) if place else None, "clips": out}
    if unheard:
        # not in any template's schema (so never sent): for the app, which says it to the person and does not keep it
        analysis["hearing"] = {"unavailable": unheard}
    size = len(json.dumps(analysis, ensure_ascii=False, separators=(",", ":")).encode())
    if size > MAX_BYTES:
        # a very long day: every series and look at half the rate until it fits
        for c in out:
            c["rate"] = c["rate"] / 2
            c["n"] = len(c["series"]["sky"][::2])
            c["series"] = {k: v[::2] for k, v in c["series"].items()}
            c["look"] = {"rate": c["look"]["rate"] / 2, "v": c["look"]["v"][::2]}
            if c.get("layout"):
                c["layout"] = {"rate": c["layout"]["rate"] / 2, **{k: c["layout"][k][::2] for k in ("faces", "bright", "detail")}}
    return analysis, assets


def main(argv: list[str] | None = None) -> int:
    a = argparse.ArgumentParser(prog="python -m vlog.footage_analysis")
    a.add_argument("folder", type=Path)
    a.add_argument("--out", type=Path, required=True)
    a.add_argument("--assets", type=Path, required=True)
    a.add_argument("--cache", type=Path, default=None)
    a.add_argument("--no-listen", action="store_true")
    a.add_argument("--local-listen", action="store_true", help="hear the talk with the local whisper, not MotionGit")
    a.add_argument("--place", action="store_true", help="send the one place (only for a template that prints it)")
    a.add_argument("--layout", action="store_true", help="send where faces are and how bright each part is (only for a template whose analysis schema asks for it)")
    ns = a.parse_args(argv)
    for tool in ("ffprobe", "ffmpeg"):
        if shutil.which(tool) is None:
            print(f"@footage-tool-missing {tool}", file=sys.stderr)
            return 1
    analysis, assets = analyse(ns.folder, ns.cache or ns.folder / ".adudir-analysis", listen=not ns.no_listen, place=ns.place,
                               hearing=None if ns.local_listen else "default", layout=ns.layout)
    ns.out.write_text(json.dumps(analysis, ensure_ascii=False, separators=(",", ":")))
    ns.assets.write_text(json.dumps(assets, ensure_ascii=False, indent=1))
    print(ns.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
