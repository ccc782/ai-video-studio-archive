"""librosa 节拍检测 — BPM + 节拍时间点 + cut 对齐。

性能：librosa.beat.beat_track 对 1 分钟 mp3 约 2-3 秒（CPU），可接受。
对 3 分钟以上音轨建议异步任务化（v2.1 §4 主线 A-2 Jobs 任务层）。

精度：beat_track 对节拍稳定的音乐准确率 > 90%；电子/重击乐 95%+；
古典/atonal 较差。本 service 返回 ``confidence`` 字段，UI 可决定是否
显示节拍 ruler（confidence 低时不显示，避免误导用户）。
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol, cast

from services.numba_guard import librosa  # noqa: E402 — lazy: the system can stop the library (numba_guard.py)
import numpy as np

_logger = logging.getLogger(__name__)


@dataclass
class BeatAnalysis:
    """节拍分析结果。"""
    audio_path: str
    duration_sec: float
    bpm: float
    """节拍时间点（秒），相对音频起点。"""
    beat_times: list[float] = field(default_factory=list[float])
    """0-1 置信度。基于 onset envelope 强度方差。"""
    confidence: float = 0.0
    """VO7 能量包络：定频(energy_hz)采样的归一化 RMS(0-1),供模版/叠加层
    连续订阅(响度越大效果越强,不止离散节拍)。空 = 未算(老调用方/Fake)。"""
    energy_envelope: list[float] = field(default_factory=list[float])
    energy_hz: float = 0.0


class BeatDetectionService(Protocol):
    def analyze(self, audio_path: Path) -> BeatAnalysis:
        """提 BPM + 节拍时间点 + 置信度。"""
        ...

    def detect_bpm_only(self, audio_path: Path) -> float | None:
        """轻量版：只要 BPM，admin 上传 BGM 时用。失败返回 None。"""
        ...


class BeatDetectionServiceImpl:
    def analyze(self, audio_path: Path) -> BeatAnalysis:
        if not audio_path.exists():
            raise FileNotFoundError(f"audio not found: {audio_path}")

        try:
            y, sr = librosa.load(str(audio_path), sr=None, mono=True)
        except Exception as exc:
            raise RuntimeError(f"librosa load failed: {exc}") from exc

        sr_int = int(cast(int, sr))
        duration = float(len(y) / sr_int) if sr_int > 0 else 0.0

        # beat_track 返回 (tempo, beat_frames)
        # librosa >=0.10 起 tempo 是 ndarray（length-1），不是 scalar；
        # 直接 float(tempo_raw) 会触发 "only 0-dimensional arrays can
        # be converted to Python scalars"。用 np.asarray + flatten + [0] 兜底。
        try:
            tempo_raw, beat_frames = librosa.beat.beat_track(y=y, sr=sr_int)
        except Exception as exc:
            raise RuntimeError(f"beat_track failed: {exc}") from exc

        tempo_arr = np.asarray(tempo_raw).flatten()
        tempo_val = float(tempo_arr[0]) if tempo_arr.size > 0 else 0.0
        beat_times_arr = librosa.frames_to_time(beat_frames, sr=sr_int)
        beat_times = [float(t) for t in beat_times_arr]

        # 置信度：onset strength 方差越大节拍越清晰
        try:
            onset_env: np.ndarray = librosa.onset.onset_strength(y=y, sr=sr_int)  # pyright: ignore[reportUnknownMemberType]
            if onset_env.size > 0:
                mean = float(onset_env.mean())
                std = float(onset_env.std())
                # 简单归一化：std / (mean + std)，范围 [0, 1)
                confidence = std / (mean + std) if (mean + std) > 0 else 0.0
            else:
                confidence = 0.0
        except Exception:
            confidence = 0.0

        # VO7 能量包络:整轨 RMS → 重采样到定频(ENERGY_HZ)→ 归一化 0-1。
        # 定频是关键 —— 渲染端只要知道采样率就能按合成时间线性插值取能量,
        # 不必传逐帧时间戳。长轨也只 ENERGY_HZ×时长 个点(3min@20hz≈3600)。
        ENERGY_HZ = 20.0
        energy_envelope: list[float] = []
        try:
            rms = np.asarray(librosa.feature.rms(y=y)).flatten()  # pyright: ignore[reportUnknownMemberType]
            if rms.size > 0 and duration > 0:
                n_out = max(1, int(round(duration * ENERGY_HZ)))
                # 等间隔重采样到 n_out 点(线性插值)。
                src_x = np.linspace(0.0, 1.0, num=rms.size)
                dst_x = np.linspace(0.0, 1.0, num=n_out)
                resampled = np.interp(dst_x, src_x, rms)
                peak = float(resampled.max())
                if peak > 0:
                    resampled = resampled / peak  # 归一化到 0-1(峰值=1)
                energy_envelope = [round(float(v), 4) for v in resampled]
        except Exception as exc:
            _logger.warning("[beat] energy envelope failed for %s: %s", audio_path, exc)

        return BeatAnalysis(
            audio_path=str(audio_path),
            duration_sec=duration,
            bpm=tempo_val,
            beat_times=beat_times,
            confidence=confidence,
            energy_envelope=energy_envelope,
            energy_hz=ENERGY_HZ if energy_envelope else 0.0,
        )

    def detect_bpm_only(self, audio_path: Path) -> float | None:
        try:
            result = self.analyze(audio_path)
            return result.bpm
        except Exception as exc:
            _logger.warning("[beat] detect_bpm_only failed for %s: %s", audio_path, exc)
            return None


def snap_to_nearest_beat(
    target_time_sec: float,
    beat_times: list[float],
    max_offset_sec: float = 0.1,    # ±100ms
) -> float:
    """把 target_time_sec 对齐到最近的节拍点；超出 max_offset 则保持原值。

    用例：用户在时间线上 ripple cut 落点 t，调本函数返回对齐后的 t'。
    """
    if not beat_times:
        return target_time_sec
    # 二分找最近
    closest = min(beat_times, key=lambda b: abs(b - target_time_sec))
    if abs(closest - target_time_sec) <= max_offset_sec:
        return closest
    return target_time_sec
