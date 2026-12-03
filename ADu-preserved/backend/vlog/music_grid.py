"""配乐的拍点网格:BPM、每一拍(文件秒)、强拍、每拍能量、建议入点、循环区间。

风格模板自带的配乐在做模板时算好写进 ``music.json``(``scripts/vlog_style_music.py``);用户换成自己的一首歌时,
导入那一刻在本机算一次、跟歌放在一起(``<应用数据>/bgm-library/user/<id>.grid.json``)。librosa 在这里才加载。
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from services.numba_guard import librosa  # noqa: E402 — lazy: the system can stop the library (numba_guard.py)
import numpy as np

SR = 22050
HOP = 256


def _onset(y: np.ndarray, *, fmax: float | None = None) -> np.ndarray:
    kw: dict[str, Any] = {"y": y, "sr": SR, "hop_length": HOP}
    if fmax:
        kw["fmax"] = fmax
        kw["n_mels"] = 32
    return np.asarray(librosa.onset.onset_strength(**kw))


def analyze(path: Path) -> dict[str, Any]:
    y, _ = librosa.load(str(path), sr=SR, mono=True)
    duration = len(y) / SR
    _, perc = librosa.effects.hpss(y)
    env = _onset(perc)
    tempo0 = float(np.atleast_1d(librosa.feature.tempo(onset_envelope=env, sr=SR, hop_length=HOP))[0])
    tempo, frames = librosa.beat.beat_track(onset_envelope=env, sr=SR, hop_length=HOP, start_bpm=tempo0, tightness=400)
    bpm = float(np.atleast_1d(tempo)[0])
    beats = librosa.frames_to_time(frames, sr=SR, hop_length=HOP)
    # 拍点吸到 ±60 ms 内最强的打击乐起音上(onset 包络找的拍常常整体偏后一点)
    t_env = librosa.frames_to_time(np.arange(len(env)), sr=SR, hop_length=HOP)
    win = int(0.06 * SR / HOP)
    refined: list[float] = []
    shifts: list[float] = []
    for f in frames:
        lo, hi = max(0, f - win), min(len(env), f + win + 1)
        k = lo + int(np.argmax(env[lo:hi]))
        if env[k] > 1.5 * float(np.median(env[lo:hi])):
            refined.append(float(t_env[k]))
            shifts.append(float(t_env[k] - t_env[f]))
        else:
            refined.append(float(t_env[f]))
    # 系统偏差统一校正,个别拍不跳来跳去:用中位偏移整体平移,而不是逐拍乱吸
    shift = float(np.median(shifts)) if shifts else 0.0
    beats = np.array([b + shift for b in beats])
    beats = beats[(beats >= 0) & (beats < duration)]
    low = _onset(y, fmax=150.0)
    # 拍还是反拍:onset 追踪常锁在镲片的反拍上。真正的拍落着底鼓——半拍点上的低频起音明显更强,就整体挪半拍
    # (2026-11-07 实测开场曲 Boo Boo Song 网格错了半拍:底鼓在半拍点上,比值 0.76)
    def low_at(ts: np.ndarray) -> float:
        idx = np.clip(np.round(ts * SR / HOP).astype(int), 0, len(low) - 1)
        return float(np.mean([low[max(0, i - 2):i + 3].max() for i in idx])) if len(idx) else 0.0
    half = beats[:-1] + np.diff(beats) / 2
    kick_on_beat, kick_on_half = low_at(beats), low_at(half)
    phase_flipped = kick_on_half > kick_on_beat * 1.15
    if phase_flipped:
        beats = half
    # 强拍:4/4,哪个相位上低频(底鼓)起音和和声变化最强
    chroma = librosa.feature.chroma_stft(y=y, sr=SR, hop_length=HOP)
    nov = np.concatenate([[0.0], np.linalg.norm(np.diff(chroma, axis=1), axis=0)])

    def at(series: np.ndarray, t: float) -> float:
        i = int(round(t * SR / HOP))
        lo, hi = max(0, i - 2), min(len(series), i + 3)
        return float(series[lo:hi].max()) if hi > lo else 0.0

    lo_s = np.array([at(low, b) for b in beats])
    ch_s = np.array([at(nov, b) for b in beats])
    z = lambda v: (v - v.mean()) / (v.std() + 1e-9)  # noqa: E731
    score = z(lo_s) + z(ch_s)
    phase_scores = [float(score[p::4].mean()) for p in range(4)]
    phase = int(np.argmax(phase_scores))
    ranked = sorted(phase_scores, reverse=True)
    confidence = round(float(ranked[0] - ranked[1]), 3)
    downbeats = beats[phase::4]
    # 每拍能量(0–1,按 95 分位归一)
    rms = librosa.feature.rms(y=y, hop_length=HOP)[0]
    t_rms = librosa.frames_to_time(np.arange(len(rms)), sr=SR, hop_length=HOP)
    edges = np.concatenate([beats, [duration]])
    energy = []
    for a, b in zip(edges[:-1], edges[1:]):
        m = (t_rms >= a) & (t_rms < b)
        energy.append(float(rms[m].mean()) if m.any() else 0.0)
    e = np.array(energy)
    e = np.clip(e / (np.percentile(e, 95) + 1e-9), 0, 1)
    # 入点:第一个能量到中位以上、之后 8 拍也不掉的强拍(跳过淡入的前奏)
    med = float(np.median(e))
    entry = float(downbeats[0]) if len(downbeats) else 0.0
    for d in downbeats:
        i = int(np.searchsorted(beats, d))
        if i + 8 <= len(e) and float(e[i:i + 8].mean()) >= med:
            entry = float(d)
            break
    # 循环区间:入点到尾声前最后一个强拍(留出 4 秒尾巴),之间至少 8 小节
    tail = [float(d) for d in downbeats if d <= duration - 4.0]
    loop = [entry, tail[-1]] if tail and tail[-1] - entry >= 8 * 4 * 60 / max(bpm, 1) else None
    return {
        "duration": round(duration, 3),
        "bpm": round(bpm, 2),
        "confidence": confidence,
        "shiftMs": round(shift * 1000, 1),
        "kickRatio": round(max(kick_on_beat, kick_on_half) / max(min(kick_on_beat, kick_on_half), 1e-9), 2),
        "phaseFlipped": bool(phase_flipped),
        "beats": [round(float(b), 3) for b in beats],
        "downbeats": [round(float(d), 3) for d in downbeats],
        "energy": [round(float(x), 3) for x in e],
        "entry": round(entry, 3),
        "loop": [round(x, 3) for x in loop] if loop else None,
    }
