"""Deterministic fake Scribe — wired in tests via ServiceBundle.

Returns a small canned phrase set whose timing only depends on the source
file's name (not its bytes), so tests stay reproducible across machines.
"""

from __future__ import annotations

from pathlib import Path

from services.elevenlabs_scribe_service.scribe_service import (
    ScribePhrase,
    ScribeResult,
    ScribeService,
    ScribeWord,
)


class FakeScribeService(ScribeService):
    """Fake — used in tests. Real implementations live alongside this file."""

    def __init__(
        self,
        *,
        canned_text: str = "我们到了乐山大佛。 真的很大。 妈妈说像我爷爷一样。",
        duration_s: float = 60.0,
        speakers: tuple[str, ...] = ("S0", "S1"),
    ) -> None:
        self._canned = canned_text
        self._duration = duration_s
        self._speakers = speakers

    def transcribe(
        self,
        media_path: Path,
        *,
        num_speakers_hint: int | None = None,
        language_hint: str | None = None,
    ) -> ScribeResult:
        phrases_text = [p.strip() for p in self._canned.split("。") if p.strip()]
        if not phrases_text:
            phrases_text = ["占位短语"]
        # Distribute phrases evenly across the (fake) duration.
        gap = max(0.5, self._duration / max(1, len(phrases_text) * 2))
        cursor = 1.0
        phrases: list[ScribePhrase] = []
        for i, text in enumerate(phrases_text):
            # ~0.25s per word, capped — only used by the fake.
            words: list[ScribeWord] = []
            chars = list(text)
            per_word = max(0.2, min(0.6, len(chars) * 0.05))
            for j, ch in enumerate(chars):
                w_start = cursor + j * per_word
                words.append(ScribeWord(
                    start=round(w_start, 3),
                    end=round(w_start + per_word, 3),
                    text=ch,
                    speaker=self._speakers[i % len(self._speakers)],
                ))
            phrase_end = words[-1].end if words else cursor + 1.0
            phrases.append(ScribePhrase(
                start=round(cursor, 3),
                end=round(phrase_end, 3),
                text=text,
                speaker=self._speakers[i % len(self._speakers)],
                words=words,
                audio_event=None,
            ))
            cursor = phrase_end + gap

        return ScribeResult(
            language=language_hint or "zh",
            duration_s=self._duration,
            num_speakers=len(self._speakers),
            full_text=" ".join(phrases_text),
            phrases=phrases,
            raw_response={"fake": True, "source": str(media_path)},
        )
