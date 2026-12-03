"""Humanizer service — 去 AI 味脚本润色（v2.1 B6 · 主线 B 横向）。

定位：跨工程共用的"AI 文本润色"层，让 LLM 生成的旁白/解说/分镜描述
听起来不那么"模板感"。

调用方：
  • 视编助手 plan → script 阶段
  • 短剧助手 旁白生成
  • VLOG 助手 narration 润色

核心思想：
  • per-project 风格锁（首次润色后冻结 style_seed，保证一致性）
  • 用任意 LLMService Protocol 实现（Claude/Gemini/GPT 都行）
  • 缓存：同输入 + 同 seed → 同输出（避免重复 LLM 调用）
"""

from .humanizer_service import (
    HumanizerService,
    HumanizerServiceImpl,
    HumanizerStyle,
    HumanizerRequest,
    HumanizerResult,
    DEFAULT_STYLE,
    BANNED_OPENERS,
    BANNED_PATTERNS,
)
from .fake_humanizer import FakeHumanizerService

__all__ = [
    "HumanizerService",
    "HumanizerServiceImpl",
    "HumanizerStyle",
    "HumanizerRequest",
    "HumanizerResult",
    "DEFAULT_STYLE",
    "BANNED_OPENERS",
    "BANNED_PATTERNS",
    "FakeHumanizerService",
]
