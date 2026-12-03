"""Volcengine 大模型语音合成 2.0 — REST client (V3 HTTP Chunked).

API doc: https://www.volcengine.com/docs/6561/1598757

Auth (new console — preferred, single API Key):
    X-Api-Key:         <api-key>               ← maps to admin ``volcengine-tts-api-key``
    X-Api-Resource-Id: seed-tts-2.0
    X-Api-Request-Id:  <uuid>  # optional

Auth (legacy console — fallback only; Volcengine still honors it but
recommends migrating to the API Key flow):
    X-Api-App-Id:      <app id>       ← maps to admin ``volcengine-tts-app-id``
    X-Api-Access-Key:  <access token> ← maps to admin ``volcengine-tts-access-token``
    X-Api-Resource-Id: seed-tts-2.0

Body (abbrev):
    {"user":{"uid":"..."},"namespace":"BidirectionalTTS",
     "req_params":{"text":"...","speaker":"zh_female_shuangkuaisisi_moon_bigtts",
                   "audio_params":{"format":"mp3","sample_rate":24000,
                                   "speech_rate":0,"loudness_rate":0},
                   "additions":{"post_process":{"pitch":0}}}}

Note: ``audio_params`` accepts ``speech_rate`` (-50..100) and
``loudness_rate`` (-50..100). Pitch does NOT live in ``audio_params`` —
the V3 spec puts it at ``req_params.additions.post_process.pitch``
(-12..12, semitones).

Response: HTTP Chunked. Each chunk is a JSON object. Success streams
``{"code":0,"message":"","data":"<base64 audio>"}`` chunks, interleaved with
sentence-timestamp chunks, terminated by ``{"code":20000000,...}``. We
concatenate all ``data`` chunks to reconstruct the full audio file.
"""

from __future__ import annotations

import base64
import json
import logging
import struct
import time
import uuid
import wave
from pathlib import Path
from typing import Any, Callable, cast

import requests
from services._proxy_bypass import direct_requests_post

from services.tts_service.tts_service import TtsError, TtsResult, VoicePreset

_logger = logging.getLogger(__name__)

_ENDPOINT = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
# The default bundled speakers (``_moon_bigtts`` / ``_wvae_bigtts``) live in
# the 1.0 catalog. seed-tts-2.0 rejects them with "resource ID is mismatched
# with speaker related resource". Callers using 2.0-only voices
# (``_uranus_bigtts`` / ``saturn_*``) should construct this service with
# ``resource_id="seed-tts-2.0"``.
_RESOURCE_ID = "seed-tts-1.0"
_AUDIO_FORMAT = "mp3"
_AUDIO_SAMPLE_RATE = 24_000
_TIMEOUT = (15, 90)
_MAX_RETRIES = 3
_RETRY_SLEEP = 1.5
_SUCCESS_CODE = 20_000_000        # V3 terminal "ok"

# ADu voice preset → V3 2.0 speaker ID. Old BVxxx_streaming IDs don't exist
# in V3's 大模型 2.0 catalog; the 2.0 IDs are descriptive names ending in
# ``_bigtts``. Full list: /docs/6561/音色列表. These picks cover the 6 presets
# with 2.0 voices that support 中英 mix and are broadly provisioned.
_VOICE_TO_SPEAKER: dict[VoicePreset, str] = {
    "zh_male_warm":   "zh_male_ahu_conversation_wvae_bigtts",      # 阿虎：男声，对话感
    "zh_female_warm": "zh_female_shuangkuaisisi_moon_bigtts",      # 爽快思思：女声，清亮默认
    "zh_male_news":   "zh_male_beijingxiaoye_moon_bigtts",         # 北京小爷：新闻播报男声
    "zh_female_news": "zh_female_wanwanxiaohe_moon_bigtts",        # 湾湾小何：播报女声
    "en_male_warm":   "en_male_adam_mars_bigtts",                  # Adam：英文男声
    "en_female_warm": "en_female_anna_mars_bigtts",                # Anna：英文女声
}


class VolcengineTtsService:
    """Volcengine V3 大模型 TTS client. Contract identical to other TTS
    services (``synthesize`` → wav on disk + one-line srt + duration_ms).
    """

    def __init__(
        self,
        *,
        app_id: str | Callable[[], str],
        access_token: str | Callable[[], str],
        api_key: str | Callable[[], str] | None = None,
        resource_id: str = _RESOURCE_ID,
        post: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._app_id_src: Callable[[], str] = (
            app_id if callable(app_id) else (lambda k=app_id: k)
        )
        self._token_src: Callable[[], str] = (
            access_token if callable(access_token) else (lambda k=access_token: k)
        )
        # api_key is optional for backwards compatibility with call sites that
        # haven't been updated yet. When present it supersedes app_id + token.
        if api_key is None:
            self._api_key_src: Callable[[], str] = lambda: ""
        elif callable(api_key):
            self._api_key_src = api_key
        else:
            self._api_key_src = lambda k=api_key: k
        self._resource_id = resource_id
        # Test seam — defaults to real requests.post. Keep the post signature
        # compatible with the tests: stream=True is required so we can iterate
        # the chunked response lazily.
        self._post: Callable[..., requests.Response] = post or direct_requests_post  # CN 站直连(忽略环境代理)

    def synthesize(
        self,
        *,
        text: str,
        voice: VoicePreset,
        out_dir: Path,
        basename: str,
        custom_speaker_id: str | None = None,
        speech_rate: int | None = None,
        pitch_rate: int | None = None,
        emotion_text: str | None = None,
    ) -> TtsResult:
        if not text.strip():
            raise TtsError("cannot synthesize empty text")
        # Prefer the new-console API Key when configured; fall back to the
        # legacy app_id + access_token pair otherwise. At least one of the
        # two schemes must be complete.
        api_key = self._api_key_src().strip()
        app_id = self._app_id_src()
        token = self._token_src()
        if not api_key and not (app_id and token):
            raise TtsError(
                "Volcengine TTS 未配置鉴权信息。"
                "新版控制台：设置 VOLCENGINE_TTS_API_KEY / 管理面板填入 "
                "volcengine-tts-api-key。旧版控制台：设置 "
                "VOLCENGINE_TTS_APP_ID + VOLCENGINE_TTS_ACCESS_TOKEN。"
            )
        # ``custom_speaker_id`` takes precedence over the preset mapping and
        # points at a user-trained voice via 声音复刻 (format ``S_xxxxxx``).
        # Keeps the preset enum (``voice``) intact as the fallback identity.
        if custom_speaker_id and custom_speaker_id.strip():
            speaker = custom_speaker_id.strip()
        else:
            speaker = _VOICE_TO_SPEAKER.get(voice, _VOICE_TO_SPEAKER["zh_female_warm"])

        headers: dict[str, str] = {
            "Content-Type":      "application/json",
            "X-Api-Resource-Id": self._resource_id,
            "X-Api-Request-Id":  uuid.uuid4().hex,
        }
        if api_key:
            headers["X-Api-Key"] = api_key
        else:
            headers["X-Api-App-Id"] = app_id
            headers["X-Api-Access-Key"] = token
        audio_params: dict[str, Any] = {
            "format":      _AUDIO_FORMAT,
            "sample_rate": _AUDIO_SAMPLE_RATE,
        }
        # V3 大模型 2.0 audio_params accepts speech_rate (-50..100, percent)
        # — pass only on non-default so the baseline payload stays minimal.
        if speech_rate is not None and speech_rate != 0:
            audio_params["speech_rate"] = max(-50, min(100, int(speech_rate)))
        req_params: dict[str, Any] = {
            "text":    text,
            "speaker": speaker,
            "audio_params": audio_params,
        }
        # ``additions`` 同时承载 pitch 和「情绪/语气」。它必须是 **JSON 字符串**
        # (server-side struct 字段类型是 string;传裸 dict 报 55000000 cannot
        # unmarshal object)。两者都默认不传 → baseline payload 不变、出片字节不变。
        additions_obj: dict[str, Any] = {}
        # Pitch: req_params.additions.post_process.pitch(-12..12 半音)。
        if pitch_rate is not None and pitch_rate != 0:
            additions_obj["post_process"] = {"pitch": max(-12, min(12, int(pitch_rate)))}
        # 情绪/语气:seed-tts / seed-icl(克隆声)走 additions.context_texts —— 一段中文
        # 语气描述(如「用平静专业的语气」),模型据此调情绪/节奏。比 audio_params.emotion
        # (部分版本无效)稳。空 = 不传(字节不变)。
        _emo = (emotion_text or "").strip()
        if _emo:
            additions_obj["context_texts"] = [_emo]
        if additions_obj:
            req_params["additions"] = json.dumps(additions_obj, ensure_ascii=False)
        body: dict[str, Any] = {
            "user": {"uid": "adudir_voiceover"},
            "namespace": "BidirectionalTTS",
            "req_params": req_params,
        }

        start = time.perf_counter()
        last_exc: Exception | None = None
        audio_bytes: bytes | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                _logger.info(
                    "[VolcengineTTS-V3] synth start resource=%s voice=%s speaker=%s chars=%d attempt=%d/%d",
                    self._resource_id, voice, speaker, len(text), attempt, _MAX_RETRIES,
                )
                resp = self._post(
                    _ENDPOINT, headers=headers, json=body,
                    timeout=_TIMEOUT, stream=True,
                )
                if not resp.ok:
                    raise TtsError(
                        f"Volcengine V3 TTS HTTP {resp.status_code}: {resp.text[:300]}"
                    )
                audio_bytes = _assemble_audio_from_chunked(resp)
                break
            except TtsError:
                raise
            except Exception as exc:
                last_exc = exc
                _logger.warning(
                    "[VolcengineTTS-V3] attempt %d/%d failed: %s",
                    attempt, _MAX_RETRIES, exc,
                )
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
        if audio_bytes is None:
            raise TtsError(
                f"Volcengine V3 TTS failed after {_MAX_RETRIES} attempts: {last_exc}"
            ) from last_exc

        # Persist to disk. We ask V3 for mp3 so the bytes can go straight to
        # the filename without re-encoding; we still expose .wav-style
        # duration via _probe_* helpers. The voiceover pipeline (Remotion +
        # ffmpeg) treats any mp4/mp3/wav uniformly, so mp3 saves a
        # transcode step versus PCM→WAV.
        out_dir.mkdir(parents=True, exist_ok=True)
        audio_path = out_dir / f"{basename}.mp3"
        audio_path.write_bytes(audio_bytes)
        duration_ms = _probe_mp3_duration_ms(audio_path) or _estimate_duration_ms(text)

        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(_one_line_srt(text, duration_ms), encoding="utf-8")

        elapsed = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[VolcengineTTS-V3] synth ok resource=%s voice=%s duration=%dms elapsed=%dms out=%s",
            self._resource_id, voice, duration_ms, elapsed, audio_path,
        )
        return {
            "audio_path":  str(audio_path),
            "caption_path": str(caption_path),
            "duration_ms": duration_ms,
        }


# ── chunk parsing ──────────────────────────────────────────────────────────


def _assemble_audio_from_chunked(resp: requests.Response) -> bytes:
    """Concatenate base64 ``data`` chunks from a V3 chunked-JSON stream.

    Each chunk is a standalone JSON object on its own line (newline-
    delimited). We iter_lines rather than iter_content because
    Volcengine's chunks are JSON, not raw bytes. Terminal chunk carries
    ``code: 20000000``; anything else with a non-zero code is an error.
    """
    pieces: list[bytes] = []
    terminal_code: int | None = None
    for raw in resp.iter_lines(decode_unicode=False):
        if not raw:
            continue
        # SSE-style prefixes just in case the endpoint flips transports;
        # strip ``data:`` / ``event:`` so the JSON body parses cleanly.
        line = raw.decode("utf-8", errors="replace").strip()
        if line.startswith("event:"):
            continue
        if line.startswith("data:"):
            line = line[5:].strip()
        if not line:
            continue
        try:
            obj = cast(dict[str, Any], json.loads(line))
        except json.JSONDecodeError:
            # Ignore the occasional ragged line; real chunks are well-formed.
            continue
        code = int(obj.get("code", -1))
        if code == 0:
            data_b64 = obj.get("data")
            if isinstance(data_b64, str) and data_b64:
                try:
                    pieces.append(base64.b64decode(data_b64))
                except Exception as exc:
                    raise TtsError(f"Volcengine V3 chunk decode failed: {exc}") from exc
            # Sentence / subtitle chunks carry data=None; ignore.
            continue
        if code == _SUCCESS_CODE:
            terminal_code = code
            break
        # Any other code from the stream is a server-side error.
        raise TtsError(
            f"Volcengine V3 error code={code} message={obj.get('message')!r}"
        )
    if not pieces:
        raise TtsError(
            f"Volcengine V3 returned no audio chunks (terminal_code={terminal_code})"
        )
    return b"".join(pieces)


# ── helpers ────────────────────────────────────────────────────────────────


def _probe_mp3_duration_ms(path: Path) -> int:
    """Probe duration from an MP3 file. We rely on ffprobe if available;
    fall back to estimating from file size + bitrate if ffprobe isn't on
    PATH (older test envs). Returns 0 when both paths fail, in which case
    callers fall back to _estimate_duration_ms(text).
    """
    try:
        import subprocess
        r = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            capture_output=True, text=True, timeout=10,
        )
        if r.returncode == 0 and r.stdout.strip():
            return int(float(r.stdout.strip()) * 1000)
    except Exception:
        pass
    return 0


def _estimate_duration_ms(text: str) -> int:
    """Last-resort duration when probe fails — matches FakeTtsService's
    240ms/char estimate so Reviewer pacing logic treats it consistently."""
    return max(500, len(text) * 240)


def _wrap_pcm_as_wav(pcm: bytes, *, sample_rate: int = 24000) -> bytes:  # pyright: ignore[reportUnusedFunction] -- retained for the pcm playback path (see docstring)
    """Kept for the V1→V3 transition: ``audio_params.format=pcm`` requires
    a RIFF wrap to play in Remotion. Currently unused because we ask V3
    for mp3 directly, but retained so adventurous callers can flip to pcm
    without re-implementing this.
    """
    n_channels = 1
    bits_per_sample = 16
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


def _measure_wav_duration_ms(path: Path) -> int:  # pyright: ignore[reportUnusedFunction] -- companion to _wrap_pcm_as_wav, retained for the pcm path
    try:
        with wave.open(str(path), "rb") as w:
            return int(w.getnframes() / w.getframerate() * 1000)
    except Exception:
        return 0


def _one_line_srt(text: str, duration_ms: int) -> str:
    def _fmt(ms: int) -> str:
        h, rem = divmod(ms, 3_600_000)
        m, rem = divmod(rem, 60_000)
        s, ms2 = divmod(rem, 1_000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms2:03d}"
    return f"1\n{_fmt(0)} --> {_fmt(duration_ms)}\n{text}\n"


__all__ = ["VolcengineTtsService"]
