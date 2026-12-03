"""Routes for /api/assistant-gateway —— 阿杜接活入口。

agent/*  外部助手(持接活令牌；中间件只放行此前缀)：hello / ops / jobs。
manage/* App 自己(主令牌)：查看已连接助手、移除授权；manage/paste/* 粘贴派活(App 代聊天助手投递)。
业务实现见 handlers/assistant_gateway_handler.py。
"""

from __future__ import annotations

from typing import Any, cast

from app_handler import AppHandler
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from state import get_state_service

router = APIRouter(prefix="/api/assistant-gateway", tags=["assistant-gateway"])


class AssistantHelloRequest(BaseModel):
    connection_id: str = Field(max_length=120)
    client: str = Field(default="", max_length=200)
    version: str = Field(default="", max_length=120)


class AssistantOpRequest(BaseModel):
    connection_id: str = Field(max_length=120)
    kind: str = Field(max_length=80)
    plan: dict[str, object] | None = None
    note: str = Field(default="", max_length=2000)
    project: str = Field(default="", max_length=200)
    job_id: str = Field(default="", max_length=120)


class AssistantJobStartRequest(BaseModel):
    connection_id: str = Field(max_length=120)
    title: str = Field(max_length=2000)


class AssistantJobReportRequest(BaseModel):
    connection_id: str = Field(max_length=120)
    summary: str = Field(max_length=8000)
    needs: list[str] = Field(default_factory=list, max_length=8)


class AssistantForgetRequest(BaseModel):
    client: str = Field(max_length=200)


class AssistantDecideRequest(BaseModel):
    client: str = Field(max_length=200)
    approved: bool
    # 用户 11-11：允许时勾了「以后默认同意这个助手的操作」——它的大改动、替换成片不再逐项确认
    trusted: bool = False


class PasteJobStartRequest(BaseModel):
    assistant: str = Field(max_length=40)
    title: str = Field(max_length=2000)


class PasteOpRequest(BaseModel):
    connection_id: str = Field(max_length=120)
    job_id: str = Field(max_length=120)
    kind: str = Field(max_length=80)
    plan: dict[str, object] | None = None
    note: str = Field(default="", max_length=2000)
    project: str = Field(default="", max_length=200)
    action: str = Field(default="", max_length=200)


@router.post("/agent/hello")
def route_assistant_hello(req: AssistantHelloRequest,
                          handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.hello(connection_id=req.connection_id, client=req.client, version=req.version)


@router.post("/agent/ops")
def route_assistant_submit(req: AssistantOpRequest,
                           handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.submit(
        connection_id=req.connection_id, kind=req.kind,
        plan=cast("dict[str, Any] | None", req.plan), note=req.note,
        project=req.project, job_id=req.job_id)


@router.get("/agent/ops/{op_id}")
def route_assistant_status(op_id: str, connection_id: str,
                           handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.op_status(connection_id=connection_id, op_id=op_id)


@router.post("/agent/jobs")
def route_assistant_job_start(req: AssistantJobStartRequest,
                              handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.job_start(connection_id=req.connection_id, title=req.title)


@router.post("/agent/jobs/{job_id}/report")
def route_assistant_job_report(job_id: str, req: AssistantJobReportRequest,
                               handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.job_report(connection_id=req.connection_id, job_id=job_id,
                                                summary=req.summary, needs=req.needs)


@router.get("/manage/overview")
def route_assistant_overview(handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.overview()


@router.get("/manage/pending")
def route_assistant_pending(handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.pending_approvals()


@router.post("/manage/decide")
def route_assistant_decide(req: AssistantDecideRequest,
                           handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.decide(req.client, req.approved, trusted=req.trusted)


@router.post("/manage/jobs/{job_id}/close")
def route_assistant_close_job(job_id: str, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.close_job(job_id)


@router.post("/manage/forget")
def route_assistant_forget(req: AssistantForgetRequest,
                           handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.forget(req.client)


@router.post("/manage/paste/jobs")
def route_paste_job_start(req: PasteJobStartRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.paste_job_start(assistant=req.assistant, title=req.title)


@router.post("/manage/paste/ops")
def route_paste_submit(req: PasteOpRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.paste_submit(
        connection_id=req.connection_id, job_id=req.job_id, kind=req.kind,
        plan=cast("dict[str, Any] | None", req.plan), note=req.note, project=req.project, action=req.action)


@router.get("/manage/paste/ops/{op_id}")
def route_paste_status(op_id: str, connection_id: str,
                       handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.paste_status(connection_id=connection_id, op_id=op_id)


@router.post("/manage/paste/jobs/{job_id}/report")
def route_paste_report(job_id: str, req: AssistantJobReportRequest,
                       handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return handler.assistant_gateway.paste_report(connection_id=req.connection_id, job_id=job_id,
                                                  summary=req.summary, needs=req.needs)
