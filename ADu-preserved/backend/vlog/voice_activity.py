"""Where someone speaks in a clip, fast and on the person's machine: Silero VAD v5 (ONNX, MIT, 2.3 MB, in
`voice_model/`) on onnxruntime — no torch, no whisper, no network. It only says *whether* and *where* a voice is; what
is said is heard afterwards by MotionGit's recognition, and only for these stretches (用户 11-13：本地用准确性不高、速度
更快的判断是否有对话，有对话的再交识别 API). Tuned to let too much through rather than miss talk: a lower threshold
than Silero's default and a pad around every stretch.

    python -m vlog.voice_activity <clip> [<clip> …]      # prints each clip's voiced stretches
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np

MODEL = Path(__file__).with_name("voice_model") / "silero_vad.onnx"
RATE = 16_000
WINDOW = 512                 # Silero v5 at 16 kHz: 32 ms a step, with the 64 samples before it as context
CONTEXT = 64
# Measured on 三亚 (48 clips with sound, MotionGit's transcripts as the truth): every clip where someone talks peaks at
# 0.25 or more (beach wind, Russian, a whisper behind the camera), most silent ones at 0.16 or less — but inside talk
# Silero often stays far below its own 0.5, so a clip is judged by its peak and its stretches are drawn generously.
CLIP_VOICED = 0.2            # a clip whose peak reaches this is sent to be heard (let too much through, miss nothing)
THRESHOLD = 0.15             # a stretch starts here (Silero's default is 0.5) …
NEG_THRESHOLD = 0.08         # … and ends only when the voice falls this low
MIN_VOICE_S = 0.1            # shorter blips (a clink) are not talk
MIN_GAP_S = 1.0              # gaps shorter than this inside talk are pauses: one stretch
PAD_S = 1.0                  # kept around each stretch of a long clip sent in parts
WHOLE_S = 60.0               # recognition is paid by the started minute: a clip this short is sent whole, never trimmed
VERSION = "silero-v5/2"


@lru_cache(maxsize=1)
def _session():
    import onnxruntime as ort
    opts = ort.SessionOptions()
    opts.inter_op_num_threads = 1
    opts.intra_op_num_threads = 1
    return ort.InferenceSession(str(MODEL), sess_options=opts, providers=["CPUExecutionProvider"])


def _pcm(path: Path) -> np.ndarray:
    """The clip's first audio track, 16 kHz mono float. iPhones also record an Apple Positional Audio track ffmpeg
    cannot decode; ffmpeg's own pick is tried when the first track will not decode."""
    for pick in (["-map", "0:a:0"], []):
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), *pick, "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-"],
                             capture_output=True).stdout
        if raw:
            return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
    return np.zeros(0, np.float32)


def probabilities(pcm: np.ndarray) -> np.ndarray:
    """Silero's voice probability every 32 ms."""
    s = _session()
    state = np.zeros((2, 1, 128), np.float32)
    context = np.zeros((1, CONTEXT), np.float32)
    sr = np.array(RATE, np.int64)
    n = len(pcm) // WINDOW
    out = np.zeros(n, np.float32)
    for i in range(n):
        chunk = pcm[i * WINDOW:(i + 1) * WINDOW][None, :]
        x = np.concatenate([context, chunk], axis=1)
        p, state = s.run(None, {"input": x, "state": state, "sr": sr})
        context = chunk[:, -CONTEXT:]
        out[i] = p[0, 0]
    return out


def stretches(prob: np.ndarray, duration: float) -> list[list[float]]:
    """[[start, end], …] in seconds where a voice is (hysteresis between the two thresholds), short blips dropped,
    breath-long gaps joined."""
    step = WINDOW / RATE
    spans: list[list[float]] = []
    on, start = False, 0.0
    for i, p in enumerate(prob):
        t = i * step
        if not on and p >= THRESHOLD:
            on, start = True, t
        elif on and p < NEG_THRESHOLD:
            on = False
            spans.append([start, t])
    if on:
        spans.append([start, len(prob) * step])
    joined: list[list[float]] = []
    for a, b in spans:
        if joined and a - joined[-1][1] < MIN_GAP_S:
            joined[-1][1] = b
        else:
            joined.append([a, b])
    return [[round(a, 2), round(min(b, duration), 2)] for a, b in joined if b - a >= MIN_VOICE_S]


def padded(spans: list[list[float]], duration: float, pad: float = PAD_S) -> list[list[float]]:
    """The stretches to send to recognition: each widened by `pad` and merged where they then touch."""
    out: list[list[float]] = []
    for a, b in spans:
        a, b = max(0.0, a - pad), min(duration, b + pad)
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return [[round(a, 2), round(b, 2)] for a, b in out]


def voice(path: Path, duration: float, cache: Path | None = None) -> dict:
    """{"v": VERSION, "peak": highest voice probability, "voiced": peak ≥ CLIP_VOICED, "spans": [[s, e], …] (only
    when voiced), "seconds": their length} for one clip. Cached by file."""
    key = cache / f"voice-{hashlib.sha1(f'{path.resolve()}|{duration}|{VERSION}'.encode()).hexdigest()[:16]}.json" if cache else None
    if key and key.exists():
        return json.loads(key.read_text())
    prob = probabilities(_pcm(path))
    peak = float(prob.max()) if len(prob) else 0.0
    spans = stretches(prob, duration) if peak >= CLIP_VOICED else []
    out = {"v": VERSION, "peak": round(peak, 2), "voiced": peak >= CLIP_VOICED, "spans": spans, "seconds": round(sum(b - a for a, b in spans), 2)}
    if key:
        key.parent.mkdir(parents=True, exist_ok=True)
        key.write_text(json.dumps(out))
    return out


def to_hear(v: dict, duration: float) -> list[list[float]]:
    """What of a clip goes to recognition: nothing when no voice; the whole clip when it is short (paid by the started
    minute either way, and Silero's stretches can miss quiet words); else its stretches, padded."""
    if not v.get("voiced"):
        return []
    if duration <= WHOLE_S or not v.get("spans"):
        return [[0.0, round(duration, 2)]]
    return padded(v["spans"], duration)


if __name__ == "__main__":
    import time
    for f in sys.argv[1:]:
        t0 = time.time()
        p = Path(f)
        d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout or 0)
        v = voice(p, d)
        print(p.name, f"{d:.1f}s", f"{time.time() - t0:.2f}s", v["spans"])
