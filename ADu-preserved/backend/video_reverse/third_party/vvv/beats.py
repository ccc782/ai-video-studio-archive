# Ported from Vibe Vision Video (https://github.com/actionow-ai/vvv) 0.2.0, kits/remotion/scripts/analyze-music.mjs
# (JavaScript): `localMax`, `harmonicChange` (lines 199-216), the octave check (218-235), the downbeat phase (237-251),
# per-beat loudness and accents (253-272) and phrase boundaries (274-290).
# Copyright (c) 2026 Vibe Vision Video contributors. MIT License; full text in ./LICENSE.
# Changes by ADuDir (2026-11-11): rewritten in Python/numpy; the spectrum, onset envelopes and beat tracking that the
# script computes itself (FFT, log-band flux, autocorrelation tempo, Ellis DP) are supplied by the caller (librosa);
# a tempo below the allowed range is doubled (the script only halves), and which fold was applied is reported.
"""Tempo octave check, downbeat phase, per-beat loudness, accents and phrases on a beat grid (after vvv)."""
from __future__ import annotations

import numpy as np


def local_max(env: np.ndarray, f: int, r: int = 4) -> float:
    lo, hi = max(0, f - r), min(len(env) - 1, f + r)
    return float(env[lo:hi + 1].max(initial=0.0)) if hi >= lo else 0.0


def harmonic_change(bands: np.ndarray, f: int, span: int) -> float:
    """Spectral-envelope change across a beat (chords and bass notes tend to change on bar lines). bands: [frames, nb]."""
    n = len(bands)

    def avg(a: int, z: int) -> np.ndarray:
        a, z = max(0, a), min(n, z)
        return bands[a:z].mean(axis=0) if z > a else np.zeros(bands.shape[1])

    return float(np.abs(avg(f + 2, f + span) - avg(f - span, f - 2)).sum())


def fold_octave(bpm: float, beat_frames: list[int], onset: np.ndarray, low_onset: np.ndarray,
                bpm_min: float = 60.0, bpm_max: float = 180.0) -> tuple[float, list[int], str | None]:
    """If every other beat is clearly stronger, the real beat is half as fast (vvv); if the tempo is below the range,
    the beat between two found ones is a beat too (ADuDir). Returns bpm, beat frames, 'half' | 'double' | None."""
    strength = lambda f: local_max(onset, f) + local_max(low_onset, f)
    parity = []
    for p in (0, 1):
        v = [strength(f) for i, f in enumerate(beat_frames) if i % 2 == p]
        parity.append(sum(v) / (len(v) or 1))
    if len(beat_frames) >= 4 and bpm / 2 >= bpm_min and max(parity) > 1.35 * min(parity):
        strong = 0 if parity[0] >= parity[1] else 1
        return bpm / 2, [f for i, f in enumerate(beat_frames) if i % 2 == strong], "half"
    if bpm < bpm_min and bpm * 2 <= bpm_max and len(beat_frames) >= 2:
        out = []
        for a, b in zip(beat_frames, beat_frames[1:]):
            out += [a, (a + b) // 2]
        return bpm * 2, out + [beat_frames[-1]], "double"
    return bpm, list(beat_frames), None


def downbeat_phase(beat_frames: list[int], onset: np.ndarray, low_onset: np.ndarray, bands: np.ndarray,
                   period_frames: float, meter: int = 4) -> tuple[int, list[float]]:
    """The beat position in the bar with the strongest low-frequency attacks, plus half the full-band attack and the
    harmonic change across it. Returns the phase (index of the first downbeat) and each phase's score."""
    span = max(3, int(round(period_frames)))
    hc = [harmonic_change(bands, f, span) for f in beat_frames]
    hc_mean = (sum(hc) / (len(hc) or 1)) or 1.0
    scores = []
    for p in range(meter):
        s = [local_max(low_onset, beat_frames[i]) + 0.5 * local_max(onset, beat_frames[i]) + hc[i] / hc_mean
             for i in range(p, len(beat_frames), meter)]
        scores.append(sum(s) / len(s) if s else 0.0)
    return int(np.argmax(scores)) if scores else 0, [round(float(v), 4) for v in scores]


def beat_energy(beat_frames: list[int], rms: np.ndarray, period_frames: float) -> list[float]:
    """Mean loudness from each beat to the next, scaled so the loudest beat is 1."""
    out = []
    for i, a in enumerate(beat_frames):
        z = beat_frames[i + 1] if i + 1 < len(beat_frames) else a + int(round(period_frames))
        seg = rms[max(0, a):min(len(rms), z)]
        out.append(float(seg.mean()) if len(seg) else 0.0)
    top = max(out, default=0.0) or 1.0
    return [round(v / top, 3) for v in out]


def accents(beat_times: list[float], beat_frames: list[int], onset: np.ndarray, low_onset: np.ndarray,
            threshold: float = 2.2) -> list[dict]:
    out = []
    for t, f in zip(beat_times, beat_frames):
        s = (local_max(onset, f) + local_max(low_onset, f)) / 2
        if s > threshold:
            out.append({"t": round(t, 3), "strength": round(s, 3)})
    return out


def phrases(downbeats: list[float], beats: list[float], energy: list[float], bpm: float, meter: int = 4) -> list[dict]:
    """Bar starts where the loudness of the two bars after differs most from the two bars before."""
    bar = []
    for d in downbeats:
        i = beats.index(d)
        seg = energy[i:i + meter]
        bar.append(sum(seg) / (len(seg) or 1))
    cand = [{"t": downbeats[i], "change": (bar[i] + bar[i + 1]) / 2 - (bar[i - 1] + bar[i - 2]) / 2}
            for i in range(2, len(bar) - 2)]
    span = 60 / bpm * meter * 2
    return [{"t": round(p["t"], 3), "change": round(p["change"], 3)} for p in cand
            if abs(p["change"]) > 0.08 and all(abs(q["t"] - p["t"]) > span or abs(q["change"]) <= abs(p["change"]) for q in cand)]
