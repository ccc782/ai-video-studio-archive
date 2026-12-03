"""LLMRouter — single dispatch point for all LLM chat calls.

Why this exists
---------------
Before the router, every handler that called an LLM had its own ad-hoc
plumbing:
  • ``PopcutHandler`` carried ``self._llm`` (default Gemini) + ``self._extra_llm``
    (provider → service map) + a ``_resolve_llm()`` helper that re-implemented
    prefix routing.
  • ``VoiceoverHandler`` / ``VlogHandler`` / ``timeline_ai`` engines accepted
    a single ``LLMService`` and were hard-bound to Gemini at construction
    time — no way to switch.
  • Two extra LLM providers ("chatgpt" today, "anthropic" tomorrow) had to
    be wired into every handler that wanted them.

The router collapses this to one object: every handler accepts a
``LLMRouter`` and calls ``router.resolve(provider=..., model=...).chat(...)``.
Adding a new provider means appending one entry to ``providers`` here and
one entry to ``model_registry.LLM_MODELS`` — no handler edits.

Routing rules (mirrors the prior ``_resolve_llm`` semantics 1:1):
  1) explicit ``provider`` arg wins
  2) prefix-infer from ``model`` via the central registry
  3) fall back to the default ``LLMService``

The router intentionally does NOT cache services or do anything async —
``resolve()`` is a pure dict lookup, nanosecond-level. The real work
happens inside the returned ``LLMService.chat()`` call.
"""

from __future__ import annotations

import logging
import os
from services.llm_service.request_limits import provider_failover_allowed
from dataclasses import dataclass
from typing import cast

from .llm_service import LLMService
from .model_registry import provider_for_model

_logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ChatResult:
    """A chat reply plus the *actual* provider/model that produced it.

    Why it exists (FUNC-5): ``chat()`` returns a bare ``str``, so when a
    failover silently swaps the primary provider for a backup, callers had no
    way to know which provider/model actually served the reply — billing and
    quality attribution would be pinned to the *requested* (primary) values,
    drifting from reality. ``chat_with_meta()`` returns this so a caller that
    records spend/quality can attribute it to the real provider.

    ``model`` is the model *requested of that provider*. On a clean primary
    call it's the caller's requested model. On failover it's ``""`` — the
    backup provider was invoked with an empty model so it uses its own default
    (the primary's ``gemini-*`` id is meaningless to e.g. the ChatGPT backup),
    and ``""`` faithfully signals "the backup provider's own default model".
    """
    reply: str
    provider: str
    model: str

# M5 — 触发跨 provider 兜底的错误特征(保守白名单)。只有"这家服务此刻
# 不可用"类才值得换道:限流/配额/超时/网络/5xx。其余(schema 不合、prompt
# 超长、内容拦截)换 provider 大概率同败,不浪费第二跳。
_FAILOVER_SIGNALS = (
    "ai 服务繁忙", "429", "quota", "exhausted", "rate limit", "rate_limit",
    "timeout", "timed out", "connection", "unavailable", "overloaded",
    "500", "502", "503", "504",
)
# 登录态错误不兜底 — 前端 backendFetch 有「刷新 token + 静默重试」流程,
# 换 provider 会把用户该看到的登录引导吞掉。
_NO_FAILOVER_SIGNALS = ("需要登录",)


class LLMRouter:
    """Resolve a (provider, model) pair to an ``LLMService`` implementation."""

    def __init__(
        self,
        *,
        default: LLMService,
        providers: dict[str, LLMService] | None = None,
    ) -> None:
        self._default = default
        # Drop any None values up front so ``resolve()`` doesn't have to
        # re-check on every call. Tests pass a single Stub LLM without
        # providers — that case must still work.
        # ``providers`` is typed as carrying non-None values, but callers may
        # still pass ``None`` at runtime; cast to a permissive mapping so the
        # defensive filter below is type-honest rather than flagged as dead.
        _raw_providers = cast(dict[str, LLMService | None], providers or {})
        self._providers: dict[str, LLMService] = {
            k: v for k, v in _raw_providers.items() if v is not None
        }

    # ── Introspection ───────────────────────────────────────────────────
    @property
    def default(self) -> LLMService:
        return self._default

    def has_provider(self, provider: str) -> bool:
        return provider in self._providers

    def registered_providers(self) -> list[str]:
        """Names of all non-default providers. Useful for diagnostics /
        the ``GET /api/llm/models`` endpoint to compute which models are
        actually available."""
        return list(self._providers.keys())

    # ── Routing ─────────────────────────────────────────────────────────
    def resolve(self, *, provider: str = "", model: str = "") -> LLMService:
        """Pick which ``LLMService`` handles a call.

        Priority:
          1) explicit ``provider`` arg
          2) prefix-infer from ``model`` (gpt-* → chatgpt, claude-* → anthropic, ...)
          3) ``self._default`` (Gemini)
        """
        return self._resolve_named(provider=provider, model=model)[1]

    def _resolve_named(
        self, *, provider: str = "", model: str = "",
    ) -> tuple[str, LLMService]:
        """Same routing as ``resolve()`` but also return the provider *name*
        so callers (chat_with_meta) can attribute the reply. The default
        service is named ``"default"`` — it isn't a key in ``_providers``."""
        effective = provider or provider_for_model(model)
        if effective and effective in self._providers:
            return (effective, self._providers[effective])
        return ("default", self._default)

    def chat(
        self,
        *,
        messages: list[dict[str, str]],
        system_prompt: str,
        model: str = "",
        provider: str = "",
        permissive_safety: bool = False,
        max_output_tokens: int | None = None,
        response_schema: object = None,
        fail_on_truncation: bool = False,
    ) -> str:
        """Convenience: resolve + chat in one call, returning just the reply
        text (Protocol-compatible). Callers that need to know which provider/
        model actually served the reply — e.g. to record spend against the
        real provider after a failover — should use ``chat_with_meta``."""
        return self.chat_with_meta(
            messages=messages,
            system_prompt=system_prompt,
            model=model,
            provider=provider,
            permissive_safety=permissive_safety,
            max_output_tokens=max_output_tokens,
            response_schema=response_schema,
            fail_on_truncation=fail_on_truncation,
        ).reply

    def chat_with_meta(
        self,
        *,
        messages: list[dict[str, str]],
        system_prompt: str,
        model: str = "",
        provider: str = "",
        permissive_safety: bool = False,
        max_output_tokens: int | None = None,
        response_schema: object = None,
        fail_on_truncation: bool = False,
    ) -> ChatResult:
        """Resolve + chat, returning the reply *and* the actual provider/model
        that produced it. On a clean primary call the returned provider/model
        are the ones that ran; on failover they are the *backup's* — so a
        caller recording spend/quality attributes it to reality, not to the
        requested primary (FUNC-5)."""
        primary_name, svc = self._resolve_named(provider=provider, model=model)
        try:
            reply = svc.chat(
                messages=messages,
                system_prompt=system_prompt,
                model=model,
                permissive_safety=permissive_safety,
                max_output_tokens=max_output_tokens,
                response_schema=response_schema,
                fail_on_truncation=fail_on_truncation,
            )
            return ChatResult(reply=reply, provider=primary_name, model=model)
        except Exception as exc:
            if not provider_failover_allowed():
                raise
            alt_name, alt = self._failover_candidate(svc, exc)
            if alt is None:
                raise
            _logger.warning(
                "[LLMRouter] primary provider %r failed (%s) — failing over to %r",
                primary_name, str(exc)[:200], alt_name,
            )
            # model 置空:原 model 名(如 gemini-*)在替补 provider 上无效,
            # 让替补用自家默认模型。返回的 model 因此也是 "" —— 忠实表示
            # "替补 provider 用了自家默认模型"。
            reply = alt.chat(
                messages=messages,
                system_prompt=system_prompt,
                model="",
                permissive_safety=permissive_safety,
                max_output_tokens=max_output_tokens,
                response_schema=response_schema,
                fail_on_truncation=fail_on_truncation,
            )
            return ChatResult(reply=reply, provider=alt_name, model="")

    def _failover_candidate(
        self, failed: LLMService, exc: Exception,
    ) -> tuple[str, LLMService | None]:
        """M5 — 挑一个替补 provider(单跳)。不可兜底/没有替补 → (.., None)。

        默认开;``ADUDIR_LLM_FAILOVER=0`` 关(排查质量差异时定位用)。
        替补顺序:default(若挂的不是它)→ anthropic → chatgpt → 其余注册项。
        """
        if os.environ.get("ADUDIR_LLM_FAILOVER", "1") == "0":
            return ("", None)
        msg = str(exc).lower()
        if any(s in msg for s in _NO_FAILOVER_SIGNALS):
            return ("", None)
        if not any(s in msg for s in _FAILOVER_SIGNALS):
            return ("", None)
        ordered: list[tuple[str, LLMService]] = [("default", self._default)]
        for name in ("anthropic", "chatgpt"):
            if name in self._providers:
                ordered.append((name, self._providers[name]))
        for name, svc in self._providers.items():
            if name not in ("anthropic", "chatgpt"):
                ordered.append((name, svc))
        for name, svc in ordered:
            if svc is not failed:
                return (name, svc)
        return ("", None)


__all__ = ["LLMRouter", "ChatResult"]
