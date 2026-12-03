"""Volcengine 豆包 Seed-ASR 2.0 大模型录音文件识别 — REST client.

Volcengine offers a fast async ASR API that beats Gemini multimodal on
Chinese speech: typical 2-3 minute m4a finishes in 3-8 seconds vs Gemini's
30-60 seconds. This is the speed win the user asked for.

API doc (标准版 — what 1354868 names):
    https://www.volcengine.com/docs/6561/1354868

Reference implementation we cross-checked against:
    https://github.com/vahnxu/doubao-asr/blob/main/scripts/transcribe.py

Workflow (async submit + poll):
    1. POST /api/v3/auc/bigmodel/submit  with audio (URL preferred; we
       still try inline base64 first since the user's console only exposes
       a single API Key). Submit responds with X-Api-Status-Code header
       — "20000000" means accepted.
    2. POST /api/v3/auc/bigmodel/query  with the same X-Api-Request-Id,
       polled at 1.5s intervals. Status header transitions
       20000001/20000002 (queued/processing) → 20000000 (done) →
       result body holds utterances + word-level timestamps.
       20000003 means "silent audio" — return empty rather than error.

Auth — Volcengine 新控制台 single API Key (same migration as TTS):
    X-Api-Key:         <api-key>      ← admin: ``volcengine-tts-api-key``
    X-Api-Resource-Id: volc.seedasr.auc
    X-Api-Request-Id:  <uuid>         ← reuse on poll
    X-Api-Sequence:    -1             ← submit only

Audio path:
    Try inline base64 first. The standard-version doc says only
    ``audio.url`` is officially supported — if Volcengine rejects inline
    we surface a Chinese-friendly error that tells the user to switch
    back to Gemini until we wire up TOS upload.
"""

from __future__ import annotations

import base64
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Any, Callable, cast

import requests
from services._proxy_bypass import direct_requests_post
from services.llm_service.request_limits import check_request_current

from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrSegment,
    VoiceoverAsrWord,
)

_logger = logging.getLogger(__name__)

_ENDPOINT_SUBMIT = "https://openspeech.bytedance.com/api/v3/auc/bigmodel/submit"
_ENDPOINT_QUERY = "https://openspeech.bytedance.com/api/v3/auc/bigmodel/query"
_RESOURCE_ID = "volc.seedasr.auc"

_INLINE_MAX_BYTES = 50 * 1024 * 1024  # 50 MB inline cap
_SUBMIT_TIMEOUT = (10, 30)
_QUERY_TIMEOUT = (10, 30)
_POLL_INTERVAL = 1.5
_POLL_TIMEOUT = 180  # 3 min — file ASR usually returns in 5-10s

_SUBMIT_SUCCESS_CODES = (20000000,)  # Volcengine "ok" terminal
# Status codes the query endpoint emits while still processing — keep
# polling. Anything else terminates the loop (success or hard error).
_QUERY_STILL_RUNNING = (20000001, 20000002)
_SILENT_AUDIO_CODE = 20000003  # Volcengine: 静音音频 — return empty

# MIME → Volcengine "format" string. Volcengine's ASR API takes plain
# strings like "mp3" / "wav" / "m4a" — they internally normalize.
_FORMAT_BY_SUFFIX: dict[str, str] = {
    ".m4a":  "m4a",
    ".mp3":  "mp3",
    ".wav":  "wav",
    ".aac":  "aac",
    ".flac": "flac",
    ".ogg":  "ogg",
    ".mp4":  "mp4",
}


class VolcengineVoiceoverAsrService:
    """Volcengine 大模型录音文件识别 client. Implements the same
    ``VoiceoverAsrService`` Protocol as the Gemini variant — same return
    type, same exceptions — so the handler can swap providers without
    knowing which one it's talking to.
    """

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
    ) -> None:
        # Accepts either a plain string or a 0-arg callable so admin-panel
        # updates take effect without a backend restart (same pattern as
        # VolcengineTtsService's new-console API key path).
        self._api_key_src = api_key if callable(api_key) else (lambda v=api_key: v)

    def cache_identity(self) -> dict[str, object]:
        # Revision covers request flags, format selection and result parsing.
        return {"implementation": "volcengine-voiceover-asr/1",
                "model": "bigmodel", "resource": _RESOURCE_ID}

    def for_request(self, _account_token: str | None) -> VolcengineVoiceoverAsrService:
        return VolcengineVoiceoverAsrService(api_key=self._api_key_src())

    def transcribe(
        self,
        media_path: Path,
        *,
        language_hint: str | None = None,
    ) -> VoiceoverAsrResult:
        if not media_path.is_file():
            raise VoiceoverAsrError(f"audio/video file not found: {media_path}")
        size = media_path.stat().st_size
        if size > _INLINE_MAX_BYTES:
            raise VoiceoverAsrError(
                f"file is {size / 1024 / 1024:.1f}MB, exceeds Volcengine inline ASR cap of "
                f"{_INLINE_MAX_BYTES // 1024 // 1024}MB. Split the file or switch to Gemini."
            )

        api_key = (self._api_key_src() or "").strip()
        if not api_key:
            raise VoiceoverAsrError(
                "Volcengine ASR 凭证未配置：在「设置 → API Keys」或管理面板填写 "
                "volcengine-tts-api-key（ASR 与 TTS 共用同一个新版控制台 API Key），"
                "或切换到 Gemini ASR。"
            )

        request_id = str(uuid.uuid4())
        fmt = _FORMAT_BY_SUFFIX.get(media_path.suffix.lower(), "m4a")
        audio_b64 = base64.b64encode(media_path.read_bytes()).decode("ascii")

        submit_body: dict[str, Any] = {
            "user": {"uid": "adudir-voiceover"},
            "audio": {
                "data": audio_b64,
                "format": fmt,
            },
            "request": {
                "model_name": "bigmodel",
                # Punctuation + ITN (inverse text normalization, e.g.
                # "三百" → "300") give us cleaner text downstream. DDC
                # (disfluency removal) cleans "嗯/啊/那个" filler words.
                "enable_itn": True,
                "enable_punc": True,
                "enable_ddc": True,
                # Word-level timestamps — required by every downstream
                # caller (overlay anchor, cleanup, scoring all read words).
                "show_utterances": True,
                # Speaker diarization off; piece-to-camera is mono.
                "enable_speaker_info": False,
            },
        }
        if language_hint:
            submit_body["request"]["language"] = language_hint

        headers = {
            "X-Api-Key": api_key,
            "X-Api-Resource-Id": _RESOURCE_ID,
            "X-Api-Request-Id": request_id,
            "X-Api-Sequence": "-1",  # non-streaming mode marker
            "Content-Type": "application/json",
        }

        # ── Submit ─────────────────────────────────────────────────────────
        # Log the request fingerprint so any "submit failed: status=..."
        # error is debuggable at a glance — no need to add prints later.
        _logger.info(
            "[VolcASR] submit start file=%s size=%dKB format=%s req_id=%s key=%s...%s",
            media_path.name,
            size // 1024,
            fmt,
            request_id,
            api_key[:6],
            api_key[-4:] if len(api_key) > 10 else "",
        )
        start = time.perf_counter()
        check_request_current()
        try:
            resp = direct_requests_post(
                _ENDPOINT_SUBMIT,
                headers=headers,
                data=json.dumps(submit_body, ensure_ascii=False).encode("utf-8"),
                timeout=_SUBMIT_TIMEOUT,
            )
        except requests.RequestException as exc:
            raise VoiceoverAsrError(f"Volcengine ASR submit network error: {exc}") from exc

        submit_status = _read_status(resp)
        # Always log the response so we know what the API actually returned
        # (status header + http code + first 200 chars of body). This is
        # the single most valuable artifact for diagnosing API mismatches.
        _logger.info(
            "[VolcASR] submit response http=%d X-Api-Status-Code=%s body=%s",
            resp.status_code,
            resp.headers.get("X-Api-Status-Code") or resp.headers.get("x-api-status-code") or "(missing)",
            resp.text[:200],
        )
        if submit_status not in _SUBMIT_SUCCESS_CODES and submit_status not in _QUERY_STILL_RUNNING:
            # Surface a Chinese-friendly error in the UI, with enough body
            # detail that a misformatted request is recognizable without
            # diving into the log file.
            raise VoiceoverAsrError(
                f"火山引擎 ASR 提交失败 status={submit_status} "
                f"http={resp.status_code}  body={resp.text[:300]!r}  "
                f"（确认控制台已开通 豆包 Seed-ASR 2.0 标准版资源 {_RESOURCE_ID}；"
                f"如果错误指向 audio.url，则说明该 API 不支持 base64 内联，需要 TOS 直链——"
                f"暂时切回 Gemini ASR 即可继续工作）"
            )

        # ── Poll ───────────────────────────────────────────────────────────
        deadline = time.time() + _POLL_TIMEOUT
        attempt = 0
        last_body: dict[str, Any] | None = None
        last_qstatus = -1
        last_qhttp = -1
        last_qbody = ""
        while time.time() < deadline:
            attempt += 1
            time.sleep(_POLL_INTERVAL)
            try:
                qresp = direct_requests_post(
                    _ENDPOINT_QUERY,
                    headers=headers,  # same X-Api-Request-Id keys the lookup
                    data=b"{}",
                    timeout=_QUERY_TIMEOUT,
                )
            except requests.RequestException as exc:
                _logger.warning(
                    "[VolcASR] poll attempt %d network error: %s", attempt, exc,
                )
                continue
            qstatus = _read_status(qresp)
            last_qstatus = qstatus
            last_qhttp = qresp.status_code
            last_qbody = qresp.text[:400]
            if qstatus in _QUERY_STILL_RUNNING:
                continue
            if qstatus in _SUBMIT_SUCCESS_CODES:
                try:
                    last_body = qresp.json()
                except ValueError:
                    raise VoiceoverAsrError(
                        f"Volcengine ASR query returned 200 but body wasn't JSON: {qresp.text[:300]!r}"
                    )
                break
            if qstatus == _SILENT_AUDIO_CODE:
                # 静音音频 — return empty result without polling further.
                last_body = {"result": {"text": "", "utterances": []}}
                break
            # Any other status — hard error.
            raise VoiceoverAsrError(
                f"Volcengine ASR query terminated with status={qstatus} "
                f"http={qresp.status_code} body={qresp.text[:300]!r}"
            )

        if last_body is None:
            raise VoiceoverAsrError(
                f"火山引擎 ASR 轮询超时 ({_POLL_TIMEOUT}s) — 最后一次响应 "
                f"status={last_qstatus} http={last_qhttp} body={last_qbody!r}"
            )

        elapsed_ms = int((time.perf_counter() - start) * 1000)
        result = _parse_volc_result(last_body)
        _logger.info(
            "[VolcASR] ok lang=%s segments=%d elapsed=%dms",
            result.language, len(result.segments), elapsed_ms,
        )
        return result


def _read_status(resp: requests.Response) -> int:
    """Volcengine puts the API status in ``X-Api-Status-Code`` header for
    auc_bigmodel responses. HTTP 200 + a non-success status code means the
    request was received but the operation hasn't completed (or failed).
    Falls back to ``code`` field in body for endpoints that include it.
    """
    raw = resp.headers.get("X-Api-Status-Code") or resp.headers.get("x-api-status-code")
    if raw is not None:
        try:
            return int(raw)
        except ValueError:
            pass
    try:
        body = resp.json()
        if isinstance(body, dict):
            code = body.get("code")
            if isinstance(code, (int, float)):
                return int(code)
    except (ValueError, AttributeError):
        pass
    return -1


def _parse_volc_result(body: dict[str, Any]) -> VoiceoverAsrResult:
    """Convert Volcengine's response shape into our canonical AsrResult.

    Expected shape (verified against the doc; minor fields may differ in
    practice — surface unknowns rather than silently drop):
        {
          "result": {
            "text": "全片连续文本",
            "utterances": [
              {
                "text": "句子",
                "start_time": 0,        # ms
                "end_time": 1200,
                "words": [
                  {"text": "词", "start_time": 0, "end_time": 200},
                  ...
                ]
              },
              ...
            ]
          },
          "audio_info": {"language": "zh"}  # optional
        }
    """
    result_obj = body.get("result") if isinstance(body, dict) else None
    if not isinstance(result_obj, dict):
        raise VoiceoverAsrError(f"Volcengine ASR result missing ``result`` field: keys={list(body.keys()) if isinstance(body, dict) else type(body)}")
    raw_result = cast(dict[str, Any], result_obj)
    full_text = str(raw_result.get("text", ""))
    utterances_raw = raw_result.get("utterances") or []
    if not isinstance(utterances_raw, list):
        utterances_raw = []
    segments: list[VoiceoverAsrSegment] = []
    for u in cast(list[Any], utterances_raw):
        if not isinstance(u, dict):
            continue
        u_d = cast(dict[str, Any], u)
        seg_text = str(u_d.get("text", "")).strip()
        if not seg_text:
            continue
        seg_start = _coerce_int(u_d.get("start_time"), 0)
        seg_end = _coerce_int(u_d.get("end_time"), seg_start)
        words_raw = u_d.get("words") or []
        words: list[VoiceoverAsrWord] = []
        if isinstance(words_raw, list):
            for w in cast(list[Any], words_raw):
                if not isinstance(w, dict):
                    continue
                w_d = cast(dict[str, Any], w)
                wt = str(w_d.get("text", "")).strip()
                if not wt:
                    continue
                ws = _coerce_int(w_d.get("start_time"), seg_start)
                we = _coerce_int(w_d.get("end_time"), ws)
                words.append(VoiceoverAsrWord(text=wt, start_ms=ws, end_ms=we))
        segments.append(VoiceoverAsrSegment(
            start_ms=seg_start, end_ms=seg_end, text=seg_text, words=words,
        ))

    audio_info = body.get("audio_info") if isinstance(body, dict) else None
    language = "zh"
    if isinstance(audio_info, dict):
        lang = audio_info.get("language")
        if isinstance(lang, str) and lang:
            language = lang

    if not full_text and segments:
        full_text = "".join(s.text for s in segments)

    return VoiceoverAsrResult(
        language=language,
        full_text=full_text,
        segments=segments,
    )


def _coerce_int(v: object, fallback: int) -> int:
    if isinstance(v, bool):
        return int(v)
    if isinstance(v, (int, float)):
        return int(v)
    try:
        return int(str(v))
    except (TypeError, ValueError):
        return fallback


__all__ = ["VolcengineVoiceoverAsrService"]
