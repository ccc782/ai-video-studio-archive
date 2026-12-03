"""Gemini multilang ASR → ScribeService adapter.

VlogHandler depends on the ``ScribeService`` Protocol. ElevenLabs Scribe
is the original implementation (word-level + diarization), but Gemini's
multilang ASR — already used by the subtitle module — has noticeably
better Chinese accuracy and detects language per segment, which is
critical for mixed-language VLOG sources.

This adapter wraps a ``MultilangAsrService`` so it can be dropped into
the same slot. The mapping:

  MultilangAsrSegment.text       → ScribePhrase.text
  MultilangAsrSegment.lang       → ScribePhrase.language  (new field)
  MultilangAsrSegment.start_ms   → ScribePhrase.start (converted to seconds)
  MultilangAsrSegment.end_ms     → ScribePhrase.end
  MultilangAsrSegment.words[]    → ScribePhrase.words[] (if available)
  speaker                         → "S0" (Gemini multilang doesn't diarize)
  audio_event                     → None (Gemini doesn't tag events)

Per-segment language is the WHOLE reason for using Gemini here. The VLOG
analysis pipeline reads it to decide whether to translate each phrase
into the project's primary language.
"""

from __future__ import annotations

import logging
from pathlib import Path

from services.elevenlabs_scribe_service.scribe_service import (
    ScribePhrase, ScribeResult, ScribeService, ScribeServiceError, ScribeWord,
)
from services.subtitle_service.multilang_asr_service import (
    MultilangAsrError, MultilangAsrService,
)

_logger = logging.getLogger(__name__)


class GeminiScribeAdapter(ScribeService):
    """Adapter that lets VlogHandler use Gemini's multilang ASR as if it
    were ElevenLabs Scribe.

    Construct with a ``MultilangAsrService`` (typically the same
    ``GeminiMultilangAsrService`` instance the subtitle module uses).
    """

    def __init__(self, inner: MultilangAsrService) -> None:
        self._inner = inner

    def transcribe(
        self,
        media_path: Path,
        *,
        num_speakers_hint: int | None = None,
        language_hint: str | None = None,
    ) -> ScribeResult:
        # The hints map nowhere in Gemini's surface — it auto-detects.
        # We accept them for Protocol compatibility but log when set so the
        # caller knows the hint isn't being respected.
        if num_speakers_hint is not None:
            _logger.debug("GeminiScribeAdapter: num_speakers_hint ignored (Gemini doesn't diarize)")
        if language_hint is not None:
            _logger.debug("GeminiScribeAdapter: language_hint ignored (Gemini auto-detects)")

        try:
            result = self._inner.transcribe_multilang(media_path)
        except MultilangAsrError as exc:
            raise ScribeServiceError(f"Gemini ASR failed: {exc}") from exc
        except Exception as exc:  # noqa: BLE001
            raise ScribeServiceError(f"Gemini ASR errored: {exc}") from exc

        phrases: list[ScribePhrase] = []
        full_text_parts: list[str] = []
        duration_s = 0.0
        for seg in result.segments:
            start = round(seg.start_ms / 1000.0, 3)
            end = round(seg.end_ms / 1000.0, 3)
            if end <= start:
                continue
            words = [
                ScribeWord(
                    start=round(w.start_ms / 1000.0, 3),
                    end=round(w.end_ms / 1000.0, 3),
                    text=w.text,
                    speaker="S0",
                )
                for w in (seg.words or [])
            ]
            phrases.append(ScribePhrase(
                start=start,
                end=end,
                text=seg.text,
                speaker="S0",
                words=words,
                audio_event=None,
                language=seg.lang,
            ))
            full_text_parts.append(seg.text)
            duration_s = max(duration_s, end)

        return ScribeResult(
            language=result.primary_language or "zh",
            duration_s=duration_s,
            num_speakers=1,
            full_text=" ".join(full_text_parts),
            phrases=phrases,
            raw_response={"adapter": "gemini_multilang", "via": "subtitle_service"},
        )
