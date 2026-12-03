"""Scribe service Protocol — word-level ASR + diarization + audio events."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal, Protocol


class ScribeServiceError(RuntimeError):
    """Raised on any ASR failure (API error, file issue, parse error)."""


ScribeAudioEvent = Literal["laugh", "applause", "gasp", "breath", "sigh"]


@dataclass(frozen=True)
class ScribeWord:
    """One word with its precise time bounds + speaker tag.

    All times are **seconds** (3 decimals). This is the unit every word-snap
    cut decision aligns to — never cut mid-word. Speaker id is a stable
    string within a transcript ("S0", "S1", ...); cross-source mapping is
    not implied (speaker S0 in clip A may or may not equal S0 in clip B).
    """
    start: float
    end: float
    text: str
    speaker: str        # "S0" | "S1" | ...


@dataclass(frozen=True)
class ScribePhrase:
    """Phrase-level group of words.

    Breaks on silence ≥0.5s OR speaker change. The
    LLM reads phrases (~10 KB) rather than raw words (~100 KB) to keep
    context windows manageable on long shoots.

    ``language`` is per-phrase BCP-47 when the underlying ASR detects
    language per segment (Gemini multilang does; ElevenLabs Scribe gives
    one language at the result level). When unknown, leave as None and
    consumers can fall back to ``ScribeResult.language``.
    """
    start: float
    end: float
    text: str
    speaker: str
    words: list[ScribeWord] = field(default_factory=list[ScribeWord])
    audio_event: str | None = None  # one of ScribeAudioEvent values, or None
    language: str | None = None     # per-phrase BCP-47; None if not detected


@dataclass(frozen=True)
class ScribeResult:
    """Top-level transcript for one media file."""
    language: str                       # BCP-47 e.g. "zh", "en", "ja"
    duration_s: float                   # source media duration
    num_speakers: int                   # auto-detected count
    full_text: str                      # concatenated phrases, preview-only
    phrases: list[ScribePhrase]
    raw_response: dict[str, object] = field(default_factory=dict[str, object])
    """The unmodified provider response — kept for cache rehydration and
    later schema evolution. Never written into VlogPhrase directly."""


class ScribeService(Protocol):
    """Transcribe one media file. Implementations cache per source hash to
    keep immutable outputs of immutable inputs."""

    def transcribe(
        self,
        media_path: Path,
        *,
        num_speakers_hint: int | None = None,
        language_hint: str | None = None,
    ) -> ScribeResult: ...
