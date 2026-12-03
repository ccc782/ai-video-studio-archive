"""The reference's music as a beat map: tempo (with the octave folded the way vvv does it), beats, bar starts,
accents, per-beat loudness and phrase starts. librosa supplies the onset envelopes and beat tracking; the octave
check, downbeat phase, accents and phrases are vvv's (third_party/vvv/beats.py, MIT, ported from JavaScript).

Short clips are honest about themselves: under 8 beats there is no bar to speak of, and the map says so
(`confident: false`) rather than inventing a meter.
"""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

import numpy as np

from .third_party.vvv import beats as vvv

SR = 22050
HOP = 256
METER = 4
BPM_MIN, BPM_MAX, BPM_PRIOR = 60.0, 180.0, 110.0


def _detrend(env: np.ndarray, half: int) -> np.ndarray:
    """vvv's onset normalisation: above a moving average, scaled to unit RMS."""
    k = 2 * half + 1
    avg = np.convolve(env, np.ones(k) / k, mode="same")
    out = np.maximum(0.0, env - avg)
    sd = float(np.sqrt(np.mean(out ** 2))) or 1.0
    return out / sd


SKIPPED: list[str] = []   # why the music was not analysed this run (said in the result: B261117-10)


def load(path: Path) -> tuple[np.ndarray, int] | None:
    # the signed app's Python is killed by the system on `import numba` (librosa needs it): ask in a child process first,
    # and go on without the music (cuts, titles and colours are still measured) rather than lose the whole analysis
    from services import numba_guard
    if not numba_guard.usable():
        SKIPPED.append(numba_guard.MESSAGE)
        return None
    try:
        import librosa
    except ImportError:
        return None
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "a.wav"
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR), str(wav)], capture_output=True)
        if r.returncode or not wav.exists():
            return None
        y, sr = librosa.load(str(wav), sr=SR)
    return (y, sr) if len(y) else None


def beat_map(y: np.ndarray, sr: int = SR, meter: int = METER) -> dict:
    import librosa
    fps = sr / HOP
    S = np.abs(librosa.stft(y, n_fft=1024, hop_length=HOP)) ** 2
    mel = librosa.feature.melspectrogram(S=S, sr=sr, n_mels=48, fmin=30, fmax=11000)
    bands = np.log1p(1000 * mel).T                         # [frames, 48], vvv's log bands
    freqs = librosa.mel_frequencies(n_mels=48, fmin=30, fmax=11000)
    low = freqs <= 180                                      # kick and bass
    flux = np.maximum(0, np.diff(bands, axis=0, prepend=bands[:1]))
    onset = _detrend(flux.sum(axis=1), int(round(fps * 0.5)))
    low_onset = _detrend(flux[:, low].sum(axis=1), int(round(fps * 0.5)))
    tempo, frames = librosa.beat.beat_track(onset_envelope=onset, sr=sr, hop_length=HOP, start_bpm=BPM_PRIOR, units="frames", trim=False)
    bpm_raw = float(np.atleast_1d(tempo)[0])
    bpm, frames, folded = vvv.fold_octave(bpm_raw, [int(f) for f in frames], onset, low_onset, BPM_MIN, BPM_MAX)
    if len(frames) >= 5:  # the tempo the beats actually keep (median spacing), not the tracker's prior-pulled estimate
        bpm = 60 * fps / float(np.polyfit(np.arange(len(frames)), frames, 1)[0])
    period = 60 / bpm * fps if bpm > 0 else fps
    times = [round(float(t), 3) for t in librosa.frames_to_time(frames, sr=sr, hop_length=HOP)]
    phase, phase_scores = vvv.downbeat_phase(frames, onset, low_onset, bands, period, meter) if frames else (0, [])
    downbeats = [t for i, t in enumerate(times) if i >= phase and (i - phase) % meter == 0]
    rms = librosa.feature.rms(S=S, frame_length=1024, hop_length=HOP)[0]
    energy = vvv.beat_energy(frames, rms, period)
    confident = len(frames) >= 2 * meter
    return {
        "bpm": round(bpm, 1), "bpm_tracked": round(bpm_raw, 1), "tempo_folded": folded, "meter": meter,
        "confident": confident,
        "beats": times, "downbeats": downbeats if confident else [], "downbeat_phase": phase if confident else None,
        "phase_scores": phase_scores,
        "accents": vvv.accents(times, frames, onset, low_onset),
        "energy": energy,
        "phrases": vvv.phrases(downbeats, times, energy, bpm, meter) if confident and downbeats else [],
    }


def analyze(path: Path) -> dict | None:
    loaded = load(path)
    if loaded is None:
        return None
    y, sr = loaded
    import librosa
    out = beat_map(y, sr)
    out["onsets"] = [round(float(t), 3) for t in librosa.onset.onset_detect(y=y, sr=sr, hop_length=HOP, units="time")]
    out["loudness_10hz"] = [round(float(v), 4) for v in librosa.feature.rms(y=y, hop_length=int(sr * 0.1))[0]]
    out["duration"] = round(len(y) / sr, 3)
    return out
