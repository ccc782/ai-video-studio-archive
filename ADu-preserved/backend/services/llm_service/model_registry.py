"""Central registry of LLM models supported by the backend.

Single source of truth for:
  • model id → provider mapping (used by LLMRouter for prefix-based routing)
  • display metadata (name, family, speed tier) — surfaced via
    ``GET /api/llm/models`` so the frontend can render a unified picker
    without hard-coding the list a second time
  • capability hints (structured output, max input tokens) — used by call
    sites that need to decide whether to bother with ``response_schema``

Dynamic catalog:
  The list below is the *offline fallback*. At startup the backend pulls
  the authoritative catalog from admin-panel ``/api/llm-models`` and
  swaps the contents of ``LLM_MODELS`` in place — see
  ``refresh_from_admin()`` / ``start_background_refresh()`` below. Adding
  a new model in production = one row in the admin UI; no code change,
  no DMG rebuild. The hardcoded list only matters when the admin panel
  is unreachable (first-run / offline).

When adding a new model permanently:
  1. Add a row in admin-panel (/adudiradmin/llm-models).
  2. (Optional) Mirror it here so first-run / offline installs see it too.
  3. If it's a NEW provider, make sure the corresponding ``LLMService``
     implementation is registered in ``app_handler.py``.
"""

from __future__ import annotations

import logging
import os
import threading
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any, Literal, cast
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

SpeedTier = Literal["fast", "balanced", "smart"]


@dataclass(frozen=True)
class LLMModelInfo:
    """Metadata for a single LLM model id."""
    id: str               # e.g. "gpt-5.6-terra", "gemini-3.1-pro-preview", "claude-opus-4-7"
    provider: str         # routing key — must match an extra_llm_providers key
    family: str           # "google" | "openai" | "anthropic"
    display_name: str
    speed_tier: SpeedTier
    supports_structured_output: bool
    max_input_tokens: int

    @property
    def provider_label(self) -> str:
        """Human-readable provider label shown next to the model name."""
        return _PROVIDER_LABELS.get(self.provider, self.provider)


_PROVIDER_LABELS: dict[str, str] = {
    "gemini":   "谷歌 Gemini",
    "chatgpt":  "OpenAI GPT",
    # Anthropic Claude 暂停接入（CN 墙 + 未挂自有 relay）。保留 key 以备未来恢复。
    "anthropic": "Anthropic Claude",
}


# ── Canonical model list ────────────────────────────────────────────────────
# Catalog order is presentation only. The explicit default policy below is
# mirrored by the admin catalog and frontend offline fallback.
LLM_MODELS: list[LLMModelInfo] = [
    LLMModelInfo(
        id="gpt-6.1-sol", provider="chatgpt", family="openai",
        display_name="GPT-6.1 Sol", speed_tier="smart",
        supports_structured_output=False, max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="gpt-6-luna",
        provider="chatgpt",
        family="openai",
        display_name="GPT-6 Luna",
        speed_tier="fast",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="gemini-3.1-pro-preview",
        provider="gemini",
        family="google",
        display_name="Gemini 3.1 Pro",
        speed_tier="smart",
        supports_structured_output=True,
        max_input_tokens=2_000_000,
    ),
    LLMModelInfo(
        id="gemini-flash-latest",
        provider="gemini",
        family="google",
        display_name="Gemini Flash (latest)",
        speed_tier="fast",
        supports_structured_output=True,
        max_input_tokens=1_000_000,
    ),
    LLMModelInfo(
        id="gemini-2.5-flash",
        provider="gemini",
        family="google",
        display_name="Gemini 2.5 Flash",
        speed_tier="fast",
        supports_structured_output=True,
        max_input_tokens=1_000_000,
    ),
    # ADuDir Codex proxy (codex.adudir.com/api/v1) → GPT/Codex 模型。
    # 新 GPT 版本上线后,先在 admin-panel 的 LLM 目录里加,后端启动时拉取
    # 覆盖这里的硬编码。本地列表仅作为离线兜底。
    # 2026-09 目录:gpt-5.4 / 5.4-mini / 5.5 / 5.3-codex-spark 上游已下架,勿加回。
    LLMModelInfo(
        id="gpt-6-astra",
        provider="chatgpt",
        family="openai",
        display_name="GPT-6 Astra",
        speed_tier="smart",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="gpt-5.6-terra",
        provider="chatgpt",
        family="openai",
        display_name="GPT-5.6 Terra",
        speed_tier="balanced",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="gpt-5.6-sol",
        provider="chatgpt",
        family="openai",
        display_name="GPT-5.6 Sol",
        speed_tier="smart",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="gpt-5.6-luna",
        provider="chatgpt",
        family="openai",
        display_name="GPT-5.6 Luna",
        speed_tier="fast",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    LLMModelInfo(
        id="codex-auto-review",
        provider="chatgpt",
        family="openai",
        display_name="Codex Auto Review",
        speed_tier="balanced",
        supports_structured_output=False,
        max_input_tokens=200_000,
    ),
    # Anthropic Claude 4.x family — 暂停接入。api.anthropic.com 在 CN 被墙，
    # 未挂自有 relay（CF Worker `/anthropic/*` 路由尚未上线）。前端 picker 不再显示。
    # 接回时只需把以下条目反注释 + 把 LLMRouter 的 anthropic 桩替换回 ClaudeLLMService。
    # LLMModelInfo(id="claude-opus-4-7", provider="anthropic", family="anthropic",
    #              display_name="Claude Opus 4.7", speed_tier="smart",
    #              supports_structured_output=False, max_input_tokens=200_000),
    # LLMModelInfo(id="claude-sonnet-4-6", provider="anthropic", family="anthropic",
    #              display_name="Claude Sonnet 4.6", speed_tier="balanced",
    #              supports_structured_output=False, max_input_tokens=200_000),
    # LLMModelInfo(id="claude-haiku-4-5-20251001", provider="anthropic", family="anthropic",
    #              display_name="Claude Haiku 4.5（预览/低成本）", speed_tier="fast",
    #              supports_structured_output=False, max_input_tokens=200_000),
]


# ── Lookup helpers ──────────────────────────────────────────────────────────

_by_id: dict[str, LLMModelInfo] = {m.id: m for m in LLM_MODELS}

# Map a model-id PREFIX to its provider, for cases where the caller passes
# a model name (e.g. "gpt-5.6-terra") without an explicit provider. The prefix is
# matched in order, so put more-specific prefixes first if there is overlap.
_PREFIX_TO_PROVIDER: list[tuple[str, str]] = [
    ("gemini-",  "gemini"),
    ("gpt-",     "chatgpt"),
    ("codex-",   "chatgpt"),
    ("claude-",  "anthropic"),
]


def get_model_info(model_id: str) -> LLMModelInfo | None:
    return _by_id.get(model_id)


def provider_for_model(model_id: str) -> str:
    """Return the provider key for a model id, or empty string when unknown.

    Falls back to prefix matching for models that aren't in ``LLM_MODELS``
    yet (e.g. a fresh ``gpt-5.6-mini`` will still route correctly without
    requiring a registry update for trivial id variants)."""
    info = _by_id.get(model_id)
    if info is not None:
        return info.provider
    for prefix, prov in _PREFIX_TO_PROVIDER:
        if model_id.startswith(prefix):
            return prov
    return ""


_default_model_id = "gpt-6-luna"


def default_model_id() -> str:
    """The default model id when caller doesn't specify one. Mirrors the
    frontend's ``DEFAULT_LLM_MODEL`` so chat without a model picker still
    works."""
    # Catalog order is display metadata, not a change of the desktop policy.
    # Keep the requested default even if temporarily absent so the caller can
    # report unavailable instead of silently switching to another provider.
    return _default_model_id


# Picker 可见性的唯一控制点是 admin-panel 的 ``enabled`` 开关 —— 公开目录
# ``/api/llm-models`` 只返回 enabled 的模型,本地 LLM_MODELS 启动后被它覆盖。
# 要下线某个模型(从 picker 隐藏),在 admin 后台把它「停用」即可,5 分钟内
# 自动传到所有客户端,无需改代码/发新版。这里不再做第二层 deny-list 过滤,
# 避免两套机制打架(早期那版 app 层 deny-list 已移除)。


# ── Dynamic catalog (admin-panel sync) ──────────────────────────────────────
# 在线时:启动后异步从 admin-panel ``/api/llm-models`` 拉权威清单,替换
# 本地硬编码 LLM_MODELS。每 5 分钟刷一次(_REFRESH_INTERVAL_S)。
# 离线时:LLM_MODELS 保持硬编码兜底,不影响用户使用 picker。
#
# 为啥用 admin-panel 公开端点而不是 startup-config:
#   • 模型清单是公开元数据(model id / display name),没有任何敏感信息
#   • 公开端点不要 service token,客户端首启动(还没 token)也能拉
#   • 跟 BGM catalog 用同一套机制 — admin 后台改 → 客户端启动看到

_ADMIN_LLM_CATALOG_URL = "https://adudir.com/api/llm-models"
_REFRESH_INTERVAL_S = 300  # 5 分钟
_refresh_lock = threading.Lock()
_refresh_thread_started = False

# When set to "1", ``start_background_refresh`` becomes a no-op — the module
# keeps the deterministic hardcoded ``LLM_MODELS`` fallback instead of racing a
# live admin-panel fetch in. The pytest harness sets this (see
# ``tests/conftest.py``) so building an AppHandler in a test doesn't kick off a
# thread that swaps the catalog mid-suite and flakes the ``/api/llm/models``
# endpoint tests. Also a clean escape hatch for air-gapped deploys that want to
# pin the local list. Default (unset) preserves the live-sync product behavior.
_CATALOG_SYNC_DISABLED_ENV = "ADUDIR_DISABLE_LLM_CATALOG_SYNC"


def _catalog_sync_disabled() -> bool:
    return os.environ.get(_CATALOG_SYNC_DISABLED_ENV) == "1"


def _coerce_speed_tier(raw: Any) -> SpeedTier:
    """Admin-panel 自由文本字段 — 限制到合法 SpeedTier 三选一。"""
    s = str(raw).lower().strip() if raw else ""
    if s in ("fast", "balanced", "smart"):
        return s  # type: ignore[return-value]
    return "balanced"


def _parse_remote_entry(d: dict[str, Any]) -> LLMModelInfo | None:
    """Parse one row from admin-panel ``/api/llm-models`` response.

    Returns None when the row is malformed (missing id / provider). Logs at
    debug — bad rows on the server side shouldn't spam our logs."""
    model_id = str(d.get("id", "")).strip()
    provider = str(d.get("provider", "")).strip()
    if not model_id or not provider:
        return None
    return LLMModelInfo(
        id=model_id,
        provider=provider,
        family=str(d.get("family", "") or ""),
        display_name=str(d.get("display_name", "") or model_id),
        speed_tier=_coerce_speed_tier(d.get("speed_tier")),
        supports_structured_output=bool(d.get("supports_structured_output", False)),
        max_input_tokens=int(d.get("max_input_tokens", 200_000) or 200_000),
    )


def refresh_from_admin(*, timeout_s: float = 8.0) -> bool:
    """Pull the catalog from admin-panel and swap LLM_MODELS in place.

    Returns True on success (catalog updated), False on failure. Failure
    leaves the existing LLM_MODELS untouched — offline mode keeps working
    with whatever was last known good (hardcoded list on first run, last
    successful fetch on subsequent failures).

    Safe to call from any thread. Mutates the module-level ``LLM_MODELS``
    list in place via slice-assignment so any code that captured the
    reference at import time still sees the new entries.
    """
    import json as _json
    global _default_model_id

    try:
        with home_urlopen(_ADMIN_LLM_CATALOG_URL, timeout=timeout_s) as resp:
            payload = _json.loads(resp.read())
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        _logger.warning("[llm-catalog] admin fetch failed: %s (offline mode)", exc)
        return False
    except Exception as exc:  # JSON decode or response shape weirdness
        _logger.warning("[llm-catalog] admin response unparseable: %s", exc)
        return False

    if not isinstance(payload, dict):
        return False
    payload_dict: dict[str, Any] = cast(dict[str, Any], payload)
    entries_raw_obj = payload_dict.get("entries")
    if not isinstance(entries_raw_obj, list):
        return False
    entries_raw: list[Any] = cast(list[Any], entries_raw_obj)

    new_models: list[LLMModelInfo] = []
    for raw in entries_raw:
        if not isinstance(raw, dict):
            continue
        info = _parse_remote_entry(raw)  # type: ignore[reportUnknownArgumentType]
        if info is not None:
            new_models.append(info)
    if not new_models:
        _logger.warning("[llm-catalog] admin returned 0 valid entries — keeping local list")
        return False

    # Provider label fill-in: admin row's ``provider_label`` overrides the
    # module-level default table so ``LLMModelInfo.provider_label`` lookups
    # return the admin-managed label going forward.
    for raw in entries_raw:
        if not isinstance(raw, dict):
            continue
        prov = str(raw.get("provider", "") or "").strip()  # type: ignore[reportUnknownArgumentType]
        label = str(raw.get("provider_label", "") or "").strip()  # type: ignore[reportUnknownArgumentType]
        if prov and label:
            _PROVIDER_LABELS[prov] = label

    # Atomic swap — slice assign so any captured reference sees the new
    # entries on the next iteration.
    LLM_MODELS[:] = new_models
    _by_id.clear()
    _by_id.update({m.id: m for m in LLM_MODELS})
    # Only an explicit, enabled chat entry can change the default. Neither
    # catalog order nor an older server without this field changes policy.
    requested_default = payload_dict.get("default_model_id")
    if isinstance(requested_default, str) and requested_default in _by_id:
        _default_model_id = requested_default

    _logger.info("[llm-catalog] refreshed from admin-panel: %d models", len(new_models))
    return True


def start_background_refresh() -> None:
    """Kick off a daemon thread that calls ``refresh_from_admin`` at
    ``_REFRESH_INTERVAL_S`` intervals. Idempotent — extra calls are no-ops.

    First refresh runs immediately (so cold-start picks up the latest
    catalog within a few seconds of boot). Failures don't kill the thread
    — it sleeps and retries on the next cycle. Net effect: any new model
    added in admin-panel UI propagates to every running ADuDir instance
    within 5 minutes without code deploys.
    """
    if _catalog_sync_disabled():
        _logger.debug(
            "[llm-catalog] background refresh disabled via %s — using hardcoded list",
            _CATALOG_SYNC_DISABLED_ENV,
        )
        return
    global _refresh_thread_started
    with _refresh_lock:
        if _refresh_thread_started:
            return
        _refresh_thread_started = True

    def _worker() -> None:
        # Initial fetch — non-blocking caller already returned; if this
        # is slow that's fine, LLM_MODELS holds the hardcoded fallback
        # in the meantime.
        try:
            refresh_from_admin()
        except Exception as exc:
            _logger.warning("[llm-catalog] initial refresh raised: %s", exc)
        while True:
            time.sleep(_REFRESH_INTERVAL_S)
            try:
                refresh_from_admin()
            except Exception as exc:
                _logger.warning("[llm-catalog] periodic refresh raised: %s", exc)

    t = threading.Thread(target=_worker, name="llm-catalog-refresh", daemon=True)
    t.start()


__all__ = [
    "LLMModelInfo",
    "LLM_MODELS",
    "SpeedTier",
    "get_model_info",
    "provider_for_model",
    "default_model_id",
    "refresh_from_admin",
    "start_background_refresh",
]
