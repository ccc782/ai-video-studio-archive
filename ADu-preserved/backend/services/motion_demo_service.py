"""Read-only, owner-authorized viewing exports, separate from production assets.

The source-only runtime does not bundle these videos. A local install is usable
only when its bytes match the App-owned, frozen source manifest.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import stat
from typing import Any

from motion.runtime_identity import DEFAULT_ENGINE_VERSION

DEMO_MANIFESTS = {
    "3.13.0-rc.2": "contracts/motion/demo-manifests/3.13.0-rc.2.json",
}


@dataclass(frozen=True)
class DemoMedia:
    content: bytes
    media_type: str
    sha256: str


class MotionDemoService:
    def __init__(self, root: Path | None = None, manifest: Path | None = None, *,
                 engine_version: str = DEFAULT_ENGINE_VERSION) -> None:
        app_root = Path(__file__).resolve().parents[2]
        if engine_version not in DEMO_MANIFESTS:
            raise ValueError("这个 Motion 版本没有已登记的观看示例")
        self.engine_version = engine_version
        self.root = root or app_root / "resources/motion-demos" / engine_version
        index = json.loads((manifest or app_root / DEMO_MANIFESTS[engine_version]).read_text())
        if index.get("version", engine_version) != engine_version:
            raise ValueError("观看示例与模板版本不一致")
        self._files: dict[tuple[str, str], dict[str, Any]] = {
            (row["id"], row["kind"]): row for row in index["files"]}

    def for_engine(self, engine_version: str) -> "MotionDemoService":
        return self if engine_version == self.engine_version else MotionDemoService(engine_version=engine_version)

    def media(self, demo_id: str, kind: str) -> DemoMedia:
        row = self._files.get((demo_id, kind))
        if row is None:
            raise KeyError("Unknown Motion viewing demo")
        # IDs select manifest entries; callers never supply a filesystem path.
        filename = row["filename"]
        if Path(filename).name != filename:
            raise ValueError("Invalid Motion demo manifest")
        path = self.root / filename
        if path.is_symlink() or any(parent.is_symlink() for parent in path.parents):
            raise ValueError("Motion demo links are not allowed")
        fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
        with os.fdopen(fd, "rb") as stream:
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size != row["size_bytes"]:
                raise ValueError("Motion demo size does not match its source")
            content = stream.read(row["size_bytes"] + 1)
        digest = hashlib.sha256(content).hexdigest()
        if len(content) != row["size_bytes"] or digest != row["sha256"]:
            raise ValueError("Motion demo digest does not match its source")
        return DemoMedia(content, "video/mp4" if kind == "video" else "image/gif", digest)

    def describe(self, demo_id: str) -> dict[str, Any]:
        row = self._files.get((demo_id, "video"), {})
        result: dict[str, Any] = {"demo_id": demo_id, "demo_status": "not_installed",
            "demo_engine_version": self.engine_version,
            "demo_layout": row.get("layout", "landscape"),
            "demo_has_audio": row.get("has_audio", True),
            "demo_notice": "观看样片；采用风格不会带入示例人物、声音或素材"}
        try:
            self.media(demo_id, "video")
        except FileNotFoundError:
            return result
        except (OSError, ValueError, KeyError):
            return {**result, "demo_status": "invalid"}
        result["demo_status"] = "available"
        try:
            self.media(demo_id, "poster")
            result["poster_available"] = True
        except (OSError, ValueError, KeyError):
            result["poster_available"] = False
        return result


def get_motion_demo_service() -> MotionDemoService:
    return MotionDemoService()
