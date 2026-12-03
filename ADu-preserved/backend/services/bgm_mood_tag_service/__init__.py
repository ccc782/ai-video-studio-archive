"""自动 mood-tag:让 Gemini 听一段 BGM 样本,产出 mood/style/bpm 标签。

入库时若用户没填 mood_tags(SP2),BgmLibraryServiceImpl.add_file 会 lazy 调本服务
推断标签——和"缺 BPM 时用 librosa 自动检测"是同一类侧效应(纯增益、失败静默回退)。
标签强约束在 ``MOOD_VOCAB`` / ``STYLE_VOCAB`` 内,避免碎片化近义词。
"""

from services.bgm_mood_tag_service.bgm_mood_tag_service import (
    BgmMoodTag,
    BgmMoodTagError,
    BgmMoodTagService,
    BgmMoodTagServiceImpl,
)

__all__ = [
    "BgmMoodTag",
    "BgmMoodTagError",
    "BgmMoodTagService",
    "BgmMoodTagServiceImpl",
]
