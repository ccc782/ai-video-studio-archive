"""Piper neural TTS service — local CPU fallback (no network, no quota).

Real implementation deferred to v0.2 — Piper ships as a single binary +
``.onnx`` voice model file. Wiring will subprocess.run the piper CLI then
generate captions via word-timestamp output. Voice models live in
``$ADUDIR_APP_DATA_DIR/models/piper/<voice>.onnx``.

Repo: https://github.com/rhasspy/piper
"""

from __future__ import annotations

from pathlib import Path

from services.tts_service.tts_service import TtsError, TtsResult, VoicePreset


class PiperTtsService:
    def __init__(self, *, models_dir: Path, piper_binary: str = "piper") -> None:
        self._models_dir = models_dir
        self._piper_binary = piper_binary

    def synthesize(
        self,
        *,
        text: str,
        voice: VoicePreset,
        out_dir: Path,
        basename: str,
    ) -> TtsResult:
        del text, voice, out_dir, basename
        raise TtsError(
            "PiperTtsService not implemented yet — use FakeTtsService for tests. "
            "Real impl will subprocess piper binary at "
            f"{self._piper_binary!r} with voice models from {self._models_dir!r}."
        )
