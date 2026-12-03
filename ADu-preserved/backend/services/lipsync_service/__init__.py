"""Lipsync service: (audio, reference video) → mp4 of the reference
speaker mouthing the audio.

The voiceover module uses this to "finish" pieces where the tech-blogger
only shot the opening 5-30s + wrote the rest of the narration. TTS
generates the audio; this service generates the matching talking-head
video so the speaker stays on screen throughout.

Two implementations available, picked by app_handler based on env:

  • ``ViduLipsyncService`` — Vidu (https://platform.vidu.cn). Default
    when VIDU_API_KEY is set. RMB-billed, China-hosted. URL-only API,
    so files go through our Tokyo uploader, or a user-owned R2/S3 if
    LIPSYNC_PRESIGNED_BASE is configured (never a public anonymous host).
  • ``FakeLipsyncService`` — copy reference + remux audio. Used in
    tests and as a no-config fallback so the pipeline always finishes
    when no API key is set.

历史上还有 SyncSoLipsyncService（api.sync.so，CN 墙），已下线。
"""

from services.lipsync_service.lipsync_service import (
    LipsyncError,
    LipsyncQuality,
    LipsyncResult,
    LipsyncService,
)
from services.lipsync_service.fake_lipsync_service import FakeLipsyncService
from services.lipsync_service.vidu_lipsync_service import ViduLipsyncService
from services.lipsync_service.runninghub_infinitetalk_service import (
    RunningHubInfiniteTalkService,
)

__all__ = [
    "LipsyncError",
    "LipsyncQuality",
    "LipsyncResult",
    "LipsyncService",
    "FakeLipsyncService",
    "ViduLipsyncService",
    "RunningHubInfiniteTalkService",
]
