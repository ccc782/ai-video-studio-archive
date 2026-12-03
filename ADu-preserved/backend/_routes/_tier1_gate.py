"""Shared dependency: gate tier-1 routes on background-init completion.

Tier-1 handlers (popcut / voiceover / subtitle / vlog / director) are
constructed by a daemon thread spawned at AppHandler boot — Electron sees
"Server running on..." as soon as uvicorn binds the socket (saves 5-10s
of "正在启动后端服务" banner). Tier-0 routes (/health, /api/llm/models,
/api/credit/*, BGM/SFX, cover endpoints) don't depend on tier-1 and
serve immediately.

When a tier-1 route fires DURING the 1-5s warmup window, it'd hit
``handler.popcut`` (None) and AttributeError → 500. Attach this gate via
``router = APIRouter(..., dependencies=[Depends(require_tier1_ready)])``
to block the route briefly until init completes. After warmup, this is a
~0 ms event check.

Timeout = 30s: if tier-1 init genuinely fails (network down, exception
in handler ctor), the gate returns 503 with a message instead of hanging
the request forever.
"""

from __future__ import annotations

from fastapi import Depends, HTTPException

from app_handler import AppHandler
from state import get_state_service


def require_tier1_ready(
    handler: AppHandler = Depends(get_state_service),
) -> AppHandler:
    ready = handler.wait_for_tier1_ready(timeout=30.0)
    if not ready:
        raise HTTPException(
            status_code=503,
            detail="后端服务初始化中(>30s),请稍候重试。",
        )
    tier1_init_error = handler._tier1_init_error  # noqa: SLF001  # pyright: ignore[reportPrivateUsage]
    if tier1_init_error is not None:
        raise HTTPException(
            status_code=503,
            detail=f"后端 tier-1 初始化失败: {tier1_init_error}",
        )
    return handler
