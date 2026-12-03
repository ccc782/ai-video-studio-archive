"""Subtitle service — multilingual ASR + translation + SRT/VTT/TXT export.

The 翻译助手 (Translation Assistant) project type uses this service for its
core pipeline:

  upload → transcribe_multilang (per-segment language tagged) →
  translate_to_primary (LLM batch fill ``translations[primary]``) →
  serialize_srt / serialize_vtt / serialize_txt (export per-language files)

Other modules (voiceover, screenplay, video-editing) are intended to consume
the same APIs without going through the translation-assistant project shell.
For that reason these helpers are deliberately **stateless** and operate on
``SubtitleSegment`` lists rather than reaching into ``SubtitleProject``.

Why a separate Gemini client (instead of extending ``GeminiVoiceoverAsrService``):
  • Different prompt contract (per-segment ``lang`` field — voiceover only
    needs a single project-level language).
  • Different consumer expectations (subtitle UX wants ``detected_languages``
    + ``primary_language`` ranking; voiceover doesn't).
  • Keeps voiceover unchanged so existing tests / users aren't disturbed.
  • Network/auth helpers are duplicated (~30 LOC) — refactor opportunity
    if a third consumer of Gemini multimodal lands.
"""

from services.subtitle_service.multilang_asr_service import (
    MultilangAsrError,
    MultilangAsrResult,
    MultilangAsrSegment,
    MultilangAsrService,
    MultilangAsrWord,
)
from services.subtitle_service.gemini_multilang_asr_service import (
    GeminiMultilangAsrService,
)
from services.subtitle_service.fake_multilang_asr_service import (
    FakeMultilangAsrService,
)
from services.subtitle_service.translation_pipeline import (
    TranslationError,
    translate_segments_to_lang,
)
from services.subtitle_service.audio_compression import (
    AudioCompressionError,
    probe_duration_s,
    shrink_audio_for_asr,
)
from services.subtitle_service.audio_chunking import (
    DEFAULT_CHUNKING_THRESHOLD_S,
    TranscribeEvent,
    transcribe_chunked,
)
from services.subtitle_service.subtitle_export import (
    SOURCE_LANG_SENTINEL,
    serialize_json,
    serialize_srt,
    serialize_txt,
    serialize_vtt,
)

__all__ = [
    "MultilangAsrError",
    "MultilangAsrResult",
    "MultilangAsrSegment",
    "MultilangAsrService",
    "MultilangAsrWord",
    "GeminiMultilangAsrService",
    "FakeMultilangAsrService",
    "TranslationError",
    "translate_segments_to_lang",
    "AudioCompressionError",
    "probe_duration_s",
    "shrink_audio_for_asr",
    "DEFAULT_CHUNKING_THRESHOLD_S",
    "transcribe_chunked",
    "TranscribeEvent",
    "serialize_srt",
    "serialize_vtt",
    "serialize_txt",
    "serialize_json",
    "SOURCE_LANG_SENTINEL",
]
