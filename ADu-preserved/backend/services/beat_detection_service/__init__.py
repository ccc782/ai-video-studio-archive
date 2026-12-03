"""节拍检测 service — librosa.beat（v2.1 B-1f · Q6=完整三件事）。

用途（Q6 决策"完整三件事"）：
  ① 自动 BPM 检测 — admin panel 上传 BGM 时自动填 BgmLibraryEntry.bpm
  ② 节拍时间点列表 — 时间线 ruler 上画节拍 lane
  ③ "对齐到节拍"操作 — 用户选 cut 后微调到最近节拍 ±100ms

依赖：librosa>=0.10.0（pyproject 已装，~30 MB + numpy/scipy）。
"""

from .beat_detection_service import (
    BeatDetectionService,
    BeatDetectionServiceImpl,
    BeatAnalysis,
    snap_to_nearest_beat,
)

__all__ = [
    "BeatDetectionService",
    "BeatDetectionServiceImpl",
    "BeatAnalysis",
    "snap_to_nearest_beat",
]
