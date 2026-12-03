"""Video probe service — thin ffmpeg/ffprobe wrappers for the voiceover
``uploaded_video`` pipeline.

Responsibilities:
  • Probe uploaded video metadata (duration, dimensions, fps, audio tracks)
  • Extract keyframes at specific timestamps for vision-based scene analysis
  • Stay provider-agnostic — callers pass absolute paths, get absolute paths back
"""

from services.video_probe_service.video_probe_service import (
    CancellableVideoProbeService,
    VideoProbeCancelled,
    VideoProbeError,
    VideoProbeResult,
    VideoProbeService,
    VideoProbeServiceImpl,
)

__all__ = [
    "CancellableVideoProbeService",
    "VideoProbeCancelled",
    "VideoProbeError",
    "VideoProbeResult",
    "VideoProbeService",
    "VideoProbeServiceImpl",
]
