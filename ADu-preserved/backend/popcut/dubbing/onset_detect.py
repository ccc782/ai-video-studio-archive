"""Detect speech onset per clip with ffmpeg ``silencedetect`` (free, local, no model).

Why not ASR? The dubbing extract stage only needs *timing* — where speech
starts inside each shot — to anchor the first dubbed line at the character's
real onset instead of the shot's start (ms=0). We measured whisper.cpp's
segment/word timestamps and they are too coarse for this: on a clip with 2 s of
leading silence whisper placed the first word at 0.00 s (inside the silence).
ffmpeg ``silencedetect`` nails the same clip at 2.01 s, costs nothing, needs no
model, and ffmpeg is already a hard dependency.

The detector returns one ``AsrSegment`` per **non-silent** span (text empty —
``extract._timed_spans`` only reads ``[min(start), max(end)]``). When a clip has
no detectable leading silence (speech from frame 0, or continuous music under
the whole clip) it returns a single span starting at 0 → extract falls back to
its even-split, i.e. never worse than before.

Limitation: ``silencedetect`` runs on the full mix, so a clip with loud BGM
filling the pre-speech beat won't show a silent lead-in and the onset stays 0.
Tightening that needs VAD on a vocal-separated stem (demucs) — deferred.
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import subprocess
from pathlib import Path

from .types import AsrSegment

logger = logging.getLogger(__name__)

# -30 dB / 0.25 s: catches both the quiet lead-in AND the pauses *between*
# sentences (so a multi-line shot splits into one span per utterance), without
# splitting on the micro-gaps inside a word. 0.25 s comfortably catches a
# natural inter-sentence beat; intra-sentence breaths usually stay under it.
# When a sentence does carry an internal pause the shot over-splits → the
# caller's span-count != line-count check falls back to char-proportional, so
# over-splitting is safe (never mis-assigns).
_NOISE_DB = -30.0
_MIN_SILENCE_S = 0.25

_DURATION_RE = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")
_SILENCE_START_RE = re.compile(r"silence_start:\s*(-?\d+(?:\.\d+)?)")
_SILENCE_END_RE = re.compile(r"silence_end:\s*(-?\d+(?:\.\d+)?)")


def _ffmpeg_bin() -> str:
    return os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg") or "ffmpeg"


def parse_silencedetect(stderr: str) -> list[AsrSegment]:
    """ffmpeg ``silencedetect`` stderr → non-silent spans as ``AsrSegment``s.

    Pure (no I/O) so it is unit-testable without spawning ffmpeg. Pairs each
    ``silence_start`` with the next ``silence_end``; the complement within
    ``[0, Duration]`` is speech.
    """
    dm = _DURATION_RE.search(stderr)
    if dm:
        h, m, s = int(dm.group(1)), int(dm.group(2)), float(dm.group(3))
        total_ms = int(round((h * 3600 + m * 60 + s) * 1000))
    else:
        total_ms = 0

    starts = [float(x) for x in _SILENCE_START_RE.findall(stderr)]
    ends = [float(x) for x in _SILENCE_END_RE.findall(stderr)]
    # Pair start[i] with end[i]; a trailing unmatched start runs to clip end.
    silences: list[tuple[int, int]] = []
    for i, st in enumerate(starts):
        s_ms = max(0, int(round(st * 1000)))
        e_ms = int(round(ends[i] * 1000)) if i < len(ends) else (total_ms or s_ms)
        if e_ms > s_ms:
            silences.append((s_ms, e_ms))
    silences.sort()

    if total_ms <= 0:
        # No duration parsed — fall back to "speech from 0" so onset stays 0.
        return [AsrSegment(text="", start_ms=0, end_ms=0)]

    spans: list[AsrSegment] = []
    cursor = 0
    for s_ms, e_ms in silences:
        if s_ms > cursor:
            spans.append(AsrSegment(text="", start_ms=cursor, end_ms=min(s_ms, total_ms)))
        cursor = max(cursor, e_ms)
    if cursor < total_ms:
        spans.append(AsrSegment(text="", start_ms=cursor, end_ms=total_ms))
    # All-silent clip → no speech spans; let caller fall back to even-split.
    return spans


def detect_speech_spans(
    clip: Path,
    *,
    noise_db: float = _NOISE_DB,
    min_silence_s: float = _MIN_SILENCE_S,
    timeout_s: float = 120.0,
) -> list[AsrSegment]:
    """Run ffmpeg ``silencedetect`` on ``clip`` → non-silent spans.

    Raises ``RuntimeError`` on ffmpeg launch/timeout failure so the caller's
    per-shot guard can fall back to even-split for that clip only.
    """
    cmd = [
        _ffmpeg_bin(), "-hide_banner", "-nostats", "-i", str(clip),
        "-af", f"silencedetect=noise={noise_db}dB:d={min_silence_s}",
        "-f", "null", "-",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_s)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(f"silencedetect timed out on {clip.name}") from exc
    except OSError as exc:
        raise RuntimeError(f"ffmpeg failed to launch: {exc}") from exc
    # ffmpeg writes Duration + silencedetect markers to stderr (stdout is the
    # null mux). A non-zero return with usable markers is still parseable.
    return parse_silencedetect(proc.stderr)
