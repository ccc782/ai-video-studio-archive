"""Pixabay API service — Pexels fallback。

Pixabay 与 Pexels 主要差异：
  • api_key 走 query string 不走 header
  • photo / video 用 ``image_type=photo`` / 独立 /videos 子路径
  • 响应根 ``hits`` 数组（不是 photos/videos）
  • 商用许可需检查 ``pixabay_license`` 字段
"""

from __future__ import annotations

import hashlib
import logging
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal, Protocol, cast

import requests

from services._http_retry import request_with_retry
from services._media_cache import evict_cache_dir_to_limit

_logger = logging.getLogger(__name__)

_API_BASE = "https://pixabay.com/api"
_QUERY_CACHE_TTL_SEC = 300


PixabayMediaKind = Literal["photo", "illustration", "vector", "video"]


@dataclass
class PixabayMedia:
    id: int
    kind: PixabayMediaKind
    width: int
    height: int
    page_url: str                # Pixabay 页面 URL
    user: str
    src_original: str            # 大图 / hd video
    src_medium: str              # web/preview
    src_thumb: str
    duration_sec: float | None = None
    tags: str = ""               # 逗号分隔 tag 字符串


@dataclass
class PixabaySearchResult:
    query: str
    media: list[PixabayMedia] = field(default_factory=list[PixabayMedia])
    total_results: int = 0
    from_cache: bool = False


class PixabayError(Exception):
    pass


class PixabayService(Protocol):
    def is_configured(self) -> bool: ...
    def search(
        self,
        query: str,
        kind: PixabayMediaKind = "photo",
        per_page: int = 20,
        orientation: Literal["horizontal", "vertical", "all"] = "all",
    ) -> PixabaySearchResult: ...
    def download(self, media: PixabayMedia, prefer: Literal["original", "medium"] = "medium") -> Path: ...


class PixabayServiceImpl:
    def __init__(
        self,
        *,
        api_key: str | None = None,
        cache_dir: Path | None = None,
        cache_max_bytes: int = 200 * 1024 * 1024,
        proxy: str | None = None,
    ) -> None:
        self._api_key = api_key
        self._cache_dir = cache_dir
        self._cache_max_bytes = cache_max_bytes
        self._proxy = proxy
        self._query_cache: dict[str, tuple[float, PixabaySearchResult]] = {}
        # v2.1 BUG #9/#10 — 同 Pexels：per-URL 锁
        self._download_lock = threading.Lock()
        self._url_locks: dict[str, threading.Lock] = {}
        if cache_dir is not None:
            cache_dir.mkdir(parents=True, exist_ok=True)

    def _lock_for(self, cache_key: str) -> threading.Lock:
        with self._download_lock:
            lock = self._url_locks.get(cache_key)
            if lock is None:
                lock = threading.Lock()
                self._url_locks[cache_key] = lock
            return lock

    def set_api_key(self, api_key: str | None) -> None:
        self._api_key = api_key

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def search(
        self,
        query: str,
        kind: PixabayMediaKind = "photo",
        per_page: int = 20,
        orientation: Literal["horizontal", "vertical", "all"] = "all",
    ) -> PixabaySearchResult:
        if not self._api_key:
            return PixabaySearchResult(query=query)

        cache_key = self._cache_key(query, kind, per_page, orientation)
        now = time.time()
        cached = self._query_cache.get(cache_key)
        if cached and now - cached[0] < _QUERY_CACHE_TTL_SEC:
            result = cached[1]
            result.from_cache = True
            return result

        endpoint = f"{_API_BASE}/videos/" if kind == "video" else f"{_API_BASE}/"
        params: dict[str, str | int] = {
            "key": self._api_key,
            "q": query,
            "per_page": per_page,
            "orientation": orientation,
        }
        if kind in ("photo", "illustration", "vector"):
            params["image_type"] = kind

        try:
            resp = request_with_retry(
                lambda: requests.get(endpoint, params=params, proxies=self._proxies_dict(), timeout=15),
                label="pixabay",
            )
        except requests.RequestException as exc:
            raise PixabayError(f"network error: {exc}") from exc

        if resp.status_code == 429:
            retry_after = resp.headers.get("Retry-After", "未知")
            raise PixabayError(
                f"Pixabay 限流 (429) — 免费层 100 req/min 已撞；Retry-After: {retry_after}s。"
                f"建议等几秒再试或减少检索频次。"
            )
        if resp.status_code >= 500:
            raise PixabayError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise PixabayError(f"unexpected status: {resp.status_code} — {resp.text[:200]}")

        result = _parse_search_response(query, kind, resp.json())
        self._query_cache[cache_key] = (now, result)
        return result

    def download(self, media: PixabayMedia, prefer: Literal["original", "medium"] = "medium") -> Path:
        if self._cache_dir is None:
            raise PixabayError("cache_dir not configured")

        url = media.src_original if prefer == "original" else media.src_medium
        if not url:
            url = media.src_thumb

        ext = _infer_ext_from_url(url)
        filename = f"{media.kind}_{media.id}_{prefer}{ext}"
        cache_path = self._cache_dir / filename

        if cache_path.exists():
            cache_path.touch()
            return cache_path

        with self._lock_for(filename):
            if cache_path.exists():
                cache_path.touch()
                return cache_path
            tmp_path = cache_path.with_suffix(cache_path.suffix + f".tmp.{uuid.uuid4().hex[:8]}")
            try:
                with requests.get(url, stream=True, timeout=60, proxies=self._proxies_dict()) as resp:
                    resp.raise_for_status()
                    with tmp_path.open("wb") as f:
                        for chunk in resp.iter_content(chunk_size=64 * 1024):
                            if chunk:
                                f.write(chunk)
                if cache_path.exists():
                    self._safe_unlink(tmp_path)
                    cache_path.touch()
                    return cache_path
                tmp_path.replace(cache_path)
            except requests.RequestException as exc:
                self._safe_unlink(tmp_path)
                raise PixabayError(f"download failed: {exc}") from exc
            except OSError as exc:
                self._safe_unlink(tmp_path)
                raise PixabayError(f"cache write failed (disk full or read-only?): {exc}") from exc
            except Exception:
                self._safe_unlink(tmp_path)
                raise

        self._evict_if_over_limit()
        return cache_path

    def _cache_key(self, query: str, kind: str, per_page: int, orientation: str) -> str:
        raw = f"{kind}|{query}|{per_page}|{orientation}"
        return hashlib.sha1(raw.encode("utf-8")).hexdigest()

    def _proxies_dict(self) -> dict[str, str] | None:
        if not self._proxy:
            return None
        return {"http": self._proxy, "https": self._proxy}

    @staticmethod
    def _safe_unlink(p: Path) -> None:
        try:
            p.unlink(missing_ok=True)
        except OSError:
            pass

    def _evict_if_over_limit(self) -> None:
        """LRU 驱逐：超 max_bytes 时按 mtime 升序删到 80% 上限（共享实现）。"""
        evict_cache_dir_to_limit(self._cache_dir, self._cache_max_bytes, label="pixabay")


def _parse_search_response(query: str, kind: PixabayMediaKind, data: dict[str, Any]) -> PixabaySearchResult:
    items: list[PixabayMedia] = []
    hits = cast(list[dict[str, Any]], data.get("hits", []))
    for h in hits:
        if kind == "video":
            files = cast(dict[str, dict[str, Any]], h.get("videos") or {})
            large = files.get("large", {})
            medium = files.get("medium", {})
            small = files.get("small", {})
            items.append(PixabayMedia(
                id=cast(int, h["id"]),
                kind="video",
                width=cast(int, large.get("width", 0)) or cast(int, medium.get("width", 0)),
                height=cast(int, large.get("height", 0)) or cast(int, medium.get("height", 0)),
                page_url=cast(str, h.get("pageURL", "")),
                user=cast(str, h.get("user", "")),
                src_original=cast(str, large.get("url", "")) or cast(str, medium.get("url", "")),
                src_medium=cast(str, medium.get("url", "")) or cast(str, small.get("url", "")),
                src_thumb=cast(str, h.get("picture_id", "")) or cast(str, small.get("url", "")),
                duration_sec=cast(float | None, h.get("duration")),
                tags=cast(str, h.get("tags", "")),
            ))
        else:
            items.append(PixabayMedia(
                id=cast(int, h["id"]),
                kind=kind,
                width=cast(int, h.get("imageWidth", 0)),
                height=cast(int, h.get("imageHeight", 0)),
                page_url=cast(str, h.get("pageURL", "")),
                user=cast(str, h.get("user", "")),
                src_original=cast(str, h.get("largeImageURL", "")) or cast(str, h.get("imageURL", "")),
                src_medium=cast(str, h.get("webformatURL", "")),
                src_thumb=cast(str, h.get("previewURL", "")),
                tags=cast(str, h.get("tags", "")),
            ))
    return PixabaySearchResult(
        query=query,
        media=items,
        total_results=cast(int, data.get("totalHits", len(items))),
    )


def _infer_ext_from_url(url: str) -> str:
    for ext in (".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp"):
        if ext in url.lower():
            return ext
    return ".bin"
