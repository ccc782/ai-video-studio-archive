"""静音检测 service — ffmpeg silencedetect(内容感知去废话的测量侧)。"""

from .fake_silence_detect_service import FakeSilenceDetectService
from .silence_detect_service import SilenceDetectService, SilenceDetectServiceImpl

__all__ = ["SilenceDetectService", "SilenceDetectServiceImpl", "FakeSilenceDetectService"]
