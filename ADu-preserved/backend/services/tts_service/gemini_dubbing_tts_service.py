"""Gemini TTS adapter for short-drama dubbing (``TtsV1Like`` contract).

短剧配音流水线（popcut/dubbing/synthesize.py）按语言选 TTS：火山没有的
**俄语 / 韩语** 走这里的 Gemini TTS。Gemini 的预置音色（Kore/Puck/Charon…）
本身就是多语种，文本是什么语言就说什么语言，覆盖 ru/ko。

与 dubbing 的 ``TtsV1Like`` 对齐：``synthesize(text, voice_type, out_dir,
basename, speed_ratio=1.0, cluster=None) -> TtsResult``。这里 ``voice_type``
直接就是 Gemini 的 voiceName。Gemini TTS 不支持服务端变速，所以 ``speed_ratio``
通过 ffmpeg ``atempo`` 在产出 WAV 上做（短剧译文已经做了时长匹配 + AI 精简，
变速只是兜底）。
"""

from __future__ import annotations

import logging
import os
import shutil
import subprocess
import time
from pathlib import Path
from typing import Any, Callable, cast

import requests

from gemini_endpoint import BASE_URL as _GEMINI_BASE
from services.tts_service.gemini_tts_service import (
    extract_audio_bytes as _extract_audio_bytes,
    measure_wav_duration_ms as _measure_wav_duration_ms,
    one_line_srt as _one_line_srt,
    pcm_duration_ms as _pcm_duration_ms,
    wrap_pcm_as_wav as _wrap_pcm_as_wav,
)
from services.tts_service.tts_service import TtsError, TtsResult

_logger = logging.getLogger(__name__)

# Gemini TTS 模型名。官方 Google 名是 ``gemini-2.5-flash-preview-tts`` /
# ``gemini-2.5-pro-preview-tts``。若 relay 用别名，设环境变量 ``GEMINI_TTS_MODEL``
# 覆盖成 relay 认识的名字（relay 还需支持 audio generateContent 模态）。
_DEFAULT_MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
_ENDPOINT_TMPL = f"{_GEMINI_BASE}/v1beta/models/{{model}}:generateContent"
_TIMEOUT = (15, 60)
_MAX_RETRIES = 3
_RETRY_SLEEP = 1.5
_PCM_SAMPLE_RATE = 24_000
# Gemini 的全部预置 voiceName（用于校验 voice_type 合法）；映射兜底到 Kore。
_FALLBACK_VOICE = "Kore"


def _atempo(path: Path, ratio: float) -> None:
    """In-place ffmpeg atempo（0.5–2.0）。失败则保持原文件（自然语速）。"""
    if abs(ratio - 1.0) < 0.02 or ratio <= 0:
        return
    ratio = max(0.5, min(2.0, ratio))
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        _logger.warning("[GeminiDubTTS] ffmpeg 不在 PATH，跳过变速 ratio=%.2f", ratio)
        return
    tmp = path.with_suffix(".atempo.wav")
    try:
        subprocess.run(
            [ffmpeg, "-y", "-i", str(path), "-filter:a", f"atempo={ratio:.3f}", str(tmp)],
            capture_output=True, timeout=60, check=True,
        )
        tmp.replace(path)
    except Exception as exc:  # noqa: BLE001 — 变速失败不致命
        _logger.warning("[GeminiDubTTS] atempo 失败 ratio=%.2f: %s", ratio, exc)
        tmp.unlink(missing_ok=True)


class GeminiDubbingTtsService:
    """Gemini TTS，dubbing 用。失败抛 ``TtsError`` 与火山 v1 行为一致。"""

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
        self._post: Callable[..., requests.Response] = post or requests.post

    def synthesize(
        self,
        *,
        text: str,
        voice_type: str,
        out_dir: Path,
        basename: str,
        speed_ratio: float = 1.0,
        cluster: str | None = None,  # noqa: ARG002 — 接口对齐，Gemini 不用
    ) -> TtsResult:
        if not text.strip():
            raise TtsError("cannot synthesize empty text")
        api_key = self._api_key_src()
        if not api_key:
            raise TtsError("需要登录 — Gemini TTS 要求账号登录。请登录后重试。")
        voice_name = voice_type.strip() or _FALLBACK_VOICE

        url = _ENDPOINT_TMPL.format(model=self._model)
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}},
                },
            },
        }
        headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}

        last_exc: Exception | None = None
        pcm_bytes: bytes | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                if not resp.ok:
                    # 带上 relay 的响应体，方便排查（如模型不存在 / 不支持 audio 模态）。
                    raise TtsError(
                        f"HTTP {resp.status_code} model={self._model}: {resp.text[:300]}"
                    )
                pcm_bytes = _extract_audio_bytes(cast(dict[str, Any], resp.json()))
                break
            except TtsError as exc:
                last_exc = exc
                _logger.warning("[GeminiDubTTS] attempt %d/%d failed: %s", attempt, _MAX_RETRIES, exc)
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                _logger.warning("[GeminiDubTTS] attempt %d/%d failed: %s", attempt, _MAX_RETRIES, exc)
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
        if pcm_bytes is None:
            raise TtsError(
                f"Gemini dubbing TTS 失败（{_MAX_RETRIES} 次）：{last_exc}。"
                f"若 relay 不识别模型，设环境变量 GEMINI_TTS_MODEL 为 relay 支持的 TTS 模型名。"
            ) from last_exc

        out_dir.mkdir(parents=True, exist_ok=True)
        audio_path = out_dir / f"{basename}.wav"
        audio_path.write_bytes(_wrap_pcm_as_wav(pcm_bytes, sample_rate=_PCM_SAMPLE_RATE))
        _atempo(audio_path, speed_ratio)
        duration_ms = _measure_wav_duration_ms(audio_path) or _pcm_duration_ms(pcm_bytes)

        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(_one_line_srt(text, duration_ms), encoding="utf-8")
        return {
            "audio_path": str(audio_path),
            "caption_path": str(caption_path),
            "duration_ms": duration_ms,
        }


__all__ = ["GeminiDubbingTtsService"]
