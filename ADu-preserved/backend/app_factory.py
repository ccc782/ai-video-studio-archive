"""FastAPI app factory decoupled from runtime bootstrap side effects."""

from __future__ import annotations

import asyncio
import base64
import hmac
from contextlib import asynccontextmanager
import logging
import os
import time
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING

from fastapi import FastAPI, Request, WebSocket
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.responses import Response as StarletteResponse

import user_token
from vendor_wording import plain_vendor_text
from services.event_hub import hub as event_hub
from _routes._errors import HTTPError
from _routes.popcut import router as popcut_router
from _routes.popcut import timeline_router as timeline_copilot_router
from _routes.auth import router as auth_router
from _routes.health import router as health_router
from _routes.agent_session import router as agent_session_router
from _routes.assistant_gateway import router as assistant_gateway_router
from _routes.creation_sessions import router as creation_sessions_router
from _routes.project_bridge import router as project_bridge_router
from _routes.prompt_optimize import router as prompt_optimize_router
from _routes.settings import router as settings_router
from _routes.subtitle import router as subtitle_router
from _routes.vlog import router as vlog_router
from _routes.timeline_ai import router as timeline_ai_router
from _routes.production_runs import router as production_runs_router
from _routes.motion_director_runs import router as motion_director_runs_router
from _routes.tasks import router as tasks_router
from _routes.humanize import router as humanize_router
from _routes.bgm_library import router as bgm_library_router
from _routes.sfx_library import router as sfx_library_router
from _routes.tts_preview import router as tts_preview_router
from _routes.motion import router as motion_router
from _routes.llm import router as llm_router
from _routes.covers import router as covers_router
from _routes.project_status import router as project_status_router
from _routes.beauty import router as beauty_router
from _routes.reference_video import router as reference_video_router
from logging_policy import log_http_error, log_unhandled_exception
from state import init_state_service

if TYPE_CHECKING:
    from app_handler import AppHandler

DEFAULT_ALLOWED_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def create_app(
    *,
    handler: "AppHandler",
    allowed_origins: list[str] | None = None,
    title: str = "ADu Director Backend",
    auth_token: str = "",
    admin_token: str = "",
    template_sync_enabled: bool = False,
    assistant_token: str = "",
) -> FastAPI:
    """Create a configured FastAPI app bound to the provided handler."""
    init_state_service(handler)

    # docs/redoc/openapi 全关:防止 ``curl /openapi.json`` 一键 dump 全部 API
    # 表面(纵深防御,不依赖 auth token 是否配置正确)。CLI 的 ``adudir endpoints``
    # 改读进程内 app.routes,不再依赖这个 HTTP 端点,所以无功能损失。
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        sync = None
        # template statistics count from their official launch on (template_library/launch.py; the person, 11-09):
        # before it no ledger is opened, no project bound, nothing asked of the platform
        from services.template_library.launch import launched as template_stats_launched
        if template_sync_enabled and template_stats_launched():
            from services.app_paths import app_data_root, is_test_profile, projects_root
            from services.director_production.workspace import DirectorWorkspace
            from services.template_library.outbox import MetadataOutbox
            from services.template_library.sync import TemplateSync
            from services.template_library.transport import DesktopTransport
            import sqlite3
            try:
                ledger = await asyncio.to_thread(MetadataOutbox, app_data_root() / 'template-exchange' / 'outbox.sqlite3')
                # a test profile keeps its ledger but never goes to the network (11-09: none may send for the person)
                sync = TemplateSync(ledger, DesktopTransport(os.environ.get('ADUDIR_ADMIN_BASE', 'https://adudir.com/api')),
                                    user_token.get, offline=is_test_profile())
                app.state.template_sync = sync
                sync.start(DirectorWorkspace(projects_root(), template_sync=sync))
            except (OSError, ValueError, sqlite3.Error):
                # Local creation remains usable; staged observations remain in
                # projects for a later healthy startup. Never log a credential.
                logging.getLogger(__name__).warning('template_sync_initialization_unconfirmed')
        try:
            yield
        finally:
            if sync is not None:
                await asyncio.to_thread(sync.close)

    app = FastAPI(title=title, docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.template_sync = None
    app.state.admin_token = admin_token  # type: ignore[attr-defined]
    cors_origins = list(allowed_origins or DEFAULT_ALLOWED_ORIGINS)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def _auth_middleware(  # pyright: ignore[reportUnusedFunction]
        request: Request,
        call_next: Callable[[Request], Awaitable[StarletteResponse]],
    ) -> StarletteResponse:
        if not auth_token:
            return await call_next(request)
        if request.method == "OPTIONS":
            return await call_next(request)
        def _token_matches(candidate: str) -> bool:
            return hmac.compare_digest(candidate, auth_token)

        # NB: WebSocket 鉴权**不在这里**。此中间件是 ``@app.middleware("http")``,而 Starlette 的
        # BaseHTTPMiddleware 只处理 http scope —— websocket 握手是独立的 websocket scope,根本不过
        # 本中间件。历史上这里曾有一段 ``upgrade == "websocket"`` 分支,对真正的 WS 连接是**死代码**
        # (且是安全误导:让人以为 WS 被它保护)。已删除。WS 鉴权下沉到各 websocket handler 内
        # 自校验 ``?token=``(见 ``@app.websocket("/ws/events")``,同一 ADUDIR_AUTH_TOKEN + hmac)。
        # HTTP: Bearer / Basic header, or ``?token=<x>`` query param for
        # contexts where adding headers isn't possible (e.g. an HTML5
        # ``<video>`` / ``<audio>`` source URL fetched directly by the
        # browser without going through our backendFetch wrapper).
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer ") and _token_matches(auth_header[7:]):
            return await call_next(request)
        if auth_header.startswith("Basic "):
            try:
                decoded = base64.b64decode(auth_header[6:]).decode()
                _, _, password = decoded.partition(":")
                if _token_matches(password):
                    return await call_next(request)
            except Exception:
                pass
        if _token_matches(request.query_params.get("token", "")):
            return await call_next(request)
        # 阿杜接活：外部助手的接活令牌只开 /api/assistant-gateway/agent/ 这一扇门，
        # 不能访问通用后端、计费、文件或 App 管理接口；只认 Bearer 头，不认 query。
        assistant_prefix = "/api/assistant-gateway/agent/"
        if (assistant_token and auth_header.startswith("Bearer ")
                and hmac.compare_digest(auth_header[7:], assistant_token)):
            if request.url.path.startswith(assistant_prefix) and ".." not in request.url.path:
                return await call_next(request)
            return JSONResponse(status_code=403, content={"error": "接活令牌只能访问阿杜接活接口"})
        # A sandboxed composition uses relative image/script URLs. A short-lived
        # capability exposes only its sealed current build; never pass the App
        # bearer token into executable iframe content or authorize other APIs.
        preview_prefix = "/api/motion/preview/"
        if request.method == "GET" and request.url.path.startswith(preview_prefix):
            ticket, separator, _ = request.url.path[len(preview_prefix):].partition("/")
            domain = getattr(handler, "motion", None)
            if separator and domain is not None and domain.preview_authorized(ticket):
                return await call_next(request)
        return JSONResponse(status_code=401, content={"error": "Unauthorized"})

    _FALLBACK = "An unexpected error occurred"

    def _auth_error_in_chain(exc: BaseException) -> user_token.NotAuthenticatedError | None:
        """Walk the exception chain looking for a NotAuthenticatedError.

        Routes commonly catch exceptions and re-raise as ``HTTPError(500,
        msg) from exc``, which buries auth-class errors in ``__cause__``.
        We detect them up to 5 levels deep so the response can become
        401 with a "需要登录" detail — the frontend's backendFetch
        interceptor matches that exact prefix to trigger silent token
        refresh + automatic retry.
        """
        cur: BaseException | None = exc
        for _ in range(5):
            if cur is None:
                return None
            if isinstance(cur, user_token.NotAuthenticatedError):
                return cur
            cur = cur.__cause__
        return None

    def _auth_error_response(auth_exc: user_token.NotAuthenticatedError) -> JSONResponse:
        detail = str(auth_exc) or "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。"
        if not detail.startswith("需要登录"):
            detail = f"需要登录 — {detail}"
        return JSONResponse(status_code=401, content={"error": plain_vendor_text(detail)})

    async def _route_http_error_handler(request: Request, exc: Exception) -> JSONResponse:
        if isinstance(exc, HTTPError):
            # If the route wrapped a NotAuthenticatedError as 500, unwrap it
            # back to 401 so silent refresh fires. The route's own message
            # is preserved if the caller raised 401 directly.
            if exc.status_code != 401:
                auth_exc = _auth_error_in_chain(exc)
                if auth_exc is not None:
                    return _auth_error_response(auth_exc)
            log_http_error(request, exc)
            # D1 (02 11-12): the log above keeps the provider's words; the person reads what the service does
            body: dict[str, object] = {"error": plain_vendor_text(exc.detail) if exc.detail else _FALLBACK}
            # Merge structured context (e.g. remote_url for download failures)
            # so the frontend can offer targeted retry actions.
            for k, v in exc.extra.items():
                if k not in body:
                    body[k] = v
            return JSONResponse(status_code=exc.status_code, content=body)
        return JSONResponse(status_code=500, content={"error": plain_vendor_text(str(exc)) or _FALLBACK})

    async def _validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
        if isinstance(exc, RequestValidationError):
            return JSONResponse(status_code=422, content={"error": plain_vendor_text(str(exc)) or _FALLBACK})
        return JSONResponse(status_code=422, content={"error": plain_vendor_text(str(exc)) or _FALLBACK})

    async def _route_generic_error_handler(request: Request, exc: Exception) -> JSONResponse:
        # Routes that don't wrap exceptions land here. Any auth-class
        # error (BillingClient → admin-panel 401, GeminiLLM token
        # missing, etc.) must come back as 401 with "需要登录" so the
        # frontend silent-refreshes the JWT instead of dead-ending on a
        # generic 500.
        auth_exc = _auth_error_in_chain(exc)
        if auth_exc is not None:
            return _auth_error_response(auth_exc)
        log_unhandled_exception(request, exc)
        # 总指挥 11-16 (统一响度 500): an unhandled error is answered outside CORSMiddleware (Starlette's
        # ServerErrorMiddleware); without these headers the page's fetch fails outright and says 「无法连接后端服务」
        origin = request.headers.get("origin")
        headers = {"Access-Control-Allow-Origin": origin, "Vary": "Origin"} if origin and (origin in cors_origins or "*" in cors_origins) else None
        return JSONResponse(status_code=500, content={"error": plain_vendor_text(str(exc)) or _FALLBACK}, headers=headers)

    app.add_exception_handler(RequestValidationError, _validation_error_handler)
    app.add_exception_handler(HTTPError, _route_http_error_handler)
    app.add_exception_handler(Exception, _route_generic_error_handler)

    app.include_router(auth_router)
    app.include_router(health_router)
    app.include_router(popcut_router)
    app.include_router(timeline_copilot_router)
    app.include_router(settings_router)
    app.include_router(project_bridge_router)
    app.include_router(agent_session_router)
    app.include_router(assistant_gateway_router)
    app.include_router(creation_sessions_router)
    app.include_router(prompt_optimize_router)
    app.include_router(tts_preview_router)
    app.include_router(motion_router)
    app.include_router(subtitle_router)
    app.include_router(vlog_router)
    app.include_router(timeline_ai_router)
    app.include_router(production_runs_router)
    app.include_router(motion_director_runs_router)
    app.include_router(tasks_router)
    app.include_router(humanize_router)
    app.include_router(bgm_library_router)
    app.include_router(sfx_library_router)
    app.include_router(llm_router)
    app.include_router(covers_router)
    app.include_router(project_status_router)
    app.include_router(beauty_router)
    app.include_router(reference_video_router)

    # PERF-1 P0 — 多路复用事件流。前端单一订阅替代 40+ 处 setInterval 轮询(见
    # docs/PERF1_EVENT_STREAM_PLAN.md)。P0 只推 voiceover-status,前端旁路验证。
    # 鉴权在 handler 内做:``@app.middleware("http")`` 对 websocket scope **不生效**
    # (Starlette 的 BaseHTTPMiddleware 只处理 http scope),故那条 upgrade 分支对真正的
    # WS 连接是死的 —— 这里读 ``?token=`` 自校验(与 HTTP 同一 ADUDIR_AUTH_TOKEN)。
    @app.websocket("/ws/events")
    async def _ws_events(websocket: WebSocket) -> None:  # pyright: ignore[reportUnusedFunction]
        if auth_token and not hmac.compare_digest(
            websocket.query_params.get("token", ""), auth_token
        ):
            await websocket.close(code=1008)  # policy violation
            return
        await websocket.accept()
        # WS 协程本就跑在事件循环上 —— 就地绑定,免一个独立 startup 钩子。幂等。
        event_hub.bind_loop(asyncio.get_running_loop())
        queue = event_hub.register()

        async def _pump() -> None:
            await websocket.send_json({"type": "hello", "ts": time.time()})
            while True:
                await websocket.send_json(await queue.get())

        async def _drain() -> None:
            # 只为**及时探测断连**:客户端关闭时 receive() 抛,promptly 结束本连接。
            while True:
                await websocket.receive()

        pump = asyncio.create_task(_pump())
        drain = asyncio.create_task(_drain())
        try:
            done, _pending = await asyncio.wait({pump, drain}, return_when=asyncio.FIRST_COMPLETED)
            # R1-1:取回**已完成** task 的异常(客户端断连时 drain 的 receive() 抛)——否则 asyncio
            # 会连刷 "Task exception was never retrieved" 噪声。只读 .exception() 即算已取回;**不
            # await 被取消的 pending task**(在 TestClient/anyio 执行模型下 await 被取消任务会外抛
            # CancelledError,曾令 test_event_stream 变红)。被取消的 task 抛 CancelledError 不算
            # 未取回异常,不触发该警告,故 finally 里 cancel 后无需再收口。
            for t in done:
                if not t.cancelled():
                    t.exception()
        finally:
            pump.cancel()
            drain.cancel()
            event_hub.unregister(queue)

    return app
