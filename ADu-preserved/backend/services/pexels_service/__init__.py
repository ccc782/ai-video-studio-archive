"""跨工程视觉素材 service — Pexels API 接入（v2.1 B-1b）。

用于：
  • BGM 自动配图
  • VLOG 空镜补足
  • 视编 storyboard shot.visual_spec 为空时的自动找图
  • 短剧 ShotCard B-roll fallback

API：https://www.pexels.com/api/
  - 免费层 200 req/hr · 20 000 req/月
  - 邮箱秒批，admin panel `provider_credentials.pexels` 录入 api_key
  - CC0 免署名商用

缓存：app_data_root()/pexels-cache/  LRU 200 MB 上限（settings.json
``media_cache_max_mb`` 可调）。
"""

from .pexels_service import (
    PexelsService,
    PexelsServiceImpl,
    PexelsSearchResult,
    PexelsMedia,
    PexelsError,
)
from .fake_pexels import FakePexelsService

__all__ = [
    "PexelsService",
    "PexelsServiceImpl",
    "PexelsSearchResult",
    "PexelsMedia",
    "PexelsError",
    "FakePexelsService",
]
