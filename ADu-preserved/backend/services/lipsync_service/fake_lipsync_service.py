"""FakeLipsyncService — used in tests AND when the user hasn't configured
a real lipsync provider yet.

Behaviour:
  • Copies the reference video to the output path (so the rendered
    timeline shows the reference speaker, just not lipsynced).
  • If ffmpeg is available, muxes the audio over the copied video to
    at least preserve the new TTS narration. If ffmpeg isn't available
    we fall back to silent copy so the pipeline still completes.

This is a graceful-degradation path — the UI surfaces a "no API key
configured, output is reference-clip placeholder" warning rather than
exploding with HTTP 500 when the user previews the pipeline before
configuring sync.so.
"""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from services.lipsync_service.lipsync_service import (
    LipsyncQuality,
    LipsyncResult,
    LipsyncService,
)


class FakeLipsyncService(LipsyncService):
    """Returns a (reference + new audio) muxed mp4 in lieu of real lipsync."""

    def __init__(self, *, ffmpeg_path: str = "ffmpeg") -> None:
        self._ffmpeg = ffmpeg_path
        # Track per-instance call count so tests can assert the handler
        # actually iterates through all shots rather than caching.
        self.calls: list[tuple[Path, Path]] = []

    def generate(
        self,
        *,
        audio_path: Path,
        reference_video_path: Path,
        out_dir: Path,
        basename: str,
        quality: LipsyncQuality = "standard",
        audio_duration_ms: int | None = None,
    ) -> LipsyncResult:
        del quality  # ignored in fake — same output regardless of tier
        out_dir.mkdir(parents=True, exist_ok=True)
        target = out_dir / f"{basename}.mp4"
        if not reference_video_path.is_file():
            raise FileNotFoundError(f"reference video missing: {reference_video_path}")
        if not audio_path.is_file():
            raise FileNotFoundError(f"audio missing: {audio_path}")
        self.calls.append((audio_path, reference_video_path))
        # Try to mux audio over reference using ffmpeg. The first try is
        # a stream-copy (-c:v copy) which is fast; the audio is replaced
        # with the new track. If that fails (codec mismatch / no audio
        # stream on source) fall through to a silent copy.
        try:
            subprocess.run(
                [
                    self._ffmpeg,
                    "-y",
                    "-loglevel", "error",
                    "-i", str(reference_video_path),
                    "-i", str(audio_path),
                    "-map", "0:v:0",
                    "-map", "1:a:0",
                    "-c:v", "copy",
                    "-c:a", "aac",
                    "-shortest",
                    str(target),
                ],
                check=True,
                capture_output=True,
            )
        except (subprocess.CalledProcessError, FileNotFoundError):
            shutil.copy2(reference_video_path, target)
        # Compute reported duration_ms — prefer the passed-in audio_duration_ms,
        # otherwise probe with ffprobe (best-effort).
        duration_ms = audio_duration_ms or _probe_duration_ms(audio_path) or 3000
        return LipsyncResult(
            output_path=str(target.resolve()),
            duration_ms=duration_ms,
            provider_job_id=None,
        )

    def is_configured(self) -> bool:
        # Fake is "always" usable — it's the fallback path.
        return True


def _probe_duration_ms(path: Path) -> int | None:
    """Best-effort duration probe via ffprobe. Returns None on any error
    so callers fall back to a default duration."""
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(path),
            ],
            stderr=subprocess.DEVNULL,
        )
        sec = float(out.decode().strip())
        return int(sec * 1000)
    except Exception:
        return None
