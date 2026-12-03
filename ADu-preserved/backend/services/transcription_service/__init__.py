"""Speech-to-text service used by the storyboard draft module (and later popcut)."""
from services.transcription_service.transcription_service import (
    TranscriptionService,
    TranscriptSegment,
    TranscriptionError,
)

__all__ = ["TranscriptionService", "TranscriptSegment", "TranscriptionError"]
