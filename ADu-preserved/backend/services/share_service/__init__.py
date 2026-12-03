"""Public HTML share hosting (分享剪辑脚本链接)."""
from services.share_service.share_service import (
    FakeShareService,
    RealShareService,
    ShareError,
    ShareResult,
    ShareService,
)

__all__ = [
    "FakeShareService",
    "RealShareService",
    "ShareError",
    "ShareResult",
    "ShareService",
]
