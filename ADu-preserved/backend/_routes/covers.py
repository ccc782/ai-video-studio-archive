"""Batch project-cover lookup.

Home loads up to ~50 project tiles in one page. Pre-batch, each tile fired
its own ``GET /api/{voiceover|subtitle|vlog}/{id}/cover`` request — N round
trips, all serialized behind the browser's per-origin connection cap and
the backend's per-handler ``RLock``.

This endpoint resolves the whole list in one call. Backend dispatches by
``project_type`` to the matching handler's fast-path ``project_cover_path``
(which the lock-bypass refactor already made cheap when sidecars are
warm). Missing handlers / unknown ids return ``cover_path: null`` rather
than failing the whole batch — Home falls back to the folder icon.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app_handler import AppHandler
from state import get_state_service

router = APIRouter(prefix="/api/covers", tags=["covers"])


class CoverRequestEntry(BaseModel):
    project_id: str = Field(min_length=1)
    project_type: str  # 'voiceover' | 'translation' | 'vlog' | other


class CoversBatchRequest(BaseModel):
    items: list[CoverRequestEntry] = Field(default_factory=lambda: [])


class CoversBatchResponse(BaseModel):
    # Keyed by project_id. None means "no cover yet" (FE shows folder icon).
    covers: dict[str, str | None]


@router.post("/batch", response_model=CoversBatchResponse)
def route_covers_batch(
    req: CoversBatchRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CoversBatchResponse:
    out: dict[str, str | None] = {}
    for entry in req.items:
        out[entry.project_id] = _resolve_cover(handler, entry.project_type, entry.project_id)
    return CoversBatchResponse(covers=out)


def _resolve_cover(handler: AppHandler, project_type: str, project_id: str) -> str | None:
    """Dispatch a single (type, id) to the right handler. Returns None
    on KeyError / missing handler / any unexpected failure — one bad
    entry never breaks the whole batch."""
    try:
        if project_type == "translation":
            sub = getattr(handler, "subtitle", None)
            if sub is None:
                return None
            return sub.project_cover_path(project_id)
        if project_type == "vlog":
            vlog = getattr(handler, "vlog", None)
            if vlog is None:
                return None
            return vlog.project_cover_path(project_id)
    except Exception:
        # Per-entry tolerance: a corrupt project shouldn't blank the
        # whole Home grid.
        return None
    return None
