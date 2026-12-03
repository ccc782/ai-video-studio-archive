"""Video ingest service protocol — downloads Douyin/TikTok videos for the Director Assistant.

Phase 1 of the 导演助手工程 pipeline: ingest a source URL (or local path) into a
project directory and produce metadata needed by downstream stages (shot split,
ASR, VLM).

Route strategy:
  - "yt-dlp"     — primary, yt-dlp Python library
  - "fallback_a" — vendored Evil0ctal crawler (needs fresh Douyin cookie)
  - "fallback_b" — TikHub paid API (Douyin; key = admin tikhub-api-key)
  - "auto"       — try yt-dlp → fallback_a → fallback_b in order
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Literal, Protocol, TypedDict

IngestRouteConcrete = Literal["yt-dlp", "fallback_a", "fallback_b"]
IngestRoute = Literal["auto", "yt-dlp", "fallback_a", "fallback_b"]


class IngestMetadata(TypedDict, total=False):
    author: str
    caption: str
    duration_seconds: float
    width: int
    height: int
    source_url: str


class IngestProgress(TypedDict):
    route: IngestRouteConcrete
    percent: float      # 0.0 – 100.0
    message: str


class IngestResult(TypedDict):
    route: IngestRouteConcrete
    video_path: str     # absolute path to downloaded mp4
    metadata: IngestMetadata


class VideoIngestError(Exception):
    """All ingest routes failed.

    attempted_routes preserves the per-route failure chain so the UI can
    surface which route broke and why.
    """

    def __init__(self, message: str, attempted_routes: list[tuple[IngestRouteConcrete, str]]) -> None:
        super().__init__(message)
        self.attempted_routes = attempted_routes


class VideoIngestService(Protocol):
    def download(
        self,
        *,
        source: str,
        dest_dir: Path,
        preferred_route: IngestRoute,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        ...
