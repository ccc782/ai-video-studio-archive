"""TTS service Protocol — narration text → (audio_path, caption_path, real_duration_ms).

Used by the voiceover module. Two real implementations live alongside:
  • VolcengineTtsService — Volcengine 大模型 TTS（默认中文，自然停顿好）
  • PiperTtsService     — local CPU fallback（Piper neural TTS，离线零成本）

Tests inject FakeTtsService which writes silence + fixed-length captions so
handler integration tests stay deterministic.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Protocol, TypedDict

VoicePreset = Literal[
    "zh_male_warm",
    "zh_female_warm",
    "zh_male_news",
    "zh_female_news",
    "en_male_warm",
    "en_female_warm",
]


class TtsResult(TypedDict):
    """One synthesized utterance.

    Paths are absolute. ``duration_ms`` is the real audio length the caller
    should reconcile against the planned ``shot.duration_ms`` (Reviewer Agent
    uses this to flag pacing drift > ±15%).
    """
    audio_path: str
    caption_path: str
    duration_ms: int


class TtsError(Exception):
    """Raised when synthesis fails irrecoverably (network, quota, bad voice)."""


class TtsService(Protocol):
    def synthesize(
        self,
        *,
        text: str,
        voice: VoicePreset,
        out_dir: Path,
        basename: str,
    ) -> TtsResult:
        """Synthesize ``text`` to ``out_dir/<basename>.{wav,srt}`` and report the real duration.

        Must produce both an audio file (wav or mp3) and a caption file (srt).
        ``basename`` is the bare stem — the implementation chooses the audio
        extension. Raises TtsError on network/quota/voice failures; never
        returns silently with empty paths.
        """
        ...
