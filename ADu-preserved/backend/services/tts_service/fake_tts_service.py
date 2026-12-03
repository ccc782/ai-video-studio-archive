"""Deterministic in-process TTS used by handler integration tests.

Writes a silent WAV header (44-byte RIFF) and a one-line SRT covering the
whole utterance. Duration is derived from text length so tests can assert
on Reviewer-Agent pacing drift logic.
"""

from __future__ import annotations

import struct
import wave
from pathlib import Path

from services.tts_service.tts_service import TtsResult, VoicePreset

# Roughly 240ms per Mandarin character matches a normal presenter pace
# (~4 chars / second). The old 80ms/char estimate made shots 3x too short,
# which in turn made videos feel blank because overlay animations finished
# before any entrance frame had time to render.
_MS_PER_CHAR = 240


class FakeTtsService:
    def __init__(self, *, ms_per_char: int = _MS_PER_CHAR) -> None:
        self._ms_per_char = ms_per_char
        self.calls: list[tuple[str, VoicePreset, Path, str]] = []

    def synthesize(
        self,
        *,
        text: str,
        voice: VoicePreset,
        out_dir: Path,
        basename: str,
    ) -> TtsResult:
        self.calls.append((text, voice, out_dir, basename))
        out_dir.mkdir(parents=True, exist_ok=True)
        duration_ms = max(500, len(text) * self._ms_per_char)
        audio_path = out_dir / f"{basename}.wav"
        caption_path = out_dir / f"{basename}.srt"

        with wave.open(str(audio_path), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(16000)
            n_frames = int(16000 * duration_ms / 1000)
            wav.writeframes(struct.pack("<" + "h" * n_frames, *([0] * n_frames)))

        srt = (
            "1\n"
            f"00:00:00,000 --> {_format_srt_ts(duration_ms)}\n"
            f"{text}\n"
        )
        caption_path.write_text(srt, encoding="utf-8")

        return TtsResult(
            audio_path=str(audio_path),
            caption_path=str(caption_path),
            duration_ms=duration_ms,
        )


def _format_srt_ts(ms: int) -> str:
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms_part = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms_part:03d}"
