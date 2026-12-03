"""v2.1 §8 — ProductionRun 读端路由（追踪 / 历史 / artifact 浏览）+ 短剧 / 时间线字幕任务账本。

读：前端 Artifact Center 抽屉 GET 这里拉数据，按 project_id 过滤本工程的 run + artifact。

注意：production_runs 持久化已接（state/production_run_state.py:persist_run）。
"""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from state import get_state_service

router = APIRouter(prefix="/api/production-runs", tags=["production-runs"])


class ProductionRunListResponse(BaseModel):
    runs: list[dict[str, object]]


@router.get("", response_model=ProductionRunListResponse)
def list_runs(
    project_id: str | None = Query(default=None),
    handler: AppHandler = Depends(get_state_service),
) -> ProductionRunListResponse:
    """List runs，可按 project_id 过滤；不给则返回所有（admin 用）。"""
    all_runs = list(handler.state.production_runs.values())
    if project_id:
        all_runs = [r for r in all_runs if r.project_id == project_id]
    # 按 updated_at 倒序（最新在前）
    all_runs.sort(key=lambda r: r.updated_at, reverse=True)
    return ProductionRunListResponse(runs=[asdict(r) for r in all_runs])


@router.get("/{run_id}")
def get_run(
    run_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """单个 run 的完整快照（含所有 step / artifact / amendment）。"""
    run = handler.state.production_runs.get(run_id)
    if run is None:
        return {"error": "run_not_found", "run_id": run_id}
    return asdict(run)


class StartScreenplayVideoRunRequest(BaseModel):
    project_id: str = Field(min_length=1)
    shot_ids: list[str] = Field(min_length=1)
    source_action_id: str = Field(min_length=1)
    model: str = ""
    resolution: str = "720p"
    estimated_credits: int | None = Field(default=None, ge=0)


class StartScreenplayVideoRunResponse(BaseModel):
    run_id: str


class ScreenplayAssetRunTarget(BaseModel):
    id: str = Field(min_length=1)
    name: str = ""
    category: str = ""


class StartScreenplayAssetRunRequest(BaseModel):
    project_id: str = Field(min_length=1)
    assets: list[ScreenplayAssetRunTarget] = Field(min_length=1)
    source_action_id: str = Field(min_length=1)
    model: str = ""
    estimated_credits: int | None = Field(default=None, ge=0)


class StartScreenplayAssetRunResponse(BaseModel):
    run_id: str


class CompleteTimelineSubtitleRunRequest(BaseModel):
    resulting_revision: str = Field(min_length=1)
    subtitle_count: int = Field(ge=0)
    track_count: int = Field(ge=0)
    replaced_track_count: int = Field(ge=0)


class FailTimelineSubtitleRunRequest(BaseModel):
    error: str = Field(min_length=1)


class TimelineSubtitleRunMutationResponse(BaseModel):
    run_id: str
    status: str
    revision: int


@router.post("/screenplay-video/start", response_model=StartScreenplayVideoRunResponse)
def start_screenplay_video_run(
    req: StartScreenplayVideoRunRequest,
    handler: AppHandler = Depends(get_state_service),
) -> StartScreenplayVideoRunResponse:
    """Create an idempotent task ledger before the page queues video jobs."""
    projector = getattr(handler, "screenplay_video_production_projector", None)
    if projector is None:
        raise HTTPError(503, "短剧视频任务追踪服务仍在启动")
    try:
        run_id = projector.start_batch(
            req.project_id,
            shot_ids=req.shot_ids,
            source_action_id=req.source_action_id,
            model=req.model,
            resolution=req.resolution,
            estimated_credits=req.estimated_credits,
        )
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return StartScreenplayVideoRunResponse(run_id=run_id)


@router.post("/screenplay-assets/start", response_model=StartScreenplayAssetRunResponse)
def start_screenplay_asset_run(
    req: StartScreenplayAssetRunRequest,
    handler: AppHandler = Depends(get_state_service),
) -> StartScreenplayAssetRunResponse:
    """Create an idempotent ledger before paid synchronous image requests."""
    projector = getattr(handler, "screenplay_asset_production_projector", None)
    if projector is None:
        raise HTTPError(503, "短剧资产任务追踪服务仍在启动")
    try:
        run_id = projector.start_batch(
            req.project_id,
            assets=[item.model_dump() for item in req.assets],
            source_action_id=req.source_action_id,
            model=req.model,
            estimated_credits=req.estimated_credits,
        )
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return StartScreenplayAssetRunResponse(run_id=run_id)


@router.post(
    "/timeline-subtitles/{run_id}/complete",
    response_model=TimelineSubtitleRunMutationResponse,
)
def complete_timeline_subtitle_run(
    run_id: str,
    req: CompleteTimelineSubtitleRunRequest,
    handler: AppHandler = Depends(get_state_service),
) -> TimelineSubtitleRunMutationResponse:
    """Confirm that a generated subtitle draft was atomically projected."""
    projector = getattr(handler, "timeline_subtitle_production_projector", None)
    if projector is None:
        raise HTTPError(503, "时间线字幕任务追踪服务仍在启动")
    try:
        run = projector.complete_projection(
            run_id,
            resulting_revision=req.resulting_revision,
            subtitle_count=req.subtitle_count,
            track_count=req.track_count,
            replaced_track_count=req.replaced_track_count,
        )
    except ValueError as exc:
        status_code = 409 if "not ready" in str(exc) else 400
        raise HTTPError(status_code, str(exc), quiet=True) from exc
    return TimelineSubtitleRunMutationResponse(
        run_id=run.id,
        status=run.status,
        revision=run.revision,
    )


@router.post(
    "/timeline-subtitles/{run_id}/fail",
    response_model=TimelineSubtitleRunMutationResponse,
)
def fail_timeline_subtitle_run(
    run_id: str,
    req: FailTimelineSubtitleRunRequest,
    handler: AppHandler = Depends(get_state_service),
) -> TimelineSubtitleRunMutationResponse:
    """Close a generated/run task when renderer projection cannot commit."""
    projector = getattr(handler, "timeline_subtitle_production_projector", None)
    if projector is None:
        raise HTTPError(503, "时间线字幕任务追踪服务仍在启动")
    try:
        run = projector.record_failed(run_id, error=req.error)
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return TimelineSubtitleRunMutationResponse(
        run_id=run.id,
        status=run.status,
        revision=run.revision,
    )
