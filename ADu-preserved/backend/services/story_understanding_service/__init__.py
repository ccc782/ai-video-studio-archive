"""V4 Stage A — 整片故事理解 service。

跟 V3 ScriptReverseService 的关系：超集（多出主角识别、场景一致性、节拍、
推断剧本.md）。V4 上线 30 天稳定后 V3 service 可清理。
"""

from .story_understanding_service import (
    GeminiStoryUnderstandingService,
    NarrativeBeat,
    StoryProp,
    StoryProtagonist,
    StoryScene,
    StoryUnderstanding,
    StoryUnderstandingError,
    StoryUnderstandingService,
)

__all__ = [
    "StoryUnderstanding",
    "StoryUnderstandingError",
    "StoryUnderstandingService",
    "GeminiStoryUnderstandingService",
    "StoryProtagonist",
    "StoryScene",
    "StoryProp",
    "NarrativeBeat",
]
