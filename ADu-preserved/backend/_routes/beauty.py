"""美颜 routes (用户 11-12): a clip's picture retouched into a new file, as a job the desktop asks after.

  POST /api/beauty/start         — {input_path, output_path, smooth, white, slim, eyes} → {job}
  GET  /api/beauty/jobs/{id}     — {state, progress, output, error}
  POST /api/beauty/jobs/{id}/cancel

The work is in services/beauty_service.py; the desktop's main process gives both paths (inside the project).
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from services.beauty_service import PICTURES, SERVICE, VIDEOS, BeautyError, Job, Strengths

router = APIRouter(prefix="/api/beauty", tags=["beauty"])


class BeautyStart(BaseModel):
    input_path: str = Field(min_length=1, max_length=4096)
    output_path: str = Field(min_length=1, max_length=4096)
    smooth: float = Field(default=0.5, ge=0, le=1)
    white: float = Field(default=0.3, ge=0, le=1)
    slim: float = Field(default=0.0, ge=0, le=1)
    eyes: float = Field(default=0.0, ge=0, le=1)


def _said(job: Job) -> dict[str, object]:
    return {"job": job.id, "state": job.state, "progress": round(job.progress, 4), "output": job.output, "error": job.error}


@router.post("/start")
def beauty_start(req: BeautyStart) -> dict[str, object]:
    source, output = Path(req.input_path), Path(req.output_path)
    if not source.is_absolute() or not output.is_absolute():
        raise HTTPError(status_code=400, detail="美颜路径要是完整路径")
    if output.suffix.lower() not in PICTURES | VIDEOS or output.exists():
        raise HTTPError(status_code=400, detail="美颜的输出文件无效或已存在")
    try:
        return _said(SERVICE.start(source, output, Strengths(req.smooth, req.white, req.slim, req.eyes)))
    except BeautyError as error:
        raise HTTPError(status_code=400, detail=str(error)) from error


@router.get("/jobs/{job_id}")
def beauty_job(job_id: str) -> dict[str, object]:
    job = SERVICE.get(job_id)
    if job is None:
        raise HTTPError(status_code=404, detail="没有这个美颜任务")
    return _said(job)


@router.post("/jobs/{job_id}/cancel")
def beauty_cancel(job_id: str) -> dict[str, object]:
    SERVICE.cancel(job_id)
    job = SERVICE.get(job_id)
    return _said(job) if job else {"job": job_id, "state": "cancelled"}
