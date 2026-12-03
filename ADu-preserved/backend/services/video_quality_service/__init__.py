"""Video quality service — opencv-based per-frame metrics.

Powers ``timeline_ai.quality_detector`` for the AI 精剪 feature: detects
black frames, blur/defocus, and frozen segments.
"""

from services.video_quality_service.video_quality_service import (
    QualitySegment,
    QualityThresholds,
    VideoQualityError,
    VideoQualityReport,
    VideoQualityService,
    VideoQualityServiceImpl,
)

__all__ = [
    "QualitySegment",
    "QualityThresholds",
    "VideoQualityError",
    "VideoQualityReport",
    "VideoQualityService",
    "VideoQualityServiceImpl",
]
