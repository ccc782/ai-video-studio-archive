"""Health handler (总指挥 11-17: the old local-video-engine GPU detection is gone)."""

from __future__ import annotations

import os

import user_token
from api_types import CloudCapabilitiesHealth, CloudCapabilityError, HealthResponse
from runtime_identity import BACKEND_INSTANCE_ID, OWNER_DESKTOP_INSTANCE_ID


class HealthHandler:
    def get_health(self) -> HealthResponse:
        # Current desktop builds authenticate cloud bootstrap with the user's
        # access token. ADMIN_SERVICE_TOKEN remains a temporary legacy/dev
        # fallback during rollout and is never required in a public package.
        if user_token.get():
            cloud_capabilities = CloudCapabilitiesHealth(
                status="ready",
                credential_source="user_session",
            )
        elif os.environ.get("ADMIN_SERVICE_TOKEN", "").strip():
            cloud_capabilities = CloudCapabilitiesHealth(
                status="ready",
                credential_source="legacy_process_env",
            )
        else:
            cloud_capabilities = CloudCapabilitiesHealth(
                status="authentication_required",
                credential_source="user_session",
                error=CloudCapabilityError(
                    code="USER_AUTH_REQUIRED",
                    message="Cloud capabilities require a signed-in user session.",
                ),
            )

        return HealthResponse(
            status="ok",
            backend_instance_id=BACKEND_INSTANCE_ID,
            owner_desktop_instance_id=OWNER_DESKTOP_INSTANCE_ID,
            cloud_capabilities=cloud_capabilities,
        )
