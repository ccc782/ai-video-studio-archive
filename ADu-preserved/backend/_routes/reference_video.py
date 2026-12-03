"""Optional reference-video extension and preparation endpoints."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app_handler import AppHandler
from state import get_state_service
from _routes._errors import HTTPError

router = APIRouter(prefix="/api/reference-video", tags=["reference-video"])


class ReferenceStart(BaseModel):
    project_id: str = Field(min_length=4, max_length=128)
    project_type: Literal["screenplay", "ai-project", "video-editing"] = "screenplay"
    shot_id: str = Field(min_length=1, max_length=128)
    request_id: str = Field(min_length=1, max_length=128)
    operation: Literal["install", "convert"]
    mode: Literal["grayscale", "depth"] = "depth"
    source_path: str = Field(default="", max_length=4096)
    source_key: str = Field(default="", max_length=4096)
    source_duration: float = Field(default=0, ge=0, allow_inf_nan=False)
    start: float = Field(default=0, ge=0, allow_inf_nan=False)
    duration: float = Field(default=15, ge=2, le=15, allow_inf_nan=False)


@router.get("/extension")
def status(handler: AppHandler = Depends(get_state_service)):
    return handler.reference_video.status()


@router.post("/jobs")
def start(req: ReferenceStart, handler: AppHandler = Depends(get_state_service)):
    try:
        return handler.reference_video.start(**req.model_dump())
    except (ValueError, OSError) as exc:
        raise HTTPError(400, str(exc)) from exc


@router.get("/jobs")
def jobs(project_id: str, shot_id: str, handler: AppHandler = Depends(get_state_service)):
    try:
        return handler.reference_video.list(project_id, shot_id)
    except ValueError as exc:
        raise HTTPError(400, str(exc)) from exc


@router.get("/jobs/{run_id}")
def job(run_id: str, handler: AppHandler = Depends(get_state_service)):
    try:
        return handler.reference_video.get(run_id)
    except ValueError as exc:
        raise HTTPError(404, str(exc)) from exc


@router.post("/jobs/{run_id}/cancel")
def cancel(run_id: str, handler: AppHandler = Depends(get_state_service)):
    try:
        return handler.reference_video.cancel(run_id)
    except ValueError as exc:
        raise HTTPError(404, str(exc)) from exc
