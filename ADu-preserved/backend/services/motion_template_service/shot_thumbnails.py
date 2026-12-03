"""Small, content-addressed covers from the attested compiled-page inspection."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from PIL import Image

from motion.build import file_sha256

MAX_RAW_BYTES = 2 * 1024 * 1024
MAX_THUMBNAIL_BYTES = 256 * 1024


def publish_shot_thumbnails(attempt: Path, request: dict[str, Any], report: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Require an exact group/frame receipt, then resize without changing layout.

    The caller has already validated the layout report and its input digest.
    Thumbnail paths are exclusively service-generated, never supplied by UI.
    """
    expected = [group["thumbnail"] for group in request["groups"] if "thumbnail" in group]
    if request.get("capture_thumbnails") is not True or report.get("thumbnails") != expected:
        raise ValueError("Shot thumbnail receipt differs from the inspected frames")
    source = attempt / "shot-thumbnail-raw"
    target = attempt / "project" / "__shot-thumbnails"
    if source.is_symlink() or not source.is_dir() or attempt.is_symlink():
        raise ValueError("Invalid shot thumbnail directory")
    if len(expected) > 200 or len({row["group_instance_id"] for row in expected}) != len(expected):
        raise ValueError("Invalid shot thumbnail group identities")
    target.mkdir()
    rows: list[dict[str, Any]] = []
    assets: list[dict[str, Any]] = []
    for index, row in enumerate(expected):
        name = f"shot-{index:03d}.jpg"
        if row["filename"] != name or not row["start_frame"] <= row["frame"] < row["end_frame"]:
            raise ValueError("Invalid shot thumbnail frame or name")
        path = source / name
        if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= MAX_RAW_BYTES:
            raise ValueError("Missing or oversized shot thumbnail")
        with Image.open(path) as image:
            if image.format != "JPEG" or image.size != (request["width"], request["height"]):
                raise ValueError("Shot thumbnail dimensions differ from the compiled canvas")
            image.load()
            image.thumbnail((480, 480), Image.Resampling.LANCZOS)
            output = target / name
            with output.open("xb") as stream:
                image.convert("RGB").save(stream, format="JPEG", quality=82, optimize=True)
            width, height = image.size
        if not 0 < output.stat().st_size <= MAX_THUMBNAIL_BYTES:
            raise ValueError("Resized shot thumbnail exceeds limit")
        digest = file_sha256(output)
        asset_id = "ma_" + digest[:24]
        assets.append({"asset_id": asset_id, "path": str(output), "filename": name,
            "sha256": digest, "size_bytes": output.stat().st_size, "kind": "motion_thumbnail"})
        rows.append({key: row[key] for key in ("group_instance_id", "frame", "start_frame", "end_frame")}
                    | {"asset_id": asset_id, "width": width, "height": height,
                       "relative_path": "__shot-thumbnails/" + name})
    return rows, assets


def verify_shot_thumbnails(assets: list[dict[str, Any]]) -> None:
    for asset in assets:
        path = Path(asset["path"])
        if path.parent.is_symlink() or path.is_symlink() or not path.is_file() or path.stat().st_size != asset["size_bytes"] or file_sha256(path) != asset["sha256"]:
            raise ValueError("Shot thumbnail changed before publication")
