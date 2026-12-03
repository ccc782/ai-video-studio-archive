"""Anthropic Claude LLM service.

⚠️ DORMANT 2026-05 起：服务不再运行时 import。原因：api.anthropic.com 在 CN 被墙，
   未挂自有 relay（CF Worker /anthropic/* 路径尚未上线）。app_handler.py 的
   LLMRouter 把 "anthropic" provider 注册为 _ClaudeDisabledStub，调用即清晰报错。
   model_registry.py 里 3 条 claude-* 也注释了。

   保留本文件作为 "ready-to-revive" 实现 —— 恢复时一行 import + LLMRouter
   provider 字段替换即可，省去重新封装一份 Anthropic SDK 调用。

Posts to the official ``POST https://api.anthropic.com/v1/messages`` endpoint
directly via ``requests`` — no SDK dependency, same shape as
``ChatGPTLLMService`` for consistency. Supports the Claude 4.x family
(claude-opus-4-7 / claude-sonnet-4-6 today, future ids work via the same
``model`` field — the API just echoes back the model id you sent).

Endpoint:
    POST {base_url}/v1/messages
    Headers:
        x-api-key: <api-key>
        anthropic-version: 2023-06-01
        content-type: application/json

Body (JSON):
    {
      "model": "claude-opus-4-7",
      "system": "<system prompt>",          ← top-level, NOT a message
      "messages": [
        {"role": "user", "content": "..."},
        {"role": "assistant", "content": "..."}
      ],
      "max_tokens": 4096                     ← REQUIRED by Anthropic
    }

Response:
    {"content": [{"type": "text", "text": "..."}], "stop_reason": "end_turn"}

Auth resolution
---------------
``api_key`` / ``base_url`` accept either a static string or a zero-arg
callable. Callable form lets the service pick up keys set via the admin
settings UI without a backend restart — mirrors GeminiLLMService /
ChatGPTLLMService. The default base URL points at Anthropic's API; the
admin panel can override it (e.g. for an internal proxy or regional
endpoint).

Structured output
-----------------
Anthropic doesn't expose an OpenAI-style ``response_format`` field. When
``response_schema`` is provided we inline a schema hint into the system
prompt — same approach as the ChatGPT service. Callers should still
``json.loads`` the reply.
"""

from __future__ import annotations

from services.llm_service.request_limits import attempt_limit

import json
import logging
import os
import time
from typing import Any, Callable, cast

import requests

from services.llm_service._error_classify import (
    DEFAULT_NETWORK_RETRY_DELAY,
    DEFAULT_RATE_LIMIT_BASE_DELAY,
    FAIL_FAST_CATEGORIES,
    classify_network_error,
    classify_status,
    is_retryable,
    network_backoff,
    rate_limit_backoff,
)

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "claude-opus-4-7"
_DEFAULT_BASE_URL = "https://api.anthropic.com"
_ANTHROPIC_VERSION = "2023-06-01"
_TIMEOUT = (15, 180)
_MAX_RETRIES = 3
_RETRY_DELAY = DEFAULT_NETWORK_RETRY_DELAY
# 429/配额退避基数,与 Gemini/ChatGPT 对齐。
_RATE_LIMIT_BASE_DELAY = float(
    os.environ.get("LLM_RATE_LIMIT_BASE_DELAY", str(DEFAULT_RATE_LIMIT_BASE_DELAY))
)
# Anthropic requires ``max_tokens`` on every Messages call (no implicit
# default). 4K covers most chat replies; structured-JSON callers bump
# this via ``max_output_tokens``.
_DEFAULT_MAX_TOKENS = 4096


class ClaudeLLMError(RuntimeError):
    """Auth / network / quota / parse failures."""


# 错误分类 + 退避统一走 ``_error_classify``(与 Gemini/ChatGPT 共享)。本模块
# 只保留 category → 中文提示的映射;429 现在会被识别为 rate_limit 并指数退避。
_NETWORK_ERROR_MESSAGES: dict[str, str] = {
    "auth":       "需要登录 — Anthropic API key 已过期或无效，请在设置中更新后重试。",
    "rate_limit": "AI 服务繁忙 — 请求过于频繁,配额暂时耗尽,已自动退避重试仍未恢复。请稍后再试。",
    "proxy":      "代理连接失败 — 请检查本地代理是否在运行或切换节点。",
    "dns":        "DNS 解析失败 — 无法解析 Anthropic API 域名，请检查网络或 DNS 设置。",
    "timeout":    "请求超时 — 网络较慢或代理节点拥堵，请稍后重试或切换节点。",
    "ssl":        "SSL/TLS 握手失败 — 可能是代理证书问题或系统时间不同步。",
    "connection": "网络连接中断 — 请检查网络并重试。",
}


class ClaudeLLMService:
    """LLMService implementation backed by Anthropic's Messages API."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        base_url: str | Callable[[], str] = _DEFAULT_BASE_URL,
        model: str = _DEFAULT_MODEL,
        post: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._base_src: Callable[[], str] = (
            base_url if callable(base_url) else (lambda b=base_url: b)
        )
        self._default_model = model
        self._post: Callable[..., requests.Response] = post or requests.post

    def chat(
        self,
        *,
        messages: list[dict[str, str]],
        system_prompt: str,
        model: str = _DEFAULT_MODEL,
        permissive_safety: bool = False,  # Anthropic has no per-call safety knob
        max_output_tokens: int | None = None,
        response_schema: Any = None,
        fail_on_truncation: bool = False,  # accepted for Protocol parity; not enforced here
    ) -> str:
        _ = permissive_safety  # explicitly ignored — no Anthropic equivalent
        base = self._base_src().rstrip("/")
        if not base:
            raise ClaudeLLMError(
                "Anthropic API base URL 未配置：请设置 ANTHROPIC_BASE_URL 或 admin "
                "platform-keys.anthropic-base-url"
            )
        api_key = self._api_key_src()
        if not api_key:
            raise ClaudeLLMError(
                "Anthropic API key 缺失:请设置 ANTHROPIC_API_KEY 或 admin "
                "platform-keys.anthropic-api-key"
            )

        effective_model = model or self._default_model

        # Anthropic's wire shape is conversation-only (no system role inside
        # messages). Map our generic ``[{role: system|user|assistant, ...}]``
        # to (top-level ``system``, messages-without-system).
        effective_system = system_prompt
        wire_messages: list[dict[str, str]] = []
        for m in messages:
            role = m.get("role", "user")
            content = m.get("content", "")
            if role == "system":
                # Concatenate any embedded system messages onto the top-level
                # system prompt. Callers shouldn't really do this, but it
                # keeps us robust to ChatGPT-style message arrays.
                effective_system = f"{effective_system}\n\n{content}".strip()
                continue
            wire_messages.append({"role": role, "content": content})

        if response_schema is not None:
            # No OpenAI-style ``response_format`` on Anthropic. Smuggle the
            # schema as a system-prompt directive — model behaves well at
            # following these for JSON-only output, but caller still owns
            # the ``json.loads`` step.
            schema_hint = _format_schema_hint(response_schema)
            if schema_hint:
                effective_system = (
                    f"{effective_system}\n\n"
                    "Output STRICT JSON matching this schema (no markdown, "
                    "no commentary):\n" + schema_hint
                ).strip()

        body: dict[str, Any] = {
            "model": effective_model,
            "system": effective_system,
            "messages": wire_messages,
            "max_tokens": max_output_tokens or _DEFAULT_MAX_TOKENS,
        }

        url = f"{base}/v1/messages"
        headers = {
            "x-api-key": api_key,
            "anthropic-version": _ANTHROPIC_VERSION,
            "content-type": "application/json",
        }

        max_attempts = attempt_limit(_MAX_RETRIES)
        last_exc: BaseException | None = None
        for attempt in range(max_attempts):  # 0-based (aligns with backoff helpers)
            call_start = time.time()
            try:
                logger.info(
                    "[ClaudeLLM] chat start model=%s msgs=%d attempt=%d/%d",
                    effective_model, len(wire_messages), attempt + 1, max_attempts,
                )
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                if not resp.ok:
                    category = classify_status(resp.status_code)
                    detail = _extract_error_detail(resp)
                    # HTTP 429 → exponential backoff + retry (mirrors Gemini)
                    # instead of aborting on first hit.
                    if category == "rate_limit" and attempt < max_attempts - 1:
                        delay = rate_limit_backoff(attempt, _RATE_LIMIT_BASE_DELAY)
                        logger.warning(
                            "[ClaudeLLM] rate-limited (HTTP %d) — backing off %.1fs "
                            "then retry (attempt %d/%d)",
                            resp.status_code, delay, attempt + 1, max_attempts,
                        )
                        time.sleep(delay)
                        continue
                    raise self._status_error(resp.status_code, detail)
                payload = cast(dict[str, Any], resp.json())
                reply = _extract_text(payload)
                elapsed = int((time.time() - call_start) * 1000)
                logger.info(
                    "[ClaudeLLM] chat ok model=%s attempt=%d/%d elapsed=%dms reply_chars=%d",
                    effective_model, attempt + 1, max_attempts, elapsed, len(reply),
                )
                return reply
            except ClaudeLLMError:
                raise
            except Exception as exc:
                elapsed = int((time.time() - call_start) * 1000)
                category = classify_network_error(exc)
                logger.warning(
                    "[ClaudeLLM] chat attempt %d/%d failed after %dms (category=%s): %s",
                    attempt + 1, max_attempts, elapsed, category or "unknown", exc,
                )
                if category in FAIL_FAST_CATEGORIES:
                    raise ClaudeLLMError(_NETWORK_ERROR_MESSAGES[category]) from exc
                last_exc = exc
                if attempt < max_attempts - 1 and is_retryable(category):
                    delay = (
                        rate_limit_backoff(attempt, _RATE_LIMIT_BASE_DELAY)
                        if category == "rate_limit"
                        else network_backoff(attempt, _RETRY_DELAY)
                    )
                    time.sleep(delay)
                    continue
                if category in _NETWORK_ERROR_MESSAGES:
                    raise ClaudeLLMError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise ClaudeLLMError(f"Claude chat 调用失败: {exc}") from exc
        raise ClaudeLLMError("Claude chat 调用在重试耗尽后仍失败") from last_exc

    @staticmethod
    def _status_error(status_code: int, detail: str) -> ClaudeLLMError:
        """Build the ClaudeLLMError for a non-ok HTTP status. 429 text carries
        'rate limit' + '429' so the LLMRouter failover signal matches."""
        if status_code in (401, 403):
            return ClaudeLLMError(
                f"Anthropic 鉴权失败 (HTTP {status_code}): {detail}"
            )
        if status_code == 429:
            return ClaudeLLMError(
                f"Anthropic 配额限流 (HTTP 429 rate limit): {detail}"
            )
        return ClaudeLLMError(f"Claude chat HTTP {status_code}: {detail}")


# ── helpers ──────────────────────────────────────────────────────────────


def _format_schema_hint(response_schema: Any) -> str:
    """Serialize pydantic / dict schema to a JSON string the model can read."""
    try:
        if hasattr(response_schema, "model_json_schema"):
            return json.dumps(
                response_schema.model_json_schema(),  # type: ignore[reportUnknownMemberType]
                ensure_ascii=False,
            )
        if isinstance(response_schema, dict):
            return json.dumps(response_schema, ensure_ascii=False)
        return str(response_schema)
    except Exception:
        return ""


def _extract_text(payload: dict[str, Any]) -> str:
    """Pull the assistant text out of an Anthropic Messages API response.

    Shape: ``{"content": [{"type": "text", "text": "..."}, ...], ...}``.
    Multiple text blocks are concatenated. Non-text blocks (e.g. tool_use)
    are skipped — we don't surface tool calls for the chat-only path."""
    blocks = cast(list[dict[str, Any]], payload.get("content") or [])
    if not blocks:
        raise ClaudeLLMError(f"Claude response missing 'content': {payload!r}")
    parts: list[str] = []
    for block in blocks:
        if block.get("type") == "text":
            text = block.get("text")
            if isinstance(text, str):
                parts.append(text)
    if not parts:
        raise ClaudeLLMError(f"Claude response had no text blocks: {blocks!r}")
    return "".join(parts)


def _extract_error_detail(resp: requests.Response) -> str:
    try:
        payload = cast(dict[str, Any], resp.json())
        err = payload.get("error")
        if isinstance(err, dict):
            err_dict = cast(dict[str, Any], err)
            msg = err_dict.get("message") or err_dict.get("type") or ""
            return str(msg)[:300]
        return str(payload)[:300]
    except Exception:
        pass
    return (resp.text or "")[:300]


__all__ = ["ClaudeLLMService", "ClaudeLLMError"]
