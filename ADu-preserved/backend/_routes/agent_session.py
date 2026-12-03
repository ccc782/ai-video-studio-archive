"""Routes for /api/agent-session —— Agent 驾驶模式(CLI 接管 + 界面实时可视化)。

agent 侧:POST begin(上锁)→ 逐步 POST progress(上报+心跳)→ POST end(交还)。
renderer 侧:GET current 轮询(接管遮罩的数据源);POST force-release 用户逃生舱。
状态机与安全闸(心跳超时自动解锁/单会话)见 handlers/agent_session_handler.py。
"""

from __future__ import annotations

from api_types import (
    AgentSessionBeginRequest,
    AgentSessionBeginResponse,
    AgentSessionCurrentResponse,
    AgentSessionEndRequest,
    AgentSessionProgressRequest,
)
from app_handler import AppHandler
from fastapi import APIRouter, Depends
from state import get_state_service

router = APIRouter(prefix="/api/agent-session", tags=["agent-session"])


@router.post("/begin", response_model=AgentSessionBeginResponse)
def route_session_begin(
    req: AgentSessionBeginRequest,
    handler: AppHandler = Depends(get_state_service),
) -> AgentSessionBeginResponse:
    return handler.agent_session.begin(note=req.note, project=req.project)


@router.post("/progress")
def route_session_progress(
    req: AgentSessionProgressRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    handler.agent_session.progress(
        session_id=req.session_id, message=req.message, level=req.level)
    return {"ok": True}


@router.post("/end")
def route_session_end(
    req: AgentSessionEndRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    handler.agent_session.end(session_id=req.session_id, summary=req.summary)
    return {"ok": True}


@router.get("/current", response_model=AgentSessionCurrentResponse)
def route_session_current(
    handler: AppHandler = Depends(get_state_service),
) -> AgentSessionCurrentResponse:
    return handler.agent_session.current()


@router.post("/force-release")
def route_session_force_release(
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    handler.agent_session.force_release()
    return {"ok": True}
