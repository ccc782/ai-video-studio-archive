"""Gemini-backed multilingual ASR — strict-JSON per-segment language tag.

Verified working against ru/zh-CN/en mixed audio in May 2026 (see
``/tmp/asr-test/test_multilang_asr.py`` proof-of-concept). The prompt asks
Gemini to:
  • Detect every language present in the audio.
  • Tag each segment with its dominant language (split mid-sentence
    code-switches into separate segments).
  • Verbatim transcription per segment in that segment's source language.

Uses inline-blob path for files ≤ 18 MB (matches voiceover ASR's routing
constraint — File API endpoint is unreliable on some networks). Larger
files would need the File API path; deferred until we hit the limit.
"""

from __future__ import annotations

import json
import logging
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable, TYPE_CHECKING, cast

import zhconv

if TYPE_CHECKING:
    from google import genai  # noqa: F401  # pyright: ignore[reportUnusedImport]
    from google.genai import types  # noqa: F401  # pyright: ignore[reportUnusedImport]

from gemini_client_factory import make_gemini_client
from gemini_endpoint import BASE_URL as _RELAY_BASE_URL, IS_OVERRIDDEN as _RELAY_IS_OVERRIDDEN
from services._llm_json import repair_common_json_errors
from services.subtitle_service.audio_compression import probe_duration_s
from services.subtitle_service.multilang_asr_service import (
    MultilangAsrError,
    MultilangAsrResult,
    MultilangAsrSegment,
    MultilangAsrWord,
)

_logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-flash-latest"
_INLINE_MAX_BYTES = 18 * 1024 * 1024
# 大于 inline 上限但 ≤ 80 MB 的走 relay /v1/gcs/upload → Vertex fileData.fileUri。
# 80 MB 跟 CF Worker 100 MB body cap 留 20% 余量，覆盖 ~2h 高质量 m4a。
_GCS_MAX_BYTES = 80 * 1024 * 1024
_GCS_UPLOAD_TIMEOUT_S = 180.0
_CHAT_MAX_RETRIES = 3

_MIME_BY_SUFFIX: dict[str, str] = {
    ".m4a":  "audio/mp4",
    ".mp3":  "audio/mpeg",
    ".wav":  "audio/wav",
    ".flac": "audio/flac",
    ".ogg":  "audio/ogg",
    ".opus": "audio/opus",
    ".aac":  "audio/aac",
    ".mp4":  "video/mp4",
    ".mov":  "video/quicktime",
    ".webm": "video/webm",
}

# Prompt — locked-in version verified by the proof-of-concept test against
# a 5-minute ru/zh/en mixed clip. Changes here must keep:
#   1. Per-segment ``lang`` field tagging.
#   2. ``detected_languages`` + ``primary_language`` ranking.
#   3. Code-switch splitting (mid-sentence language change → 2 segments).
_SYSTEM_PROMPT = """You are a multilingual ASR transcription engine. The audio MAY contain multiple languages (e.g. Chinese + English + Japanese mixed) AND multiple speakers (e.g. an interviewer + interviewee). Your job is to transcribe verbatim AND tag each segment with the dominant language spoken in that segment.

OUTPUT CONTRACT (non-negotiable):
- Output ONLY a single JSON object, no prose, no fenced block markers.
- Root shape:
    {
      "detected_languages": ["zh-CN", "en", "ja"],
      "primary_language":  "zh-CN",
      "segments": [
        {
          "start_ms": int,
          "end_ms":   int,
          "lang":     "zh-CN" | "en" | "ja" | <BCP-47>,
          "text":     string,
          "needs_review": boolean
        }
      ]
    }

COMPLETENESS — most important rule:
- You MUST transcribe EVERY spoken utterance from EVERY speaker. Do NOT skip:
  • Quiet voices, distant voices, or voices behind background music — emit them anyway.
  • Short utterances (1-2 words like "对", "yeah", "嗯", "really?") — emit each as its own segment.
  • Speakers other than the dominant one — multi-speaker dialog means at least 2× as many segments as a monologue would have.
  • Overlapping speech — pick the louder voice, but do not drop the quieter one if it can be partially understood; mark it as a separate segment with whatever you can transcribe.
- Skip true silence. If speech is audible but uncertain, keep its source time range and set needs_review=true. Transcribe only the words you can hear; use [inaudible] for unintelligible speech instead of inventing fluent text. Set needs_review=false only when no such uncertainty was identified; this is not a calibrated probability or a human verification.

LANGUAGE TAGGING RULES:
- Each segment carries ONE language. If a sentence code-switches mid-way, split it into 2 segments (one per language).
- For Mandarin variants use "zh-CN" (output Simplified characters even if speaker has Taiwan/HK accent).
- For English use "en". For Japanese use "ja". For Korean "ko". For Spanish "es". (Use BCP-47 codes for others.)
- A short interjection in another language (1-2 words like "OK", "yeah") embedded in a longer sentence does NOT need a separate segment — keep it inside the surrounding language's segment.
- ``detected_languages`` lists every language present, sorted by total speech duration descending; ``primary_language`` equals ``detected_languages[0]``.

TIMING ACCURACY — critical:
- Timestamps are in milliseconds from the START of the audio file (start_ms=0 is the very first sample).
- Use the audio's REAL elapsed time. Each segment's start_ms must match the actual moment when the speech begins, not an estimate or a smoothed value.
- Do NOT pre-roll a cue into a pause before its first audible phoneme, even by a few hundred milliseconds. Likewise, end it when that utterance stops instead of leaving it visible through a pause.
- Do NOT distribute timestamps evenly across the transcript. Inspect each utterance against the audio waveform and preserve real gaps between speakers or sentences.
- start_ms / end_ms must be monotonically non-decreasing across segments.
- end_ms of one segment must equal start_ms of the next ONLY if they are truly continuous; otherwise leave a gap reflecting the silence.
- Never extend the last segment to the clip duration. Trailing silence is valid;
  end the final cue at its last audible phoneme and only require end_ms to stay
  inside the supplied audio duration.

TRANSCRIPTION RULES:
- Segments target 2-10 seconds; one natural sentence or breath pause per segment.
- Do NOT invent words. Do NOT translate. Do NOT summarize. Transcribe verbatim.

Emit the JSON object now."""


def _build_user_prompt(duration_s: float, language_hints: list[str] | None) -> str:
    """Build the per-request timing anchor and optional language inventory."""
    duration_ms = int(duration_s * 1000)
    if duration_ms > 0:
        prompt = (
            f"Transcribe per the JSON contract.\n\n"
            f"AUDIO DURATION: this clip is EXACTLY {duration_s:.2f} seconds "
            f"({duration_ms} ms) long. Every segment must stay inside "
            f"0..{duration_ms} ms. Do NOT emit any segment with start_ms ≥ {duration_ms}. "
            f"Trailing silence is valid: end the final segment when speech actually "
            f"stops and do not stretch it to {duration_ms} ms. "
            f"If you would otherwise produce more than {duration_ms} ms of "
            f"transcript, you are hallucinating — stop early instead."
        )
    else:
        prompt = "Transcribe per the JSON contract."

    hints = list(dict.fromkeys(hint.strip() for hint in language_hints or [] if hint.strip()))
    if hints:
        prompt += (
            "\n\nLANGUAGE INVENTORY FOR THIS JOB: " + ", ".join(hints) + ". "
            "Treat this as a strong transcription prior. Keep every utterance in its "
            "original script and tag it with one of these codes whenever plausible. "
            "Do not translate or transliterate Chinese, Russian, or English into a "
            "different language. Only introduce another language code when the speech "
            "is unmistakably in that language."
        )
    return prompt


def _classify_network_error(exc: BaseException) -> str | None:
    s = str(exc).lower()
    if (
        "401" in s
        or "invalid or expired user token" in s
        or "permission_denied" in s
        or "permissiondenied" in s
        or "unauthenticated" in s
    ):
        return "auth"
    if "unable to connect to proxy" in s or "proxyerror" in s or "socks" in s:
        return "proxy"
    if "name or service not known" in s or "nodename nor servname" in s or "getaddrinfo failed" in s:
        return "dns"
    if "timeout" in s or "timed out" in s or "errno 60" in s:
        return "timeout"
    if "ssl" in s or "tls" in s or "certificate" in s:
        return "ssl"
    if (
        "connection" in s
        or "disconnect" in s
        or "eof" in s
        or "remote end closed" in s
        or "broken pipe" in s
    ):
        return "connection"
    return None


_NETWORK_ERROR_MESSAGES: dict[str, str] = {
    "auth":       "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。",
    "proxy":      "ASR 失败：代理连接不通 — 请检查本地代理是否运行或切换节点。",
    "dns":        "ASR 失败：DNS 解析失败 — 无法访问 generativelanguage.googleapis.com。",
    "timeout":    "ASR 超时 — 文件较大或代理拥堵，建议裁剪到 ≤ 50MB 后重试。",
    "ssl":        "ASR 失败：SSL/TLS 握手异常 — 检查代理证书或系统时间。",
    "connection": "ASR 失败：网络连接中断 — 请检查网络后重试。",
}

_FAIL_FAST_CATEGORIES = frozenset({"proxy", "dns", "auth"})


def _network_error_message(category: str) -> str:
    """Render a network error against the endpoint this process actually uses."""
    if category == "dns":
        host = urllib.parse.urlparse(_RELAY_BASE_URL).netloc
        host = host or "generativelanguage.googleapis.com"
        return f"ASR 失败：DNS 解析失败 — 无法访问 {host}。"
    return _NETWORK_ERROR_MESSAGES[category]


def _upload_to_gcs(media_path: Path, mime: str, jwt: str) -> str:
    """Stream ``media_path`` to ``{relay}/v1/gcs/upload`` and return the
    ``gs://`` URI the Worker stored it at.

    Auth is the user JWT (sent in ``Authorization: Bearer``; same token the
    backend uses for every other Gemini-bound call). The Worker uses its own
    SA OAuth (via WIF) to write to the bucket; we never need GCP credentials
    on the client side.
    """
    if not jwt:
        raise MultilangAsrError("需要登录 — 大文件 ASR 要求账号登录。")
    try:
        data = media_path.read_bytes()
    except OSError as exc:
        raise MultilangAsrError(f"读取文件失败：{exc}") from exc

    # 用时间戳 + uuid，避免不同会话同名冲突；bucket lifecycle 24h 自删，不用我们清理。
    object_name = f"asr/{int(time.time())}-{uuid.uuid4().hex}{media_path.suffix.lower() or '.bin'}"
    url = (
        f"{_RELAY_BASE_URL.rstrip('/')}/v1/gcs/upload"
        f"?name={urllib.parse.quote(object_name, safe='/._-')}"
        f"&contentType={urllib.parse.quote(mime)}"
    )
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "authorization": f"Bearer {jwt}",
            "content-type": mime,
            "content-length": str(len(data)),
        },
    )
    upload_started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=_GCS_UPLOAD_TIMEOUT_S) as resp:
            body = resp.read()
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", errors="replace")[:400]
        except Exception:
            pass
        raise MultilangAsrError(
            f"GCS 上传失败 (HTTP {exc.code}): {detail or exc.reason}"
        ) from exc
    except urllib.error.URLError as exc:
        raise MultilangAsrError(f"GCS 上传失败（网络异常）：{exc.reason}") from exc

    try:
        parsed: Any = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise MultilangAsrError(f"GCS 上传响应解析失败：{exc}") from exc

    gs_uri_raw: Any = cast("dict[str, Any]", parsed).get("gsUri") if isinstance(parsed, dict) else None
    if not isinstance(gs_uri_raw, str) or not gs_uri_raw.startswith("gs://"):
        raise MultilangAsrError(f"GCS 上传响应缺少 gsUri：{parsed!r}")
    gs_uri: str = gs_uri_raw

    _logger.info(
        "[MultilangASR] gcs upload ok: %s (%.1f MB, %.1fs)",
        gs_uri, len(data) / 1024 / 1024, time.time() - upload_started,
    )
    return gs_uri


class GeminiMultilangAsrService:
    """Production multilingual ASR using Gemini multimodal video transcription."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        model: str | Callable[[], str] = _DEFAULT_MODEL,
    ) -> None:
        """``model`` accepts either a fixed string or a callable that returns
        the model name at call time. Use the callable form to make the
        choice settings-reactive (e.g. ``lambda: app_settings.subtitle_asr_model``)
        so users can swap Flash ↔ Pro from the UI without a backend restart.
        """
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model_src: Callable[[], str] = (
            model if callable(model) else (lambda m=model: m)
        )

    def transcribe_multilang(
        self,
        media_path: Path,
        *,
        language_hints: list[str] | None = None,
        billing_ref_id: str | None = None,
    ) -> MultilangAsrResult:
        from google.genai import types
        if not media_path.is_file():
            raise MultilangAsrError(f"media file not found: {media_path}")

        current_key = self._api_key_src()
        if not current_key:
            raise MultilangAsrError(
                "需要登录 — Gemini 多语言转录要求账号登录。请点击右上角登录后重试。"
            )
        relay_headers = (
            {"x-adudir-domain-billing-ref": billing_ref_id}
            if billing_ref_id and _RELAY_IS_OVERRIDDEN
            else None
        )
        client = make_gemini_client(current_key, headers=relay_headers)

        try:
            size_bytes = media_path.stat().st_size
        except OSError:
            size_bytes = 0
        if size_bytes > _GCS_MAX_BYTES:
            raise MultilangAsrError(
                f"文件过大 ({size_bytes / 1024 / 1024:.1f} MB) — 多语言 ASR 当前上限 80MB。"
                "请先把音频/视频压到 80MB 以内（高质量 m4a 约 2 小时即可）。"
            )

        suffix = media_path.suffix.lower()
        mime = _MIME_BY_SUFFIX.get(suffix, "application/octet-stream")
        if size_bytes > _INLINE_MAX_BYTES:
            # >18MB：走 relay /v1/gcs/upload，把文件转存到 GCS，再用 fileData.fileUri
            # 让 Vertex generateContent 引用。Vertex 没有 AI Studio 那种 File API
            # 等价物，但 generateContent 接受 ``gs://`` URI，所以这是唯一可行的大文件路径。
            if not _RELAY_IS_OVERRIDDEN:
                raise MultilangAsrError(
                    f"文件超过 18MB ({size_bytes / 1024 / 1024:.1f} MB) — 当前未配置 relay "
                    "(GEMINI_BASE_URL)，大文件需要通过 relay 中转到 GCS。请设置 GEMINI_BASE_URL 或压到 18MB 以内。"
                )
            gs_uri = _upload_to_gcs(media_path, mime, current_key)
            media_part = types.Part.from_uri(file_uri=gs_uri, mime_type=mime)
            _logger.info(
                "[MultilangASR] using GCS fileUri (%s, %.1f MB) — file too large for inline",
                gs_uri, size_bytes / 1024 / 1024,
            )
        else:
            try:
                data = media_path.read_bytes()
            except OSError as exc:
                raise MultilangAsrError(f"读取文件失败：{exc}") from exc
            media_part = types.Part.from_bytes(data=data, mime_type=mime)

        # Resolve model name at call time so settings-driven swaps take
        # effect immediately. Empty string falls back to the default.
        active_model = (self._model_src() or "").strip() or _DEFAULT_MODEL
        # Word-level transcripts run long. A 25-min file with one word per
        # 0.5s averages ~3K segments × 30 chars metadata ≈ 90K tokens of
        # output. Default 8K cap silently truncates → unterminated-string
        # JSON errors. Set explicit ceiling at Flash's 65K max so we never
        # hit the cap for typical content.
        generation_config = types.GenerateContentConfig(
            system_instruction=_SYSTEM_PROMPT,
            max_output_tokens=65536,
        )

        # Probe the actual audio duration and inject it into the user prompt
        # as an explicit anchor. Empirically Gemini Flash overshoots audio
        # duration by 30-60% on 2-15 min clips (a 140 s file came back with
        # 219 s of "transcript", segments past the end were hallucinated).
        # Telling the model the exact duration cuts the overshoot dramatically.
        duration_s = probe_duration_s(media_path)
        user_prompt = _build_user_prompt(duration_s, language_hints)

        last_exc: Exception | None = None
        reply_text = ""
        for attempt in range(1, _CHAT_MAX_RETRIES + 1):
            attempt_start = time.time()
            try:
                resp: Any = client.models.generate_content(
                    model=active_model,
                    contents=[media_part, user_prompt],
                    config=generation_config,
                )
                reply_text = str(resp.text or "")
                elapsed = int((time.time() - attempt_start) * 1000)
                _logger.info(
                    "[MultilangASR] generate_content ok attempt=%d elapsed=%dms reply_chars=%d",
                    attempt, elapsed, len(reply_text),
                )
                break
            except Exception as exc:
                category = _classify_network_error(exc)
                _logger.warning(
                    "[MultilangASR] attempt %d/%d failed (category=%s): %s",
                    attempt, _CHAT_MAX_RETRIES, category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise MultilangAsrError(_network_error_message(category)) from exc
                last_exc = exc
                if attempt < _CHAT_MAX_RETRIES:
                    time.sleep(1.5 * attempt)
        if not reply_text:
            if last_exc is not None:
                category = _classify_network_error(last_exc)
                if category in _NETWORK_ERROR_MESSAGES:
                    raise MultilangAsrError(_network_error_message(category)) from last_exc
            raise MultilangAsrError(f"Gemini multilang ASR failed after {_CHAT_MAX_RETRIES} attempts: {last_exc}")

        return _parse_multilang_reply(reply_text)


# ── Reply parser ─────────────────────────────────────────────────────────

_FENCE_STRIP_RE = re.compile(r"```(?:json)?\s*|```", re.IGNORECASE)


def _normalize_zh(text: str, lang: str) -> str:
    if not text or text.isascii():
        return text
    if not lang.lower().startswith("zh"):
        return text
    try:
        converted = cast(str, zhconv.convert(text, "zh-cn"))  # type: ignore[reportUnknownMemberType]
        return converted
    except Exception:
        return text


def _parse_multilang_reply(reply: str) -> MultilangAsrResult:
    """Multi-stage parser. Tiered defenses against typical Gemini malformations:

      1. Clean parse — works for well-formed replies.
      2. Repair pass — fixes double commas / trailing commas (string-aware).
      3. Salvage pass — when the reply is mid-string-truncated (e.g. hit
         token cap), incrementally parse complete ``segments[]`` elements
         up to the break point. Returns partial result rather than total
         failure — a 90% transcript beats a hard error.
    """
    cleaned = _FENCE_STRIP_RE.sub("", reply).strip()
    decoder = json.JSONDecoder()
    doc: Any = None
    last_err: Exception | None = None

    # ── Pass 1: clean parse ─────────────────────────────────────────────
    try:
        doc, _end = decoder.raw_decode(cleaned)
    except json.JSONDecodeError as exc:
        last_err = exc

    # ── Pass 2: repair common syntax errors ─────────────────────────────
    if doc is None:
        repaired = _repair_common_json_errors(cleaned)
        if repaired != cleaned:
            try:
                doc, _end = decoder.raw_decode(repaired)
                _logger.warning(
                    "[MultilangASR] reply had JSON syntax errors — repaired and recovered"
                )
            except json.JSONDecodeError as exc:
                last_err = exc

    # ── Pass 3: salvage from truncated reply ────────────────────────────
    if doc is None:
        salvaged = _salvage_partial_reply(cleaned)
        if salvaged is not None:
            doc = salvaged
            _logger.warning(
                "[MultilangASR] reply was truncated — salvaged %d complete segments",
                len(salvaged.get("segments", [])),
            )

    if doc is None:
        raise MultilangAsrError(
            f"Gemini reply not parseable as JSON: {last_err}; first 500 chars: {cleaned[:500]}"
        ) from last_err

    if not isinstance(doc, dict):
        raise MultilangAsrError("Gemini reply root is not an object")
    doc_d = cast("dict[str, Any]", doc)

    detected_raw = doc_d.get("detected_languages")
    detected = (
        [_normalize_lang(str(x)) for x in cast("list[Any]", detected_raw)]
        if isinstance(detected_raw, list) else []
    )
    primary = _normalize_lang(str(doc_d.get("primary_language") or (detected[0] if detected else "")))
    segments_raw = doc_d.get("segments")
    if not isinstance(segments_raw, list):
        raise MultilangAsrError("Gemini reply missing 'segments' array")

    segments: list[MultilangAsrSegment] = []
    for i, seg_any in enumerate(cast("list[Any]", segments_raw)):
        if not isinstance(seg_any, dict):
            raise MultilangAsrError(f"segment[{i}] not an object")
        seg = cast("dict[str, Any]", seg_any)
        if "needs_review" in seg and not isinstance(seg["needs_review"], bool):
            raise MultilangAsrError(f"segment[{i}].needs_review must be a boolean")
        lang = _normalize_lang(str(seg.get("lang", primary)))
        text = _normalize_zh(str(seg.get("text", "")).strip(), lang)
        if not text:
            continue
        words_raw = seg.get("words")
        words: list[MultilangAsrWord] = []
        if isinstance(words_raw, list):
            for w_any in cast("list[Any]", words_raw):
                if not isinstance(w_any, dict):
                    continue
                w = cast("dict[str, Any]", w_any)
                wt = _normalize_zh(str(w.get("text", "")), lang)
                if not wt:
                    continue
                words.append(MultilangAsrWord(
                    text=wt,
                    start_ms=int(w.get("start_ms", 0)),
                    end_ms=int(w.get("end_ms", 0)),
                ))
        segments.append(MultilangAsrSegment(
            start_ms=int(seg.get("start_ms", 0)),
            end_ms=int(seg.get("end_ms", 0)),
            text=text,
            lang=lang,
            words=words,
            needs_review=seg.get("needs_review") is True,
        ))

    if not segments:
        # Empty segments is a LEGITIMATE outcome for silent / no-speech
        # clips (b-roll scenery, action shots, ambient takes). Used to
        # raise here, which caused VLOG transcribe to mark those clips
        # as 'error' and leave them in a zombie 'transcribing' state on
        # the frontend. Return an empty result instead and let the
        # caller decide what to surface — for VLOG that's "ready with 0
        # phrases" (clip is browsable, just won't contribute dialogue).
        _logger.info("[MultilangASR] no speech detected — returning empty result")
        return MultilangAsrResult(
            detected_languages=detected,
            primary_language=primary or "zh-CN",
            segments=[],
        )

    # Backfill detected/primary if Gemini omitted them — derive from segments.
    if not detected:
        seen: dict[str, int] = {}
        for s in segments:
            seen[s.lang] = seen.get(s.lang, 0) + (s.end_ms - s.start_ms)
        detected = [lang for lang, _ in sorted(seen.items(), key=lambda kv: -kv[1])]
    if not primary:
        primary = detected[0]

    return MultilangAsrResult(
        detected_languages=detected,
        primary_language=primary,
        segments=segments,
    )


def _normalize_lang(raw: str) -> str:
    """Normalize BCP-47 lang tags. Map zh / zh-TW / zh-Hant → zh-CN since
    we force-convert text to Simplified anyway. Other tags pass through.
    """
    s = raw.strip()
    if s.lower().startswith("zh"):
        return "zh-CN"
    return s


# ── JSON repair / salvage helpers (mirrors voiceover_asr's defenses) ────


# Shared with voiceover_asr_service — see services/_llm_json.py. Kept as a
# module-local alias so the call site above reads unchanged.
_repair_common_json_errors = repair_common_json_errors


def _salvage_partial_reply(raw: str) -> dict[str, Any] | None:
    """Recover from mid-stream truncation (Gemini hit max_tokens).

    Pulls header fields (``detected_languages``, ``primary_language``)
    via raw substring match, then incrementally walks the ``segments``
    array element-by-element with ``JSONDecoder.raw_decode``. Stops
    when an element fails to parse (the truncated one); returns
    everything before. None when nothing salvageable.

    Result is a dict shaped like a normal reply so the caller can feed
    it through the same downstream pipeline.
    """
    seg_marker = '"segments"'
    seg_start = raw.find(seg_marker)
    if seg_start < 0:
        return None
    bracket = raw.find("[", seg_start)
    if bracket < 0:
        return None

    # Header fields live before the segments array; pull them via small JSON
    # pre-parses so we get the proper types (lists / strings) back.
    header_blob = "{" + raw[raw.find("{") + 1: seg_start].rstrip().rstrip(",") + "}"
    detected: list[str] = []
    primary = ""
    try:
        header = json.loads(header_blob)
        if isinstance(header, dict):
            header_d = cast("dict[str, Any]", header)
            d_raw = header_d.get("detected_languages")
            if isinstance(d_raw, list):
                detected = [str(x) for x in cast("list[Any]", d_raw)]
            primary = str(header_d.get("primary_language") or "")
    except json.JSONDecodeError:
        pass  # we'll backfill from segments below

    # Walk segments[] elements one at a time.
    decoder = json.JSONDecoder()
    pos = bracket + 1
    n = len(raw)
    segments: list[dict[str, Any]] = []
    while pos < n:
        while pos < n and raw[pos] in " \t\r\n,":
            pos += 1
        if pos >= n or raw[pos] == "]":
            break
        try:
            obj, end_pos = decoder.raw_decode(raw, pos)
        except json.JSONDecodeError:
            break  # truncated element — stop here, keep what we have
        if isinstance(obj, dict):
            segments.append(cast("dict[str, Any]", obj))
        pos = end_pos

    if not segments:
        return None
    return {
        "detected_languages": detected,
        "primary_language": primary,
        "segments": segments,
    }
