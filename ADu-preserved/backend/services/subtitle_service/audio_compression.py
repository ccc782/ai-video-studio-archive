"""Auto-shrink audio to fit Gemini's 18 MB inline-blob ceiling.

Calculates the highest mono-AAC bitrate that fits the target byte budget
across the audio's actual duration, then re-encodes with ffmpeg. Caps at
96 kbps (above this speech ASR sees no quality gain) and floors at 24 kbps
(below this speech becomes unintelligible — user should split the file
instead).

For ADuDir's typical 25-min audio file at 192 kbps stereo (~35 MB on disk),
this produces ~10 MB at 56 kbps mono — well within the 18 MB cap and still
high enough quality for Gemini Flash to transcribe accurately.
"""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
from pathlib import Path

_logger = logging.getLogger(__name__)

# Default target. 17 MB leaves 1 MB margin under Gemini's 18 MB inline cap
# for SDK overhead (boundary headers, base64 if it ever goes that route).
_DEFAULT_TARGET_BYTES = 17 * 1024 * 1024

# Bitrate band. Above ``_MAX_BITRATE_KBPS`` is wasted bytes for speech ASR
# (Gemini Flash can't tell the difference). Below ``_MIN_BITRATE_KBPS``
# voices become muddled enough that ASR accuracy collapses — better to ask
# the user to split the file than to silently degrade.
_MAX_BITRATE_KBPS = 96
_MIN_BITRATE_KBPS = 24

# Safety: aim for 95% of the budget. ffmpeg's CBR is approximate (±2-5%);
# undershooting avoids occasional "encoded to 18.3 MB" oops.
_BITRATE_SAFETY_FACTOR = 0.95

# How long ffmpeg + ffprobe may run. Audio re-encode of a 25-min file is
# ~3-5s on modern hardware; 60s is a generous ceiling for 3-hour files.
_FFMPEG_TIMEOUT_S = 60.0


class AudioCompressionError(RuntimeError):
    """Raised when ffmpeg is missing, fails, or the audio cannot be
    compressed under the target without dropping below the intelligibility
    floor."""


def shrink_audio_for_asr(
    input_path: Path,
    output_path: Path,
    *,
    target_bytes: int = _DEFAULT_TARGET_BYTES,
) -> Path:
    """Re-encode ``input_path`` to mono AAC fitting ``target_bytes``.

    No-op (returns input_path unchanged) when the input is already small
    enough — caller can use the returned path either way and skip a copy
    step.

    Raises ``AudioCompressionError`` when the audio is so long that even
    minimum-bitrate encoding would overflow the budget. The caller should
    surface this as a "请把文件切成小段" message — not silently truncate
    or fall back to garbled audio.
    """
    if not input_path.is_file():
        raise AudioCompressionError(f"audio file not found: {input_path}")

    size = input_path.stat().st_size
    if size <= target_bytes:
        _logger.info(
            "[audio-shrink] %s already fits (%.1f MB ≤ %.1f MB target) — skip",
            input_path.name, size / 1024 / 1024, target_bytes / 1024 / 1024,
        )
        return input_path

    duration_s = _probe_duration_s(input_path)
    if duration_s <= 0:
        raise AudioCompressionError(
            f"could not determine duration of {input_path.name} — ffprobe returned 0"
        )

    # bytes/sec budget → bits/sec → kbps. Apply safety, then clamp.
    target_bytes_per_sec = (target_bytes / duration_s) * _BITRATE_SAFETY_FACTOR
    target_bitrate_kbps = int(target_bytes_per_sec * 8 / 1000)
    bitrate_kbps = max(_MIN_BITRATE_KBPS, min(_MAX_BITRATE_KBPS, target_bitrate_kbps))

    if target_bitrate_kbps < _MIN_BITRATE_KBPS:
        # Even the minimum bitrate overflows budget at this duration.
        # Let the user know they need to chunk it themselves.
        max_min = (_MIN_BITRATE_KBPS * 1000 * duration_s / 8) / 1024 / 1024
        max_dur_min = (target_bytes * 8 / (_MIN_BITRATE_KBPS * 1000)) / 60
        raise AudioCompressionError(
            f"音频时长 {duration_s/60:.1f} 分钟，即使压到最低音质 ({_MIN_BITRATE_KBPS}kbps) "
            f"仍需 {max_min:.1f}MB，超过 {target_bytes/1024/1024:.0f}MB 上限。"
            f"请把音频切成 ≤ {max_dur_min:.0f} 分钟的小段后分别上传。"
        )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        _ffmpeg_binary(),
        "-y",
        "-i", str(input_path),
        "-vn",                              # drop any video tracks
        "-c:a", "aac",
        "-b:a", f"{bitrate_kbps}k",
        "-ac", "1",                          # mono (halves size; ASR doesn't care)
        "-ar", "16000",                      # 16 kHz sample rate (speech sweet spot)
        "-movflags", "+faststart",
        str(output_path),
    ]
    _logger.info(
        "[audio-shrink] %s: %.1f MB → encoding to %d kbps mono (target %.1f MB, %.1f min)",
        input_path.name, size / 1024 / 1024, bitrate_kbps,
        target_bytes / 1024 / 1024, duration_s / 60,
    )
    try:
        subprocess.run(
            cmd, capture_output=True, text=True,
            timeout=_FFMPEG_TIMEOUT_S, check=True,
        )
    except subprocess.CalledProcessError as exc:
        raise AudioCompressionError(
            f"ffmpeg compression failed: {(exc.stderr or exc.stdout or '').strip()[:300]}"
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise AudioCompressionError(
            f"ffmpeg compression timed out (>{_FFMPEG_TIMEOUT_S:.0f}s)"
        ) from exc

    if not output_path.is_file():
        raise AudioCompressionError(f"ffmpeg exited 0 but {output_path} is missing")

    out_size = output_path.stat().st_size
    if out_size > target_bytes:
        # CBR overshoot — rare but possible. Try one more pass at -10% bitrate.
        retry_kbps = max(_MIN_BITRATE_KBPS, int(bitrate_kbps * 0.9))
        if retry_kbps < bitrate_kbps:
            _logger.warning(
                "[audio-shrink] first pass overshot (%.1f MB > %.1f MB), retrying at %d kbps",
                out_size / 1024 / 1024, target_bytes / 1024 / 1024, retry_kbps,
            )
            cmd[cmd.index("-b:a") + 1] = f"{retry_kbps}k"
            subprocess.run(cmd, capture_output=True, text=True, timeout=_FFMPEG_TIMEOUT_S, check=True)
            out_size = output_path.stat().st_size

    _logger.info(
        "[audio-shrink] done: %s (%.1f MB)",
        output_path.name, out_size / 1024 / 1024,
    )
    return output_path


# ── ffprobe / ffmpeg helpers ─────────────────────────────────────────────


def probe_duration_s(path: Path) -> float:
    """Return media duration in seconds via ffprobe. 0 on failure.

    Works on any media file ffprobe can read — audio-only or video.
    Public counterpart to ``_probe_duration_s`` for callers outside this
    module that need a duration without going through ``VideoProbeService``
    (which raises on audio-only files because it requires a video stream).
    """
    return _probe_duration_s(path)


def _probe_duration_s(path: Path) -> float:
    """Internal alias kept for back-compat with callers in this file."""
    cmd = [
        _ffprobe_binary(),
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "json",
        str(path),
    ]
    try:
        res = subprocess.run(
            cmd, capture_output=True, text=True,
            timeout=15.0, check=True,
        )
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
        _logger.warning("[audio-shrink] ffprobe failed for %s: %s", path, exc)
        return 0.0
    try:
        data = json.loads(res.stdout)
        return float(data.get("format", {}).get("duration", 0.0))
    except (json.JSONDecodeError, ValueError):
        return 0.0


def _ffmpeg_binary() -> str:
    path = shutil.which("ffmpeg")
    if not path:
        raise AudioCompressionError("ffmpeg 未安装 — `brew install ffmpeg` 后重试")
    return path


def _ffprobe_binary() -> str:
    path = shutil.which("ffprobe")
    if not path:
        raise AudioCompressionError("ffprobe 未安装 — `brew install ffmpeg` 后重试")
    return path
