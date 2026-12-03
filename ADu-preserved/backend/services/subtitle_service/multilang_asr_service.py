"""Multilingual ASR Protocol — used by SubtitleHandler + cross-module callers.

Distinct from ``services.voiceover_asr_service.VoiceoverAsrService`` because:
  • Result returns a ranked ``detected_languages`` list (voiceover gives one).
  • Each segment carries its own ``lang`` (voiceover assumes single-lang).
  • Word-level timing is optional but supported when the impl can provide it.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol, runtime_checkable


class MultilangAsrError(RuntimeError):
    """Raised on any multilang-ASR failure (file issue, API error, parse)."""


@dataclass(frozen=True)
class MultilangAsrWord:
    text: str
    start_ms: int
    end_ms: int


@dataclass(frozen=True)
class MultilangAsrSegment:
    """One segment with its own detected source language.

    ``lang`` is BCP-47 (e.g. "zh-CN", "en", "ja", "ru"). ``text`` is verbatim
    in that language — no translation. ``words`` is empty when the impl
    doesn't supply word-level timestamps; populated when available.
    """
    start_ms: int
    end_ms: int
    text: str
    lang: str
    words: list[MultilangAsrWord] = field(default_factory=list[MultilangAsrWord])
    needs_review: bool = False


@dataclass(frozen=True)
class MultilangAsrResult:
    """Aggregate ASR output.

    ``detected_languages`` is ordered by speech duration desc, so
    ``detected_languages[0]`` matches ``primary_language`` in the typical
    case (impl is free to use a different ranking criterion if useful).
    """
    detected_languages: list[str]   # all langs found in the audio
    primary_language: str           # most-spoken — sane default for "translate to X"
    segments: list[MultilangAsrSegment]


@runtime_checkable
class MultilangAsrService(Protocol):
    def transcribe_multilang(
        self,
        media_path: Path,
        *,
        language_hints: list[str] | None = None,
        billing_ref_id: str | None = None,
    ) -> MultilangAsrResult: ...
