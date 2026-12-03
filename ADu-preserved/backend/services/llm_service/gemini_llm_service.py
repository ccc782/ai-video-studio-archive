"""Gemini LLM service implementation."""

from __future__ import annotations

from services.llm_service.request_limits import attempt_limit, check_request_current, request_timeout_ms

import copy
import logging
import os
import threading
import time
from concurrent.futures import (
    Future,
    ThreadPoolExecutor,
    TimeoutError as _FutureTimeoutError,
)
from typing import Any, Callable, TYPE_CHECKING, cast

if TYPE_CHECKING:
    from google import genai  # noqa: F401  # pyright: ignore[reportUnusedImport]
    from google.genai import types

from gemini_client_factory import make_gemini_client
from services.llm_service.llm_service import LLMTruncatedError
from services.llm_service._error_classify import (
    FAIL_FAST_CATEGORIES,
    classify_network_error,
    is_retryable,
    network_backoff,
    rate_limit_backoff,
)

# Back-compat alias: classification moved to the shared ``_error_classify``
# module, but tests (and any external caller) still import this name here.
_classify_network_error = classify_network_error

logger = logging.getLogger(__name__)


def _response_finish_reason(response: Any) -> str:
    """finish_reason of the first candidate on a *successful* response object
    (no exception). 'STOP' = completed normally; anything else (RECITATION /
    MAX_TOKENS / SAFETY / …) means the model stopped early / was truncated."""
    try:
        cands: Any = getattr(response, "candidates", None)
        if cands:
            r: Any = getattr(cands[0], "finish_reason", None)
            return str(r) if r is not None else "unknown"
    except Exception:
        pass
    return "unknown"


def _is_truncating_reason(reason: str) -> bool:
    """True when a finish_reason indicates an early stop (not a clean STOP)."""
    up = reason.upper()
    if not up or up == "UNKNOWN":
        return False              # 拿不到 → 不误判,按正常处理
    return "STOP" not in up and up != "1"   # STOP / FinishReason.STOP / 1 = 正常

# Env-tunable so headless pipelines (CLI batch runs, overnight polish loops)
# can trade latency for resilience — e.g. GEMINI_MAX_RETRIES=5 +
# GEMINI_RATE_LIMIT_BASE_DELAY=30 rides out multi-minute relay quota windows
# that would abort a default run. GUI keeps the snappy defaults (a user
# staring at a spinner for 4 minutes is worse than a clean error).
_MAX_RETRIES = int(os.environ.get("GEMINI_MAX_RETRIES", "3"))
_RETRY_DELAY = 2.0

# Rate-limit (HTTP 429 / RESOURCE_EXHAUSTED) recovers on a per-minute quota
# window, not in 2s. Back off much harder than network errors, and add jitter
# so concurrent render threads (batch visual regen fans out N shots at once)
# de-sync their retries instead of re-bursting in lockstep and re-tripping the
# quota. Waits: ~base, ~base×2 (+0-2s jitter each) across _MAX_RETRIES attempts.
_RATE_LIMIT_BASE_DELAY = float(os.environ.get("GEMINI_RATE_LIMIT_BASE_DELAY", "6.0"))

# google-generativeai 0.8.x 的 send_message 是阻塞 socket 调用且 SDK 内部不
# 暴露 timeout — 一旦上游 endpoint（relay.openaicut.com 或 google API）TCP
# 慢/挂死，会无限阻塞，用户看到的就是"对话框转圈无响应"。这里用线程池 +
# future.result(timeout=…) 强制单次调用上限。超时的线程会泄漏（Python 没法
# 中断阻塞 socket），它会永久占住一个 worker —— 所以池要给够,并在饱和时
# 出 warning,让"N 个挂死拖垮全池"这种情况可观测而非静默转圈。
#
# 两者都可用 env 调:overnight/批量管线可以把超时调长、池开大换韧性。
_CHAT_CALL_TIMEOUT_S = float(os.environ.get("GEMINI_CHAT_TIMEOUT_S", "60.0"))
_CHAT_POOL_MAX_WORKERS = max(1, int(os.environ.get("GEMINI_CHAT_POOL_WORKERS", "16")))
_chat_executor = ThreadPoolExecutor(
    max_workers=_CHAT_POOL_MAX_WORKERS, thread_name_prefix="gemini-chat"
)
# In-flight (submitted-but-not-finished) task count. A timed-out call's worker
# thread stays blocked forever, so its done-callback never fires and it keeps
# counting — exactly the leaked-worker pressure we want to surface. Guarded by
# a lock; the callback runs in the worker thread.
_chat_inflight = 0
_chat_inflight_lock = threading.Lock()


def _submit_chat_call(fn: Callable[..., Any], *args: Any) -> "Future[Any]":
    """Submit a blocking chat call to the shared pool, tracking saturation.

    Increments the in-flight counter before submit and decrements via a
    done-callback (so genuinely hung/timed-out workers keep their slot
    counted). Logs a warning the moment in-flight reaches pool capacity —
    that's the "N hung threads have eaten the pool" signal that used to be a
    silent spinner on a 4-worker pool.
    """
    global _chat_inflight
    with _chat_inflight_lock:
        _chat_inflight += 1
        inflight = _chat_inflight
    if inflight >= _CHAT_POOL_MAX_WORKERS:
        logger.warning(
            "[GeminiLLM] chat thread pool saturated: %d/%d workers busy — "
            "new calls will queue. If this persists, timed-out (hung) upstream "
            "sockets are leaking workers; raise GEMINI_CHAT_POOL_WORKERS.",
            inflight, _CHAT_POOL_MAX_WORKERS,
        )
    fut = _chat_executor.submit(fn, *args)

    def _release(_f: "Future[Any]") -> None:
        global _chat_inflight
        with _chat_inflight_lock:
            _chat_inflight -= 1

    fut.add_done_callback(_release)
    return fut


# ── JSON-schema → Gemini Schema proto sanitization ────────────────────────
# ``google-genai`` validates ``response_schema`` against a narrow OpenAPI
# subset (same proto constraints as the predecessor SDK). Pydantic emits
# many vanilla JSON-schema fields the proto rejects outright (``maxLength``,
# ``pattern``, ``default``, ``title``, ``anyOf``…), and it uses ``$ref`` +
# ``$defs`` for nested models. We preprocess the schema into a
# proto-compatible shape before handing it to the SDK.
#
# Fields kept: type, format, description, nullable, enum, items, properties,
# required, propertyOrdering, maxItems, minItems. Anything else is dropped.
# ``anyOf: [{type:X}, {type:null}]`` collapses to ``{type:X, nullable:true}``.
# ``$ref`` is inlined against the top-level ``$defs`` map.

_GEMINI_SCHEMA_KEYS_KEEP: frozenset[str] = frozenset({
    "type", "format", "description", "nullable", "enum",
    "items", "properties", "required", "propertyOrdering",
    # NOTE: maxItems/minItems/maxLength/minLength all exist in OpenAPI but
    # the underlying proto.Schema rejects them outright ("Unknown field
    # for Schema"). We rely on post-parse pydantic validation to enforce
    # the range + surface it through the system prompt text instead.
    # Don't add back without testing end-to-end.
})


def _sanitize_gemini_schema(schema: Any, defs: dict[str, Any] | None = None) -> Any:
    """Recursively rewrite a pydantic-style JSON schema into the narrow
    OpenAPI subset Gemini's proto.Schema accepts.

    Changes applied:
      • Inline ``$ref`` via the top-level ``$defs`` map.
      • Collapse ``anyOf: [X, {type:null}]`` into ``X + nullable:true``.
      • Drop unsupported constraint keys (maxLength / minLength / pattern /
        default / title / minimum / maximum / multipleOf / additionalProperties
        …). We rely on pydantic client-side validation for those after parse.
    """
    if not isinstance(schema, dict):
        return schema
    node = cast(dict[str, Any], schema)
    # On the first call, capture $defs for recursive $ref resolution.
    if defs is None:
        raw_defs: Any = node.get("$defs") or node.get("definitions") or {}
        defs = cast(dict[str, Any], raw_defs) if isinstance(raw_defs, dict) else {}

    # $ref → inline the referenced def, then re-sanitize (it may itself ref).
    ref = node.get("$ref")
    if isinstance(ref, str) and ref.startswith("#/$defs/"):
        key = ref.removeprefix("#/$defs/")
        target = defs.get(key)
        if isinstance(target, dict):
            return _sanitize_gemini_schema(copy.deepcopy(cast(dict[str, Any], target)), defs)
        return {"type": "object"}  # dangling ref — degrade gracefully

    # anyOf with a null → collapse to nullable variant.
    any_of = node.get("anyOf")
    if isinstance(any_of, list):
        non_null: list[dict[str, Any]] = []
        saw_null = False
        for alt in cast(list[Any], any_of):
            if isinstance(alt, dict) and cast(dict[str, Any], alt).get("type") == "null":
                saw_null = True
            elif isinstance(alt, dict):
                non_null.append(cast(dict[str, Any], alt))
        if len(non_null) == 1:
            inner: Any = _sanitize_gemini_schema(non_null[0], defs)
            if isinstance(inner, dict) and saw_null:
                merged: dict[str, Any] = {**cast(dict[str, Any], inner), "nullable": True}
                inner = merged
            return cast(Any, inner)
        # Multi-variant union — Gemini proto doesn't support anyOf; pick the
        # first non-null variant and mark nullable. Lossy but predictable.
        if non_null:
            inner = _sanitize_gemini_schema(non_null[0], defs)
            if isinstance(inner, dict) and saw_null:
                merged2: dict[str, Any] = {**cast(dict[str, Any], inner), "nullable": True}
                inner = merged2
            return cast(Any, inner)
        return {"type": "string"}  # all-null union is nonsensical; fall back

    out: dict[str, Any] = {}
    for k, v in node.items():
        if k in ("$defs", "definitions", "$ref"):
            continue
        if k not in _GEMINI_SCHEMA_KEYS_KEEP:
            continue
        if k == "properties" and isinstance(v, dict):
            out[k] = {
                pk: _sanitize_gemini_schema(pv, defs)
                for pk, pv in cast(dict[str, Any], v).items()
            }
        elif k == "items" and isinstance(v, dict):
            out[k] = _sanitize_gemini_schema(v, defs)
        elif k == "enum" and isinstance(v, list):
            out[k] = list(cast(list[Any], v))
        else:
            out[k] = v
    return out


def _schema_to_gemini(response_schema: Any) -> Any:
    """Normalize the caller's ``response_schema`` argument into a
    proto-compatible dict. Pydantic model classes get their JSON schema
    extracted; dicts pass through the sanitizer."""
    if hasattr(response_schema, "model_json_schema"):
        raw = response_schema.model_json_schema()  # type: ignore[reportUnknownMemberType]
        return _sanitize_gemini_schema(raw)
    if isinstance(response_schema, dict):
        return _sanitize_gemini_schema(response_schema)
    return response_schema


def _extract_partial_text(stop_exc: BaseException) -> str:
    """Try to pull whatever text the model produced before stopping."""
    try:
        candidate: Any = stop_exc.args[0]
        parts: Any = getattr(getattr(candidate, "content", None), "parts", None)
        if parts:
            return "".join(getattr(p, "text", "") for p in parts)
    except Exception:
        pass
    return ""


def _extract_finish_reason(stop_exc: BaseException) -> str:
    try:
        candidate: Any = stop_exc.args[0]
        reason: Any = getattr(candidate, "finish_reason", None)
        return str(reason) if reason is not None else "unknown"
    except Exception:
        return "unknown"


# ── Network-error classification ──────────────────────────────────────────────
# Not all network errors are worth retrying. A dead proxy won't revive in 2s;
# burning 3 × (urllib3-internal retries) × our outer retry = ~96s is awful UX.
# Classification + backoff live in ``_error_classify`` (shared with the
# ChatGPT/Claude services); we only own the category → Chinese message map.

_NETWORK_ERROR_MESSAGES: dict[str, str] = {
    # Auth message MUST start with "需要登录" — frontend's backendFetch
    # 401 retry path keys off that exact substring to mint a fresh
    # access token, push it to the Python backend, and retry the
    # original request silently. Without it, the user sees a 500 toast.
    "auth":       "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。",
    # Message starts with "AI 服务繁忙" — visual_agent keys off this substring to
    # stop piling on more retries once the LLM layer's backoff is exhausted.
    "rate_limit": "AI 服务繁忙 — 请求过于频繁，配额暂时耗尽，已自动退避重试仍未恢复。请等约 1 分钟后重新渲染。",
    "proxy":      "代理连接失败 — 请检查本地代理（v2rayN/Clash 等）是否在运行或切换节点。如无需代理，可在系统中取消 HTTPS_PROXY。",
    "dns":        "DNS 解析失败 — 无法解析 generativelanguage.googleapis.com，请检查网络或 DNS 设置。",
    "timeout":    "请求超时 — 网络较慢或代理节点拥堵，请稍后重试或切换节点。",
    "ssl":        "SSL/TLS 握手失败 — 可能是代理证书问题或系统时间不同步。",
    "connection": "网络连接中断 — 请检查网络并重试。",
}


# Classifications for which retrying is pointless (proxy/dns/auth) come from
# the shared ``FAIL_FAST_CATEGORIES``. auth is one of them — the same expired
# token keeps failing until the frontend mints a new one via the silent-refresh
# path triggered by the "需要登录" message above.


class GeminiLLMService:
    """Calls Google Gemini to fulfill LLM chat requests.

    Accepts either a static string key (legacy) or a zero-arg callable that
    returns the current key. The callable form lets the service pick up keys
    configured via the settings UI after the backend has already started,
    without needing a restart.
    """

    def __init__(self, api_key: str | Callable[[], str]) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )

    def cache_identity(self) -> dict[str, object]:
        import hashlib
        from gemini_endpoint import BASE_URL
        return {"implementation": "gemini-llm/1", "model": "gemini-flash-latest",
                "endpoint_sha256": hashlib.sha256(BASE_URL.encode()).hexdigest()}

    def for_request(self, account_token: str | None) -> GeminiLLMService:
        return GeminiLLMService(api_key=account_token or self._api_key_src())

    def chat(
        self,
        *,
        messages: list[dict[str, str]],
        system_prompt: str,
        model: str = "gemini-flash-latest",
        permissive_safety: bool = False,
        max_output_tokens: int | None = None,
        response_schema: Any = None,
        fail_on_truncation: bool = False,
    ) -> str:
        """Send conversation history to Gemini and return the reply text.

        permissive_safety: when True, set all configurable safety categories to
        BLOCK_NONE. Use for film-production / creative prompts that generate
        detailed character or scene descriptions — Gemini's default settings
        frequently flag these as PROHIBITED_CONTENT (finish_reason=8) even when
        they are clearly professional content. Does NOT bypass Google's core
        policy violations (e.g. CSAM), which remain hard-blocked.

        max_output_tokens: override the default model output cap. Use when
        the expected JSON payload is large (e.g. asset extraction from a
        long director analysis with 8+ characters/scenes) and the default
        would cause mid-JSON truncation.

        response_schema: when provided, switch Gemini into structured-output
        mode — ``response_mime_type`` is forced to ``application/json`` and
        the reply is guaranteed to parse as JSON matching the schema. Pass
        a pydantic ``BaseModel`` subclass (SDK translates it to OpenAPI) or
        a dict in OpenAPI schema form. Caller is responsible for parsing.
        """
        # Re-read the key each call so settings-UI updates take effect immediately.
        current_key = self._api_key_src()
        if not current_key:
            # Phase 2: the credential is the end-user's JWT, pushed from
            # the frontend AuthContext on login. Empty here means the user
            # is not logged in (or token expired). Worker rejects the
            # request anyway, so fail fast with a clear message.
            raise RuntimeError(
                "需要登录 — Gemini 相关 AI 功能要求账号登录后才能使用。"
                "请点击右上角登录账号后重试。"
            )
        from google.genai import types
        client = make_gemini_client(current_key)
        safety_settings: list[types.SafetySetting] | None = None
        if permissive_safety:
            safety_settings = [
                types.SafetySetting(
                    category=types.HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold=types.HarmBlockThreshold.BLOCK_NONE,
                ),
                types.SafetySetting(
                    category=types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold=types.HarmBlockThreshold.BLOCK_NONE,
                ),
                types.SafetySetting(
                    category=types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold=types.HarmBlockThreshold.BLOCK_NONE,
                ),
                types.SafetySetting(
                    category=types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold=types.HarmBlockThreshold.BLOCK_NONE,
                ),
            ]
        config_kwargs: dict[str, Any] = {
            "system_instruction": system_prompt,
        }
        if safety_settings is not None:
            config_kwargs["safety_settings"] = safety_settings
        if max_output_tokens is not None:
            config_kwargs["max_output_tokens"] = max_output_tokens
        if response_schema is not None:
            # Gemini's JSON mode: force MIME + attach the schema. The proto
            # accepts a narrow OpenAPI subset — pydantic's default emits
            # fields the proto rejects (maxLength / pattern / default /
            # anyOf / $ref…) so we sanitize before passing.
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = _schema_to_gemini(response_schema)
        generation_config = types.GenerateContentConfig(**config_kwargs)

        # Convert to Gemini history format (all but last message)
        history: list[types.Content] = [
            types.Content(
                role="user" if m["role"] == "user" else "model",
                parts=[types.Part(text=m["content"])],
            )
            for m in messages[:-1]
        ]

        chat_session: Any = client.chats.create(
            model=model,
            config=generation_config,
            history=cast(Any, history),
        )

        last_content = messages[-1]["content"] if messages else ""

        max_attempts = attempt_limit(_MAX_RETRIES)
        last_exc: BaseException | None = None
        for attempt in range(max_attempts):
            check_request_current()
            call_start = time.time()
            try:
                logger.info("[GeminiLLM] chat start model=%s attempt=%d/%d prompt_chars=%d timeout=%ds",
                            model, attempt + 1, max_attempts, len(last_content), int(_CHAT_CALL_TIMEOUT_S))
                response: Any
                if request_timeout_ms() is not None:
                    # Guarded production calls drain the bounded SDK request on
                    # this thread. A future timeout could leave a paid call live
                    # after the ledger had already recorded failure/release.
                    response = chat_session.send_message(last_content)
                else:
                    _future = _submit_chat_call(chat_session.send_message, last_content)
                    try:
                        response = _future.result(timeout=_CHAT_CALL_TIMEOUT_S)
                    except _FutureTimeoutError as _toe:
                        raise TimeoutError(
                            f"Gemini chat call timed out after {int(_CHAT_CALL_TIMEOUT_S)}s"
                        ) from _toe
                reply = str(response.text)
                elapsed = int((time.time() - call_start) * 1000)
                fr = _response_finish_reason(response)
                logger.info("[GeminiLLM] chat ok model=%s attempt=%d/%d elapsed=%dms reply_chars=%d finish=%s",
                            model, attempt + 1, max_attempts, elapsed, len(reply), fr)
                # 半句停(复述/MAX_TOKENS/安全过滤)但没抛异常时,response.text 会静默返回残文。
                # 调用方要求严格时,据 finish_reason 抛出,让其重试而不是拿到断句结果。
                if fail_on_truncation and _is_truncating_reason(fr):
                    raise LLMTruncatedError(fr, reply)
                return reply
            except LLMTruncatedError:
                # 我们自己在成功路径上为 fail_on_truncation 抛的 —— 直接上抛,不要被下面
                # 的网络分类/重试逻辑吞掉。
                raise
            except Exception as exc:
                elapsed = int((time.time() - call_start) * 1000)
                # StopCandidateException: model stopped early (safety filter or MAX_TOKENS).
                # Try to salvage partial text from the candidate before deciding whether to retry.
                if "StopCandidateException" in type(exc).__name__:
                    partial = _extract_partial_text(exc)
                    finish_reason = _extract_finish_reason(exc)
                    # 调用方严格模式:半句停一律抛 LLMTruncatedError 让其重试,不返回残文。
                    if fail_on_truncation:
                        raise LLMTruncatedError(finish_reason, partial) from exc
                    if partial:
                        logger.warning(
                            "[GeminiLLM] StopCandidate with partial text (finish_reason=%s, chars=%d) — using it",
                            finish_reason, len(partial),
                        )
                        return partial
                    # No text at all — safety block. Not retryable; raise a readable error.
                    logger.warning(
                        "[GeminiLLM] Response fully blocked by Gemini (finish_reason=%s, model=%s)",
                        finish_reason, model,
                    )
                    raise RuntimeError(
                        f"Gemini 拒绝生成内容（finish_reason={finish_reason}）。"
                        "可能触发了安全过滤器，请尝试调整输入内容。"
                    ) from exc
                category = classify_network_error(exc)
                logger.warning("[GeminiLLM] chat attempt %d/%d failed after %dms (category=%s): %s",
                               attempt + 1, max_attempts, elapsed, category or "unknown", exc)
                # Proxy / DNS errors won't recover in a few seconds — fail fast
                # with a clean user-facing message instead of burning 90+ seconds
                # on doomed retries.
                if category in FAIL_FAST_CATEGORIES:
                    raise RuntimeError(_NETWORK_ERROR_MESSAGES[category]) from exc
                if is_retryable(category) and attempt < max_attempts - 1:
                    if category == "rate_limit":
                        # Per-minute quota — back off hard + jitter so parallel
                        # render threads don't re-burst in lockstep.
                        delay = rate_limit_backoff(attempt, _RATE_LIMIT_BASE_DELAY)
                    else:
                        delay = network_backoff(attempt, _RETRY_DELAY)
                    time.sleep(delay)
                    last_exc = exc
                    # Recreate chat session for a fresh connection
                    chat_session = client.chats.create(
                        model=model,
                        config=generation_config,
                        history=cast(Any, history),
                    )
                    continue
                # Retries exhausted (or unretryable error) — surface a clean
                # message if we know the category, otherwise raise the original.
                if category in _NETWORK_ERROR_MESSAGES:
                    raise RuntimeError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise
        raise RuntimeError("Gemini request failed after retries") from last_exc
