"""Image generation service Protocol."""

from __future__ import annotations

from pathlib import Path
from typing import Protocol, runtime_checkable


@runtime_checkable
class ImageGenService(Protocol):
    def text_to_image(
        self,
        *,
        prompt: str,
        width: int = 512,
        height: int = 512,
        req_key: str = "high_aes_general_v20_L",
        model: str = "",
        reference_image_urls: list[str] | None = None,
        save_dir: Path | None = None,
        filename_stem: str = "",
    ) -> str:
        """Generate an image and save to disk.

        Returns a file:// URL pointing to the saved image.
        save_dir: directory to save the image (created if absent).
        filename_stem: base name without extension (timestamp appended automatically).
        """
        ...
