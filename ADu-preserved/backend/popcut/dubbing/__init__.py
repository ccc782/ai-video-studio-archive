"""短剧多语言翻译配音 (translation + dubbing) pipeline.

The screenplay/popcut backend is **stateless** w.r.t. project data — the
full ``PopcutData`` lives in the frontend. These modules therefore expose
pure functions that take the inputs a route hands them (shot dialogue,
character roster, target language, voice casting) and return results the
frontend stores back into ``PopcutData.dubbing``.

Stage layout (see ``docs/SCREENPLAY_TRANSLATION_DUBBING_PLAN.md``):

  extract.py    台词抽取 + 说话人归属 + (可选) ASR 时间校准
  translate.py  LLM 批量翻译 (镜像 voiceover_translation 的批量模式)
  casting.py    每角色每语言音色解析 (库存/克隆, 跨语种回落库存)
  synthesize.py 逐 line TTS, 自然语速 (不变速; 超时长只标 overflow, 靠精简改短)
  mix.py        人声分离, 丢人声留环境声

Nothing here holds heavy services as module state — they are injected per
call so the same pure functions are trivially testable with fakes.
"""

from __future__ import annotations

from .types import (
    DialogueLine,
    DubbingAudio,
    DubbingLang,
    FitMethod,
    ShotInput,
    SpeakerRef,
)

__all__ = [
    "DialogueLine",
    "DubbingAudio",
    "DubbingLang",
    "FitMethod",
    "ShotInput",
    "SpeakerRef",
]
