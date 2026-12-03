"""BillingClient — thin HTTP wrapper around admin-panel /credits/{hold,settle,release}.

Every backend service that consumes paid resources (LLM, video gen, image
gen, TTS, ASR, voice clone, etc.) goes through this client to:

  1. ``hold(ref_id, estimated_credits)`` — reserve credits BEFORE the
     vendor call. Raises ``InsufficientCreditsError`` (402) when the
     user can't afford it; the route catches and translates to a
     friendly "积分不足，请充值" error in the FE.
  2. Run the vendor call.
  3. ``settle(handle, actual_credits)`` — finalize. Server adjusts the
     delta if the actual cost differs from the hold (most LLM / video
     calls have estimate-vs-actual drift).
  4. On vendor failure: ``release(handle)`` — refund the full hold,
     user pays nothing.

Pattern:
    handle = billing.hold(
        ref_id=f"video_gen:{shot_id}:{int(time.time())}",
        estimated_credits=120,
        meta={"service_kind": "video_gen", "provider": "ark", "model": "doubao-..."},
        reason="生成视频片段",
    )
    try:
        result = vendor.generate(...)
    except Exception:
        billing.release(handle)
        raise
    actual = compute_actual_credits(result)
    billing.settle(handle, actual_credits=actual, meta={...})
    return result

Why a separate module + simple urllib (no httpx):
  • Backend already vendors httpx for relay calls. Adding it here would
    duplicate that surface; urllib is in stdlib + small dep cost.
  • The hold/settle/release calls are low-frequency (one trio per paid
    job, not per frame) — perf doesn't matter.
  • Same auth model as the relay (Bearer user_access from
    ``user_token.get()``), same admin-panel base URL.

Errors:
  • 402 → ``InsufficientCreditsError`` so callers can distinguish from
    network / 5xx / etc. Routes lift this to a 402 to the FE which
    triggers the recharge modal.
  • 401 → ``NotAuthenticatedError`` (re-raised from user_token.require).
  • Other → ``BillingError`` with the response detail.
"""
from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Any, Iterator

import user_token
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

# Admin panel base URL — mirrors the value in ``app_handler.py``. Kept
# here so this module has no dep on app_handler (avoids circular
# imports during init). Override via ``ADUDIR_ADMIN_BASE`` env for
# local dev / staging.
_ADMIN_BASE = os.environ.get("ADUDIR_ADMIN_BASE", "https://adudir.com/api")
_TIMEOUT_SEC = 12.0
# 网络抖动时连不上 admin-panel(SSL 握手超时 / 连接失败)→ 重试。**仅重试连接类失败**
# (URLError:请求根本没到服务端,重试不会重复扣费);拿到 HTTP 响应(402/401/5xx)绝不重试。
_MAX_CONN_RETRIES = 3
_RETRY_BACKOFF_SEC = 0.6


class BillingError(RuntimeError):
    """Base for any non-success billing response (network, 5xx, etc.)."""


class InsufficientCreditsError(BillingError):
    """402 from admin-panel — user's balance can't cover the hold.

    Routes catching this should HTTPException(402, detail=str(exc)) so
    the FE's backendFetch interceptor pops the recharge modal."""


@dataclass(frozen=True)
class HoldHandle:
    """Opaque token returned by ``hold()`` — pass to ``settle()`` /
    ``release()`` so the server can find the right ledger row.

    ``ref_id`` is the caller-supplied unique identifier (e.g.
    ``video_gen:shot-7:1714760000``). Echoed back unchanged so the
    server can validate the caller knows which job it's settling.

    ``ledger_id`` is the admin-panel's primary key for the hold row;
    not strictly needed by ``settle()`` (which keys on ref_id) but
    kept for debugging + audit trail."""
    ref_id: str
    ledger_id: int
    held_credits: int
    spendable_after: int
    # 总指挥 11-22（billing-lifecycle-auditor）: the markup the hold's credits were worked out with — the settle books the
    # same one, not whatever the plan's markup is by the time the job ends (None: one made before, or by a caller)
    charged_markup_percent: float | None = None


def _post_json(path: str, body: dict[str, Any], *, account_token: str | None = None) -> dict[str, Any]:
    """POST JSON to admin-panel with the user's bearer token. Raises
    ``InsufficientCreditsError`` on 402, ``user_token.NotAuthenticatedError``
    on 401 (expired/invalid JWT) OR missing token, ``BillingError`` on
    other non-2xx."""
    token = account_token if account_token is not None else user_token.require()
    url = f"{_ADMIN_BASE.rstrip('/')}{path}"
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    last_conn_exc: Exception | None = None
    for _attempt in range(1, _MAX_CONN_RETRIES + 1):
        try:
            with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
                raw = resp.read()
                return json.loads(raw.decode("utf-8")) if raw else {}
        except urllib.error.HTTPError as exc:
            # 拿到 HTTP 响应 = 请求已到服务端 → **绝不重试**(避免重复 hold/扣费)。
            body_text = ""
            try:
                body_text = exc.read().decode("utf-8")
            except Exception:
                pass
            if exc.code == 402:
                # Try to surface the server's friendly Chinese detail.
                detail = body_text
                try:
                    parsed = json.loads(body_text)
                    detail = str(parsed.get("detail", body_text))
                except Exception:
                    pass
                raise InsufficientCreditsError(detail) from exc
            # Auth-class failure: surface as NotAuthenticatedError so the
            # app_factory error handler unwraps it back to a clean 401 +
            # "需要登录" and the frontend's backendFetch silent-refresh
            # fires. Cover two channels because in the wild we've seen both:
            #  • exc.code == 401 — admin-panel speaks FastAPI auth dep
            #  • body contains "Invalid token" / "Invalid admin token" — a
            #    reverse proxy / Cloudflare layer occasionally rewrites the
            #    status to 4xx-other while preserving the JSON detail.
            if exc.code == 401 or "Invalid token" in body_text or "Invalid admin token" in body_text or "Invalid user token" in body_text:
                raise user_token.NotAuthenticatedError(
                    "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。"
                ) from exc
            raise BillingError(
                f"admin-panel {path} → {exc.code}: {body_text[:200]}"
            ) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            # 连接/SSL 握手失败 = 请求没发到服务端 → **重试安全**(不会重复 hold/扣费)。
            last_conn_exc = exc
            if _attempt < _MAX_CONN_RETRIES:
                _logger.info(
                    "[billing] %s 连接失败(第 %d/%d 次,%.1fs 后重试): %s",
                    path, _attempt, _MAX_CONN_RETRIES, _RETRY_BACKOFF_SEC * _attempt, exc,
                )
                time.sleep(_RETRY_BACKOFF_SEC * _attempt)
                continue
            reason = getattr(exc, "reason", exc)
            raise BillingError(
                f"admin-panel {path} unreachable: {reason}"
            ) from exc
    # 理论不可达(循环要么 return、要么 raise);兜底防御满足类型检查。
    raise BillingError(f"admin-panel {path} unreachable: {last_conn_exc}")


class BillingClient:
    """Singleton-style client. Construct once at app init, share across
    all paid services. Auth is per-call via the current user_token, so
    one instance serves every logged-in user without state."""

    def _post(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        return _post_json(path, body)

    def _telemetry_enabled(self) -> bool:
        return True

    def for_current_account(self) -> BillingClient:
        """Bind one accepted job's ledger to its initiating account in memory.

        Login changes must not settle/release an old hold with a new user's
        token. This client is never serialized into project state or logs.
        """
        return _AccountBillingClient(user_token.require())

    def hold(
        self,
        *,
        ref_id: str,
        estimated_credits: int,
        meta: dict[str, Any] | None = None,
        reason: str = "",
    ) -> HoldHandle:
        """Reserve ``estimated_credits`` against the user's balance.

        Raises ``InsufficientCreditsError`` if the user can't afford it.
        Caller MUST eventually call either ``settle()`` (success) or
        ``release()`` (failure) with the returned handle, otherwise the
        credits stay frozen.

        Idempotency: the admin-panel rejects duplicate ``ref_id`` holds
        — use a sortable + unique value (epoch + shot_id is the
        recommended shape).
        """
        if estimated_credits < 0:
            raise BillingError(f"estimated_credits must be >= 0, got {estimated_credits}")
        stamp = charged_markup_percent()
        body = {
            "ref_id": ref_id,
            "estimated_credits": int(estimated_credits),
            # 总指挥 11-22: the markup this desktop charged with, for the admin's P&L (it no longer guesses it from the plan)
            "meta": {"charged_markup_percent": stamp, **(meta or {})},
            "reason": reason,
        }
        resp = self._post("/credits/hold", body)
        # 运营遥测:每笔付费操作 = 一个 GenerationJob(running)。best-effort,
        # 非阻塞(只入队)。billing 是唯一 brackets 全部付费操作的 chokepoint,
        # 在这里上报作业生命周期,作业中心即对所有付费功能可见,零散点改动。
        if self._telemetry_enabled():
            _report_job_telemetry(ref_id, meta or {}, status="running")
        try:
            return HoldHandle(
                ref_id=ref_id,
                ledger_id=int(resp["ledger_id"]),
                held_credits=int(resp["held_credits"]),
                spendable_after=int(resp["spendable_credits"]),
                charged_markup_percent=stamp,
            )
        except (KeyError, ValueError, TypeError) as exc:
            raise BillingError(f"malformed hold response: {resp}") from exc

    def settle(
        self,
        handle: HoldHandle,
        *,
        actual_credits: int,
        meta: dict[str, Any] | None = None,
        reason: str = "",
    ) -> int:
        """Finalize the hold. Returns the user's spendable credits after
        settlement. Server adjusts the difference between
        ``estimated_credits`` (the hold) and ``actual_credits``
        (this call) atomically — no double-charging, no leftover
        held bucket.

        ``actual_credits`` >= 0; 0 is valid (e.g. vendor returned cached
        result, no real usage)."""
        if actual_credits < 0:
            raise BillingError(f"actual_credits must be >= 0, got {actual_credits}")
        body = {
            "ref_id": handle.ref_id,
            "actual_credits": int(actual_credits),
            # 总指挥 11-22: the markup the HOLD was worked out with (the settle repeats or caps its credits)
            "meta": {"charged_markup_percent": handle.charged_markup_percent if handle.charged_markup_percent is not None
                     else charged_markup_percent(), **(meta or {})},
            "reason": reason,
        }
        resp = self._post("/credits/settle", body)
        # 遥测:作业完成 + 一条特性消费记录(cost = actual_credits/10 元)。
        if self._telemetry_enabled():
            _report_job_telemetry(handle.ref_id, meta or {}, status="done")
            _report_usage_telemetry(meta or {}, actual_credits=actual_credits, success=True)
        try:
            return int(resp["spendable_credits"])
        except (KeyError, ValueError, TypeError) as exc:
            raise BillingError(f"malformed settle response: {resp}") from exc

    def release(
        self,
        handle: HoldHandle,
        *,
        reason: str = "",
    ) -> int:
        """Cancel the hold — refund the full reservation. Use when the
        vendor call fails before producing usable output. Returns the
        user's spendable credits after release."""
        body = {"ref_id": handle.ref_id, "reason": reason}
        resp = self._post("/credits/release", body)
        # 遥测:作业失败/取消 → job=error + 一条 error_event。release 没有 meta,
        # 用 ref_id 前缀(如 "video_gen:...")推断 feature。
        _feature = handle.ref_id.split(":", 1)[0] if ":" in handle.ref_id else "unknown"
        if self._telemetry_enabled():
            _report_job_telemetry(handle.ref_id, {"service_kind": _feature}, status="error", error_message=reason)
        _t = _get_telemetry() if self._telemetry_enabled() else None
        if _t is not None:
            _t.error_event(feature_name=_feature, message=reason or "released", severity="warning")
        try:
            return int(resp["spendable_credits"])
        except (KeyError, ValueError, TypeError) as exc:
            raise BillingError(f"malformed release response: {resp}") from exc

    def record_vendor_usage(
        self,
        *,
        service_kind: str,
        provider: str,
        model: str,
        vendor_response: dict[str, Any] | None,
        outcome: str,
        estimated_credits: int,
        settled_credits: int,
        vendor_extracted_rmb: float | None = None,
        vendor_task_id: str | None = None,
        ref_id: str | None = None,
        credit_ledger_id: int | None = None,
        extractor_version: int = 1,
    ) -> int | None:
        """Record one vendor call to admin's ``vendor_usage_events`` for
        finance reconciliation. Returns the new row id, or None on
        failure (best-effort — never raises so it can't break the
        billing flow that's already settled).

        Always called AFTER ``settle()`` / ``release()`` so the row's
        ``credit_ledger_id`` can reference the actual ledger entry. The
        raw ``vendor_response`` JSON is preserved forever; admin
        reconciliation tools extract per-vendor cost fields out of it
        and compare to ``vendor_extracted_rmb`` (which the caller
        precomputed via the per-vendor extractors module).

        ``outcome``:
          • ``"done"``     — vendor succeeded, ``settle`` ran
          • ``"error"``    — vendor failed, ``release`` ran (settled_credits=0)
          • ``"released"`` — same as error semantically; reserved for cases
                             where the user explicitly cancelled
        """
        try:
            body = {
                "service_kind": service_kind,
                "provider": provider,
                "model": model or "",
                "vendor_task_id": vendor_task_id,
                "ref_id": ref_id,
                "vendor_response_json": json.dumps(
                    vendor_response or {}, ensure_ascii=False, default=str,
                ),
                "vendor_extracted_rmb": vendor_extracted_rmb,
                "estimated_credits": int(estimated_credits),
                "settled_credits": int(settled_credits),
                "credit_ledger_id": credit_ledger_id,
                "outcome": outcome,
                "extractor_version": int(extractor_version),
            }
            resp = self._post("/billing/vendor-usage", body)
            row_id = resp.get("id") if resp else None
            return int(row_id) if isinstance(row_id, (int, float, str)) and str(row_id).strip() else None
        except Exception as exc:  # noqa: BLE001 — never break billing on logging
            _logger.warning(
                "[billing] record_vendor_usage failed (provider=%s model=%s): %s",
                provider, model, exc,
            )
            return None

    @contextmanager
    def billed(
        self,
        *,
        ref_id: str,
        estimated_credits: int,
        meta: dict[str, Any] | None = None,
        reason: str = "",
    ) -> "Iterator[BillingContext]":
        """Context manager that wraps the hold→work→settle/release dance.

        Usage:
            with billing.billed(
                ref_id=f"tts:{shot_id}:{int(time.time())}",
                estimated_credits=12,
                meta={"service_kind": "tts", ...},
                reason="...",
            ) as bill:
                result = vendor_call()
                # Optional: override actual cost from the response.
                bill.actual_credits = compute_from(result)
                bill.meta_settle = {"output_path": result.path, ...}
            # ── On block exit:
            #     • normal exit → settle with bill.actual_credits
            #       (defaults to estimated_credits)
            #     • exception → release the hold AND re-raise

        Translates ``InsufficientCreditsError`` from hold() to
        ``ValueError`` so the route boundary can return a clean Chinese
        error to the user. Other errors propagate raw.

        免费模式(``ADUDIR_FREE_MODE=1``):本地无登录态/无积分的开发与离线渲染场景,
        跳过 hold/settle(不连 admin 面板),yield 一个 dummy BillingContext 让上层
        ``bill.actual_credits``/``meta_settle`` 仍可无害赋值。仅用于本机出片,不上生产。
        """
        if os.environ.get("ADUDIR_FREE_MODE") in ("1", "true", "True"):
            yield BillingContext(
                handle=HoldHandle(ref_id=ref_id, ledger_id=0, held_credits=0, spendable_after=0),
                actual_credits=estimated_credits, meta_settle={})
            return
        try:
            handle = self.hold(
                ref_id=ref_id,
                estimated_credits=estimated_credits,
                meta=meta,
                reason=reason,
            )
        except InsufficientCreditsError as exc:
            raise ValueError(str(exc)) from exc

        ctx = BillingContext(
            handle=handle,
            actual_credits=estimated_credits,  # default; caller can override
            meta_settle={},
        )
        try:
            yield ctx
        except Exception as exc:
            # Vendor call failed — refund the hold so user pays nothing.
            try:
                self.release(handle, reason=f"failed: {exc}"[:200])
            except Exception as rel_exc:
                _logger.warning(
                    "[billing] release failed for %s: %s",
                    handle.ref_id, rel_exc,
                )
            raise

        # Vendor call succeeded — settle with whatever actual_credits the
        # caller landed on. Settle errors are non-fatal — the user already
        # got the value; admin reconciles the held bucket later.
        try:
            self.settle(
                handle,
                actual_credits=ctx.actual_credits,
                # 总指挥 11-22（billing-lifecycle-auditor）: the settle row is the one Finance reads — it carries what the hold
                # said (service, model, project) with what the caller adds
                meta={**(meta or {}), **ctx.meta_settle} or None,
                reason=reason,
            )
        except Exception as exc:
            _logger.error(
                "[billing] settle failed for %s — credits stay HELD until "
                "manually released. err=%s",
                handle.ref_id, exc,
            )


class _AccountBillingClient(BillingClient):
    def __init__(self, account_token: str) -> None:
        self.__account_token = account_token

    def _post(self, path: str, body: dict[str, Any]) -> dict[str, Any]:
        return _post_json(path, body, account_token=self.__account_token)

    def _telemetry_enabled(self) -> bool:
        return user_token.get() == self.__account_token


@dataclass
class BillingContext:
    """Yielded by ``BillingClient.billed()``. Caller mutates these
    fields inside the with-block to override defaults at settle time."""
    handle: HoldHandle
    actual_credits: int
    meta_settle: dict[str, Any] = field(default_factory=lambda: {})


# ── Telemetry bridge ─────────────────────────────────────────────────────
# billing 是唯一 brackets 全部付费操作的位置,顺手把作业/消费/错误上报给
# admin(运营观测)。全部 best-effort + 非阻塞:telemetry client 内部只入队,
# 拿不到 client(测试/未初始化)就静默跳过。绝不能影响 billing 主流程。


def _get_telemetry() -> Any:
    try:
        from services.telemetry_client.telemetry_client import get_telemetry
        return get_telemetry()
    except Exception:  # noqa: BLE001
        return None


def _report_job_telemetry(
    ref_id: str, meta: dict[str, Any], *, status: str, error_message: str = "",
) -> None:
    t = _get_telemetry()
    if t is None:
        return
    try:
        if status == "running":
            t.job_created(
                external_job_id=ref_id,
                feature_name=str(meta.get("service_kind") or "unknown"),
                provider_name=str(meta.get("provider") or ""),
                model_name=str(meta.get("model") or ""),
                project_external_id=str(meta.get("project_id") or ""),
                status="running",
            )
        else:
            t.job_update(external_job_id=ref_id, status=status, error_message=error_message)
    except Exception:  # noqa: BLE001
        pass


def _report_usage_telemetry(
    meta: dict[str, Any], *, actual_credits: int, success: bool,
) -> None:
    t = _get_telemetry()
    if t is None:
        return
    try:
        t.usage_event(
            feature_name=str(meta.get("service_kind") or "unknown"),
            provider_name=str(meta.get("provider") or ""),
            model_name=str(meta.get("model") or ""),
            success=success,
            project_type=str(meta.get("module") or ""),
            project_id=str(meta.get("project_id") or ""),
            estimated_cost=round(actual_credits / float(CREDITS_PER_RMB), 4),
        )
    except Exception:  # noqa: BLE001
        pass


# Convenience helpers — quick credit math the call sites need before
# they know how to talk to BillingClient.

# 1元 = 10 积分. Mirrored on admin (pricing.py) and FE (price-cache.ts).
CREDITS_PER_RMB = 10


# 用户 11-22（总指挥转：降 10%，用户更正自 30%）: the free tier's markup when the user's own plan is not known here — 1.20 × 0.9.
# The credits a job takes are worked out HERE, on the desktop (the admin's hold / settle take the numbers they are given and
# never recompute them): a price changes for the people only with a desktop that carries it.
DEFAULT_MARKUP_MULTIPLIER = 1.08
# what every desktop before this one charged, whatever the plan (1.20 written in): the admin reads a ledger row without
# `charged_markup_percent` as charged at this
LEGACY_MARKUP_MULTIPLIER = 1.20
_MARKUP_RANGE = (0.5, 3.0)
_plan_markup: float | None = None
_plan_markup_for: str | None = None   # the user it was noted for: another signed in, it is not theirs


def note_plan_markup(markup_percent: Any, token: str | None = None) -> None:
    """The signed-in user's plan markup as ``GET /pricing/table`` gave it (pricing_client, an authenticated fetch): the
    same number the app's 「约 N 积分」 is worked out with, so what is shown is what is taken (总指挥 11-22: a Pro user was
    shown the Pro markup and charged the free one, ~9% more). Out of range or not a number: not taken."""
    global _plan_markup, _plan_markup_for
    try:
        value = 1.0 + float(markup_percent) / 100.0
    except (TypeError, ValueError):
        return
    if _MARKUP_RANGE[0] <= value <= _MARKUP_RANGE[1]:
        _plan_markup, _plan_markup_for = value, token


def current_markup_multiplier() -> float:
    """The markup credits are worked out with now: the signed-in user's plan's, else the free tier's default (总指挥 11-22:
    after a switch of account, not the one before's)."""
    if _plan_markup is None:
        return DEFAULT_MARKUP_MULTIPLIER
    try:
        now = user_token.get()
    except Exception:  # noqa: BLE001
        now = None
    return _plan_markup if _plan_markup_for is None or now == _plan_markup_for else DEFAULT_MARKUP_MULTIPLIER


def charged_markup_percent(markup_multiplier: float | None = None) -> float:
    """The markup as a percent, for the ledger row (the admin's P&L takes the vendor cost from it)."""
    return round(((markup_multiplier if markup_multiplier is not None else current_markup_multiplier()) - 1.0) * 100.0, 4)


def rmb_to_credits(rmb: float, *, markup_multiplier: float | None = None, ceil: bool = True) -> int:
    """Convert vendor RMB cost → user-facing credits, with markup.

    The markup is the user's plan's as the price table gave it (note_plan_markup), else DEFAULT_MARKUP_MULTIPLIER; a
    caller may pass its own. The admin does NOT re-apply a markup at settle: the number worked out here is the one taken.
    One whole job is rounded up once (C: 整笔算总额后取整); callers keep their own ``max(1, …)`` minimum.
    """
    if markup_multiplier is None:
        markup_multiplier = current_markup_multiplier()
    raw = rmb * markup_multiplier * CREDITS_PER_RMB
    if ceil:
        return max(0, int(raw + 0.999))
    return max(0, int(raw))
