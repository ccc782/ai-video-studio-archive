"""Auth state plumbing — receives the current end-user JWT from Electron.

Electron main calls ``POST /auth/set-user-token`` whenever the frontend
``AuthContext`` reports a login / logout / token refresh. Python stores
the token in ``user_token._token`` (single global), and every Gemini-
bound code path reads it via ``user_token.require()``.

Auth on this endpoint itself: standard ``Authorization: Bearer
<ADUDIR_AUTH_TOKEN>`` (the per-session token Electron generates at
spawn time and shares with the renderer via preload). This is the same
auth as every other route — see ``_admin_guard.py``.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Request
from pydantic import BaseModel

import user_token

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


class SetUserTokenRequest(BaseModel):
    # Empty string / null = logout (clear current token).
    token: str | None = None


@router.post("/set-user-token")
def route_set_user_token(req: SetUserTokenRequest, request: Request) -> dict[str, bool]:
    previous = user_token.get()
    user_token.set(req.token)
    if previous != user_token.get() and req.token:
        # A renewed token is verified while it is valid (template statistics are sent as the token they were
        # captured with, once it was verified; 11-09: none ever had been).
        sync = getattr(request.app.state, "template_sync", None)
        if sync is not None:
            sync.wake()
    if previous != user_token.get():
        # Provider credentials are scoped to the current user session and are
        # memory-only. The live AppHandler clears by-value provider clients
        # immediately, then hydrates the new account in a background thread.
        from state import get_state_service
        try:
            handler = get_state_service()
        except AssertionError:
            # Route-level unit tests can exercise auth before the composition
            # root exists; cache invalidation is still the correct fallback.
            from app_handler import invalidate_startup_config_cache
            invalidate_startup_config_cache()
        else:
            handler.on_user_auth_changed()
    if req.token:
        logger.info("user_token: set (length=%d)", len(req.token))
    else:
        logger.info("user_token: cleared")
    return {"ok": True}


