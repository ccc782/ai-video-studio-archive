"""Video quality analysis — opencv-based per-frame metrics for AI 精剪。

为 ``timeline_ai.quality_detector`` 提供逐帧的画面质量信号：
  • luminance     平均灰度 (0-255)，过低 → 黑屏/曝光不足
  • laplacian     拉普拉斯方差，过低 → 模糊/失焦
  • frame_diff    相邻帧 MSE，过低 → 画面静止

设计要点：
  • 缓存的是**原始 metrics ndarray**，不是阈值后的结果 —— 这样三档敏感度
    (保守/温和/激进) 切换不需要重新解码视频
  • cache key = sha1(absolute_path + mtime + sample_fps) → ``.npz``
  • analyze() 把 metrics + thresholds → VideoQualityReport (区间列表)
"""

from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import numpy as np

_logger = logging.getLogger(__name__)

_DEFAULT_SAMPLE_FPS = 5
_LAPLACIAN_KERNEL_SIZE = 3
_NATIVE_FPS_FALLBACK = 30.0


class VideoQualityError(RuntimeError):
    """opencv 打不开 / 文件不存在 / 解码失败时抛。"""


@dataclass(frozen=True)
class QualitySegment:
    """一段质量问题区间 — 调用方坐标系（trim 后的 clip 内时间）。"""
    start_sec: float
    end_sec: float
    score: float       # 0..1，越大越严重


@dataclass(frozen=True)
class VideoQualityReport:
    duration_sec: float
    sample_fps: int
    black_segments: list[QualitySegment] = field(default_factory=lambda: [])
    blurry_segments: list[QualitySegment] = field(default_factory=lambda: [])
    static_segments: list[QualitySegment] = field(default_factory=lambda: [])


@dataclass(frozen=True)
class QualityThresholds:
    """敏感度参数。三档由 quality_detector 映射到具体值。"""
    black_luminance_max: float = 16.0      # 0-255, 平均亮度低于此算黑
    blur_laplacian_min: float = 80.0       # 拉普拉斯方差，越小越模糊
    static_diff_max: float = 1.0           # 帧差 MSE 低于此算静止
    min_segment_sec: float = 0.4           # 太短的段不报


@dataclass(frozen=True)
class _FrameMetrics:
    """逐帧原始 metric。缓存以这个为单位（与阈值无关）。"""
    sample_fps: int
    duration_sec: float
    luminance: np.ndarray         # shape=(N,), float32, 范围 [0, 255]
    laplacian: np.ndarray         # shape=(N,), float32
    frame_diff: np.ndarray        # shape=(N,), float32, frame_diff[0] = 0


class VideoQualityService(Protocol):
    def analyze(
        self,
        media_path: Path,
        *,
        sample_fps: int = _DEFAULT_SAMPLE_FPS,
        trim_start_sec: float = 0.0,
        trim_end_sec: float = 0.0,
        thresholds: QualityThresholds | None = None,
    ) -> VideoQualityReport: ...


class VideoQualityServiceImpl:
    """opencv-backed implementation with mtime-keyed metrics cache."""

    def __init__(
        self,
        *,
        cache_dir: Path | None = None,
    ) -> None:
        self._cache_dir = cache_dir
        if cache_dir is not None:
            cache_dir.mkdir(parents=True, exist_ok=True)

    def analyze(
        self,
        media_path: Path,
        *,
        sample_fps: int = _DEFAULT_SAMPLE_FPS,
        trim_start_sec: float = 0.0,
        trim_end_sec: float = 0.0,
        thresholds: QualityThresholds | None = None,
    ) -> VideoQualityReport:
        if sample_fps <= 0:
            raise VideoQualityError(f"sample_fps must be > 0, got {sample_fps}")
        if not media_path.is_file():
            raise VideoQualityError(f"media file not found: {media_path}")
        th = thresholds or QualityThresholds()
        metrics = self._load_or_compute(media_path, sample_fps)
        return _build_report(
            metrics,
            thresholds=th,
            trim_start_sec=max(0.0, trim_start_sec),
            trim_end_sec=max(0.0, trim_end_sec),
        )

    def _load_or_compute(self, media_path: Path, sample_fps: int) -> _FrameMetrics:
        cache_path = self._cache_path(media_path, sample_fps)
        if cache_path is not None and cache_path.is_file():
            try:
                data = np.load(cache_path)
                return _FrameMetrics(
                    sample_fps=int(data["sample_fps"]),
                    duration_sec=float(data["duration_sec"]),
                    luminance=data["luminance"],
                    laplacian=data["laplacian"],
                    frame_diff=data["frame_diff"],
                )
            except Exception as exc:
                _logger.warning(
                    "[video_quality] cache read failed for %s: %s — recomputing",
                    cache_path, exc,
                )
        metrics = _compute_metrics(media_path, sample_fps)
        if cache_path is not None:
            try:
                np.savez(
                    cache_path,
                    sample_fps=metrics.sample_fps,
                    duration_sec=metrics.duration_sec,
                    luminance=metrics.luminance,
                    laplacian=metrics.laplacian,
                    frame_diff=metrics.frame_diff,
                )
            except OSError as exc:
                _logger.warning("[video_quality] cache write failed for %s: %s", cache_path, exc)
        return metrics

    def _cache_path(self, media_path: Path, sample_fps: int) -> Path | None:
        if self._cache_dir is None:
            return None
        try:
            mtime = int(media_path.stat().st_mtime)
        except OSError:
            return None
        key = f"{media_path.resolve()}:{mtime}:fps{sample_fps}"
        digest = hashlib.sha1(key.encode("utf-8")).hexdigest()
        return self._cache_dir / f"{digest}.npz"


# ── compute ────────────────────────────────────────────────────────────


def _compute_metrics(media_path: Path, sample_fps: int) -> _FrameMetrics:
    """读视频，每 ``native_fps / sample_fps`` 帧采一次，算 luminance /
    laplacian / 帧差。

    用 ``cv2.VideoCapture`` 顺序 read。对 5fps 采样 + 1080p 视频，处理速度
    大约是实时的 5-10 倍（10 分钟视频 ~1-2 分钟）。如果将来需要更快可以
    切到 ffmpeg pipe + numpy decode。
    """
    # Loading OpenCV is only needed for an uncached scan. Its DLL load can fail under Windows memory pressure.
    import cv2  # type: ignore[import-untyped]

    cap = cv2.VideoCapture(str(media_path))  # type: ignore[no-untyped-call]
    if not cap.isOpened():
        raise VideoQualityError(f"opencv could not open: {media_path}")
    try:
        native_fps_raw: float = float(cap.get(cv2.CAP_PROP_FPS))  # type: ignore[no-untyped-call]
        native_fps = native_fps_raw if native_fps_raw > 0 else _NATIVE_FPS_FALLBACK
        step = max(1, int(round(native_fps / sample_fps)))

        luminance: list[float] = []
        laplacian: list[float] = []
        frame_diff: list[float] = []
        prev_gray: np.ndarray | None = None

        idx = 0
        while True:
            ret, frame = cap.read()  # type: ignore[no-untyped-call]
            if not ret:
                break
            if idx % step == 0:
                gray: np.ndarray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)  # type: ignore[no-untyped-call]
                luminance.append(float(gray.mean()))
                lap: np.ndarray = cv2.Laplacian(  # type: ignore[no-untyped-call]
                    gray, cv2.CV_64F, ksize=_LAPLACIAN_KERNEL_SIZE,
                )
                laplacian.append(float(lap.var()))
                if prev_gray is not None:
                    d_arr = (gray.astype(np.float32) - prev_gray.astype(np.float32)) ** 2
                    frame_diff.append(float(d_arr.mean()))
                else:
                    frame_diff.append(0.0)
                prev_gray = gray
            idx += 1
    finally:
        cap.release()  # type: ignore[no-untyped-call]

    n = len(luminance)
    duration_sec = n / sample_fps if n > 0 else 0.0
    return _FrameMetrics(
        sample_fps=sample_fps,
        duration_sec=duration_sec,
        luminance=np.array(luminance, dtype=np.float32),
        laplacian=np.array(laplacian, dtype=np.float32),
        frame_diff=np.array(frame_diff, dtype=np.float32),
    )


# ── threshold → segments ───────────────────────────────────────────────


def _build_report(
    metrics: _FrameMetrics,
    *,
    thresholds: QualityThresholds,
    trim_start_sec: float,
    trim_end_sec: float,
) -> VideoQualityReport:
    fps = metrics.sample_fps
    n = metrics.luminance.size
    s_idx = max(0, int(round(trim_start_sec * fps)))
    e_idx = n - max(0, int(round(trim_end_sec * fps)))
    if e_idx <= s_idx:
        return VideoQualityReport(duration_sec=0.0, sample_fps=fps)

    lum = metrics.luminance[s_idx:e_idx]
    lap = metrics.laplacian[s_idx:e_idx]
    df = metrics.frame_diff[s_idx:e_idx]

    min_frames = max(1, int(round(thresholds.min_segment_sec * fps)))

    black_mask = lum < thresholds.black_luminance_max
    blurry_mask = lap < thresholds.blur_laplacian_min
    # 帧差跳过第一帧（占位 0）—— 否则每条 clip 开头都被标静止
    static_mask = df < thresholds.static_diff_max
    if static_mask.size > 0:
        static_mask = static_mask.copy()
        static_mask[0] = False

    return VideoQualityReport(
        duration_sec=(e_idx - s_idx) / fps,
        sample_fps=fps,
        black_segments=_mask_to_segments(
            black_mask, lum, fps, min_frames,
            threshold=thresholds.black_luminance_max,
        ),
        blurry_segments=_mask_to_segments(
            blurry_mask, lap, fps, min_frames,
            threshold=thresholds.blur_laplacian_min,
        ),
        static_segments=_mask_to_segments(
            static_mask, df, fps, min_frames,
            threshold=thresholds.static_diff_max,
        ),
    )


def _mask_to_segments(
    mask: np.ndarray,
    metric: np.ndarray,
    fps: int,
    min_frames: int,
    *,
    threshold: float,
) -> list[QualitySegment]:
    """连续 True 段 → ``QualitySegment`` 列表，过滤掉短于 min_frames 的。

    score = 1 - mean_metric / threshold，clip 到 [0, 1]。metric 越远低于
    threshold（更黑/更模糊/更静止），score 越接近 1。
    """
    if mask.size == 0:
        return []
    padded = np.concatenate(([False], mask, [False]))
    diff = np.diff(padded.astype(np.int8))
    starts = np.where(diff == 1)[0]
    ends = np.where(diff == -1)[0]
    safe_threshold = max(0.01, threshold)
    out: list[QualitySegment] = []
    for s, e in zip(starts, ends):
        if (e - s) < min_frames:
            continue
        mean_val = float(metric[s:e].mean()) if e > s else 0.0
        score = float(np.clip(1.0 - mean_val / safe_threshold, 0.0, 1.0))
        out.append(QualitySegment(
            start_sec=float(s) / fps,
            end_sec=float(e) / fps,
            score=score,
        ))
    return out
