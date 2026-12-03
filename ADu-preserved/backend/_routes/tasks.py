"""Route for the global 「进行中」panel — GET /api/tasks/active."""

from __future__ import annotations

import time

from fastapi import APIRouter, Depends

from api_types import ActiveTaskItem, ActiveTasksResponse, RecentTaskItem, RecentTasksResponse
from state import get_state_service
from app_handler import AppHandler
from state.production_run_state import ProductionRun

router = APIRouter(prefix="/api", tags=["tasks"])

# 11-14: 口播 (voiceover) and 对话剪辑 (video-editing) projects are hidden and their runs never resume.
_OFFICIAL_PROJECT_TYPES = {"motion", "translation"}
_ACTIVE_RUN_MAX_AGE_SECONDS = 2 * 60 * 60


def _production_run_tasks(
    handler: AppHandler,
    *,
    occupied_project_ids: set[str],
    now: float,
) -> list[ActiveTaskItem]:
    """Project persistent runs into one active item per official project."""
    latest_by_project: dict[str, ProductionRun] = {}
    for run in handler.state.production_runs.values():
        is_reference = any(a.id == "reference-video-task" for a in run.artifacts)
        if run.project_type not in _OFFICIAL_PROJECT_TYPES and not is_reference:
            continue
        if run.status not in ("pending", "running"):
            continue
        if not run.project_id or run.project_id in occupied_project_ids:
            continue
        if now - run.updated_at > _ACTIVE_RUN_MAX_AGE_SECONDS:
            continue
        current = latest_by_project.get(run.project_id)
        if current is None or run.updated_at > current.updated_at:
            latest_by_project[run.project_id] = run

    items: list[ActiveTaskItem] = []
    for run in latest_by_project.values():
        step = next(
            (item for item in run.steps if item.id == run.current_step_id),
            None,
        )
        done_steps = sum(item.status == "done" for item in run.steps)
        step_count = len(run.steps)
        reference = next((a for a in run.artifacts if a.id == "reference-video-task"), None)
        progress = (done_steps / step_count) if step_count else None
        label = step.label if step is not None else "AI 制作任务"
        if reference is not None:
            value = reference.provenance.get("progress")
            progress = max(0, min(1, value / 100)) if isinstance(value, (int, float)) else None
            label = str(reference.provenance.get("message") or label)
        items.append(ActiveTaskItem(
            task_id=f"production-run:{run.id}",
            project_id=run.project_id,
            kind="production_run",
            shot_id=run.current_step_id or "",
            model=label,
            provider=run.project_type,
            progress=progress,
            started_at=run.created_at,
            eta_seconds=0,
        ))
    return items


@router.get("/tasks/active", response_model=ActiveTasksResponse)
def route_active_tasks(handler: AppHandler = Depends(get_state_service)) -> ActiveTasksResponse:
    """GET /api/tasks/active — flat list of running async tasks.

    Returns an empty list (not an error) when the popcut handler isn't
    initialized yet, so the frontend can poll unconditionally from boot.
    """
    tasks: list[ActiveTaskItem] = []
    # 短剧（popcut）视频渲染 job。
    popcut = getattr(handler, "popcut", None)
    if popcut is not None:
        for raw in popcut.list_active_video_tasks():
            tasks.append(ActiveTaskItem(**raw))
    tasks.extend(_production_run_tasks(
        handler,
        occupied_project_ids={item.project_id for item in tasks},
        now=time.time(),
    ))
    return ActiveTasksResponse(tasks=tasks)


@router.get("/tasks/recent", response_model=RecentTasksResponse)
def route_recent_tasks(handler: AppHandler = Depends(get_state_service)) -> RecentTasksResponse:
    """GET /api/tasks/recent — S5 任务中心:近 24h 已完结(done/error)任务。

    与 ``/tasks/active`` 同样的失败策略:handler 未初始化返回空列表。
    """
    tasks: list[RecentTaskItem] = []
    popcut = getattr(handler, "popcut", None)
    if popcut is not None:
        for raw in popcut.list_recent_video_tasks():
            tasks.append(RecentTaskItem(**raw))
    now = time.time()
    for run in handler.state.production_runs.values():
        if run.project_type != "motion" or run.status not in ("done", "failed") or now - run.updated_at > 24 * 60 * 60:
            continue
        task = next((a for a in run.artifacts if a.id in ("motion.build-task", "motion.transcribe-task")), None)
        if task is None:
            continue
        metadata = task.provenance
        tasks.append(RecentTaskItem(task_id=f"production-run:{run.id}", project_id=run.project_id,
            kind="production_run", model=task.title, status=str(metadata.get("status", run.status)),
            error=str(metadata.get("error") or ""), finished_at=float(metadata.get("finished_at") or run.updated_at)))
    tasks.sort(key=lambda t: -t.finished_at)
    return RecentTasksResponse(tasks=tasks)
