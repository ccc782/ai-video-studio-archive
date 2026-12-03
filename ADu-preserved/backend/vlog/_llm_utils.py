"""Shared helpers for VLOG agents — JSON extraction, retry, brief building."""

from __future__ import annotations

import json
import logging
import re
import time
from typing import Any, Callable, cast

import user_token
from services.llm_service.llm_service import LLMService


# ── JSON 边界强转 helper ───────────────────────────────────────────────
# LLM 输出经 json.loads/extract_json 后是 dict[Unknown,Unknown]/Any,直接 .get()
# 链在 pyright strict 下全是 reportUnknown*。这些 helper 在唯一处 cast 收口,
# 调用方拿到 dict[str, Any]/list[Any]/确定标量,后续访问即不再 Unknown。
def as_obj(value: Any) -> "dict[str, Any]":
    """任意 LLM 值 → dict[str, Any](非 dict 返回 {})。"""
    return cast("dict[str, Any]", value) if isinstance(value, dict) else {}


def as_list(value: Any) -> "list[Any]":
    """任意 LLM 值 → list[Any](非 list 返回 [])。"""
    return cast("list[Any]", value) if isinstance(value, list) else []


def as_str(value: Any, default: str = "") -> str:
    """任意 LLM 值 → str(非 str 返回 default)。"""
    return value if isinstance(value, str) else default


def as_float(value: Any, default: float = 0.0) -> float:
    """任意 LLM 值 → float(数值才转,否则 default)。"""
    return float(value) if isinstance(value, (int, float)) else default


def as_int(value: Any, default: int = 0) -> int:
    """任意 LLM 值 → int(bool 视为非法;数值才转,否则 default)。"""
    return int(value) if isinstance(value, int) and not isinstance(value, bool) else default


def _is_auth_expired(exc: BaseException) -> bool:
    """鉴权失败(token 过期/未登录)。重试无意义——token 不会在几秒重试间隔里
    自己变好;且应让它一路上抛,使上层 pipeline 把「需要登录」写进 error 字段,
    前端据此弹重登,而不是被当成普通失败静默 fallback 成垃圾结果。"""
    if isinstance(exc, user_token.NotAuthenticatedError):
        return True
    m = str(exc)
    return "需要登录" in m or "token 已过期" in m or "token 已失效" in m

_logger = logging.getLogger(__name__)

_FENCED_JSON_RE = re.compile(r"```(?:json)?\s*([\[\{].*?[\]\}])\s*```", re.DOTALL)
_BARE_OBJ_RE = re.compile(r"(\{[\s\S]*\})", re.DOTALL)
_BARE_ARR_RE = re.compile(r"(\[[\s\S]*\])", re.DOTALL)

_DEFAULT_MODEL = "gemini-flash-latest"
_MAX_ATTEMPTS = 3
_RETRY_SLEEP_S = 1.5


class VlogAgentError(RuntimeError):
    """Raised when a VLOG agent cannot produce a usable output."""


# BCP-47 → English name, for telling the LLM which language to WRITE its
# editorial copy in. Shared across agents (clip analysis, insight, audit,
# director judge) so they all honor the project's primary_language.
PRIMARY_LANG_LABELS: dict[str, str] = {
    "zh": "Chinese", "en": "English", "ja": "Japanese", "ko": "Korean",
    "es": "Spanish", "ru": "Russian", "fr": "French", "de": "German",
    "pt": "Portuguese", "id": "Indonesian", "vi": "Vietnamese", "th": "Thai",
}


def lang_label(primary_language: str) -> str:
    """English name of a BCP-47 code; falls back to Chinese (the default
    cut language) for unknown / empty codes."""
    return PRIMARY_LANG_LABELS.get((primary_language or "").strip().lower(),
                                   primary_language or "Chinese")


def language_directive(primary_language: str) -> str:
    """A system-prompt suffix forcing all human-readable output into the
    cut's primary language. Agents whose prompts are written in English
    (director_judge, audit) otherwise emit English summaries/issues even
    for a Chinese cut — the 2026-06-12 user report. Append to the system
    prompt; the JSON KEYS stay English, only the VALUES localize."""
    label = lang_label(primary_language)
    return (
        f"\n\n=== OUTPUT LANGUAGE (HARD REQUIREMENT) ===\n"
        f"Write EVERY human-readable string value — summaries, rationales, "
        f"issue descriptions, suggestions, character notes — in {label}. "
        f"Keep JSON keys and enum values (axis names, scene ids, clip ids) "
        f"exactly as specified in English. Do not mix languages inside a "
        f"sentence except to quote a verbatim line from the footage."
    )


def extract_json(reply: str, *, expect: str = "object") -> Any:
    """Pull JSON out of an LLM reply that may include prose/fences.

    ``expect`` is 'object' (top-level {}) or 'array' (top-level []).
    Raises ``VlogAgentError`` if no parseable JSON found.
    """
    if not reply or not reply.strip():
        raise VlogAgentError("empty LLM reply")
    text = reply.strip()
    # Fenced first
    m = _FENCED_JSON_RE.search(text)
    if m:
        candidate = m.group(1)
    elif expect == "object":
        m2 = _BARE_OBJ_RE.search(text)
        candidate = m2.group(1) if m2 else text
    else:
        m2 = _BARE_ARR_RE.search(text)
        candidate = m2.group(1) if m2 else text
    try:
        return json.loads(candidate)
    except json.JSONDecodeError as exc:
        # Last-ditch: try the full reply as-is.
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            raise VlogAgentError(
                f"LLM reply isn't valid JSON: {exc}\n--- reply head ---\n{text[:600]}"
            ) from exc


def call_llm_with_retry(
    llm: LLMService,
    *,
    system_prompt: str,
    user_prompt: str,
    model: str = _DEFAULT_MODEL,
    max_output_tokens: int | None = 8192,
    expect: str = "object",
    validate: Callable[[Any], None] | None = None,
) -> Any:
    """Chat → parse JSON with up to 3 retries on transient/parse failures.

    Passes a minimal ``response_schema`` to force JSON mode on providers
    that support it (Gemini ``response_mime_type=application/json``). Other
    providers ignore it. This stops Gemini-pro from emitting chain-of-thought
    prose before the JSON — which the edl/narrative agents started hitting
    once their prompts got long enough to look "directive" to the model.
    A loose ``{"type":"object"}`` is enough to flip JSON mode without
    locking down a full structural schema.

    ``validate`` (optional): a structural check run INSIDE the retry loop on
    the parsed JSON. Raise ``VlogAgentError`` from it to reject a response
    that parsed fine but is semantically empty/wrong (e.g. a dict missing the
    required ``skeleton``/``scenes`` keys). Without this, a single valid-JSON-
    but-empty reply from a throttled/over-loaded model would slip past the
    retry loop and hard-fail the caller (2026-06 理小路: Gemini under 429 load
    returned ``{}`` and nuked the whole 4-stage /plan run with no retry).
    """
    # Gemini's proto.Schema needs `items` when type=array; properties may
    # be empty for type=object. Keep the schema loose so we don't lock
    # output structure (which would require maintaining a full pydantic
    # schema per agent) — we only need MIME flip to JSON.
    response_schema: dict[str, object] = (
        {"type": "array", "items": {"type": "object"}}
        if expect == "array"
        else {"type": "object", "properties": {}}
    )
    last_err: BaseException | None = None
    for attempt in range(_MAX_ATTEMPTS):
        try:
            reply = llm.chat(
                messages=[{"role": "user", "content": user_prompt}],
                system_prompt=system_prompt,
                model=model,
                max_output_tokens=max_output_tokens,
                response_schema=response_schema,
            )
            parsed = extract_json(reply, expect=expect)
            if validate is not None:
                validate(parsed)  # raises VlogAgentError → retry
            return parsed
        except VlogAgentError as exc:
            last_err = exc
            _logger.warning(
                "VLOG agent LLM parse failed (attempt %d/%d): %s",
                attempt + 1, _MAX_ATTEMPTS, exc,
            )
        except Exception as exc:  # noqa: BLE001 — broad on purpose for retry
            # 鉴权失败直接上抛(不重试、不包成 VlogAgentError)——这样它会越过
            # clip_analysis 的 `except VlogAgentError` fallback,一路冒到 pipeline,
            # 让顶层把「需要登录」写进 error 字段,前端弹重登。
            if _is_auth_expired(exc):
                raise
            last_err = exc
            _logger.warning(
                "VLOG agent LLM call failed (attempt %d/%d): %s",
                attempt + 1, _MAX_ATTEMPTS, exc,
            )
        if attempt < _MAX_ATTEMPTS - 1:
            time.sleep(_RETRY_SLEEP_S * (attempt + 1))
    raise VlogAgentError(f"LLM call exhausted retries: {last_err}") from last_err
