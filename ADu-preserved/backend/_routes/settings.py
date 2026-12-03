"""Route handlers for GET/POST /api/settings."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException

from state.app_settings import SettingsResponse, UpdateSettingsRequest, to_settings_response
from api_types import StatusResponse
from state import get_state_service
from app_handler import AppHandler

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["settings"])

# V0.3.6 — fields that USED to live in AppSettings but were removed when
# all vendor keys moved to admin-panel. Old FE versions might still PUT
# these in settings patches; we silently drop them BEFORE Pydantic
# validates so the request doesn't 422 (UpdateSettingsRequest has
# extra="forbid" which we deliberately keep — it catches typos for
# real fields).
_LEGACY_DROPPED_KEY_FIELDS: set[str] = {
    # camelCase (FE wire format)
    "adudirApiKey", "geminiApiKey", "falApiKey",
    "volcengineTtsApiKey", "volcengineCloneSpeakerId",
    # snake_case (defensive — direct curl users)
    "adudir_api_key", "gemini_api_key", "fal_api_key",
    "volcengine_tts_api_key", "volcengine_clone_speaker_id",
}


@router.get("/settings", response_model=SettingsResponse)
def route_get_settings(handler: AppHandler = Depends(get_state_service)) -> SettingsResponse:
    return to_settings_response(handler.settings.get_settings_snapshot())


@router.post("/settings", response_model=StatusResponse)
def route_post_settings(
    body: dict[str, Any] = Body(default_factory=dict),
    handler: AppHandler = Depends(get_state_service),
) -> StatusResponse:
    # Strip removed-but-still-sometimes-sent legacy key fields BEFORE
    # Pydantic validates against UpdateSettingsRequest's strict schema.
    cleaned = {k: v for k, v in body.items() if k not in _LEGACY_DROPPED_KEY_FIELDS}
    try:
        req = UpdateSettingsRequest.model_validate(cleaned)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    _, _after, changed_paths = handler.settings.update_settings(req)
    changed_roots = {path.split(".", 1)[0] for path in changed_paths}

    logger.info(
        "Applied settings patch (changed=%s)",
        ", ".join(sorted(changed_roots)) if changed_roots else "none",
    )

    return StatusResponse(status="ok")
