"""Fake Pixabay service — 测试用。"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from .pixabay_service import (
    PixabayMedia,
    PixabayMediaKind,
    PixabaySearchResult,
)


class FakePixabayService:
    def __init__(
        self,
        configured: bool = True,
        responses: dict[str, list[PixabayMedia]] | None = None,
    ) -> None:
        self._configured = configured
        self._responses: dict[str, list[PixabayMedia]] = responses or {}
        self.search_calls: list[tuple[str, PixabayMediaKind]] = []
        self.download_calls: list[PixabayMedia] = []

    def set_response(self, query: str, media: list[PixabayMedia]) -> None:
        self._responses[query] = media

    def is_configured(self) -> bool:
        return self._configured

    def search(
        self,
        query: str,
        kind: PixabayMediaKind = "photo",
        per_page: int = 20,
        orientation: Literal["horizontal", "vertical", "all"] = "all",
    ) -> PixabaySearchResult:
        self.search_calls.append((query, kind))
        media = self._responses.get(query, [])
        return PixabaySearchResult(
            query=query, media=media[:per_page], total_results=len(media),
        )

    def download(
        self,
        media: PixabayMedia,
        prefer: Literal["original", "medium"] = "medium",
    ) -> Path:
        self.download_calls.append(media)
        return Path(f"/tmp/fake_pixabay_{media.id}.bin")
