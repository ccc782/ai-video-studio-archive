"""Gemini 3.1 Flash TTS — REST client for the voiceover pipeline.

API doc: https://ai.google.dev/gemini-api/docs/speech-generation

Endpoint: ``POST v1beta/models/<model>:generateContent``.
Auth: ``x-goog-api-key: <gemini-api-key>`` (same key as the Gemini LLM/ASR
services — no extra admin-panel entry).
Output: ``candidates[0].content.parts[0].inlineData.data`` — base64-encoded
raw PCM, s16le / 24 kHz / mono. We wrap it into a standard RIFF-WAV so the
rest of the pipeline (Remotion / ffprobe / SRT timing) treats it like any
other TTS output.

Kept parallel in shape to VolcengineTtsService so the voiceover handler can
route between providers via a thin selector.
"""

from __future__ import annotations

import base64
import logging
import os
import re
import struct
import time
import wave
from pathlib import Path
from typing import Any, Callable, cast

import requests

from gemini_endpoint import BASE_URL as _GEMINI_BASE
from services.tts_service.tts_service import TtsError, TtsResult, VoicePreset

_logger = logging.getLogger(__name__)

# 官方 Gemini TTS 模型；relay 用别名则设 GEMINI_TTS_MODEL 覆盖（见 gemini_dubbing_tts_service）。
_DEFAULT_MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
_ENDPOINT_TMPL = f"{_GEMINI_BASE}/v1beta/models/{{model}}:generateContent"
_TIMEOUT = (15, 60)
_MAX_RETRIES = 3
_RETRY_SLEEP = 1.5
_PCM_SAMPLE_RATE = 24_000   # per Gemini TTS output spec
_PCM_SAMPLE_WIDTH = 2       # s16le
_PCM_CHANNELS = 1

# ADu voice preset → Gemini prebuilt voiceName. Gemini's catalog is 30 voices
# with branding-only names (Kore, Puck, Charon, ...); the mapping below picks
# reasonable defaults for our 6 presets. All voices support multilingual
# synthesis including Mandarin, so zh_* presets are valid even though the
# names are Western.
_VOICE_TO_GEMINI: dict[VoicePreset, str] = {
    "zh_male_warm":   "Charon",      # low, steady
    "zh_female_warm": "Kore",        # bright, firm
    "zh_male_news":   "Orus",        # authoritative
    "zh_female_news": "Leda",        # clear, even pace
    "en_male_warm":   "Puck",        # upbeat
    "en_female_warm": "Aoede",       # breezy
}

# 统一音色目录里 Gemini 音色的 voice_type 就是 voiceName（CapitalCase，如 Kore/Orus）。
# 非预置的这类值直接当 voiceName 用，让 AI 实验室等也能选目录里的 Gemini 音色。
_GEMINI_VOICE_NAME_RE = re.compile(r"[A-Z][A-Za-z]+")


class GeminiTtsService:
    """Gemini TTS with the same failure contract as VolcengineTtsService:
    raises ``TtsError`` on auth / network / parse issues so callers can fall
    back to FakeTtsService."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        model: str = _DEFAULT_MODEL,
        post: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model = model
        # Optional seam for tests — defaults to real requests.post.
        self._post: Callable[..., requests.Response] = post or requests.post

    @property
    def model(self) -> str:
        return self._model

    def synthesize(
        self,
        *,
        text: str,
        voice: "VoicePreset | str",
        out_dir: Path,
        basename: str,
    ) -> TtsResult:
        if not text.strip():
            raise TtsError("cannot synthesize empty text")
        api_key = self._api_key_src()
        if not api_key:
            raise TtsError(
                "需要登录 — Gemini TTS 要求账号登录。请点击右上角登录后重试。"
            )
        # voice 既可能是 6 个 ADu 预置（映射到 Gemini voiceName），也可能是统一音色目录
        # 直接传来的 Gemini 字面 voiceName（如 Kore/Orus，CapitalCase）。后者直接用。
        if voice in _VOICE_TO_GEMINI:
            voice_name = _VOICE_TO_GEMINI[voice]
        elif _GEMINI_VOICE_NAME_RE.fullmatch(voice):
            voice_name = voice
        else:
            voice_name = _VOICE_TO_GEMINI["zh_male_warm"]

        url = _ENDPOINT_TMPL.format(model=self._model)
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {"voiceName": voice_name},
                    },
                },
            },
        }
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }

        start = time.perf_counter()
        last_exc: Exception | None = None
        pcm_bytes: bytes | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                _logger.info(
                    "[GeminiTTS] synth start voice=%s chars=%d attempt=%d/%d model=%s",
                    voice, len(text), attempt, _MAX_RETRIES, self._model,
                )
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                resp.raise_for_status()
                payload = cast(dict[str, Any], resp.json())
                pcm_bytes = _extract_audio_bytes(payload)
                break
            except requests.HTTPError as exc:
                last_exc = exc
                status = exc.response.status_code if exc.response is not None else "?"
                _logger.warning("[GeminiTTS] HTTP %s attempt %d/%d", status, attempt, _MAX_RETRIES)
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
            except TtsError:
                raise
            except Exception as exc:
                last_exc = exc
                _logger.warning("[GeminiTTS] attempt %d/%d failed: %s", attempt, _MAX_RETRIES, exc)
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
        if pcm_bytes is None:
            raise TtsError(f"Gemini TTS failed after {_MAX_RETRIES} attempts: {last_exc}") from last_exc

        out_dir.mkdir(parents=True, exist_ok=True)
        audio_path = out_dir / f"{basename}.wav"
        audio_path.write_bytes(_wrap_pcm_as_wav(pcm_bytes, sample_rate=_PCM_SAMPLE_RATE))
        duration_ms = _measure_wav_duration_ms(audio_path) or _pcm_duration_ms(pcm_bytes)

        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(_one_line_srt(text, duration_ms), encoding="utf-8")

        elapsed = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[GeminiTTS] synth ok voice=%s gemini_voice=%s duration=%dms elapsed=%dms out=%s",
            voice, voice_name, duration_ms, elapsed, audio_path,
        )
        return {
            "audio_path": str(audio_path),
            "caption_path": str(caption_path),
            "duration_ms": duration_ms,
        }


# ── helpers ────────────────────────────────────────────────────────────────


def _extract_audio_bytes(payload: dict[str, Any]) -> bytes:
    """Pull the inline_data blob out of a generateContent response.

    Layout is ``candidates[0].content.parts[i].inlineData.data`` (base64).
    The API also accepts snake_case ``inline_data`` — check both, since
    Google SDKs normalize to one or the other depending on version.
    """
    try:
        candidates = cast(list[dict[str, Any]], payload.get("candidates") or [])
        if not candidates:
            raise TtsError(f"Gemini TTS response missing 'candidates': {payload!r}")
        content = cast(dict[str, Any], candidates[0].get("content") or {})
        parts = cast(list[dict[str, Any]], content.get("parts") or [])
        for part in parts:
            inline_raw = part.get("inlineData") or part.get("inline_data")
            if isinstance(inline_raw, dict):
                inline = cast(dict[str, Any], inline_raw)
                data_raw = inline.get("data")
                if data_raw:
                    return base64.b64decode(str(data_raw))
    except TtsError:
        raise
    except Exception as exc:
        raise TtsError(f"Gemini TTS response parse failed: {exc}") from exc
    raise TtsError(f"Gemini TTS response contained no audio parts: {payload!r}")


def _wrap_pcm_as_wav(pcm: bytes, *, sample_rate: int = _PCM_SAMPLE_RATE) -> bytes:
    n_channels = _PCM_CHANNELS
    bits_per_sample = _PCM_SAMPLE_WIDTH * 8
    byte_rate = sample_rate * n_channels * bits_per_sample // 8
    block_align = n_channels * bits_per_sample // 8
    data_size = len(pcm)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF", 36 + data_size, b"WAVE",
        b"fmt ", 16, 1, n_channels, sample_rate, byte_rate,
        block_align, bits_per_sample,
        b"data", data_size,
    )
    return header + pcm


def _measure_wav_duration_ms(path: Path) -> int:
    try:
        with wave.open(str(path), "rb") as w:
            return int(w.getnframes() / w.getframerate() * 1000)
    except Exception:
        return 0


def _pcm_duration_ms(pcm: bytes) -> int:
    frames = len(pcm) // (_PCM_SAMPLE_WIDTH * _PCM_CHANNELS)
    return int(frames / _PCM_SAMPLE_RATE * 1000)


def _one_line_srt(text: str, duration_ms: int) -> str:
    def _fmt(ms: int) -> str:
        h, rem = divmod(ms, 3_600_000)
        m, rem = divmod(rem, 60_000)
        s, ms2 = divmod(rem, 1_000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms2:03d}"
    return f"1\n{_fmt(0)} --> {_fmt(duration_ms)}\n{text}\n"


# Public aliases so other TTS adapters (e.g. gemini_dubbing_tts_service) can
# reuse the audio helpers without tripping pyright's reportPrivateUsage.
extract_audio_bytes = _extract_audio_bytes
wrap_pcm_as_wav = _wrap_pcm_as_wav
measure_wav_duration_ms = _measure_wav_duration_ms
pcm_duration_ms = _pcm_duration_ms
one_line_srt = _one_line_srt

__all__ = [
    "GeminiTtsService",
    "extract_audio_bytes", "wrap_pcm_as_wav", "measure_wav_duration_ms",
    "pcm_duration_ms", "one_line_srt",
]
