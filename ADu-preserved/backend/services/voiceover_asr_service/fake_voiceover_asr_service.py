"""Deterministic ASR stub — returns a canned transcript derived from the
video file size. Lets handler/route tests exercise the full uploaded-video
pipeline without hitting Gemini."""

from __future__ import annotations

from pathlib import Path

from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrSegment,
    VoiceoverAsrWord,
)


class FakeVoiceoverAsrService:
    """Produces a 3-segment Mandarin transcript with synthetic word timings.

    Duration is derived from file size: each 100KB → 1s of audio. That keeps
    tests deterministic while still varying with test fixtures.
    """

    def __init__(self) -> None:
        self.calls: list[tuple[Path, str | None]] = []

    def transcribe(
        self,
        video_path: Path,
        *,
        language_hint: str | None = None,
    ) -> VoiceoverAsrResult:
        if not video_path.is_file():
            raise VoiceoverAsrError(f"video file not found: {video_path}")
        self.calls.append((video_path, language_hint))
        size = video_path.stat().st_size
        total_ms = max(3000, (size // 100_000) * 1000)
        # Three canned segments — enough to exercise overlay planning later.
        canned = [
            "这是口播助手上传视频测试的第一段文字。",
            "它会被转成带词级时间戳的结构化转录。",
            "后续的场景分析会在这上面叠加 Remotion 动画。",
        ]
        per = total_ms // len(canned)
        segments: list[VoiceoverAsrSegment] = []
        for i, text in enumerate(canned):
            seg_start = i * per
            seg_end = seg_start + per
            words: list[VoiceoverAsrWord] = []
            # Split text into 2-char groups for fake word boundaries (matches
            # our Gemini prompt's Mandarin grouping hint).
            groups = [text[j:j + 2] for j in range(0, len(text), 2) if text[j:j + 2].strip()]
            if groups:
                step = per // len(groups)
                for k, g in enumerate(groups):
                    w_start = seg_start + k * step
                    w_end = seg_start + (k + 1) * step
                    words.append(VoiceoverAsrWord(text=g, start_ms=w_start, end_ms=w_end))
            segments.append(VoiceoverAsrSegment(
                start_ms=seg_start,
                end_ms=seg_end,
                text=text,
                words=words,
            ))
        return VoiceoverAsrResult(
            language=language_hint or "zh",
            full_text=" ".join(canned),
            segments=segments,
        )
