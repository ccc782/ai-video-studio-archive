"""Boot-scoped identities for the local desktop/backend runtime.

These values are diagnostic and routing identifiers only.  They are not
credentials and must never be used as authorization tokens.
"""

from __future__ import annotations

import os
import uuid


BACKEND_INSTANCE_ID = f"backend-{uuid.uuid4().hex}"

# Present when Electron owns the Python process.  An adopted backend keeps the
# id of the desktop that originally spawned it, while renderer claims carry the
# id of the desktop that is actually polling the bridge.
OWNER_DESKTOP_INSTANCE_ID = (
    os.environ.get("ADUDIR_DESKTOP_INSTANCE_ID", "").strip() or None
)


__all__ = ["BACKEND_INSTANCE_ID", "OWNER_DESKTOP_INSTANCE_ID"]
