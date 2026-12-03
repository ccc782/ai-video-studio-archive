"""Fake Pexels service — 测试用，不发网络请求。"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from .pexels_service import (
    PexelsMedia,
    PexelsMediaKind,
    PexelsSearchResult,
)


class FakePexelsService:
    """模拟 PexelsService 接口。可注入固定结果用于测试。"""

    def __init__(
        self,
        configured: bool = True,
        responses: dict[str, list[PexelsMedia]] | None = None,
    ) -> None:
        self._configured = configured
        self._responses: dict[str, list[PexelsMedia]] = responses or {}
        self.search_calls: list[tuple[str, PexelsMediaKind]] = []
        self.download_calls: list[PexelsMedia] = []

    def set_response(self, query: str, media: list[PexelsMedia]) -> None:
        self._responses[query] = media

    def is_configured(self) -> bool:
        return self._configured

    def search(
        self,
        query: str,
        kind: PexelsMediaKind = "photo",
        per_page: int = 15,
        orientation: Literal["landscape", "portrait", "square"] | None = None,
    ) -> PexelsSearchResult:
        self.search_calls.append((query, kind))
        media = self._responses.get(query, [])
        return PexelsSearchResult(
            query=query,
            media=media[:per_page],
            total_results=len(media),
        )

    def download(
        self,
        media: PexelsMedia,
        prefer: Literal["original", "medium"] = "medium",
    ) -> Path:
        self.download_calls.append(media)
        # 返回伪路径
        return Path(f"/tmp/fake_pexels_{media.id}.bin")
