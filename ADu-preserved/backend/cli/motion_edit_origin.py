"""Local ACP provenance, added by the MCP process rather than model tool arguments."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Any
from uuid import uuid4


def native_edit_origin(ops: list[dict[str, Any]], project: str) -> dict[str, Any] | None:
    client = os.environ.get("ADUDIR_MOTION_ORIGIN_CLIENT")
    if not client:
        return None  # External MCP clients retain the existing conservative host-edit behavior.
    try:
        lease = Path(os.environ["ADUDIR_MOTION_ORIGIN_LEASE"])
        with lease.open("rb") as stream:
            data = stream.read(4097)
        if len(data) > 4096:
            raise ValueError("lease too large")
        turn = json.loads(data)
        if not isinstance(turn.get("turnId"), str) or not turn["turnId"] or not turn.get("projectKey"):
            raise ValueError("invalid lease")
        if project and project != turn["projectKey"]:
            raise ValueError("project mismatch")
        payload = {"v": 1, "clientId": client, "turnId": turn["turnId"], "requestId": str(uuid4()),
                   "projectKey": turn["projectKey"], "ops": ops}
        encoded = base64.urlsafe_b64encode(json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()).decode().rstrip("=")
        if len(encoded) > 2_000_000:
            raise ValueError("dispatch too large")
        secret = bytes.fromhex(os.environ["ADUDIR_MOTION_ORIGIN_SECRET"])
        if len(secret) != 32:
            raise ValueError("invalid origin key")
        signature = hmac.new(secret, encoded.encode(), hashlib.sha256).hexdigest()
        return {"payload": encoded, "signature": signature, "ops": ops}
    except (OSError, KeyError, ValueError, TypeError) as exc:
        raise ValueError("本轮 AI 编辑来源已结束或工程不匹配，请重新读取工程后提交。") from exc
