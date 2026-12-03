"""ElevenLabs Scribe ASR service — word-level transcription with speaker
diarization and audio-event tagging. Powers the VLOG 工坊 ASR pipeline.

Scribe is used because:
- Per-word timestamps (not just per-segment) → can word-snap any cut.
- Speaker diarization (S0/S1/...) is reliable up to ~5 speakers.
- Tags audio events inline as ``(laughs)`` / ``(sighs)`` / ``(applause)``.
- Cached per source file (Hard Rule 9 — never re-transcribe).

The Protocol-then-Fake-then-Real layout matches every other service in this
repo. The handler depends on the Protocol; tests bind a ``FakeScribeService``;
production binds ``RealElevenLabsScribeService`` (which uses ``http_client``).
"""

from services.elevenlabs_scribe_service.scribe_service import (
    ScribeAudioEvent,
    ScribePhrase,
    ScribeResult,
    ScribeService,
    ScribeServiceError,
    ScribeWord,
)
from services.elevenlabs_scribe_service.fake_scribe_service import FakeScribeService
from services.elevenlabs_scribe_service.real_scribe_service import (
    RealElevenLabsScribeService,
)
from services.elevenlabs_scribe_service.gemini_adapter import GeminiScribeAdapter

__all__ = [
    "ScribeAudioEvent",
    "ScribePhrase",
    "ScribeResult",
    "ScribeService",
    "ScribeServiceError",
    "ScribeWord",
    "FakeScribeService",
    "RealElevenLabsScribeService",
    "GeminiScribeAdapter",
]
