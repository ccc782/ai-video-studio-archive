"""Routes for /api/project-bridge —— 阿杜导演 live bridge(agent ⇄ app 打磨信箱)。

agent 侧:POST ops 投递(dump/plan)→ GET ops/{id} 轮询结果。
renderer 侧:GET ops/pending 轮询取活 → 本地执行 → POST ops/{id}/result 回填;
apply/lint 是无状态计算(popcut 由 renderer 自带,与文件路径共用 polish_plan 引擎)。
"""

from __future__ import annotations

from typing import Any, cast

from api_types import (
    BridgeApplyRequest,
    BridgeApplyResponse,
    BridgeLintRequest,
    BridgeLintResponse,
    BridgeOpStatusResponse,
    BridgeOpSubmitRequest,
    BridgeOpSubmitResponse,
    BridgePendingResponse,
    BridgeResultRequest,
)
from app_handler import AppHandler
from fastapi import APIRouter, Depends, Query
from state import get_state_service

router = APIRouter(prefix="/api/project-bridge", tags=["project-bridge"])


@router.post("/ops", response_model=BridgeOpSubmitResponse)
def route_bridge_submit(
    req: BridgeOpSubmitRequest,
    handler: AppHandler = Depends(get_state_service),
) -> BridgeOpSubmitResponse:
    return handler.project_bridge.submit(
        kind=req.kind, project=req.project,
        plan=cast("dict[str, Any] | None", req.plan), note=req.note,
        target_desktop_instance_id=req.target_desktop_instance_id,
        target_renderer_instance_id=req.target_renderer_instance_id,
    )


@router.get("/ops/pending", response_model=BridgePendingResponse)
def route_bridge_pending(
    desktop_instance_id: str = Query(default=""),
    renderer_instance_id: str = Query(default=""),
    handler: AppHandler = Depends(get_state_service),
) -> BridgePendingResponse:
    return handler.project_bridge.pending(
        desktop_instance_id=desktop_instance_id,
        renderer_instance_id=renderer_instance_id,
    )


@router.get("/ops/{op_id}", response_model=BridgeOpStatusResponse)
def route_bridge_status(
    op_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> BridgeOpStatusResponse:
    return handler.project_bridge.get_status(op_id)


@router.get("/ops/{op_id}/media-import-source")
def route_bridge_media_import_source(
    op_id: str,
    desktop_instance_id: str = Query(),
    renderer_instance_id: str = Query(),
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, Any]:
    return handler.project_bridge.media_import_source(
        op_id, desktop_instance_id, renderer_instance_id)


@router.post("/ops/{op_id}/result")
def route_bridge_result(
    op_id: str,
    req: BridgeResultRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    handler.project_bridge.post_result(
        op_id, status=req.status,
        data=cast("dict[str, Any] | None", req.data), error=req.error,
        desktop_instance_id=req.desktop_instance_id,
        renderer_instance_id=req.renderer_instance_id,
    )
    return {"ok": True}


@router.post("/apply", response_model=BridgeApplyResponse)
def route_bridge_apply(
    req: BridgeApplyRequest,
    handler: AppHandler = Depends(get_state_service),
) -> BridgeApplyResponse:
    return handler.project_bridge.apply(
        cast("dict[str, Any]", req.popcut), cast("dict[str, Any]", req.plan))


@router.post("/lint", response_model=BridgeLintResponse)
def route_bridge_lint(
    req: BridgeLintRequest,
    handler: AppHandler = Depends(get_state_service),
) -> BridgeLintResponse:
    return BridgeLintResponse(
        lint=cast("dict[str, object]",
                  handler.project_bridge.lint(cast("dict[str, Any]", req.popcut))))
