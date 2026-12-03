"""Voiceover ASR service — uploaded video → word-timestamped transcript.

Used exclusively by the voiceover ``uploaded_video`` pipeline. Unlike the
existing ``transcription_service`` (which returns sentence-level Whisper
output), this one must provide **word-level timestamps** so the Remotion
overlay planner can pin animations to specific words (Q3=A choice).
"""

from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrService,
    VoiceoverAsrSegment,
    VoiceoverAsrWord,
)
from services.voiceover_asr_service.gemini_voiceover_asr_service import (
    GeminiVoiceoverAsrService,
)
from services.voiceover_asr_service.volcengine_voiceover_asr_service import (
    VolcengineVoiceoverAsrService,
)
from services.voiceover_asr_service.fake_voiceover_asr_service import (
    FakeVoiceoverAsrService,
)

__all__ = [
    "VoiceoverAsrError",
    "VoiceoverAsrResult",
    "VoiceoverAsrSegment",
    "VoiceoverAsrWord",
    "VoiceoverAsrService",
    "GeminiVoiceoverAsrService",
    "VolcengineVoiceoverAsrService",
    "FakeVoiceoverAsrService",
]
