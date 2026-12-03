"""跨工程 SFX 音效库 — 短促音效，按 category（动作类型）+ tags（关键词）
管理。架构跟 ``BgmLibraryService`` 对照，但语义不同（SFX 是点睛瞬间，BGM
是铺底氛围）。
"""

from .sfx_library_service import (
    ALLOWED_AUDIO_EXTS,
    CATEGORY_VOCAB,
    TAG_SUGGESTIONS,
    SfxLibraryEntry,
    SfxLibraryError,
    SfxLibraryService,
    SfxLibraryServiceImpl,
)

__all__ = [
    "CATEGORY_VOCAB",
    "TAG_SUGGESTIONS",
    "ALLOWED_AUDIO_EXTS",
    "SfxLibraryEntry",
    "SfxLibraryError",
    "SfxLibraryService",
    "SfxLibraryServiceImpl",
]
