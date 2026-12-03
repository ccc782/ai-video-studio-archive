"""Voiceover ASR protocol — shared by Gemini impl and tests' Fake impl."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol


class VoiceoverAsrError(RuntimeError):
    """Raised on any ASR failure (file issue, API error, parse error)."""


@dataclass(frozen=True)
class VoiceoverAsrWord:
    text: str
    start_ms: int
    end_ms: int


@dataclass(frozen=True)
class VoiceoverAsrSegment:
    """One sentence-ish chunk. Agents use this as the default shot boundary
    when the scene-analysis step isn't run yet.
    """
    start_ms: int
    end_ms: int
    text: str
    words: list[VoiceoverAsrWord] = field(default_factory=list[VoiceoverAsrWord])
    # mg-asr (MotionGit 11-13): the sentence's language (BCP-47 main code), speaker (S1, S2… with diarization) and
    # confidence (share of characters the timing recognizer heard itself; None where it does not cover the language)
    language: str | None = None
    speaker: str | None = None
    confidence: float | None = None


@dataclass(frozen=True)
class VoiceoverAsrResult:
    language: str                 # e.g. "zh", "en"
    full_text: str                # concatenated segments, for previewing quickly
    segments: list[VoiceoverAsrSegment]


class VoiceoverAsrService(Protocol):
    """Transcribe a video file (audio track) with word-level timestamps."""
    def transcribe(self, video_path: Path, *, language_hint: str | None = None) -> VoiceoverAsrResult: ...
