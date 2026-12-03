"""Deterministic multilingual ASR stub for tests.

Returns a canned 6-segment 3-language transcript (zh / en / ru), so handler
+ route tests can exercise upload → transcribe → translate → export without
hitting Gemini. Segment timing scales loosely with file size to give
non-trivial coverage when fixtures vary.
"""

from __future__ import annotations

from pathlib import Path

from services.subtitle_service.multilang_asr_service import (
    MultilangAsrError,
    MultilangAsrResult,
    MultilangAsrSegment,
    MultilangAsrWord,
)


_CANNED_SEGMENTS: list[tuple[str, str]] = [
    ("zh-CN", "你要去吃中餐。"),
    ("ru",    "Почему?"),
    ("en",    "Because I make a video mom."),
    ("ru",    "Окей, окей."),
    ("en",    "Delicious. Delicious."),
    ("zh-CN", "在熊猫基地，每个外国人都必打卡。"),
]


class FakeMultilangAsrService:
    """Always returns the canned 6-segment 3-language transcript."""

    def __init__(self) -> None:
        self.calls: list[Path] = []

    def transcribe_multilang(
        self,
        media_path: Path,
        *,
        language_hints: list[str] | None = None,
        billing_ref_id: str | None = None,
    ) -> MultilangAsrResult:
        del billing_ref_id
        del language_hints
        if not media_path.is_file():
            raise MultilangAsrError(f"media file not found: {media_path}")
        self.calls.append(media_path)

        size = media_path.stat().st_size
        # Each canned segment ~3s; total scales modestly with file size to
        # mimic real behavior (more file → longer transcript), but stays
        # bounded so tests are fast.
        per_ms = max(2000, min(6000, size // 1000))
        segments: list[MultilangAsrSegment] = []
        for i, (lang, text) in enumerate(_CANNED_SEGMENTS):
            start = i * per_ms
            end = start + per_ms
            # Simple word breakdown for word-timestamp coverage.
            words: list[MultilangAsrWord] = []
            tokens = text.split() if " " in text else list(text)
            if tokens:
                step = per_ms // max(1, len(tokens))
                for k, tok in enumerate(tokens):
                    words.append(MultilangAsrWord(
                        text=tok,
                        start_ms=start + k * step,
                        end_ms=start + (k + 1) * step,
                    ))
            segments.append(MultilangAsrSegment(
                start_ms=start, end_ms=end, text=text, lang=lang, words=words,
            ))

        # Detected languages ranked by total duration; here all canned
        # segments share per_ms, so ranking is by appearance count.
        counts: dict[str, int] = {}
        for s in segments:
            counts[s.lang] = counts.get(s.lang, 0) + (s.end_ms - s.start_ms)
        detected = [lang for lang, _ in sorted(counts.items(), key=lambda kv: -kv[1])]

        return MultilangAsrResult(
            detected_languages=detected,
            primary_language=detected[0],
            segments=segments,
        )
