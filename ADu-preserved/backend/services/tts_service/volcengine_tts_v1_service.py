"""Volcengine V1 HTTP TTS for 声音复刻 (cloned voices).

The V3 unidirectional endpoint (``/api/v3/tts/unidirectional``) bills under
resource ids like ``seed-icl-2.0`` — some accounts don't have that
resource provisioned, but do have the legacy V1 ``/api/v1/tts`` route
enabled with ``app.cluster = "volcano_icl"``. This module speaks that
dialect so cloned voices work out of the box on the newer API Key auth.

Endpoint:  POST https://openspeech.bytedance.com/api/v1/tts
Auth:      X-Api-Key: <api_key>  (new console)  OR
           Authorization: "Bearer;<access_token>"  (legacy)
Body:
    {
      "app":     { "cluster": "volcano_icl" },
      "user":    { "uid": "adudir" },
      "audio":   { "voice_type": "<cloned_speaker_id>", "encoding": "mp3",
                   "speed_ratio": 1.0 },
      "request": { "reqid": "<uuid>", "text": "...", "operation": "query" }
    }

Response: JSON ``{"data": "<base64 mp3>", "code": 3000, ...}`` — NOT
chunked; one-shot synthesis, unlike V3.
"""

from __future__ import annotations

import base64
import logging
import os
import time
import uuid
from pathlib import Path
from typing import Any, Callable, cast

import requests
from services._proxy_bypass import direct_requests_post

from services.tts_service.tts_service import TtsError, TtsResult
# shared duration/srt helpers reused across the two volcengine TTS impls
from services.tts_service.volcengine_tts_service import (
    _estimate_duration_ms, _one_line_srt, _probe_mp3_duration_ms,  # pyright: ignore[reportPrivateUsage]
)

_logger = logging.getLogger(__name__)

_ENDPOINT = "https://openspeech.bytedance.com/api/v1/tts"
_TIMEOUT = (15, 60)
_MAX_RETRIES = 3


class _RetryableHttpError(Exception):
    """429 限流 / 5xx 瞬时故障。**故意不继承 TtsError**：synthesize 的重试循环对
    TtsError 立即抛（业务错误重试无意义），对其它异常退避重试——这类归后者。"""
_SUCCESS_CODE = 3000  # V1 "ok"


def _infer_cluster_for_voice(voice_type: str, default: str) -> str:
    """Volcengine V1 TTS routes by ``app.cluster``; the same endpoint
    serves multiple voice families. Pick the right cluster from the
    voice_type so callers don't have to thread it through:

      • ``volcano_icl``    — 声音复刻（control-panel pre-cloned）voices,
        custom speaker_id ``S_xxxxxxxx``. This is the modern path and
        what users actually get when they clone via the 控制台 UI.
      • ``volcano_bigtts`` — preset BigTTS voices (suffix ``_bigtts``,
        e.g. ``en_male_adam_mars_bigtts``)
      • ``volcano_mega``   — legacy megaTTS cloned voices (rare; only
        accounts that trained via the deprecated megaTTS API path)

    Falls back to ``default`` only when the voice_type doesn't match any
    known family pattern (preserves backward-compat for deployments that
    pin a custom cluster via the constructor).

    NOTE: V0.3.3 — flipped the default for ``S_`` from volcano_mega to
    volcano_icl. The user reported that their console-cloned voice
    ``S_Bal4QUd12`` lives under ``volcano_icl``; the V3 megaTTS path was
    a fiction we briefly tried (see commit 78a7c3a) — Volcengine 声音
    复刻 doesn't auto-clone from API, users have to clone in 控制台
    (always via ICL). MegaTTS IDs in the wild are vanishingly rare.
    """
    v = voice_type.strip()
    if not v:
        return default
    if v.endswith("_bigtts"):
        return "volcano_bigtts"
    if v.endswith("_icl"):
        return "volcano_icl"
    # 声音复刻 (control-panel pre-cloned) voices come back as ``S_xxx``.
    # These are ICL-cluster voices unless the deployment explicitly
    # cloned via the deprecated megaTTS path.
    if v.startswith("S_"):
        return "volcano_icl"
    # Legacy auto-clone path produced ``adudir_xxx`` IDs that were
    # registered under volcano_mega. Kept for back-compat reading old
    # project state; new code never produces this prefix.
    if v.startswith("adudir_"):
        return "volcano_mega"
    return default


class VolcengineTtsV1Service:
    """V1 HTTP TTS client scoped to cloned-voice synthesis."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str] | None = None,
        access_token: str | Callable[[], str] | None = None,
        app_id: str | Callable[[], str] | None = None,
        cluster: str = "volcano_icl",
        post: Callable[..., requests.Response] | None = None,
        model_type_source: "Callable[[str], int | None] | None" = None,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            (lambda: "") if api_key is None
            else (api_key if callable(api_key) else (lambda k=api_key: k))
        )
        self._token_src: Callable[[], str] = (
            (lambda: "") if access_token is None
            else (access_token if callable(access_token) else (lambda k=access_token: k))
        )
        self._app_id_src: Callable[[], str] = (
            (lambda: "") if app_id is None
            else (app_id if callable(app_id) else (lambda k=app_id: k))
        )
        self._cluster = cluster
        self._post: Callable[..., requests.Response] = post or direct_requests_post  # CN 站直连(忽略环境代理)
        # 逐音色效果档来源(账号绑定的 voice_profiles.model_type)。返回 None → 回退 env。
        self._model_type_src: Callable[[str], int | None] = model_type_source or (lambda _v: None)

    def synthesize(
        self,
        *,
        text: str,
        voice_type: str,
        out_dir: Path,
        basename: str,
        speed_ratio: float = 1.0,
        cluster: str | None = None,
        model_type: int | None = None,
    ) -> TtsResult:
        if not text.strip():
            raise TtsError("cannot synthesize empty text")
        if not voice_type.strip():
            raise TtsError("V1 cloned-voice synth requires voice_type (speaker_id)")
        # Auto-pick cluster from the voice_type when caller didn't override.
        # Volcengine V1 TTS accepts the same endpoint but routes by cluster:
        #   • cloned megaTTS voices (any custom speaker_id) → volcano_mega
        #   • preset *_bigtts voices                        → volcano_bigtts
        #   • everything else                               → self._cluster
        # The constructor default ``volcano_icl`` was the wrong cluster
        # for cloned voices and produced the cryptic
        # ``code:3001 model invalid key`` 400 the user reported on translate.
        effective_cluster = cluster or _infer_cluster_for_voice(voice_type, self._cluster)
        api_key = self._api_key_src().strip()
        token = self._token_src().strip()
        if not api_key and not token:
            raise TtsError(
                "Volcengine V1 TTS 未配置鉴权（X-Api-Key 或 Bearer token）。"
            )

        headers: dict[str, str] = {"Content-Type": "application/json"}
        if api_key:
            headers["X-Api-Key"] = api_key
        else:
            # V1 legacy format — "Bearer;<token>" with the unusual semicolon.
            headers["Authorization"] = f"Bearer;{token}"

        body: dict[str, Any] = {
            "app": {"cluster": effective_cluster},
            "user": {"uid": "adudir_voice_clone"},
            "audio": {
                "voice_type":  voice_type.strip(),
                "encoding":    "mp3",
                "speed_ratio": float(speed_ratio),
            },
            "request": {
                "reqid":     uuid.uuid4().hex,
                "text":      text,
                "operation": "query",
            },
        }
        # 声音复刻效果档:model_type 4=ICL2.0(高表现力增强版)、3=DiT还原版、2=DiT标准、1=ICL1.0。
        # 实测:每个克隆音色支持的档不同(按训练版本)——阿杜 S_Bal4QUd12 支持 4(高表现力),
        # 薇拉 S_Jmjf1zH62 仅支持 0(非 0 出残音频)。故**逐音色**配 model_type:
        #   优先入参 → 逐音色映射(env VOLCENGINE_TTS_MODEL_TYPE_MAP json)→ 全局默认(env)→ 0。
        # cluster 仍 volcano_icl。不支持的档会出残音频,千万别给该音色配错档。
        _mt = model_type
        if _mt is None:
            # 优先账号绑定的逐音色效果档(voice_profiles.model_type);取代写死 env map。
            _acct_mt = self._model_type_src(voice_type.strip())
            if _acct_mt is not None:
                _mt = int(_acct_mt)
        if _mt is None:
            vmap: dict[str, Any] = {}
            try:
                import json as _json
                vmap = _json.loads(os.environ.get("VOLCENGINE_TTS_MODEL_TYPE_MAP", "{}") or "{}")
            except Exception:  # noqa: BLE001
                vmap = {}
            vt = voice_type.strip()
            if vt in vmap:
                _mt = int(vmap[vt])
            else:
                _mt = int(os.environ.get("VOLCENGINE_TTS_MODEL_TYPE", "0") or 0)
        if _mt and _mt > 0:
            body["audio"]["model_type"] = _mt
        legacy_app_id = self._app_id_src().strip()
        if legacy_app_id and not api_key:
            # Old-console V1 also expects app.appid/token on the body when
            # using the legacy Bearer scheme.
            body["app"]["appid"] = legacy_app_id
            body["app"]["token"] = token

        start = time.perf_counter()
        last_exc: Exception | None = None
        audio_bytes: bytes | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                _logger.info(
                    "[VolcengineTTS-V1] synth voice_type=%s chars=%d attempt=%d/%d",
                    voice_type, len(text), attempt, _MAX_RETRIES,
                )
                resp = self._post(_ENDPOINT, headers=headers, json=body, timeout=_TIMEOUT)
                if not resp.ok:
                    msg = f"Volcengine V1 TTS HTTP {resp.status_code}: {resp.text[:300]}"
                    # 429 限流 / 5xx 瞬时故障 → 走下面的重试分支（长跑 100 句遇一次
                    # 429 不该全片报废）；其余 4xx 是业务错误，立即抛不重试。
                    if resp.status_code == 429 or resp.status_code >= 500:
                        raise _RetryableHttpError(msg)
                    raise TtsError(msg)
                payload_raw: Any = resp.json()
                if not isinstance(payload_raw, dict):
                    raise TtsError(f"Volcengine V1 TTS 响应异常: {resp.text[:300]}")
                payload: dict[str, Any] = cast(dict[str, Any], payload_raw)
                code = payload.get("code")
                if code not in (_SUCCESS_CODE, 0):
                    raise TtsError(
                        f"Volcengine V1 TTS business error code={code} msg={payload.get('message', '')}"
                    )
                data = payload.get("data")
                if not isinstance(data, str) or not data:
                    raise TtsError("Volcengine V1 TTS 空响应")
                try:
                    audio_bytes = base64.b64decode(data)
                except (ValueError, TypeError) as exc:
                    raise TtsError(f"Volcengine V1 TTS base64 解码失败: {exc}") from exc
                break
            except TtsError:
                raise
            except Exception as exc:
                last_exc = exc
                _logger.warning(
                    "[VolcengineTTS-V1] attempt %d/%d failed: %s",
                    attempt, _MAX_RETRIES, exc,
                )
                if attempt < _MAX_RETRIES:
                    time.sleep(1.5 * attempt)
        if audio_bytes is None:
            raise TtsError(
                f"Volcengine V1 TTS failed after {_MAX_RETRIES} attempts: {last_exc}"
            ) from last_exc

        out_dir.mkdir(parents=True, exist_ok=True)
        audio_path = out_dir / f"{basename}.mp3"
        audio_path.write_bytes(audio_bytes)
        duration_ms = _probe_mp3_duration_ms(audio_path) or _estimate_duration_ms(text)
        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(_one_line_srt(text, duration_ms), encoding="utf-8")

        elapsed = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[VolcengineTTS-V1] synth ok voice_type=%s duration=%dms elapsed=%dms",
            voice_type, duration_ms, elapsed,
        )
        return {
            "audio_path":   str(audio_path),
            "caption_path": str(caption_path),
            "duration_ms":  duration_ms,
        }
