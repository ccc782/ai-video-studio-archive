"""Text-to-speech service: narration → audio file + caption file."""

from services.tts_service.tts_service import (
    TtsError,
    TtsResult,
    TtsService,
    VoicePreset,
)

__all__ = ["TtsError", "TtsResult", "TtsService", "VoicePreset"]
