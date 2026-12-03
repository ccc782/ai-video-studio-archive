"""Video caption service — VLM-driven shot description for "参考视频翻拍".

Drives the screenplay assistant's "import reference video" feature:
given a video segment, returns the AIGC prompt fields that fill in a
popcut shot card.
"""

from services.video_caption_service.video_caption_service import (
    ShotCaption,
    VideoCaptionError,
    VideoCaptionService,
    VideoCaptionServiceImpl,
)

__all__ = [
    "ShotCaption",
    "VideoCaptionError",
    "VideoCaptionService",
    "VideoCaptionServiceImpl",
]
