"""TelemetryClient — app → admin-panel 运营遥测上报(best-effort,绝不阻塞主流程)。

admin-panel 早已建好接收表 + /client/* 端点(installations / heartbeat /
health-snapshots / jobs / usage-events / error-events),但 app 从来没上报过,
所以后台「作业中心」「安装运维」是空的。本模块把它们打通。

设计原则(和 billing_client 区别开):
  • **永不阻塞、永不抛错**:所有上报走后台队列 + 守护线程,调用方只 enqueue
    (一个 queue.put,μs 级),网络延迟与失败完全与业务路径解耦。billing
    是钱、必须同步确认;telemetry 是观测、丢了无所谓。
  • **未登录就跳过**:鉴权复用 user_token(同 relay/billing)。没登录时
    user_token 为空 → 直接丢弃该条(后台没有 user 归属也没意义)。
  • **心跳独立线程**:每 60s 上报一次 installation 心跳;每 5min 附带一次
    backend 健康快照(GPU / 后端状态)。

队列满(默认 2000)时丢最旧的,保证不积压内存。所有 POST 12s 超时。
"""
from __future__ import annotations

import json
import logging
import os
import queue
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Callable

import user_token
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

_ADMIN_BASE = os.environ.get("ADUDIR_ADMIN_BASE", "https://adudir.com/api")
_TIMEOUT_SEC = 12.0
_QUEUE_MAX = 2000
_HEARTBEAT_INTERVAL_SEC = 60.0
_HEALTH_SNAPSHOT_EVERY_N_BEATS = 5  # 每 5 次心跳(≈5min)带一次健康快照


def _app_data_dir() -> Path:
    """Resolve app data root WITHOUT importing app_paths at module load (avoids
    circular imports during early init). Mirrors app_paths.app_data_root()
    fallback chain."""
    env = os.environ.get("ADUDIR_APP_DATA_DIR")
    if env:
        return Path(env)
    # macOS / Linux fallback — good enough for the install-key file.
    return Path.home() / "Library" / "Application Support" / "ADuDir"


_install_key_cache: str | None = None
_INSTALL_KEY_LOCK = threading.Lock()


def installation_key() -> str:
    """Stable per-install id, persisted under app data dir. Generated once.

    This is the device identity the admin Operations page groups by. NOT
    secret — it's a random uuid, fine to expose."""
    global _install_key_cache
    if _install_key_cache:
        return _install_key_cache
    with _INSTALL_KEY_LOCK:
        if _install_key_cache:
            return _install_key_cache
        path = _app_data_dir() / "installation_id.txt"
        try:
            if path.is_file():
                val = path.read_text(encoding="utf-8").strip()
                if val:
                    _install_key_cache = val
                    return val
            val = uuid.uuid4().hex
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(val, encoding="utf-8")
            _install_key_cache = val
            return val
        except OSError:
            # Disk unwritable — fall back to an ephemeral key (per-process).
            _install_key_cache = _install_key_cache or uuid.uuid4().hex
            return _install_key_cache


class TelemetryClient:
    """Singleton-ish; construct once in app init via ``get_telemetry()``.

    ``backend_status_fn`` is injected lazily so this
    module has no dependency on AppHandler internals."""

    def __init__(
        self,
        *,
        app_version: str = "",
        platform: str = "",
        backend_status_fn: Callable[[], str] | None = None,
    ) -> None:
        self._app_version = app_version
        self._platform = platform
        self._backend_status_fn = backend_status_fn
        self._q: "queue.Queue[tuple[str, dict[str, Any]]]" = queue.Queue(maxsize=_QUEUE_MAX)
        self._started = False
        self._lock = threading.Lock()
        self._session_key = uuid.uuid4().hex  # this backend run

    # ── lifecycle ────────────────────────────────────────────────────────
    def start(self) -> None:
        """Idempotently launch the event-drain worker + heartbeat threads."""
        with self._lock:
            if self._started:
                return
            self._started = True
        threading.Thread(target=self._drain_loop, name="telemetry-drain", daemon=True).start()
        threading.Thread(target=self._heartbeat_loop, name="telemetry-heartbeat", daemon=True).start()
        _logger.info("[telemetry] reporter started (install=%s)", installation_key()[:8])

    # ── public enqueue API (non-blocking) ─────────────────────────────────
    def _enqueue(self, path: str, body: dict[str, Any]) -> None:
        try:
            self._q.put_nowait((path, body))
        except queue.Full:
            # Drop oldest to bound memory — telemetry is lossy by design.
            try:
                self._q.get_nowait()
                self._q.put_nowait((path, body))
            except queue.Empty:
                pass

    def job_created(
        self, *, external_job_id: str, feature_name: str,
        provider_name: str = "", model_name: str = "", prompt_excerpt: str = "",
        project_external_id: str = "", status: str = "running",
    ) -> None:
        self._enqueue("/client/jobs", {
            "external_job_id": external_job_id, "feature_name": feature_name,
            "status": status, "provider_name": provider_name, "model_name": model_name,
            "prompt_excerpt": prompt_excerpt[:200], "project_external_id": project_external_id,
        })

    def job_update(
        self, *, external_job_id: str, status: str,
        error_message: str = "", result_path: str = "",
    ) -> None:
        body: dict[str, Any] = {"status": status}
        if error_message:
            body["error_message"] = error_message[:500]
        if result_path:
            body["result_path"] = result_path[:500]
        self._enqueue(f"/client/jobs/{external_job_id}", body)

    def error_event(
        self, *, feature_name: str, message: str, severity: str = "error",
        payload: dict[str, Any] | None = None,
    ) -> None:
        self._enqueue("/client/error-events", {
            "severity": severity, "feature_name": feature_name,
            "message": message[:1000], "payload": payload or {},
        })

    def usage_event(
        self, *, feature_name: str, provider_name: str = "", model_name: str = "",
        success: bool = True, project_type: str = "", project_id: str = "",
        estimated_cost: float | None = None, metadata: dict[str, Any] | None = None,
    ) -> None:
        body: dict[str, Any] = {
            "feature_name": feature_name, "provider_name": provider_name,
            "model_name": model_name, "success": success, "project_type": project_type,
            "project_id": project_id, "metadata": metadata or {},
        }
        if estimated_cost is not None:
            body["estimated_cost"] = estimated_cost
        # usage-events 端点带 installation_key 查询参数(可选)
        self._enqueue(f"/client/usage-events?installation_key={installation_key()}", body)

    # ── worker threads ─────────────────────────────────────────────────────
    def _drain_loop(self) -> None:
        while True:
            try:
                path, body = self._q.get()
            except Exception:  # noqa: BLE001
                time.sleep(1.0)
                continue
            # Drop when not logged in — no user to attribute it to.
            if not user_token.get():
                continue
            # /client/jobs PATCH uses PATCH; everything else POST.
            method = "PATCH" if (path.startswith("/client/jobs/") and "/events" not in path) else "POST"
            self._post(path, body, method=method)

    def _heartbeat_loop(self) -> None:
        # Register once (when first logged in), then beat forever.
        registered = False
        beat = 0
        while True:
            try:
                if user_token.get():
                    if not registered:
                        registered = self._register()
                    self._heartbeat()
                    if beat % _HEALTH_SNAPSHOT_EVERY_N_BEATS == 0:
                        self._health_snapshot()
                    beat += 1
            except Exception as exc:  # noqa: BLE001 — never let the loop die
                _logger.debug("[telemetry] heartbeat tick error: %s", exc)
            time.sleep(_HEARTBEAT_INTERVAL_SEC)

    def _register(self) -> bool:
        ok = self._post("/client/installations/register", {
            "installation_key": installation_key(),
            "app_version": self._app_version,
            "platform": self._platform,
            "device_name": os.environ.get("ADUDIR_DEVICE_NAME", ""),
        })
        return ok

    def _heartbeat(self) -> None:
        backend_status = self._safe_backend_status()
        self._post(f"/client/installations/{installation_key()}/heartbeat", {
            "session_key": self._session_key,
            "status": "ok",
            "backend_status": backend_status,
            "app_version": self._app_version,
            "payload": {},
        })

    def _health_snapshot(self) -> None:
        self._post(
            f"/client/health-snapshots?installation_key={installation_key()}",
            {
                "backend_status": self._safe_backend_status(),
                "payload": {"platform": self._platform, "app_version": self._app_version},
            },
        )

    def _safe_backend_status(self) -> str:
        if self._backend_status_fn is None:
            return "alive"
        try:
            return self._backend_status_fn() or "alive"
        except Exception:  # noqa: BLE001
            return "alive"

    # ── transport ──────────────────────────────────────────────────────────
    def _post(self, path: str, body: dict[str, Any], *, method: str = "POST") -> bool:
        """Best-effort request. Returns True on 2xx, False otherwise. Never raises."""
        token = user_token.get()
        if not token:
            return False
        url = f"{_ADMIN_BASE.rstrip('/')}{path}"
        try:
            payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
            req = urllib.request.Request(
                url, data=payload, method=method,
                headers={
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "Authorization": f"Bearer {token}",
                },
            )
            with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
                return 200 <= resp.status < 300
        except urllib.error.HTTPError as exc:
            # 404 on job PATCH = job-create hasn't landed yet (race) — fine to drop.
            _logger.debug("[telemetry] %s %s → HTTP %s", method, path, exc.code)
            return False
        except Exception as exc:  # noqa: BLE001
            _logger.debug("[telemetry] %s %s failed: %s", method, path, exc)
            return False


# ── module-level singleton ──────────────────────────────────────────────────
_instance: TelemetryClient | None = None
_instance_lock = threading.Lock()


def get_telemetry() -> TelemetryClient | None:
    """Return the process-wide telemetry client, or None if not initialised.

    Call sites use ``t = get_telemetry(); t and t.job_created(...)`` so a
    None (e.g. tests, or init disabled) is a silent no-op."""
    return _instance


def init_telemetry(
    *,
    app_version: str = "",
    platform: str = "",
    backend_status_fn: Callable[[], str] | None = None,
) -> TelemetryClient:
    """Construct + start the singleton. Idempotent — repeated calls return the
    same instance (first wins)."""
    global _instance
    with _instance_lock:
        if _instance is not None:
            return _instance
        inst = TelemetryClient(
            app_version=app_version, platform=platform,
            backend_status_fn=backend_status_fn,
        )
        inst.start()
        _instance = inst
        return inst
