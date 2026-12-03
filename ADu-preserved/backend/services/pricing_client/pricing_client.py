"""PricingClient — single source of truth for vendor cost (RMB) in the backend.

Why this exists
---------------
Before this module, every paid service hard-coded its vendor RMB rate inline
(``duration_min * 0.30`` for ASR, ``char_count/1000 * 1.00`` for TTS, an
``_IMAGE_GEN_PRICE_TABLE`` dict + ``_video_gen_unit_price`` prefix matcher in
popcut_handler, ``VENDOR_RMB_PER_1K_CHARS`` in dubbing/synthesize, …). Those
copies **drifted** from each other and from the admin panel's ``price_entries``
table, so an admin editing a price in the 「定价」 panel had **zero effect** on
what the backend actually settled — the handler's hard-coded number won.

This client makes the admin price table the authority:

  1. Lazily fetch ``GET /pricing/table`` (the same endpoint the Electron
     renderer hits for its quote preview), cache it for ``_TTL_SEC``.
  2. Look up vendor RMB by (service_kind, provider, model) + apply the
     row's ``params_json`` resolution multiplier.
  3. On ANY miss / fetch failure / test environment with no reachable admin,
     fall back to the centralized ``_FALLBACK_*`` constants below — so
     behaviour is deterministic offline and never crashes the billing path.

The fallback constants are the **one** remaining copy of the rates (the
scattered handler copies are migrated to call this client). They are kept in
sync with ``admin-panel/backend/migrate_seed_pricing_full.py`` and carry the
2026-06-18 audit corrections (notably the video resolution-tier fix, see
``video_resolution_mult``).

Same plumbing as ``billing_client``: stdlib urllib, bearer ``user_token``,
``ADUDIR_ADMIN_BASE`` override. Low frequency (one lookup per paid job), so a
cached HTTP fetch is cheap.
"""
from __future__ import annotations

import json
import logging
import math
import os
import threading
import time
import urllib.error
import urllib.request
from typing import Any, cast

import user_token
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

_ADMIN_BASE = os.environ.get("ADUDIR_ADMIN_BASE", "https://adudir.com/api")
_TIMEOUT_SEC = 8.0
_TTL_SEC = 900.0  # 15 min — mirrors the renderer's price-cache refresh cadence
_FAIL_BACKOFF_SEC = 30.0  # after a failed fetch, serve stale/fallback for this
# long before retrying — stops every billing call hammering the admin API (each
# with an 8s timeout) during an outage.


# ── Centralized fallback rates (the single backend copy) ─────────────────────
# Kept in sync with migrate_seed_pricing_full.py. Used when the admin table
# can't be reached or lacks the row. Editing the admin panel overrides these
# at runtime; these only guarantee a sane offline default.

# Values carry the 2026-06-18 billing-audit corrections (see
# docs/积分计费审计 / migrate_seed_pricing_full.py). Kept in lockstep with
# the seed so offline behaviour matches the admin table.
_FALLBACK_IMAGE_RMB: dict[tuple[str, str], float] = {
    ("ark", "doubao-seedream-5-0-260128"): 0.22,
    ("ark", "doubao-seedream-4-5-251128"): 0.25,
    ("ark", "doubao-seedream-4-0-250828"): 0.20,
    ("gemini", "gemini-3-pro-image-preview"): 0.91,  # Google 官方 $0.134/张
    # 总指挥 11-22: the gateway's 2.5 series (2.6 not yet on the gateway: 400) — the same subscription-amortized rate
    ("chatgpt", "gpt-image-2.5"): 0.05,
    ("chatgpt", "gpt-image-2.5-flare"): 0.05,
    ("chatgpt", "gpt-image-2.5-sunburst"): 0.05,
    ("chatgpt", "gpt-image-2"): 0.05,
    ("chatgpt", "gpt-image-1.5"): 0.05,
    ("chatgpt", "gpt-image-1"): 0.05,
}
_FALLBACK_IMAGE_DEFAULT = 0.20

_FALLBACK_PER_1K_CHARS: dict[tuple[str, str, str], float] = {
    # (service_kind, provider, model)
    ("translate", "gemini", "gemini-flash-latest"): 0.02,
    ("tts", "volcengine", "volcengine-tts-v3"): 0.65,
    ("tts", "gemini", "gemini-tts"): 0.80,
    ("voice_clone", "volcengine", "volcengine-mega-tts-inference"): 0.65,
    ("popcut_dubbing", "volcengine", "volcengine-tts-v3"): 0.65,
    ("popcut_dubbing", "gemini", "gemini-tts"): 1.00,
}
_FALLBACK_PER_1K_CHARS_DEFAULT = 0.65

_FALLBACK_PER_MIN: dict[tuple[str, str], float] = {
    # Gemini Flash audio ASR ≈¥0.016/min, ElevenLabs Scribe ≈¥0.026/min;
    # 0.05 covers both with margin (was 0.30 = ~11-18× over-charge).
    ("asr", "gemini"): 0.05,
    ("asr", "elevenlabs"): 0.05,
}
_FALLBACK_PER_MIN_DEFAULT = 0.05

# SFX (per-second, with a per-call floor) and lipsync (per-second, floor).
# SFX left at placeholder pending activation (feature inactive); lipsync
# raised to Vidu's ≈¥0.135/s (was 0.10 = losing).
_FALLBACK_SFX_PER_SEC = 0.02  # generic fallback when provider unknown
# Per-provider SFX rate (matches seed): fal MMAudio v2 官方 $0.001/s≈0.0072,
# ElevenLabs 20cr/s≈0.0286. Used when admin row inactive/missing.
_FALLBACK_SFX_PER_SEC_BY_PROVIDER: dict[str, float] = {
    "fal": 0.008,
    "elevenlabs": 0.03,
}
_FALLBACK_SFX_FLOOR = 0.10
# AI 生成背景音乐(U3 配乐 ai-gen provider · fal 文生音乐)· per-second + floor。
# fal stable-audio 官方约 $0.0016/s 级别(单次 ≤47s → ≤$0.075≈¥0.55/曲)。按秒口径
# 取 ¥0.012/s、floor ¥0.30 覆盖固定开销;library provider 免费(不走本费率)。占位价
# 待 admin 在定价表(service_kind=music, provider=fal)确认后由 admin 行覆盖。needs_review。
_FALLBACK_MUSIC_PER_SEC = 0.012
_FALLBACK_MUSIC_FLOOR = 0.30
_FALLBACK_LIPSYNC_PER_SEC = 0.14
_FALLBACK_LIPSYNC_FLOOR = 0.20
# 照片数字人(RunningHub WanVideo2.1 multitalk)· per-second + floor。实测
# 60 RH币=¥0.24 / 6.6s 输出(RH币 0.004元),且**大头是模型加载固定开销**(taskCostTime
# 296s GPU 几乎与时长无关)→ floor 设 ¥0.24 覆盖固定开销防短镜白嫖,边际 per-sec 取
# ¥0.03(30s≈¥0.90、60s≈¥1.80,合 ≤¥2/min)。占位价待 admin 在定价表
# (service_kind=photo_avatar, provider=runninghub)确认后由 admin 行覆盖。
_FALLBACK_PHOTO_AVATAR_PER_SEC = 0.03
_FALLBACK_PHOTO_AVATAR_FLOOR = 0.24
# RunningHub 零样本声音克隆(IndexTTS2)· **按次 flat**(跑一次 GPU,成本随冷启/参考长度
# 波动但与文本长度近似无关,非按字)。实测 7–33 RH币/次(RH币≈¥0.004 → ¥0.03–0.13)。
# 取上界 ¥0.13 防低估;占位价待 admin 在定价表(voice_clone, runninghub, indextts2-zeroshot)确认。
_FALLBACK_VOICE_CLONE_PER_CALL = 0.13


def _video_fallback_unit_price(model: str) -> float:
    """Prefix matcher for video gen vendor RMB/sec — the old
    ``_video_gen_unit_price`` logic, centralized."""
    m = (model or "").lower()
    # 定价审计 11-21 漂移: seedance 2.0 mini (seed 0.50) was charged 1.00 offline — mini is the fast class too
    is_fast = "fast" in m or "lite" in m or "mini" in m
    if m.startswith("veo"):
        return 1.10  # needs_review: fast $0.15/s≈1.07 vs standard $0.40/s≈2.86
    if m.startswith("grok"):
        return 0.50  # verified: 720p $0.07/s
    if "seedance" in m or m.startswith(("doubao", "jimeng", "dreamina")):
        # 2026-06-18 audit: official ≈¥1/s (was 0.30, losing ~70%)
        return 0.50 if is_fast else 1.00
    if m.startswith("kling"):
        return 0.40  # placeholder until admin fills the real number
    return 0.30


# Canonical resolution-label → long-side pixel threshold. Used to pick the
# right multiplier from a row's params_json regardless of label spelling
# (video uses 720p/1080p/2k, image uses 1080p/1440p/2048p).
_LABEL_LONGSIDE = {
    "540p": 960, "720p": 1280, "1080p": 1920,
    "1440p": 2560, "2k": 2560, "2048p": 2048,
    "2160p": 3840, "4k": 3840,
}

# Default video resolution multipliers when the admin row has no params_json.
# 2026-06-18 audit fix: the previous backend thresholds were shifted one tier
# up (1280→1.8, 1920→3.2) which over-charged BOTH 720p (billed as 1080p) and
# 1080p (billed as 2k, ~1.78×). Correct mapping by long side:
#   720p (1280) → 1.0 · 1080p (1920, incl. portrait & 1088-tall) → 1.8 · 2k (2560) → 3.2
_FALLBACK_VIDEO_RES_MULT = {"720p": 1.0, "1080p": 1.8, "2k": 3.2}
# Images: vendors (Volcengine Seedream) charge a flat per-image price; default
# to flat. Admin can add a per-row resolution map (e.g. Gemini's 4K tier).
_FALLBACK_IMAGE_RES_MULT: dict[str, float] = {}


def _mult_from_map(res_map: dict[str, Any] | None, width: int, height: int) -> float:
    """Pick the multiplier for a frame's long side from a label→mult map.
    Chooses the largest tier whose threshold is ≤ the frame; if the frame is
    smaller than every tier, uses the smallest tier. Empty map → flat 1.0."""
    if not res_map:
        return 1.0
    frame = max(int(width or 0), int(height or 0))
    scored: list[tuple[int, float]] = []
    for label, mult in res_map.items():
        px = _LABEL_LONGSIDE.get(str(label))
        if not px:
            continue
        try:
            scored.append((px, float(mult)))
        except (TypeError, ValueError):
            continue
    if not scored:
        return 1.0
    le = [s for s in scored if s[0] <= frame]
    if le:
        return max(le, key=lambda t: t[0])[1]
    return min(scored, key=lambda t: t[0])[1]


class PricingClient:
    """Reads the admin price table (cached) with hard-coded fallbacks.

    Construct once and share; all methods are read-only and thread-safe.
    Lookups never raise — a fetch failure or missing row degrades to the
    centralized fallback so the billing path always gets a number.
    """

    def __init__(self) -> None:
        self._cond = threading.Condition(threading.Lock())
        self._cache: dict[tuple[str, str, str], dict[str, Any]] | None = None
        self._fetched_at: float = 0.0    # last SUCCESSFUL fetch
        self._attempted_at: float = 0.0  # last fetch ATTEMPT (success or failure)
        self._fetching: bool = False     # single-flight election flag
        self._fetched_for: object = None  # 总指挥 11-22: the user the table (and its markup) was asked for

    # ── table fetch / cache ──────────────────────────────────────────────

    def _now(self) -> float:
        return time.monotonic()

    def _table(self) -> dict[tuple[str, str, str], dict[str, Any]]:
        """Return the cached (service_kind, provider, model) → entry map,
        refreshing if stale. Returns ``{}`` (forcing fallbacks) on any
        fetch error — best-effort, never raises.

        Concurrency: at most ONE thread fetches at a time (single-flight); the
        rest wait for its result instead of stampeding the admin API. A failed
        fetch is not retried for ``_FAIL_BACKOFF_SEC`` — the stale-but-good
        cache (or ``{}`` fallback) is served meanwhile.
        """
        now = self._now()
        try:
            asker: object = user_token.get()
        except Exception:  # noqa: BLE001
            asker = None
        with self._cond:
            # 1) fresh cache → serve it (总指挥 11-22: asked for this user — another signed in asks again, for their markup)
            if self._cache is not None and (now - self._fetched_at) < _TTL_SEC and asker == self._fetched_for:
                return self._cache
            # 2) recent fetch FAILED (attempt newer than last success) and we're
            #    still inside the backoff window → serve what we have, no network.
            if (
                self._cache is not None
                and self._attempted_at > self._fetched_at
                and (now - self._attempted_at) < _FAIL_BACKOFF_SEC
            ):
                return self._cache
            # 3) another thread is already fetching → wait for its result.
            if self._fetching:
                while self._fetching:
                    self._cond.wait(timeout=_TIMEOUT_SEC + 1.0)
                return self._cache if self._cache is not None else {}
            # 4) elect this thread as the single fetcher.
            self._fetching = True

        fetched: dict[tuple[str, str, str], dict[str, Any]] | None = None
        try:
            fetched = self._fetch_table()
        finally:
            with self._cond:
                self._attempted_at = self._now()
                if fetched is not None:
                    self._cache = fetched
                    self._fetched_at = self._attempted_at
                    self._fetched_for = asker
                elif self._cache is None:
                    self._cache = {}
                self._fetching = False
                result = self._cache
                self._cond.notify_all()
        return result

    def _fetch_table(self) -> dict[tuple[str, str, str], dict[str, Any]] | None:
        try:
            token = user_token.get()  # optional — table is readable w/o markup
        except Exception:  # noqa: BLE001
            token = None
        # 总指挥 11-22: this desktop charges with the table's markup (admin routers/pricing.py PRICING_PROTOCOL)
        url = f"{_ADMIN_BASE.rstrip('/')}/pricing/table?pricing=2"
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        req = urllib.request.Request(url, headers=headers, method="GET")
        try:
            with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
                raw = resp.read()
            payload: Any = json.loads(raw.decode("utf-8")) if raw else {}
            entries: list[Any] = []
            if isinstance(payload, dict):
                # 总指挥 11-22: the signed-in user's plan markup — what the app's estimates use — is what this desktop
                # charges with (billing_client.rmb_to_credits). Asked without a user: the free tier's, so not taken.
                if token and "markup_percent" in payload:
                    from services.billing_client.billing_client import note_plan_markup
                    note_plan_markup(cast("dict[str, Any]", payload).get("markup_percent"), token)
                raw_entries: Any = cast("dict[str, Any]", payload).get("entries", [])
                if isinstance(raw_entries, list):
                    entries = cast("list[Any]", raw_entries)
            table: dict[tuple[str, str, str], dict[str, Any]] = {}
            for e in entries:
                if not isinstance(e, dict):
                    continue
                row = cast("dict[str, Any]", e)
                key = (
                    str(row.get("service_kind", "")),
                    str(row.get("provider", "")),
                    str(row.get("model", "")),
                )
                table[key] = row
            return table
        except (urllib.error.URLError, json.JSONDecodeError, ValueError, OSError) as exc:
            _logger.debug("[pricing] table fetch failed, using fallbacks: %s", exc)
            return None

    def _row(self, service_kind: str, provider: str, model: str) -> dict[str, Any] | None:
        return self._table().get((service_kind, provider, model))

    @staticmethod
    def _row_price(row: dict[str, Any] | None) -> float | None:
        if not row:
            return None
        try:
            price = float(row.get("unit_price_rmb", 0.0) or 0.0)
        except (TypeError, ValueError):
            return None
        # A row priced 0 / inactive means "admin hasn't confirmed a real
        # rate" — don't let it zero-out billing; defer to the fallback.
        if price <= 0:
            return None
        return price

    # ── public lookups (all return vendor RMB, BEFORE markup) ────────────

    def image_unit_price_rmb(self, provider: str, model: str) -> float:
        price = self._row_price(self._row("image_gen", provider, model))
        if price is not None:
            return price
        return _FALLBACK_IMAGE_RMB.get((provider, model), _FALLBACK_IMAGE_DEFAULT)

    def video_unit_price_rmb(self, provider: str, model: str) -> float:
        # Try exact match; provider for video varies (ark/jimeng-cli/veo/…),
        # so also fall back to the prefix matcher on the model string.
        price = self._row_price(self._row("video_gen", provider, model))
        if price is not None:
            return price
        return _video_fallback_unit_price(model)

    def _row_res_map(self, service_kind: str, provider: str, model: str) -> dict[str, Any] | None:
        row = self._row(service_kind, provider, model)
        if not row:
            return None
        raw = row.get("params_json") or "{}"
        try:
            parsed: Any = json.loads(raw) if isinstance(raw, str) else raw
        except (json.JSONDecodeError, ValueError):
            return None
        if isinstance(parsed, dict):
            res: Any = cast("dict[str, Any]", parsed).get("resolution")
            return cast("dict[str, Any]", res) if isinstance(res, dict) else None
        return None

    def video_resolution_mult(
        self, provider: str, model: str, width: int, height: int
    ) -> float:
        """Resolution multiplier for video gen. Reads the admin row's
        ``params_json.resolution`` map when present (so admin controls
        tiers), else the corrected fallback map."""
        res_map = self._row_res_map("video_gen", provider, model) or _FALLBACK_VIDEO_RES_MULT
        return _mult_from_map(res_map, width, height)

    def image_resolution_mult(
        self, provider: str, model: str, width: int, height: int
    ) -> float:
        """Resolution multiplier for image gen. Defaults to flat (1.0) — most
        vendors charge per-image regardless of size — unless the admin row
        declares a ``params_json.resolution`` map (e.g. Gemini's 4K tier)."""
        res_map = self._row_res_map("image_gen", provider, model) or _FALLBACK_IMAGE_RES_MULT
        return _mult_from_map(res_map, width, height)

    def per_1k_chars_rmb(self, service_kind: str, provider: str, model: str) -> float:
        price = self._row_price(self._row(service_kind, provider, model))
        if price is not None:
            return price
        return _FALLBACK_PER_1K_CHARS.get(
            (service_kind, provider, model), _FALLBACK_PER_1K_CHARS_DEFAULT
        )

    def per_min_rmb(self, service_kind: str, provider: str) -> float:
        # ASR rows key model on an alias (gemini-flash-latest) and handlers
        # don't always know the exact model string, so price by
        # (service_kind, provider): scan the table for the first priced row
        # of this kind+provider, else use the fallback.
        for (sk, prov, _model), row in self._table().items():
            if sk == service_kind and prov == provider:
                price = self._row_price(row)
                if price is not None:
                    return price
        return _FALLBACK_PER_MIN.get((service_kind, provider), _FALLBACK_PER_MIN_DEFAULT)

    def sfx_rmb(self, duration_sec: float, provider: str = "", model: str = "") -> float:
        """SFX vendor RMB = max(floor, duration × per-sec). When ``provider``
        is given, prefer the admin ``sfx`` row for (provider, model), then the
        per-provider fallback (fal 0.008 / elevenlabs 0.03); otherwise the
        generic 0.02. Back-compat: ``sfx_rmb(dur)`` still works (generic)."""
        per_sec = _FALLBACK_SFX_PER_SEC
        if provider:
            priced = self._row_price(self._row("sfx", provider, model))
            if priced is not None:
                per_sec = priced
            else:
                per_sec = _FALLBACK_SFX_PER_SEC_BY_PROVIDER.get(provider, _FALLBACK_SFX_PER_SEC)
        return max(_FALLBACK_SFX_FLOOR, float(duration_sec) * per_sec)

    def music_rmb(self, duration_sec: float, provider: str = "fal", model: str = "") -> float:
        """AI 生成背景音乐 vendor RMB = max(floor, 时长 × per-sec)。admin 定价表
        (service_kind=music, provider) 有 active 行则 per-sec 用它,否则回退
        ``_FALLBACK_MUSIC_PER_SEC``。仅 ai-gen provider 走本费率;library 免费不调此。"""
        per_sec = _FALLBACK_MUSIC_PER_SEC
        if provider:
            priced = self._row_price(self._row("music", provider, model))
            if priced is not None:
                per_sec = priced
        return max(_FALLBACK_MUSIC_FLOOR, float(duration_sec) * per_sec)

    def lipsync_rmb(self, audio_duration_ms: float) -> float:
        return max(
            _FALLBACK_LIPSYNC_FLOOR,
            (float(audio_duration_ms) / 1000.0) * _FALLBACK_LIPSYNC_PER_SEC,
        )

    def voice_clone_rmb(self) -> float:
        """RunningHub 零样本声音克隆 vendor RMB = 每次调用 flat(GPU 跑一次,与文本长度
        近似无关)。admin 定价表(voice_clone, runninghub, indextts2-zeroshot)有 active
        行则用它,否则回退 ``_FALLBACK_VOICE_CLONE_PER_CALL``。model 串三处一致(此处 /
        settle meta / admin seed)否则查表命不中。"""
        priced = self._row_price(self._row("voice_clone", "runninghub", "indextts2-zeroshot"))
        return priced if priced is not None else _FALLBACK_VOICE_CLONE_PER_CALL

    def photo_avatar_rmb(self, audio_duration_ms: float) -> float:
        """照片数字人 vendor RMB = max(floor, 时长 × per-sec)。floor 覆盖 RunningHub
        模型加载固定开销。admin 定价表(service_kind=photo_avatar, provider=runninghub)
        有 active 行则 per-sec 用它,否则回退 ``_FALLBACK_PHOTO_AVATAR_PER_SEC``。"""
        per_sec = _FALLBACK_PHOTO_AVATAR_PER_SEC
        # model 串必须与 settle meta(voiceover_handler `model=wanvideo-2.1-multitalk`)
        # 及 admin seed 行三处一致,否则 admin 激活定价行后查表命不中、改价不生效。
        priced = self._row_price(self._row("photo_avatar", "runninghub", "wanvideo-2.1-multitalk"))
        if priced is not None:
            per_sec = priced
        return max(
            _FALLBACK_PHOTO_AVATAR_FLOOR,
            (float(audio_duration_ms) / 1000.0) * per_sec,
        )

    def presenter_rmb(self, service_kind: str, provider: str, model: str, duration_ms: int,
                      *, width: int = 0, height: int = 0) -> float:
        """Exact-channel Motion quote; unknown channels need a confirmed row.

        Reuse only the existing Vidu and RunningHub defaults. Never charge
        WaveSpeed/OmniHuman/InfiniteTalk at another vendor's fallback rate.
        Legacy entry points above retain their existing behavior.
        """
        if service_kind not in ("photo_avatar", "lipsync") or type(duration_ms) is not int or duration_ms <= 0:
            raise ValueError("人物视频报价需要有效渠道和实际配音时长")
        fallback = {
            ("photo_avatar", "runninghub", "wanvideo-2.1-multitalk"):
                (_FALLBACK_PHOTO_AVATAR_PER_SEC, _FALLBACK_PHOTO_AVATAR_FLOOR),
            ("lipsync", "vidu", "vidu-lip-sync-v2"):
                (_FALLBACK_LIPSYNC_PER_SEC, _FALLBACK_LIPSYNC_FLOOR),
        }.get((service_kind, provider, model))
        row = self._row(service_kind, provider, model)
        price = self._row_price(row)
        if row is not None and (row.get("unit") != "second" or price is None or not math.isfinite(price)):
            raise ValueError("所选人物渠道的定价单位或价格无效，请核对每秒报价")
        if price is None and fallback is None:
            raise ValueError("所选人物渠道尚无已确认报价，请配置其独立定价后再制作")
        floor = fallback[1] if fallback else 0.0
        multiplier = 1.0
        if row is not None:
            params: Any = row.get("params_json") or "{}"
            params = json.loads(params) if isinstance(params, str) else params
            if not isinstance(params, dict):
                raise ValueError("人物渠道定价参数无效")
            typed_params = cast(dict[str, Any], params)
            floor = float(typed_params.get("floor_rmb", floor))
            if not math.isfinite(floor) or floor < 0:
                raise ValueError("人物渠道最低费用无效")
            if typed_params.get("resolution"):
                if width <= 0 or height <= 0:
                    raise ValueError("当前渠道分辨率未知，不能套用分辨率费用")
                res_map: Any = typed_params["resolution"]
                if not isinstance(res_map, dict):
                    raise ValueError("人物渠道分辨率费用无效")
                resolution = cast(dict[str, Any], res_map)
                if any(key not in _LABEL_LONGSIDE or type(value) not in (int, float) or not math.isfinite(value) or value <= 0
                       for key, value in resolution.items()):
                    raise ValueError("人物渠道分辨率费用无效")
                multiplier = _mult_from_map(resolution, width, height)
        if price is None:
            assert fallback is not None
            price = fallback[0]
        cost = max(floor, duration_ms / 1000 * price * multiplier)
        if not math.isfinite(cost) or cost <= 0:
            raise ValueError("人物渠道报价无效")
        return cost


# ── module singleton (mirrors billing_client usage) ──────────────────────────

_default_client: PricingClient | None = None
_default_lock = threading.Lock()


def get_pricing_client() -> PricingClient:
    """Shared process-wide client. Module-level rate functions call this so
    they don't need plumbing through app_handler / ServiceBundle."""
    global _default_client
    with _default_lock:
        if _default_client is None:
            _default_client = PricingClient()
        return _default_client


def set_pricing_client(client: PricingClient | None) -> None:
    """Swap the singleton (tests inject a fake; pass None to reset)."""
    global _default_client
    with _default_lock:
        _default_client = client
