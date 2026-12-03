"""Protocol for video generation services."""

from __future__ import annotations

from typing import Protocol


class VideoGenService(Protocol):
    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        material_paths: list[str] | None = None,
    ) -> str:
        """Submit a text-to-video task. Returns task_id."""
        ...

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
    ) -> str:
        """Submit an image-to-video task. Returns task_id."""
        ...

    def get_task_status(self, task_id: str) -> dict[str, object]:
        """Poll task status.

        Returns a dict with keys:
          - status: "pending" | "running" | "done" | "error"
          - video_url: str (only when status=="done")
          - error: str (only when status=="error")
        """
        ...
