"""Pexels API service — 视觉素材搜索 + 下载 + LRU 缓存。

设计目标：
  • API key 缺失时不抛错，返回空结果（admin 未配 → UI 显示"未启用"）
  • 同 query 5 分钟内复用响应（避免撞免费层 200 req/hr）
  • 下载文件落到 ``app_data_root()/pexels-cache/``，LRU 200 MB 上限
  • Protocol + Real + Fake 三件套（test boundary）

Pexels 返回结构（简化保留 ADuDir 用得到的字段）：
  https://www.pexels.com/api/documentation/#photos-search
  https://www.pexels.com/api/documentation/#videos-search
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

_API_BASE = "https://api.pexels.com"
_QUERY_CACHE_TTL_SEC = 300       # 5 分钟同 query 复用
_DEFAULT_PER_PAGE = 15           # Pexels 默认 15，最大 80


PexelsMediaKind = Literal["photo", "video"]


@dataclass
class PexelsMedia:
    """单条 Pexels 素材（统一 photo / video 描述）。"""
    id: int
    kind: PexelsMediaKind
    width: int
    height: int
    url: str                     # Pexels 页面 URL（用于署名链接）
    photographer: str            # 作者名
    photographer_url: str        # 作者主页
    # 媒体直链
    src_original: str            # 最大尺寸（photo 是原图；video 是最大 mp4）
    src_medium: str              # 中等尺寸（photo 是 small 1280；video 是 sd）
    src_thumb: str               # 缩略图（photo 是 tiny；video 是 image 缩略）
    duration_sec: float | None = None   # 仅 video 有


@dataclass
class PexelsSearchResult:
    """search() 返回值。total_results 用来分页 / 决定要不要 fallback Pixabay。"""
    query: str
    media: list[PexelsMedia] = field(default_factory=list[PexelsMedia])
    total_results: int = 0
    next_page: str | None = None
    # 调试
    from_cache: bool = False


class PexelsError(Exception):
    """API 错误（404 / 429 限流 / 5xx 服务端）。401 缺 key 不抛，走空结果。"""


class PexelsService(Protocol):
    """Protocol — 真实实现 + 测试 fake 共同的接口。"""

    def is_configured(self) -> bool:
        """API key 是否已配置。UI 决定是否显示"自动找图"入口。"""
        ...

    def search(
        self,
        query: str,
        kind: PexelsMediaKind = "photo",
        per_page: int = _DEFAULT_PER_PAGE,
        orientation: Literal["landscape", "portrait", "square"] | None = None,
    ) -> PexelsSearchResult:
        """搜素材。query 是关键词；kind 选 photo / video。"""
        ...

    def download(self, media: PexelsMedia, prefer: Literal["original", "medium"] = "medium") -> Path:
        """下载到本地缓存目录，返回路径。同 URL 命中缓存直接返回。"""
        ...


class PexelsServiceImpl:
    """生产实现。从 admin panel `provider_credentials.pexels.api_key` 拿 key。"""

    def __init__(
        self,
        *,
        api_key: str | None = None,
        cache_dir: Path | None = None,
        cache_max_bytes: int = 200 * 1024 * 1024,  # 200 MB
        proxy: str | None = None,                  # 代理 URL，如 "socks5://127.0.0.1:10808"
    ) -> None:
        self._api_key = api_key
        self._cache_dir = cache_dir
        self._cache_max_bytes = cache_max_bytes
        self._proxy = proxy
        # 内存 query cache：{query_hash: (timestamp, PexelsSearchResult)}
        self._query_cache: dict[str, tuple[float, PexelsSearchResult]] = {}
        # v2.1 BUG #9/#10 修复：per-URL 锁防并发同 URL 多次下载 +
        # tmp 文件名碰撞导致 .replace() 抛错。
        self._download_lock = threading.Lock()
        self._url_locks: dict[str, threading.Lock] = {}
        if cache_dir is not None:
            cache_dir.mkdir(parents=True, exist_ok=True)

    def _lock_for(self, cache_key: str) -> threading.Lock:
        """获取（或创建）某 cache_key 的下载锁。"""
        with self._download_lock:
            lock = self._url_locks.get(cache_key)
            if lock is None:
                lock = threading.Lock()
                self._url_locks[cache_key] = lock
            return lock

    def set_api_key(self, api_key: str | None) -> None:
        """admin panel 凭据 rotate 时调。"""
        self._api_key = api_key

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def search(
        self,
        query: str,
        kind: PexelsMediaKind = "photo",
        per_page: int = _DEFAULT_PER_PAGE,
        orientation: Literal["landscape", "portrait", "square"] | None = None,
    ) -> PexelsSearchResult:
        if not self._api_key:
            _logger.info("[pexels] no api_key configured; returning empty result")
            return PexelsSearchResult(query=query)
        api_key: str = self._api_key  # narrowed for the request below (requests 2.34 types headers as str values)

        cache_key = self._cache_key(query, kind, per_page, orientation)
        now = time.time()
        cached = self._query_cache.get(cache_key)
        if cached and now - cached[0] < _QUERY_CACHE_TTL_SEC:
            result = cached[1]
            result.from_cache = True
            return result

        endpoint = f"{_API_BASE}/v1/videos/search" if kind == "video" else f"{_API_BASE}/v1/search"
        params: dict[str, str | int] = {"query": query, "per_page": per_page}
        if orientation:
            params["orientation"] = orientation

        try:
            resp = request_with_retry(
                lambda: requests.get(
                    endpoint,
                    params=params,
                    headers={"Authorization": api_key},
                    proxies=self._proxies_dict(),
                    timeout=15,
                ),
                label="pexels",
            )
        except requests.RequestException as exc:
            raise PexelsError(f"network error: {exc}") from exc

        if resp.status_code == 429:
            retry_after = resp.headers.get("Retry-After", "未知")
            raise PexelsError(
                f"Pexels 限流 (429) — 免费层 200 req/hr 已撞；Retry-After: {retry_after}s。"
                f"建议升级 Pro 或等下一小时窗口。"
            )
        if resp.status_code >= 500:
            raise PexelsError(f"server error: {resp.status_code}")
        if resp.status_code != 200:
            raise PexelsError(f"unexpected status: {resp.status_code} — {resp.text[:200]}")

        data = resp.json()
        result = _parse_search_response(query, kind, data)
        self._query_cache[cache_key] = (now, result)
        return result

    def download(self, media: PexelsMedia, prefer: Literal["original", "medium"] = "medium") -> Path:
        if self._cache_dir is None:
            raise PexelsError("cache_dir not configured; cannot download")

        url = media.src_original if prefer == "original" else media.src_medium
        if not url:
            url = media.src_thumb  # 最后兜底

        # 缓存文件名：<media_id>_<prefer>.<ext>
        ext = _infer_ext_from_url(url)
        filename = f"{media.kind}_{media.id}_{prefer}{ext}"
        cache_path = self._cache_dir / filename

        # 先快速无锁检查；命中直接返回。
        if cache_path.exists():
            cache_path.touch()
            return cache_path

        # 加 per-URL 锁，防并发下载同一文件浪费带宽 + tmp 文件竞争。
        with self._lock_for(filename):
            # 锁内 double-check：可能其它线程已下完。
            if cache_path.exists():
                cache_path.touch()
                return cache_path

            # tmp 文件名带 uuid 防多进程同时下载也不冲突（理论上 lock 保证
            # 单进程内独占，但跨进程 / 跨 worker 仍需要 uuid 兜底）。
            tmp_path = cache_path.with_suffix(cache_path.suffix + f".tmp.{uuid.uuid4().hex[:8]}")
            try:
                with requests.get(url, stream=True, timeout=60, proxies=self._proxies_dict()) as resp:
                    resp.raise_for_status()
                    with tmp_path.open("wb") as f:
                        for chunk in resp.iter_content(chunk_size=64 * 1024):
                            if chunk:
                                f.write(chunk)
                # 跨进程 race 兜底：若 cache_path 已经存在（其它进程刚写完）
                # 我们就放弃自己的 tmp，避免 race overwrite。
                if cache_path.exists():
                    self._safe_unlink(tmp_path)
                    cache_path.touch()
                    return cache_path
                tmp_path.replace(cache_path)
            except requests.RequestException as exc:
                self._safe_unlink(tmp_path)
                raise PexelsError(f"download failed: {exc}") from exc
            except OSError as exc:
                # 磁盘满 / ReadOnly fs / PermissionError 等 — 统一 wrap
                self._safe_unlink(tmp_path)
                raise PexelsError(f"cache write failed (disk full or read-only?): {exc}") from exc
            except Exception:
                self._safe_unlink(tmp_path)
                raise

        self._evict_if_over_limit()
        return cache_path

    # ── private ────────────────────────────────────────────────────

    def _cache_key(
        self,
        query: str,
        kind: PexelsMediaKind,
        per_page: int,
        orientation: str | None,
    ) -> str:
        raw = f"{kind}|{query}|{per_page}|{orientation or ''}"
        return hashlib.sha1(raw.encode("utf-8")).hexdigest()

    def _proxies_dict(self) -> dict[str, str] | None:
        if not self._proxy:
            return None
        return {"http": self._proxy, "https": self._proxy}

    @staticmethod
    def _safe_unlink(p: Path) -> None:
        """unlink 失败不抛（已经是 cleanup 路径，再抛掩盖原 error）。"""
        try:
            p.unlink(missing_ok=True)
        except OSError:
            pass

    def _evict_if_over_limit(self) -> None:
        """LRU 驱逐：超 max_bytes 时按 mtime 升序删到 80% 上限（共享实现）。"""
        evict_cache_dir_to_limit(self._cache_dir, self._cache_max_bytes, label="pexels")


def _parse_search_response(query: str, kind: PexelsMediaKind, data: dict[str, Any]) -> PexelsSearchResult:
    """把 Pexels 响应映射成 PexelsMedia 列表。"""
    items: list[PexelsMedia] = []
    if kind == "video":
        videos = cast(list[dict[str, Any]], data.get("videos", []))
        for v in videos:
            # 选 hd 文件作 original，sd 作 medium
            files = cast(list[dict[str, Any]], v.get("video_files", []))
            hd = next((f for f in files if f.get("quality") == "hd"), None)
            sd = next((f for f in files if f.get("quality") == "sd"), None)
            pictures = cast(list[dict[str, Any]], v.get("video_pictures", []))
            user = cast(dict[str, Any], v.get("user") or {})
            best = hd or sd or {}
            medium_pick = sd or hd or {}
            items.append(PexelsMedia(
                id=cast(int, v["id"]), kind="video",
                width=cast(int, v.get("width", 0)),
                height=cast(int, v.get("height", 0)),
                url=cast(str, v.get("url", "")),
                photographer=cast(str, user.get("name", "")),
                photographer_url=cast(str, user.get("url", "")),
                src_original=cast(str, best.get("link", "")),
                src_medium=cast(str, medium_pick.get("link", "")),
                src_thumb=cast(str, pictures[0]["picture"]) if pictures else "",
                duration_sec=cast(float | None, v.get("duration")),
            ))
    else:
        photos = cast(list[dict[str, Any]], data.get("photos", []))
        for p in photos:
            src = cast(dict[str, Any], p.get("src") or {})
            large = cast(str, src.get("large", ""))
            medium = cast(str, src.get("medium", ""))
            tiny = cast(str, src.get("tiny", ""))
            small = cast(str, src.get("small", ""))
            items.append(PexelsMedia(
                id=cast(int, p["id"]), kind="photo",
                width=cast(int, p.get("width", 0)),
                height=cast(int, p.get("height", 0)),
                url=cast(str, p.get("url", "")),
                photographer=cast(str, p.get("photographer", "")),
                photographer_url=cast(str, p.get("photographer_url", "")),
                src_original=cast(str, src.get("original", "")),
                src_medium=large or medium,
                src_thumb=tiny or small,
            ))
    return PexelsSearchResult(
        query=query,
        media=items,
        total_results=cast(int, data.get("total_results", len(items))),
        next_page=cast(str | None, data.get("next_page")),
    )


def _infer_ext_from_url(url: str) -> str:
    """从 URL 推扩展名。Pexels 直链都有规整的 .jpg / .mp4 后缀。"""
    for ext in (".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp"):
        if ext in url.lower():
            return ext
    return ".bin"
