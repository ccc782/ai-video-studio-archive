"""Decoding a reference video once into small frames every stage measures on."""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np

ANALYSIS_SIDE = 384  # every measurement runs on frames whose long side is this (16:9 → 384×216, 9:16 → 216×384);
                     # boxes are given as fractions, so the size never reaches the blueprint


def _workers() -> int:
    """How many threads (and ease-fit processes) the stages that split by frame or shot use: ADUDIR_REVERSE_WORKERS
    when set (1 = everything in this one thread), else min(4, half the cores). The app renders at the same time:
    an analysis never takes the whole machine."""
    try:
        n = int(os.environ.get("ADUDIR_REVERSE_WORKERS", ""))
    except ValueError:
        n = 0
    return max(1, n) if n else max(1, min(4, (os.cpu_count() or 2) // 2))


WORKERS = _workers()


@dataclass(frozen=True)
class Probe:
    width: int
    height: int
    fps: float
    frames: int
    duration: float
    has_audio: bool


def probe(path: Path) -> Probe:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout
    data = json.loads(out)
    video = next(s for s in data["streams"] if s.get("codec_type") == "video")
    rate = Fraction(video.get("avg_frame_rate") or video.get("r_frame_rate") or "30/1")
    if rate <= 0:
        rate = Fraction(video.get("r_frame_rate") or "30/1")
    duration = float(video.get("duration") or data["format"].get("duration") or 0)
    frames = int(video.get("nb_frames") or round(duration * float(rate)))
    width, height = int(video["width"]), int(video["height"])
    rotation = (video.get("tags") or {}).get("rotate") or next(
        (x.get("rotation") for x in video.get("side_data_list") or [] if "rotation" in x), 0)
    if abs(int(float(rotation or 0))) in (90, 270):  # ffmpeg turns the picture upright as it decodes
        width, height = height, width
    return Probe(
        width=width, height=height, fps=float(rate), frames=frames, duration=duration,
        has_audio=any(s.get("codec_type") == "audio" for s in data["streams"]),
    )


def analysis_size(width: int, height: int, side: int = ANALYSIS_SIDE) -> tuple[int, int]:
    """The decode size: the long side `side`, aspect kept, both even (an upright film is as cheap as a wide one)."""
    if width >= height:
        return side, max(2, int(round(height * side / width / 2)) * 2)
    return max(2, int(round(width * side / height / 2)) * 2), side


def decode(path: Path, side: int = ANALYSIS_SIDE) -> tuple[np.ndarray, Probe]:
    """Every frame as RGB uint8 [n, h, w, 3], the long side `side` (aspect kept, even sizes)."""
    p = probe(path)
    width, height = analysis_size(p.width, p.height, side)
    cmd = ["ffmpeg", "-v", "error", "-threads", str(WORKERS), "-i", str(path), "-map", "0:v:0", "-fps_mode", "passthrough",
           "-filter_threads", str(WORKERS), "-vf", f"scale={width}:{height}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    # read straight into one array (sized from the probe, grown if the file has more frames than it said): the film
    # is held once, not once as bytes and again as frames
    frames = np.empty((max(1, int(p.frames * 1.02) + 8), height, width, 3), np.uint8)
    size = width * height * 3
    n = 0
    with tempfile.TemporaryFile() as errs, subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=errs) as proc:
        while True:
            if n == len(frames):
                frames = np.concatenate([frames, np.empty((max(64, n // 4),) + frames.shape[1:], np.uint8)])
            view = memoryview(frames[n]).cast("B")
            got = 0
            while got < size:
                k = proc.stdout.readinto(view[got:])
                if not k:
                    break
                got += k
            if got < size:
                break
            n += 1
        proc.wait()
        errs.seek(0)
        err = errs.read()
    if proc.returncode:
        raise subprocess.CalledProcessError(proc.returncode, cmd, stderr=err)
    frames = frames[:n]
    return frames, Probe(p.width, p.height, p.fps, n, p.duration, p.has_audio)
