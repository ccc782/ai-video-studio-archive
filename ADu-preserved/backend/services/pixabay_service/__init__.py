"""Pixabay API service — Pexels 备用，图片/插画/音乐分类更全（v2.1 B-1c）。

API：https://pixabay.com/api/docs/
  - 免费层 100 req/min（软上限）
  - 邮箱秒批，admin panel `provider_credentials.pixabay` 录入 api_key
  - CC0 免署名商用
  - **国内有时被墙，走东京代理通路**
"""

from .pixabay_service import (
    PixabayService,
    PixabayServiceImpl,
    PixabaySearchResult,
    PixabayMedia,
    PixabayError,
)
from .fake_pixabay import FakePixabayService

__all__ = [
    "PixabayService",
    "PixabayServiceImpl",
    "PixabaySearchResult",
    "PixabayMedia",
    "PixabayError",
    "FakePixabayService",
]
