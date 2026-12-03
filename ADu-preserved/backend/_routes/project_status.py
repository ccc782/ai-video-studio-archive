"""Batch project-status badges for Home tiles (S1 · 项目列表进度徽章).

Home renders up to ~50 tiles; screenplay/video-editing progress is computed
client-side from the frontend-held project JSON, but voiceover / translation
/ vlog state lives backend-side. This endpoint resolves all of them in one
call — same shape and failure policy as ``covers.py``: dispatch by
``project_type`` to a cheap lock-guarded handler method; unknown ids /
missing handlers return ``null`` instead of failing the batch (FE just
omits the badge).
"""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app_handler import AppHandler
from services.app_paths import projects_root
from services.project_manifest_discovery import discover_project_manifests
from state import get_state_service

router = APIRouter(prefix="/api/project-status", tags=["project-status"])


class StatusRequestEntry(BaseModel):
    project_id: str = Field(min_length=1)
    project_type: str  # 'voiceover' | 'translation' | 'vlog' | other


class StatusBatchRequest(BaseModel):
    items: list[StatusRequestEntry] = Field(default_factory=lambda: [])


class ProjectBadge(BaseModel):
    """Per-type compact progress. Only the fields for the matching kind are
    set; FE formats the label (i18n lives there)."""

    kind: str
    # voiceover
    shots: int | None = None
    rendered: int | None = None
    failed: int | None = None
    # translation
    status: str | None = None
    segments: int | None = None
    translated: int | None = None
    # vlog
    clips: int | None = None
    stage: str | None = None
    has_plan: bool | None = None


class StatusBatchResponse(BaseModel):
    # Keyed by project_id. None = no backend state yet (FE shows no badge).
    statuses: dict[str, ProjectBadge | None]


class ManifestMediaRefResponse(BaseModel):
    role: str
    path: str
    available: bool


class ProjectManifestResponse(BaseModel):
    project_id: str
    project_type: str
    schema_version: int
    title: str
    created_at_ms: int
    updated_at_ms: int
    domain_state_ref: str
    module_state_refs: list[str]
    media_refs: list[ManifestMediaRefResponse]


class ProjectDiscoveryIssueResponse(BaseModel):
    project_id: str
    state_refs: list[str]
    reason: str


class ProjectManifestDiscoveryResponse(BaseModel):
    projects: list[ProjectManifestResponse]
    quarantined: list[ProjectDiscoveryIssueResponse]


@router.post("/batch", response_model=StatusBatchResponse)
def route_project_status_batch(
    req: StatusBatchRequest,
    handler: AppHandler = Depends(get_state_service),
) -> StatusBatchResponse:
    out: dict[str, ProjectBadge | None] = {}
    for entry in req.items:
        out[entry.project_id] = _resolve_badge(handler, entry.project_type, entry.project_id)
    return StatusBatchResponse(statuses=out)


@router.get("/disk-manifests", response_model=ProjectManifestDiscoveryResponse)
def route_project_disk_manifests() -> ProjectManifestDiscoveryResponse:
    """A6 read-side index over all durable module stores.

    Discovery never writes module state. Corrupt, conflicting, or insufficient
    roots are returned under ``quarantined`` so Home cannot silently invent a
    project type and open the wrong workflow.
    """
    result = discover_project_manifests(projects_root())
    return ProjectManifestDiscoveryResponse(
        projects=[ProjectManifestResponse.model_validate(asdict(item)) for item in result.projects],
        quarantined=[ProjectDiscoveryIssueResponse.model_validate(asdict(item)) for item in result.quarantined],
    )


def _resolve_badge(handler: AppHandler, project_type: str, project_id: str) -> ProjectBadge | None:
    """One bad entry never breaks the whole batch."""
    try:
        if project_type == "motion":
            motion = getattr(handler, "motion", None)
            if motion is None:
                return None
            project = motion.get(project_id)
            return ProjectBadge(kind="motion", shots=len((project.film_plan or {}).get("groups", [])),
                                rendered=sum(b.get("status") == "done" and b.get("applied") is True for b in project.builds),
                                failed=sum(b.get("status") == "failed" for b in project.builds))
        if project_type == "translation":
            sub = getattr(handler, "subtitle", None)
            if sub is None:
                return None
            badge = sub.project_badge(project_id)
            return None if badge is None else ProjectBadge(kind="translation", **badge)
        if project_type == "vlog":
            vl = getattr(handler, "vlog", None)
            if vl is None:
                return None
            badge = vl.project_badge(project_id)
            return None if badge is None else ProjectBadge(kind="vlog", **badge)
        return None
    except Exception:
        return None
