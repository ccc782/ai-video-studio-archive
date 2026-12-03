"""AI director voiceover: copy text → one narration WAV for a Motion project that has no voice yet.

The copy is split at sentence boundaries into requests the existing TTS preview path accepts (≤ 500 chars, billed per
call), each result is decoded to one PCM format, and the parts are joined with a short pause into a single file. The
voice then goes through the director's normal voice-only path (recognition gives the captions).
"""
from __future__ import annotations

import re
import shutil
import subprocess
import threading
import wave
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

CHUNK_MAX_CHARS = 480
SAMPLE_RATE = 24000
GAP_SEC = 0.25

# A sentence ends at 。！？!?；; or a "." before a space (so "3.14" stays whole); closing quotes and brackets stay with
# it, and a line break always ends one.
_SENTENCE = re.compile(r"(?:[^。！？!?；;.]|\.(?=\S))*(?:(?:[。！？!?；;]+|\.(?=\s|$))[”’」』）)\]\"']*)?\s*")
_ENDED = re.compile(r"[。！？!?；;.，,、：:…—~～”’」』）)\]\"']$")
_SOFT_BREAKS = "，,、：:）) "


def _cut(sentence: str, limit: int) -> list[str]:
    """An over-long sentence breaks at its last comma or space within the limit, else at the limit."""
    parts: list[str] = []
    while len(sentence) > limit:
        at = max(sentence.rfind(mark, 0, limit) for mark in _SOFT_BREAKS)
        stop = at + 1 if at >= limit // 2 else limit
        parts.append(sentence[:stop].strip())
        sentence = sentence[stop:].lstrip()
    if sentence.strip():
        parts.append(sentence.strip())
    return parts


def split_copy(text: str, limit: int = CHUNK_MAX_CHARS) -> list[str]:
    """Chunks of whole sentences, in order, each 1..limit chars. Lines without an ending get one, so TTS pauses there."""
    pieces: list[str] = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        line = line.strip()
        if not line:
            continue
        line_pieces = [match.group(0) for match in _SENTENCE.finditer(line) if match.group(0).strip()]
        last = line_pieces[-1].rstrip()
        latin = bool(re.search(r"[\x21-\x7e]$", last))
        # Latin text keeps a space before the next line; CJK needs none.
        line_pieces[-1] = last + ("" if _ENDED.search(last) else "." if latin else "。") + (" " if latin else "")
        pieces.extend(line_pieces)
    chunks: list[str] = []
    pending = ""
    for piece in pieces:
        if len((pending + piece).strip()) <= limit:
            pending += piece
            continue
        if pending.strip():
            chunks.append(pending.strip())
        parts = _cut(piece, limit)
        chunks.extend(parts[:-1])
        pending = parts[-1] + piece[len(piece.rstrip()):] if parts else ""
    if pending.strip():
        chunks.append(pending.strip())
    return chunks


def chunk_credits(chunks: list[str], rate_per_1k_chars_rmb: float) -> int:
    """The same estimate the TTS preview path holds per request: at least 1 credit per call."""
    from services.billing_client import rmb_to_credits
    return sum(max(1, rmb_to_credits(len(chunk) / 1000.0 * rate_per_1k_chars_rmb)) for chunk in chunks)


def decode_pcm(path: Path) -> bytes:
    """Any TTS output → raw 24 kHz mono s16le, so parts from different voices or providers join cleanly."""
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        raise RuntimeError("拼接配音需要 FFmpeg")
    try:
        result = subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-i", str(path), "-map", "0:a:0", "-vn",
                                 "-ar", str(SAMPLE_RATE), "-ac", "1", "-f", "s16le", "-c:a", "pcm_s16le", "pipe:1"],
                                capture_output=True, timeout=120, check=True)
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("解码配音超时") from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError("配音音频无法解码") from exc
    return result.stdout


Synthesize = Callable[[str], str]
"""One chunk of copy → the path of its audio (billed by the caller's TTS path)."""


def synthesize_copy(chunks: list[str], output: Path, *, synthesize: Synthesize, decode: Callable[[Path], bytes] = decode_pcm,
                    discard: Callable[[Path], None] | None = None, cancel: threading.Event | None = None,
                    gap_sec: float = GAP_SEC) -> Iterator[dict[str, Any]]:
    """Synthesize the chunks in order and join them into one WAV with a pause between parts.

    Yields ``{"type": "progress", "index", "total"}`` before each request, then ``{"type": "done", ...}``. On any
    failure or cancel the partial file is removed; requests already made stay billed like any TTS preview.
    """
    if not chunks:
        raise ValueError("没有可朗读的文案")
    output.parent.mkdir(parents=True, exist_ok=True)
    partial = output.with_name(output.name + ".part")
    gap = b"\x00\x00" * round(SAMPLE_RATE * gap_sec)
    frames = 0
    try:
        with wave.open(str(partial), "wb") as joined:
            joined.setnchannels(1); joined.setsampwidth(2); joined.setframerate(SAMPLE_RATE)
            for index, chunk in enumerate(chunks):
                if cancel is not None and cancel.is_set():
                    raise RuntimeError("配音已停止")
                yield {"type": "progress", "index": index + 1, "total": len(chunks)}
                audio = Path(synthesize(chunk))
                try:
                    pcm = decode(audio)
                finally:
                    if discard is not None:
                        discard(audio)
                pcm = pcm[:len(pcm) // 2 * 2]
                if not pcm:
                    raise RuntimeError(f"第 {index + 1} 段配音没有声音，请重试")
                if index:
                    joined.writeframesraw(gap); frames += len(gap) // 2
                joined.writeframesraw(pcm); frames += len(pcm) // 2
        partial.replace(output)
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    yield {"type": "done", "audio_path": str(output), "duration_ms": round(frames * 1000 / SAMPLE_RATE),
           "chunks": len(chunks), "chars": sum(len(chunk) for chunk in chunks)}
