"""Gemini multimodal ASR — uploads a media file (audio preferred, video
accepted) to the Gemini File API, asks the model for a strict-JSON word-
level transcript.

The voiceover pipeline now demuxes audio out of uploaded video at upload
time (see ``VideoProbeService.extract_audio``) and points transcribe at
the 1-2MB m4a instead of the 5-100MB source video. Both audio and video
flow through the same code path here — Gemini's File API handles either.

Why the File API path (vs inlineData base64):
  • Media files are large enough that inline base64 balloons request
    payloads past Gemini's 20MB limit.
  • Files API handles uploads up to ~2GB and caches across calls.

Why strict JSON schema:
  • We need exact word-level timestamps. Free-form "transcript with timestamps"
    prose is fragile to parse. A fenced JSON contract + regex extraction
    matches the pattern we already use for Director/Visual agents.
"""

from __future__ import annotations

import json
import hashlib
import logging
import re
import time
from pathlib import Path
from typing import Any, Callable, TYPE_CHECKING, cast

import zhconv  # pure-Python traditional↔simplified converter

if TYPE_CHECKING:
    from google import genai
    from google.genai import types  # noqa: F401  # pyright: ignore[reportUnusedImport]

from gemini_client_factory import make_gemini_client
from services._llm_json import repair_common_json_errors
from services.llm_service.request_limits import attempt_limit, check_request_current
from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrSegment,
    VoiceoverAsrWord,
)

_logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-flash-latest"
_UPLOAD_POLL_INTERVAL = 2.0
_UPLOAD_POLL_TIMEOUT = 300   # 5 minutes for File API processing
_CHAT_MAX_RETRIES = 3
_UPLOAD_MAX_RETRIES = 3
_UPLOAD_RETRY_DELAY = 3.0

# Gemini accepts up to 20MB of inline data in a single generateContent call.
# We keep a safety buffer + leave room for the text prompt + JSON response.
# Files at or under this size go inline (reuses the chat endpoint that we
# already know works on this user's network); larger ones fall back to the
# File API path. Demuxed m4a at 128 kbps mono is ~1MB/min, so practically
# every piece-to-camera under ~30 minutes takes the inline path.
_INLINE_MAX_BYTES = 18 * 1024 * 1024

# MIME lookup by file extension. The Gemini File API autodetects MIME from
# extension; inline Blobs require an explicit string. Keep the list narrow
# — we only accept audio + common video containers.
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


# ── Network-error classification (mirrors gemini_llm_service) ─────────────
# File uploads on a flaky proxy fail hard with ETIMEDOUT (Errno 60 on macOS);
# the SDK has no built-in retry and surfaces the raw TimeoutError. We
# classify the exception so we can (a) fast-fail on doom categories like
# proxy/DNS and (b) show a clean Chinese message instead of stacktrace soup.

def _classify_network_error(exc: BaseException) -> str | None:
    s = str(exc).lower()
    # auth must come first — see gemini_llm_service.py for the same logic.
    # Frontend backendFetch keys off "需要登录" to silently refresh the
    # access token + retry, so every flavor of relay 401 must funnel here.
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
    if "connection" in s or "eof" in s or "remote end closed" in s or "broken pipe" in s:
        return "connection"
    return None


_NETWORK_ERROR_MESSAGES: dict[str, str] = {
    # Must start with "需要登录" — frontend backendFetch refresh-and-retry
    # path matches that exact substring. See gemini_llm_service.py.
    "auth":       "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。",
    "proxy":      "视频上传失败：代理连接不通 — 请检查本地代理（v2rayN/Clash 等）是否运行或切换节点；如无需代理，可在系统中关闭 HTTPS_PROXY 后重试。",
    "dns":        "视频上传失败：DNS 解析失败 — 无法访问 generativelanguage.googleapis.com，请检查网络/DNS 设置。",
    "timeout":    "视频上传到 Gemini 超时 — 常见原因：文件较大或代理节点拥堵。建议：① 切换/关闭 VPN 节点后重试；② 把视频裁剪到 ≤ 50MB 再上传；③ 稍后再试。",
    "ssl":        "视频上传失败：SSL/TLS 握手异常 — 可能是代理证书问题或系统时间不同步。",
    "connection": "视频上传失败：网络连接中断 — 请检查网络后重试。",
}

# Proxy / DNS won't recover in a few seconds — fail fast with a readable
# message instead of burning ~3×60s on a retry loop that's guaranteed lost.
# auth lives here too — same token will keep failing until frontend
# refreshes it via the silent retry path triggered by the "需要登录" key.
_FAIL_FAST_CATEGORIES = frozenset({"proxy", "dns", "auth"})

# Historical regexes used to greedily extract a single JSON object from the
# reply; replaced by ``_decode_json_stream`` which parses objects sequentially
# via ``JSONDecoder.raw_decode`` so multi-object replies don't lose data.

_SYSTEM_PROMPT = """You are an ASR transcription engine. Transcribe the audio track of the supplied video with word-level timestamps in milliseconds.

OUTPUT CONTRACT — non-negotiable:
- Output ONLY a single JSON object, no prose, no fenced block markers.
- Root object shape:
    {
      "language": "zh-CN" | "en" | <BCP-47 code>,
      "segments": [
        {
          "start_ms": integer,
          "end_ms":   integer,
          "text":     string,       // joined words, same language as audio
          "words": [
            { "text": string, "start_ms": integer, "end_ms": integer }
          ]
        }
      ]
    }
- Segments should be natural sentences or meaningful breath pauses — target 3-15s each.
- Word timestamps must be monotonically non-decreasing and within the segment bounds.
- For Mandarin or Japanese where word boundaries are fuzzy, split by character groups of 2-4 characters that form natural units; each group is one "word".
- Do NOT invent words or guess — if audio is silent or unintelligible, emit an empty segments array.
- Do NOT add translation, correction, or summary — transcribe verbatim.
- Transcribe EVERY spoken word ALL THE WAY to the end of the audio. Do NOT stop early. Short closing remarks (e.g. "拜拜", "好了", "完了", "感谢观看", "see you", "bye"), rapid speech near the end, or quieter trailing sentences MUST be included as their own segments. The last segment's end_ms must reach within ~500ms of the audio's true duration unless there is verifiable trailing silence.

CHINESE SCRIPT — strict rule:
- When the audio is any Mandarin variant (Mainland, Taiwan, HK, Singapore — any Putonghua/普通话), write EVERY Chinese character as Simplified Chinese (简体中文, zh-CN / GB2312 script).
- NEVER output Traditional characters (繁体字 / zh-TW / zh-HK Big5 script). If you would normally write "繁體" write "繁体"; "實現" → "实现"; "臺灣" → "台湾"; "頭髮" → "头发". This applies to every character in ``text`` and every ``words[].text``.
- Set ``language`` to ``"zh-CN"`` for Simplified output. Use ``"en"`` only for English audio.

Emit the JSON object now."""


class GeminiVoiceoverAsrService:
    """Production ASR using Gemini multimodal video transcription."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        model: str = _DEFAULT_MODEL,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model = model

    def cache_identity(self) -> dict[str, object]:
        from gemini_endpoint import BASE_URL
        return {
            "implementation": "gemini-voiceover-asr/1", "model": self._model,
            "prompt_sha256": hashlib.sha256(_SYSTEM_PROMPT.encode()).hexdigest(),
            "endpoint_sha256": hashlib.sha256(BASE_URL.encode()).hexdigest(),
        }

    def for_request(self, account_token: str | None) -> GeminiVoiceoverAsrService:
        """The desktop relay uses the initiating user's JWT, never a later login."""
        return GeminiVoiceoverAsrService(api_key=account_token or self._api_key_src(), model=self._model)

    def transcribe(
        self,
        media_path: Path,
        *,
        language_hint: str | None = None,
    ) -> VoiceoverAsrResult:
        """Transcribe a media file (audio preferred; video still works).

        Routing:
          • File ≤ 18 MB → **inline path**: send the bytes as a Blob inside
            generate_content. Reuses the chat HTTP endpoint that's already
            known-reachable from the user's machine. No separate upload.
          • File > 18 MB → **File API path**: resumable upload + poll, then
            generate_content with the file reference. Separate endpoint,
            separate retry + error classification.

        We found that google-generativeai's ``upload_file`` uses a different
        HTTP client path than ``generate_content`` — on some networks the
        chat API is reachable while File API endpoints time out at TCP
        connect level. Inline path sidesteps that entirely.
        """
        from google.genai import types
        if not media_path.is_file():
            raise VoiceoverAsrError(f"media file not found: {media_path}")

        # The "api_key" returned by the source callable is actually the
        # current user's JWT (relay mode — see backend/gemini_endpoint.py
        # and backend/user_token.py). Empty means user_token.set() was
        # never called for this backend process. Electron's
        # set-user-token IPC handler retries for 30s on app launch so
        # the cold-start race no longer leaves us with an empty token.
        # Empty here therefore really does mean "not logged in".
        current_key = self._api_key_src()
        if not current_key:
            raise VoiceoverAsrError(
                "需要登录 — Gemini 语音转录要求账号登录。请点击右上角登录后重试。"
            )
        client = make_gemini_client(current_key)

        start = time.perf_counter()
        try:
            size_bytes = media_path.stat().st_size
        except OSError:
            size_bytes = 0
        size_mb = size_bytes / (1024 * 1024)

        if size_bytes <= _INLINE_MAX_BYTES:
            _logger.info(
                "[GeminiASR] inline path chosen path=%s size=%.1fMB",
                media_path.name, size_mb,
            )
            media_part = self._load_inline_blob(media_path)
        else:
            _logger.info(
                "[GeminiASR] file-api path chosen path=%s size=%.1fMB (>18MB inline cap)",
                media_path.name, size_mb,
            )
            media_part = self._upload_via_file_api(client, media_path, size_mb)

        # ── Ask Gemini for strict-JSON transcript ────────────────────────
        user_hint = ""
        if language_hint:
            user_hint = f"\nExpected language: {language_hint}. (Confirm or correct.)"
        user_prompt = (
            "Transcribe the audio in the attached media file with word-level "
            "timestamps per the system prompt's JSON contract." + user_hint
        )

        config = types.GenerateContentConfig(system_instruction=_SYSTEM_PROMPT)

        last_exc: Exception | None = None
        reply_text = ""
        max_attempts = attempt_limit(_CHAT_MAX_RETRIES)
        for attempt in range(1, max_attempts + 1):
            check_request_current()
            attempt_start = time.time()
            try:
                resp: Any = client.models.generate_content(
                    model=self._model,
                    contents=[media_part, user_prompt],
                    config=config,
                )
                reply_text = str(resp.text or "")
                elapsed_ms = int((time.time() - attempt_start) * 1000)
                _logger.info(
                    "[GeminiASR] generate_content ok attempt=%d/%d elapsed=%dms reply_chars=%d",
                    attempt, max_attempts, elapsed_ms, len(reply_text),
                )
                break
            except Exception as exc:
                category = _classify_network_error(exc)
                _logger.warning(
                    "[GeminiASR] transcribe attempt %d/%d failed (category=%s): %s",
                    attempt, max_attempts, category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise VoiceoverAsrError(_NETWORK_ERROR_MESSAGES[category]) from exc
                last_exc = exc
                if attempt < max_attempts:
                    time.sleep(1.5 * attempt)
        if not reply_text:
            if last_exc is not None:
                category = _classify_network_error(last_exc)
                if category in _NETWORK_ERROR_MESSAGES:
                    raise VoiceoverAsrError(_NETWORK_ERROR_MESSAGES[category]) from last_exc
            raise VoiceoverAsrError(
                f"Gemini ASR failed after {max_attempts} attempts: {last_exc}"
            )

        # ── Parse JSON ───────────────────────────────────────────────────
        result = _parse_transcript(reply_text)
        # Persist every successful raw reply too — when users report end-of-
        # audio drop-outs ("最后一句没说完") we need the original Gemini
        # output to tell whether the model itself dropped the closing
        # remarks or our post-processing did. Cost is ~15KB per ASR run.
        _dump_raw_reply_for_debug(reply_text)
        total_ms = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[GeminiASR] ok segments=%d lang=%s elapsed=%dms",
            len(result.segments), result.language, total_ms,
        )
        return result

    # ── Path A: inline Blob ──────────────────────────────────────────────

    def _load_inline_blob(self, media_path: Path) -> Any:
        """Read the media file and wrap it in the Part shape that
        ``generate_content`` accepts as a content part.

        ``mime_type`` must match what Gemini supports (audio/mp4 covers
        m4a; audio/mpeg for mp3; video/mp4 for mp4). Unknown extensions
        fall back to ``application/octet-stream`` — Gemini will try to
        sniff and may reject, which surfaces as a clean error.
        """
        from google.genai import types
        suffix = media_path.suffix.lower()
        mime = _MIME_BY_SUFFIX.get(suffix, "application/octet-stream")
        try:
            data = media_path.read_bytes()
        except OSError as exc:
            raise VoiceoverAsrError(f"读取音频文件失败：{exc}") from exc
        return types.Part.from_bytes(data=data, mime_type=mime)

    # ── Path B: File API (fallback for large files) ──────────────────────

    def _upload_via_file_api(
        self, client: genai.Client, media_path: Path, size_mb: float,
    ) -> Any:
        """Upload through the File API with retries and clean error
        classification. Used only when the file exceeds the 18 MB inline
        cap — this endpoint is the one that times out on some networks.
        """
        from google.genai import types
        uploaded: Any = None
        upload_last_exc: BaseException | None = None
        max_upload_attempts = attempt_limit(_UPLOAD_MAX_RETRIES)
        for upload_attempt in range(1, max_upload_attempts + 1):
            check_request_current()
            attempt_start = time.time()
            try:
                uploaded = client.files.upload(
                    file=str(media_path),
                    config=types.UploadFileConfig(display_name=media_path.name),
                )
                elapsed = int((time.time() - attempt_start) * 1000)
                _logger.info(
                    "[GeminiASR] upload ok attempt=%d/%d elapsed=%dms size=%.1fMB",
                    upload_attempt, max_upload_attempts, elapsed, size_mb,
                )
                break
            except Exception as exc:
                elapsed = int((time.time() - attempt_start) * 1000)
                category = _classify_network_error(exc)
                _logger.warning(
                    "[GeminiASR] upload attempt %d/%d failed after %dms (category=%s): %s",
                    upload_attempt, max_upload_attempts, elapsed,
                    category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise VoiceoverAsrError(_NETWORK_ERROR_MESSAGES[category]) from exc
                upload_last_exc = exc
                if upload_attempt < max_upload_attempts:
                    time.sleep(_UPLOAD_RETRY_DELAY * upload_attempt)
                    continue
                if category in _NETWORK_ERROR_MESSAGES:
                    raise VoiceoverAsrError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise VoiceoverAsrError(f"Gemini file upload failed: {exc}") from exc
        if uploaded is None:
            raise VoiceoverAsrError(
                f"Gemini file upload failed after {max_upload_attempts} attempts: {upload_last_exc}"
            )

        name = str(uploaded.name)
        poll_deadline = time.monotonic() + _UPLOAD_POLL_TIMEOUT
        while True:
            check_request_current()
            try:
                refreshed: Any = client.files.get(name=name)
            except Exception as exc:
                raise VoiceoverAsrError(f"Gemini file poll failed: {exc}") from exc
            state = str(getattr(refreshed.state, "name", refreshed.state)).upper()
            if state == "ACTIVE":
                return refreshed
            if state == "FAILED":
                raise VoiceoverAsrError(
                    "Gemini 文件处理失败（服务端拒绝了这个文件）— 请检查视频是否损坏 "
                    "或格式异常（推荐 H.264 mp4），然后重新上传。"
                )
            if time.monotonic() > poll_deadline:
                raise VoiceoverAsrError(
                    "Gemini 文件处理超时（>5 分钟）— 视频文件过大或 Gemini 后端拥堵。"
                    "建议把视频裁剪到 ≤ 50MB 后重试。"
                )
            time.sleep(_UPLOAD_POLL_INTERVAL)


# ── JSON parser ──────────────────────────────────────────────────────────

def _normalize_zh(text: str, language: str) -> str:
    """Force Simplified Chinese output. Gemini sometimes slips into
    Traditional for zh-TW/HK-sounding phrasing even when we ask for zh-CN
    in the prompt, so we run every ``text`` field through zhconv as a
    belt-and-suspenders pass. The conversion is a no-op on ASCII / English
    / already-simplified strings (dict lookup on each codepoint with no
    hit → identity), so it's safe to apply unconditionally.
    """
    if not text:
        return text
    # Cheap fast-path: ASCII-only strings can't contain Traditional chars.
    if text.isascii():
        return text
    try:
        return zhconv.convert(text, "zh-cn")
    except Exception:
        # Defensive — zhconv is pure-Python and shouldn't raise, but if a
        # future release changes behavior we'd rather return the original
        # than error out the whole transcribe call.
        _logger.warning("[GeminiASR] zhconv conversion failed for language=%s; keeping original", language)
        return text


# Shared with subtitle_service — see services/_llm_json.py. Kept as a
# module-local alias so the call site reads unchanged.
_repair_common_json_errors = repair_common_json_errors


def _decode_json_stream(raw: str) -> list[dict[str, Any]]:
    """Parse one or more concatenated JSON objects out of a single string.

    Gemini occasionally streams back multiple ``{"language", "segments"}``
    chunks instead of a single unified object — ``json.loads`` rejects the
    whole thing with "Extra data" when that happens. ``JSONDecoder.raw_decode``
    parses one value at a time and tells us where it stopped, so we can
    cleanly collect all objects.

    Trailing prose / garbage after the last valid object is silently
    discarded — the caller logs the raw reply when nothing parses so we
    can still diagnose truly malformed replies.
    """
    decoder = json.JSONDecoder()
    objs: list[dict[str, Any]] = []
    idx = 0
    n = len(raw)
    while idx < n:
        while idx < n and raw[idx] in " \t\r\n":
            idx += 1
        if idx >= n:
            break
        try:
            obj, next_idx = decoder.raw_decode(raw, idx)
        except json.JSONDecodeError:
            # Stop at first unparseable region — prose tail or incomplete
            # trailing chunk. We still keep whatever we decoded already.
            break
        if isinstance(obj, dict):
            objs.append(cast(dict[str, Any], obj))
        idx = next_idx
    return objs


def _dump_raw_reply_for_debug(reply: str) -> Path | None:
    """Stash an unparseable ASR reply under ~/Library/Application Support
    or $TMPDIR so we can look at it without reproducing the failure.
    Returns the written path or None on any filesystem error.
    """
    try:
        import os
        import tempfile
        from datetime import datetime
        base = os.environ.get("ADUDIR_APP_DATA_DIR")
        if base:
            out_dir = Path(base) / "logs" / "asr-raw"
        else:
            out_dir = Path(tempfile.gettempdir()) / "adudir-asr-raw"
        out_dir.mkdir(parents=True, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d-%H%M%S")
        out_path = out_dir / f"gemini-reply-{ts}.txt"
        out_path.write_text(reply, encoding="utf-8")
        return out_path
    except OSError:
        return None


def _parse_transcript(reply: str) -> VoiceoverAsrResult:
    raw = _extract_json(reply)
    objs = _decode_json_stream(raw)
    if not objs:
        # Fallback: try repairing common LLM JSON errors (double commas,
        # trailing commas) before giving up. We've seen Gemini emit
        # ``"text": "数据",, "start_ms": ...`` in long word-level transcripts;
        # without the repair pass the whole transcribe call would fail.
        repaired = _repair_common_json_errors(raw)
        if repaired != raw:
            objs = _decode_json_stream(repaired)
            if objs:
                _logger.warning(
                    "[GeminiASR] reply had JSON syntax errors — repaired (collapsed double/trailing commas) and recovered %d object(s)",
                    len(objs),
                )
    if not objs:
        dump_path = _dump_raw_reply_for_debug(reply)
        raise VoiceoverAsrError(
            "Gemini returned no parseable JSON"
            + (f" (raw reply dumped to {dump_path})" if dump_path else "")
        )
    if len(objs) > 1:
        # Gemini emitted multiple concatenated JSON objects — rare but
        # reproducible. Merge their segments (language from the first
        # object that supplies it wins; segment order follows reply order).
        _logger.warning(
            "[GeminiASR] reply contained %d JSON objects — merging segments",
            len(objs),
        )
    # Merge: language from the first non-empty, segments concatenated.
    language = ""
    merged_segments: list[dict[str, Any]] = []
    for doc in objs:
        if not language:
            language = str(doc.get("language") or "")
        seg_list = doc.get("segments")
        if isinstance(seg_list, list):
            for seg in cast(list[Any], seg_list):
                if isinstance(seg, dict):
                    merged_segments.append(cast(dict[str, Any], seg))

    # Normalize the language tag: "zh" / "zh-TW" / "zh-Hant" etc. all get
    # rewritten to "zh-CN" to match what we actually emit after zhconv.
    if language.lower().startswith("zh"):
        language = "zh-CN"
    if not merged_segments:
        raise VoiceoverAsrError("Gemini JSON missing 'segments' array")
    segments: list[VoiceoverAsrSegment] = []
    full_parts: list[str] = []
    for i, seg in enumerate(merged_segments):
        if not isinstance(seg, dict):
            raise VoiceoverAsrError(f"segment[{i}] is not an object")
        seg_d = cast(dict[str, Any], seg)
        words_raw = seg_d.get("words")
        words: list[VoiceoverAsrWord] = []
        if isinstance(words_raw, list):
            for j, w in enumerate(cast(list[Any], words_raw)):
                if not isinstance(w, dict):
                    raise VoiceoverAsrError(f"segment[{i}].words[{j}] is not an object")
                w_d = cast(dict[str, Any], w)
                words.append(VoiceoverAsrWord(
                    text=_normalize_zh(str(w_d.get("text", "")), language),
                    start_ms=int(w_d.get("start_ms", 0)),
                    end_ms=int(w_d.get("end_ms", 0)),
                ))
        text = _normalize_zh(str(seg_d.get("text", "")), language)
        segments.append(VoiceoverAsrSegment(
            start_ms=int(seg_d.get("start_ms", 0)),
            end_ms=int(seg_d.get("end_ms", 0)),
            text=text,
            words=words,
        ))
        full_parts.append(text)
    return VoiceoverAsrResult(
        language=language,
        full_text=" ".join(p.strip() for p in full_parts if p.strip()),
        segments=segments,
    )


_FENCE_STRIP_RE = re.compile(r"```(?:json)?\s*|```", re.IGNORECASE)


def _extract_json(reply: str) -> str:
    """Strip markdown code-fence markers but preserve the content between
    them. We hand the result to ``_decode_json_stream`` which can iterate
    over multiple concatenated JSON objects — so preserving everything
    between the first ``{`` and the last ``}`` (even across fences) is
    what we want.

    Historically the fenced regex matched only the first fenced block and
    discarded the rest, which broke when Gemini returned two objects in
    two separate code blocks. Now we remove the fence markers and let
    the stream decoder sort out the bodies.
    """
    # Fast path: clean JSON reply without any fence markers.
    if "```" not in reply:
        return reply.strip()
    # Strip all ``` and ```json markers; leave everything else as-is.
    stripped = _FENCE_STRIP_RE.sub("", reply)
    return stripped.strip()
