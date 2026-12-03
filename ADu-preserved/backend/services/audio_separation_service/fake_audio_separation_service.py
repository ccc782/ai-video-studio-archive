"""Deterministic stub for tests — no model load, no inference.

Returns canned ``SeparationResult`` paths (writes empty placeholder WAVs
on demand) so route + handler tests don't need real audio files or
audio-separator installed.
"""

from __future__ import annotations

from pathlib import Path

from services.audio_separation_service.audio_separation_service import (
    AudioSeparationError,
    SeparationResult,
)

# Minimal RIFF/WAVE header — 44 bytes, 0 samples. ffprobe / audio readers
# treat it as a valid 0-length WAV file. Enough for downstream existence /
# format checks without bundling a real audio fixture.
_EMPTY_WAV = (
    b"RIFF\x24\x00\x00\x00WAVE"
    b"fmt \x10\x00\x00\x00"
    b"\x01\x00\x01\x00\x44\xac\x00\x00\x88\x58\x01\x00\x02\x00\x10\x00"
    b"data\x00\x00\x00\x00"
)


class FakeAudioSeparationService:
    """For tests. Each ``separate(path)`` writes two empty WAVs into
    ``output_dir`` (a tmp dir set by the test) and returns their paths.
    Tests can assert on ``self.calls`` to verify what was requested.
    """

    def __init__(self, *, output_dir: Path | None = None) -> None:
        self._output_dir = output_dir
        self.calls: list[tuple[Path, str | None]] = []
        self.fail_for_paths: set[str] = set()
        """Add a path to ``fail_for_paths`` to make ``separate`` raise."""

    def separate(
        self,
        media_path: Path,
        *,
        model: str | None = None,
    ) -> SeparationResult:
        self.calls.append((media_path, model))
        if str(media_path) in self.fail_for_paths:
            raise AudioSeparationError(f"fake failure for {media_path}")
        out_dir = self._output_dir or media_path.parent / f".sep_{media_path.stem}"
        out_dir.mkdir(parents=True, exist_ok=True)
        vocals = out_dir / f"{media_path.stem}_vocals.wav"
        instrumental = out_dir / f"{media_path.stem}_instrumental.wav"
        vocals.write_bytes(_EMPTY_WAV)
        instrumental.write_bytes(_EMPTY_WAV)
        return SeparationResult(
            vocals_path=vocals,
            instrumental_path=instrumental,
            model=model or "fake-model",
        )
