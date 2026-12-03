"""Route handlers for /health and the desktop's system calls."""

from __future__ import annotations

import os
import signal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from _routes._admin_guard import guard_admin_permission
from api_types import HealthResponse
from services.app_paths import set_opened_project_folders
from state import get_state_service
from app_handler import AppHandler

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def route_health(handler: AppHandler = Depends(get_state_service)) -> HealthResponse:
    return handler.health.get_health()


def _shutdown_process() -> None:
    os.kill(os.getpid(), signal.SIGTERM)


@router.post("/api/system/shutdown")
def route_shutdown(background_tasks: BackgroundTasks, request: Request) -> dict[str, str]:
    client_host = request.client.host if request.client else None
    if client_host not in {"127.0.0.1", "::1", "localhost"}:
        raise HTTPException(status_code=403, detail="Forbidden")

    background_tasks.add_task(_shutdown_process)
    return {"status": "shutting_down"}


class OpenedProjectFoldersRequest(BaseModel):
    folders: list[str] = Field(default_factory=list, max_length=256)


@router.post("/api/system/opened-project-folders")
def route_opened_project_folders(req: OpenedProjectFoldersRequest, request: Request) -> dict[str, list[str]]:
    """总指挥 11-16: the project folders open in the desktop app now (opened from a file, outside its workspaces), so
    their media may be read (AI 字幕 and the like). Only the desktop's main process says this: its admin token, which
    pages never get. Each call replaces the whole list."""
    guard_admin_permission(request)
    return {"folders": [str(p) for p in set_opened_project_folders(req.folders)]}
