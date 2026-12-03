"""Voice Activity Detection (VAD) for chunk boundary discovery.

Uses ffmpeg's built-in ``silencedetect`` filter — no new dependencies.
The filter scans the audio for sustained silence and prints the
``silence_start`` / ``silence_end`` timestamps to stderr; we parse those,
invert to get speech regions, then pack speech regions into chunks
targeting a configurable size while NEVER cutting through speech.

Why this matters: time-based fixed-size chunking inevitably cuts mid-
sentence. Even with overlap regions and dedup, the boundary chunk has
truncated leading audio, which Gemini either misinterprets (wrong words)
or flags as a new sentence start (timestamp drift). Silence-aware chunking
removes the boundary problem entirely — each chunk is a self-contained
sequence of complete utterances surrounded by silence on both ends.

For audio with no detectable silence (continuous speech, music throughout),
``find_speech_chunks`` falls back to time-based chunks so the pipeline
never deadlocks. Real speech has natural breath pauses every few seconds,
so this fallback is rare in practice.
"""

from __future__ import annotations

import logging
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

_logger = logging.getLogger(__name__)

# silencedetect tuning. ``noise`` in dB below the absolute peak — lower
# values (-40, -45) catch quieter pauses; higher values (-25, -20) only
# catch true silence. -30dB hits the sweet spot for typical podcast/dialog
# audio where there's some room tone but not loud bg music.
_SILENCE_DB = -30
# Minimum silence duration to count as a "pause". Sub-100ms gaps are
# breath/word boundaries, not real pauses we'd want to chunk on.
_MIN_SILENCE_S = 0.30
# Default chunk packing target. Gemini can reliably transcribe a longer
# clip, but its sentence-level timecodes become noticeably less precise once
# a conversational chunk spans roughly half a minute. Keep the target short
# enough to give every request a tight temporal anchor, while still ending on
# natural pauses whenever possible.
_DEFAULT_TARGET_CHUNK_S = 25
_DEFAULT_MAX_CHUNK_S = 40
# Padding added to each side of an extracted chunk so the encoder doesn't
# clip the first/last word.
_CHUNK_PAD_S = 0.10
# When VAD cannot find a pause inside a long speech region, preserve a tiny
# overlap around the forced cut. This gives ASR both sides of a cut word while
# keeping each request below the configured maximum duration.
_FORCED_CUT_OVERLAP_S = 0.25


@dataclass
class SpeechChunk:
    """One contiguous speech region selected for ASR.

    Times are in source-audio seconds. The chunk's content is somewhere
    between ``start_s`` and ``end_s`` — there may be small silences inside
    (we let chunks contain pauses up to the silencedetect threshold to
    keep chunk count reasonable; a 100ms pause in mid-sentence isn't worth
    splitting on). The CALLER applies ``start_s`` as the absolute offset
    when re-anchoring per-chunk ASR timestamps.
    """
    start_s: float
    end_s: float
    # Exact VAD-positive speech intervals inside the padded extraction window.
    # Older callers/tests may omit this; consumers then conservatively treat
    # the whole chunk as speech.
    speech_ranges_s: tuple[tuple[float, float], ...] = ()

    @property
    def duration_s(self) -> float:
        return self.end_s - self.start_s


def find_speech_chunks(
    media_path: Path,
    *,
    total_duration_s: float,
    target_chunk_s: float = _DEFAULT_TARGET_CHUNK_S,
    max_chunk_s: float = _DEFAULT_MAX_CHUNK_S,
    silence_db: int = _SILENCE_DB,
    min_silence_s: float = _MIN_SILENCE_S,
) -> list[SpeechChunk]:
    """Run silencedetect, invert to speech regions, pack into chunks.

    Each returned chunk is ``≤ max_chunk_s`` long and starts/ends on a
    silence boundary (or audio start/end). When no silences fall within
    a ``max_chunk_s`` window, we hard-cut at max_chunk_s as a last resort
    — better to cut something than block on a 25-min monologue.
    """
    if total_duration_s <= 0:
        return []

    silences = _run_silencedetect(media_path, silence_db, min_silence_s)
    speech = _invert_silences_to_speech(silences, total_duration_s)

    if not speech:
        # No speech detected at all (audio is pure silence) — return one
        # full-length chunk so caller still tries ASR; ASR should return
        # zero segments and the empty result propagates cleanly.
        _logger.info("[vad] no speech regions detected, returning single full chunk")
        return [SpeechChunk(start_s=0.0, end_s=total_duration_s)]

    if max_chunk_s <= 0:
        raise ValueError("max_chunk_s must be positive")

    chunks = _pack_speech_into_chunks(speech, target_chunk_s, max_chunk_s)
    chunks = _clamp_and_hard_split_chunks(
        chunks,
        total_duration_s=total_duration_s,
        max_chunk_s=max_chunk_s,
    )
    _logger.info(
        "[vad] %s: %d silences → %d speech regions → %d chunks",
        media_path.name, len(silences), len(speech), len(chunks),
    )
    return chunks


def _clamp_and_hard_split_chunks(
    chunks: list[SpeechChunk],
    *,
    total_duration_s: float,
    max_chunk_s: float,
) -> list[SpeechChunk]:
    """Clamp padding to the source and hard-split oversized VAD chunks.

    ``silencedetect`` sometimes sees a continuous soundtrack as one giant
    speech region. Packing cannot find a silence boundary *inside* such a
    region, so without this final guard a 30-minute request reaches Gemini in
    one piece and predictably times out. Forced cuts are a last resort and
    overlap slightly to reduce boundary-word loss.
    """
    bounded: list[SpeechChunk] = []
    forced_split_count = 0
    overlap_s = min(_FORCED_CUT_OVERLAP_S, max_chunk_s / 4)

    for chunk in chunks:
        start_s = max(0.0, chunk.start_s)
        end_s = min(total_duration_s, chunk.end_s)
        if end_s <= start_s:
            continue

        speech_ranges = chunk.speech_ranges_s or ((start_s, end_s),)
        while end_s - start_s > max_chunk_s:
            cut_s = start_s + max_chunk_s
            bounded.append(SpeechChunk(
                start_s=start_s,
                end_s=cut_s,
                speech_ranges_s=_intersect_ranges(speech_ranges, start_s, cut_s),
            ))
            start_s = cut_s - overlap_s
            forced_split_count += 1
        bounded.append(SpeechChunk(
            start_s=start_s,
            end_s=end_s,
            speech_ranges_s=_intersect_ranges(speech_ranges, start_s, end_s),
        ))

    if forced_split_count:
        _logger.warning(
            "[vad] hard-split %d oversized speech chunks at %.1fs maximum",
            forced_split_count,
            max_chunk_s,
        )
    return bounded


def _run_silencedetect(
    media_path: Path, noise_db: int, min_duration_s: float,
) -> list[tuple[float, float]]:
    """Return [(silence_start_s, silence_end_s)] from ffmpeg's stderr log.

    ffmpeg writes lines like:
        [silencedetect @ 0x...] silence_start: 12.345
        [silencedetect @ 0x...] silence_end: 13.567 | silence_duration: 1.222
    We pair them in order; trailing silence_start without matching end
    means silence runs to EOF, paired with total_duration externally.
    """
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg not on PATH")

    cmd = [
        "ffmpeg",
        "-nostats",
        "-i", str(media_path),
        # A long source video may be expensive to decode frame-by-frame.
        # silencedetect only needs the first audio stream, so select it
        # explicitly instead of letting the null muxer consume video too.
        "-map", "0:a:0",
        "-vn",
        "-af", f"silencedetect=noise={noise_db}dB:d={min_duration_s}",
        "-f", "null",
        "-",
    ]
    try:
        # silencedetect writes to stderr regardless of exit code; we ignore
        # the return code and rely on parsing.
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(f"silencedetect timed out: {exc}") from exc

    starts = re.findall(r"silence_start:\s*([0-9.]+)", result.stderr)
    ends = re.findall(r"silence_end:\s*([0-9.]+)", result.stderr)

    silences: list[tuple[float, float]] = []
    for i, s_str in enumerate(starts):
        s = float(s_str)
        if i < len(ends):
            silences.append((s, float(ends[i])))
        # else: trailing silence runs to EOF; caller's _invert handles it
    return silences


def _invert_silences_to_speech(
    silences: list[tuple[float, float]], total_s: float,
) -> list[tuple[float, float]]:
    """Compute the complement of the silence intervals over [0, total_s]."""
    speech: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in silences:
        if s_start > cursor:
            speech.append((cursor, s_start))
        cursor = max(cursor, s_end)
    if cursor < total_s:
        speech.append((cursor, total_s))
    # Drop microscopic speech regions (< 200ms) that are silencedetect noise.
    return [(a, b) for a, b in speech if b - a >= 0.20]


def _pack_speech_into_chunks(
    speech: list[tuple[float, float]],
    target_s: float, max_s: float,
) -> list[SpeechChunk]:
    """Greedy pack speech regions into chunks. Open a new chunk when:

      • Adding the next region would exceed ``max_s``, OR
      • Current chunk has reached ``target_s`` AND the next region starts
        after a real silence gap (≥ 200ms from current end)

    The latter rule biases toward closing chunks at clear silence boundaries
    rather than packing chunks to exactly ``target_s`` and cutting through
    a tight back-and-forth (which would defeat the whole point).
    """
    if not speech:
        return []

    chunks: list[SpeechChunk] = []
    cur_start, cur_end = speech[0]
    cur_ranges: list[tuple[float, float]] = [speech[0]]

    for next_start, next_end in speech[1:]:
        would_extend_to = next_end - cur_start
        gap = next_start - cur_end
        if would_extend_to > max_s:
            # Forced break — current chunk is full, start fresh.
            # Pad the current chunk's end if possible and apply pad on next start.
            chunks.append(_make_padded_chunk(cur_start, cur_end, cur_ranges))
            cur_start, cur_end = next_start, next_end
            cur_ranges = [(next_start, next_end)]
            continue
        if (cur_end - cur_start >= target_s) and gap >= 0.20:
            # Soft break — chunk is "long enough" and there's a real pause.
            chunks.append(_make_padded_chunk(cur_start, cur_end, cur_ranges))
            cur_start, cur_end = next_start, next_end
            cur_ranges = [(next_start, next_end)]
            continue
        # Otherwise extend current chunk to swallow next region (any silence
        # between is internal to the chunk, intentionally preserved as a
        # natural pause inside the ASR call).
        cur_end = next_end
        cur_ranges.append((next_start, next_end))

    # Flush trailing chunk.
    chunks.append(_make_padded_chunk(cur_start, cur_end, cur_ranges))

    return chunks


def _make_padded_chunk(
    start_s: float,
    end_s: float,
    speech_ranges: list[tuple[float, float]],
) -> SpeechChunk:
    return SpeechChunk(
        start_s=max(0.0, start_s - _CHUNK_PAD_S),
        end_s=end_s + _CHUNK_PAD_S,
        speech_ranges_s=tuple(speech_ranges),
    )


def _intersect_ranges(
    ranges: tuple[tuple[float, float], ...],
    window_start_s: float,
    window_end_s: float,
) -> tuple[tuple[float, float], ...]:
    clipped: list[tuple[float, float]] = []
    for start_s, end_s in ranges:
        start = max(window_start_s, start_s)
        end = min(window_end_s, end_s)
        if end > start:
            clipped.append((start, end))
    return tuple(clipped)
