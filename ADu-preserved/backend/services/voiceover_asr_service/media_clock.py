"""Anchor ASR audio to the source clock used by the video timeline."""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
from typing import BinaryIO


MOVIE_AUDIO_FILTER = "aresample=16000:async=1:first_pts=0"
_STANDALONE_AUDIO = {".mp3", ".m4a", ".mp4a", ".wav", ".aac", ".ogg", ".oga", ".opus", ".flac", ".aif", ".aiff", ".weba"}


def is_standalone_audio_path(media: Path) -> bool:
    return media.suffix.lower() in _STANDALONE_AUDIO


def has_motion_picture(ffmpeg: str, media: Path | BinaryIO) -> bool:
    sibling = Path(ffmpeg).with_name("ffprobe.exe" if os.name == "nt" else "ffprobe")
    ffprobe = os.environ.get("FFPROBE_BIN") or (str(sibling) if sibling.is_file() else shutil.which("ffprobe"))
    if not ffprobe:
        return False
    # A large source's already verified handle also gives the probe seekable input.
    # Both children share its file position on Windows, so rewind before extraction.
    source = None if isinstance(media, Path) else media
    input_args = (["-protocol_whitelist", "fd", "-fd", "0", "fd:"] if source is not None
                  else ["-protocol_whitelist", "file", str(media)])
    try:
        result = subprocess.run([
            ffprobe, "-v", "error", "-select_streams", "V", "-show_entries", "stream=index", "-of", "json", *input_args,
        ], stdin=source if source is not None else subprocess.DEVNULL, capture_output=True, check=True, timeout=10,
            close_fds=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return bool(json.loads(result.stdout).get("streams"))
    except (OSError, subprocess.SubprocessError, ValueError):
        # If the optional probe is unavailable, let the existing decode report any media error.
        return False
    finally:
        if source is not None:
            source.seek(0)
