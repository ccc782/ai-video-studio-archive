"""Audio → timestamped transcript service.

Used by the storyboard module to produce ASR segments it can segment on.
Exists as its own service so the segmentation logic stays Gemini-agnostic
and fakes can feed canned transcripts into handler tests.
"""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, TypedDict


class TranscriptSegment(TypedDict):
    """One chunk of transcribed speech with time alignment.

    start_ms and end_ms are relative to the start of the audio file, in
    milliseconds. text is the plain transcription (no SRT markup).
    """
    start_ms: int
    end_ms: int
    text: str


class TranscriptionError(Exception):
    """Raised when ASR fails irrecoverably (empty audio, network, etc.)."""


class TranscriptionService(Protocol):
    def transcribe(self, audio_path: Path) -> list[TranscriptSegment]:
        """Return time-aligned segments. Empty list if no speech detected.

        Must not raise for empty/silent audio — return []. Raise
        TranscriptionError only for network or provider-side failures.
        """
        ...
