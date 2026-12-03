"""Desktop-authenticated Motion director receipts; no model or render execution."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from _routes._errors import HTTPError
from app_handler import AppHandler
from services.app_paths import projects_root
from services.director_production.workspace import DirectorWorkspaceError
from services.motion_director_run_service import (
    LedgerConflictError, MotionDirectorRunService, RecordRequest, RecoveryRequest, RunIdentity,
)
from state import get_state_service

router = APIRouter(prefix="/api/motion-director-runs", tags=["production-runs"])


def _call(handler: AppHandler, operation: str, *args: Any) -> dict[str, Any]:
    service = MotionDirectorRunService(projects_root(), handler.state.production_runs)
    try:
        return getattr(service, operation)(*args)
    except LedgerConflictError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except DirectorWorkspaceError as exc:
        raise HTTPError(exc.status, str(exc), quiet=True) from exc
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc


@router.post("/start")
def start(req: RunIdentity, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(handler, "start", req)


@router.post("/recover")
def recover(req: RecoveryRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(handler, "recover", req)


@router.post("/{run_id}/record")
def record(run_id: str, req: RecordRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(handler, "record", run_id, req)
