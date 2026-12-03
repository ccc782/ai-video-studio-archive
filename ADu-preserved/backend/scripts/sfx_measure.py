"""音效客观测量：给内置音效库每条算出 AI 选用/放置需要的可测量字段。

只做本地确定性计算（ffmpeg 解码 + numpy/scipy），不调用任何模型或云服务。
口径对齐 sfx-kit（github.com/wyzowl/sfx-kit）的 sounds.json：
  - level.lufs  = K 加权（ITU-R BS.1770）最响 150 ms 窗口的响度
  - timing.*    = 可闻起点 / 起音 / 峰值 / 主体结束 / 可闻终点（秒）
  - sync.at     = 默认取峰值（冲击类）；渐强类（riser）由标注阶段改成主体结束
另给出亮度（谱质心）、噪声度（谱平坦度）、是否有音高，供标注判断音色。

用法：
  python scripts/sfx_measure.py <音频文件或目录>... --out measures.jsonl [--png-dir 频谱图目录]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import numpy as np
from scipy import signal

SR = 48000
AUDIO_EXTS = {".wav", ".ogg", ".mp3", ".flac", ".m4a", ".aif", ".aiff", ".opus"}

# BS.1770 K 加权两级 biquad（48 kHz 系数）
_K_SHELF = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
_K_HP = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def decode(path: Path) -> np.ndarray:
    """解码为 48 kHz float32，形状 (声道, 样本)。最多保留 2 声道。"""
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", str(path)],
        capture_output=True, text=True, check=True,
    )
    ch = max(1, min(2, int((probe.stdout.strip() or "1").split(",")[0])))
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le", "-ac", str(ch), "-ar", str(SR), "-"],
        capture_output=True, check=True,
    ).stdout
    data = np.frombuffer(raw, dtype=np.float32)
    return data.reshape(-1, ch).T.copy()


def _db(x: np.ndarray | float) -> Any:
    return 20 * np.log10(np.maximum(np.abs(x), 1e-10))


def loudest_150ms_lufs(x: np.ndarray) -> float:
    k = np.stack([signal.lfilter(*_K_HP, signal.lfilter(*_K_SHELF, c)) for c in x])
    # 单声道按双扬声器播放计（与 sfx-kit 一致）：能量 ×2
    power = (k ** 2).sum(axis=0) * (2.0 if x.shape[0] == 1 else 1.0)
    win = int(0.150 * SR)
    if power.size < win:
        power = np.pad(power, (0, win - power.size))
    hop = int(0.010 * SR)
    csum = np.concatenate([[0.0], np.cumsum(power)])
    starts = np.arange(0, power.size - win + 1, hop)
    ms = (csum[starts + win] - csum[starts]) / win
    return float(-0.691 + 10 * np.log10(max(ms.max(), 1e-12)))


def true_peak_dbtp(x: np.ndarray) -> float:
    up = signal.resample_poly(x, 4, 1, axis=1)
    return float(_db(np.abs(up).max()))


def envelope_db(mono: np.ndarray, frame: int = 240) -> np.ndarray:
    """5 ms 帧 RMS 包络（dBFS）。"""
    n = mono.size // frame
    if n == 0:
        return np.array([float(_db(np.sqrt((mono ** 2).mean() + 1e-20)))])
    rms = np.sqrt((mono[: n * frame].reshape(n, frame) ** 2).mean(axis=1) + 1e-20)
    return _db(rms)


def timing(mono: np.ndarray) -> dict[str, float]:
    frame = 240
    env = envelope_db(mono, frame)
    t = lambda i: round(i * frame / SR, 3)  # noqa: E731
    peak_i = int(env.argmax())
    peak_db = float(env[peak_i])
    floor = max(peak_db - 45.0, -70.0)
    audible = np.where(env >= floor)[0]
    onset = np.where(env >= peak_db - 10.0)[0]
    body = np.where(env >= peak_db - 20.0)[0]
    return {
        "audible_start": t(int(audible[0])) if audible.size else 0.0,
        "onset": t(int(onset[0])) if onset.size else 0.0,
        "peak": t(peak_i),
        "body_end": t(int(body[-1]) + 1) if body.size else t(env.size),
        "audible_end": t(int(audible[-1]) + 1) if audible.size else t(env.size),
    }


def spectral(mono: np.ndarray) -> dict[str, float | bool | str]:
    if mono.size < 2048:  # 极短点击音：补零到一个分析窗
        mono = np.pad(mono, (0, 2048 - mono.size))
    f, _, z = signal.stft(mono, SR, nperseg=2048, noverlap=1536)
    mag = np.abs(z)
    energy = (mag ** 2).sum(axis=0)
    keep = energy > energy.max() * 1e-3 if energy.size else energy
    m = mag[:, keep] if keep.any() else mag
    p = m ** 2 + 1e-20
    centroid = float(((f[:, None] * p).sum(0) / p.sum(0)).mean())
    flatness = float((np.exp(np.log(p).mean(0)) / p.mean(0)).mean())
    # 主体是否有稳定音高：取最响帧，看谱峰相对中位数的突出度
    col = p[:, int(p.sum(0).argmax())]
    tonal = bool(col.max() / (np.median(col) + 1e-20) > 1e4 and flatness < 0.05)
    # 低频占比（<150 Hz），判断是否偏低沉
    low = float(p[f < 150].sum() / p.sum())
    brightness = "dark" if centroid < 1200 else "bright" if centroid > 4500 else "balanced"
    return {
        "centroid_hz": round(centroid, 1),
        "flatness": round(flatness, 4),
        "low_ratio": round(low, 3),
        "tonal": tonal,
        "brightness": brightness,
    }


def spectrogram_png(mono: np.ndarray, out: Path, marks: dict[str, float]) -> None:
    """对数频率梅尔谱 + 包络 + 时间刻度，给标注阶段目视判断音色/走向。"""
    from PIL import Image, ImageDraw
    import librosa

    s = librosa.feature.melspectrogram(y=mono, sr=SR, n_fft=2048, hop_length=256, n_mels=128, fmax=20000)
    sdb = librosa.power_to_db(s, ref=np.max)
    img = np.clip((sdb + 80) / 80, 0, 1)[::-1]
    h, w = img.shape
    width = max(200, min(1000, w))
    rgb = (np.stack([img ** 0.6, img ** 1.4, (1 - img) * 0.5 + img * 0.3], -1) * 255).astype(np.uint8)
    pic = Image.fromarray(rgb).resize((width, 256))
    canvas = Image.new("RGB", (width, 256 + 70), (20, 20, 24))
    canvas.paste(pic, (0, 0))
    d = ImageDraw.Draw(canvas)
    env = envelope_db(mono)
    xs = np.linspace(0, width - 1, env.size)
    ys = 256 + 60 - np.clip((env + 70) / 70, 0, 1) * 55
    d.line(list(zip(xs.tolist(), ys.tolist())), fill=(120, 220, 140), width=1)
    dur = mono.size / SR
    for name, sec in marks.items():
        x = int(sec / max(dur, 1e-6) * (width - 1))
        d.line([(x, 0), (x, 256 + 70)], fill=(255, 200, 60) if name == "peak" else (90, 140, 255), width=1)
    d.text((4, 258), f"{dur:.2f}s  mel 0-20kHz  green=envelope  yellow=peak  blue=onset/body_end", fill=(220, 220, 220))
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out)


def measure(path: Path, png_dir: Path | None = None, rel_root: Path | None = None) -> dict[str, Any]:
    x = decode(path)
    mono = x.mean(axis=0)
    rel = str(path.relative_to(rel_root)) if rel_root else str(path)
    tm = timing(mono)
    row: dict[str, Any] = {
        "file": rel,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "duration": round(x.shape[1] / SR, 3),
        "channels": int(x.shape[0]),
        "timing": tm,
        "lufs_max150": round(loudest_150ms_lufs(x), 1),
        "true_peak_dbtp": round(true_peak_dbtp(x), 1),
        **spectral(mono),
    }
    if png_dir is not None:
        png = png_dir / (rel.replace("/", "__") + ".png")
        spectrogram_png(mono, png, {"onset": tm["onset"], "peak": tm["peak"], "body_end": tm["body_end"]})
        row["spectrogram"] = str(png)
    return row


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--png-dir", type=Path)
    ap.add_argument("--root", type=Path, help="file 字段相对此目录记录")
    a = ap.parse_args(argv)
    files: list[Path] = []
    for p in a.paths:
        files += sorted(q for q in p.rglob("*") if q.suffix.lower() in AUDIO_EXTS) if p.is_dir() else [p]
    ok = bad = 0
    with a.out.open("w", encoding="utf-8") as fh:
        for f in files:
            try:
                fh.write(json.dumps(measure(f, a.png_dir, a.root), ensure_ascii=False) + "\n")
                ok += 1
            except Exception as exc:  # 单条失败不拖垮整批，记录后继续
                print(f"[skip] {f}: {exc}", file=sys.stderr)
                bad += 1
    print(f"measured={ok} failed={bad} -> {a.out}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
