"""跨工程 BGM 音乐库 service — catalog 持久化 + 上传/管理。

跟 ``timeline_ai.bgm_engine`` 的关系:本 service 管"有哪些音乐"(catalog
state + 文件),engine 管"用 LLM 选哪首"(无状态算法)。route 层把两个
拼起来:库内 entries → engine 推荐 → 用户选 → 时间线落地。
"""

from .bgm_library_service import (
    ALLOWED_AUDIO_EXTS,
    BgmLibraryEntry,
    BgmLibraryError,
    BgmLibraryService,
    BgmLibraryServiceImpl,
    MOOD_VOCAB,
    STYLE_VOCAB,
)

__all__ = [
    "ALLOWED_AUDIO_EXTS",
    "BgmLibraryEntry",
    "BgmLibraryError",
    "BgmLibraryService",
    "BgmLibraryServiceImpl",
    "MOOD_VOCAB",
    "STYLE_VOCAB",
]
