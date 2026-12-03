"""总指挥 11-15: person tracking needs macOS's Vision; the original sound does not.

Where there is no Vision (Windows) the narration master is published without tracking, marked with
`tracking_status: platform-unsupported` (services/motion_template_service/master.py). No center crop or fake tracking is
substituted: every step that needs the tracking says this one plain sentence instead of an error.
"""
from __future__ import annotations

from typing import Any

TRACKING_PLATFORM_UNSUPPORTED = "platform-unsupported"
TRACKING_PLATFORM_MESSAGE = "这台电脑暂不支持人物跟踪；原声照常准备，需要人物构图的模板预览和导出暂不可用。"


def tracking_platform_unsupported(master: dict[str, Any] | None) -> bool:
    """Whether `master` was prepared without person tracking because this system has no Vision."""
    return bool(master) and master.get("tracking") is None and master.get("tracking_status") == TRACKING_PLATFORM_UNSUPPORTED  # type: ignore[union-attr]
