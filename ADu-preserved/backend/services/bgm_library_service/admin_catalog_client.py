"""adudir.com BGM catalog 客户端 — 拉服务端维护的音乐库元数据。

架构:
  • 服务端真相:adudir.com /api/bgm-catalog/list 返当前 catalog
  • 客户端缓存:app_data_root() / cache / bgm-catalog.json,24h TTL
  • 启动时 sync-or-cache:有缓存且未过期 → 直接用;否则后台拉一次
  • 在线失败:用 stale cache 继续工作(BGM 推荐仍能跑),后台重试

文件流(/api/bgm-catalog/file/{id}):
  • adudir.com 收到 → 优先 sendfile local_path
  • local_path 空 → 302 redirect 到 remote_url (Archive.org / OpenGameArt)
  • 客户端 ensure_local 跟随 redirect 把文件落到本地 bgm-library/<id>.mp3,
    后续秒命中跟之前模式相同

为啥这层叫 client(不是 fetcher):
  • fetcher 是单次离线脚本(管理员发版前跑),把数据写进 adudir.com DB
  • client 是运行时(用户机器),从 adudir.com 拉给用户用
  • 完全不同的生命周期 + 调用者
"""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any, cast
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

_DEFAULT_ADMIN_BASE = "https://adudir.com/api"
_CACHE_TTL_SECONDS = 24 * 3600   # 24 小时
_FETCH_TIMEOUT = 15
_UA = "ADuDir/1.0 (BGM catalog client)"


@dataclass(frozen=True)
class CatalogEntryRemote:
    """admin-panel /api/bgm-catalog/list 返的每条 entry 的客户端镜像。"""
    id: str
    title: str
    remote_url: str
    mood_tags: list[str]
    style: str
    bpm: int | None
    duration_sec: float
    license: str
    note: str
    source: str
    # 服务端给的相对 URL,例 ``/api/bgm-catalog/file/bgm_xxx``,客户端
    # 拼上 _DEFAULT_ADMIN_BASE (去 /api)。ensure_local() 跟随 302 拉文件
    relative_url: str


def fetch_catalog_from_admin(
    *,
    base: str | None = None,
    timeout: int = _FETCH_TIMEOUT,
) -> list[CatalogEntryRemote]:
    """拉 adudir.com 全 catalog 一次。失败抛 RuntimeError。

    返列表已按 service 端排序(id asc),客户端按需 re-sort / filter。
    """
    base_url = (base or os.environ.get("ADUDIR_ADMIN_BASE") or _DEFAULT_ADMIN_BASE).rstrip("/")
    url = f"{base_url}/bgm-catalog/list"
    req = urllib.request.Request(url, headers={
        "Accept": "application/json",
        "User-Agent": _UA,
    })
    try:
        with home_urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"BGM catalog fetch HTTP {exc.code}: {exc.reason}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"BGM catalog 不可达: {exc.reason}") from exc

    try:
        data: dict[str, Any] = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"BGM catalog 响应非 JSON: {exc}") from exc

    entries_raw = data.get("entries", [])
    if not isinstance(entries_raw, list):
        raise RuntimeError(f"BGM catalog 响应 schema 错: entries 应为 list")

    out: list[CatalogEntryRemote] = []
    for d in cast(list[Any], entries_raw):
        if not isinstance(d, dict):
            continue
        d = cast(dict[str, Any], d)
        try:
            tags = cast(Any, d.get("mood_tags") or [])
            if not isinstance(tags, list):
                tags = []
            out.append(CatalogEntryRemote(
                id=str(d.get("id", "")),
                title=str(d.get("title", "")),
                remote_url=str(d.get("remote_url", "")),
                mood_tags=[str(t) for t in cast(list[Any], tags) if isinstance(t, str)],
                style=str(d.get("style", "")),
                bpm=(int(d["bpm"]) if d.get("bpm") else None),
                duration_sec=float(d.get("duration_sec") or 0.0),
                license=str(d.get("license", "CC")),
                note=str(d.get("note", "")),
                source=str(d.get("source", "")),
                relative_url=str(d.get("url", "")),
            ))
        except (TypeError, ValueError):
            continue
    _logger.info("[bgm-catalog-client] fetched %d entries from %s", len(out), url)
    return out


def get_or_fetch_catalog(
    *,
    cache_path: Path,
    base: str | None = None,
    force_refresh: bool = False,
) -> list[CatalogEntryRemote]:
    """启动 / 用户开 modal 时调用 — 缓存优先,过期后台 refresh。

    Args:
        cache_path: 缓存 JSON 落盘位置(app_data_root/cache/bgm-catalog.json)
        force_refresh: 跳过缓存,强制 fetch(管理员"立即同步"按钮用)
    """
    # 1. 检查缓存
    if not force_refresh and cache_path.is_file():
        try:
            stat = cache_path.stat()
            age = time.time() - stat.st_mtime
            if age < _CACHE_TTL_SECONDS:
                cached_raw = cache_path.read_text(encoding="utf-8")
                cached_data = json.loads(cached_raw)
                entries = _decode_cache(cached_data)
                _logger.info(
                    "[bgm-catalog-client] cache hit age=%.0fs entries=%d",
                    age, len(entries),
                )
                return entries
        except (OSError, json.JSONDecodeError, KeyError, TypeError) as exc:
            _logger.warning("[bgm-catalog-client] 读缓存失败: %s,重新 fetch", exc)

    # 2. fetch + 写缓存
    try:
        entries = fetch_catalog_from_admin(base=base)
    except Exception as exc:
        # 网络失败 — 尝试用 stale cache 兜底(不阻断 BGM 推荐功能)
        if cache_path.is_file():
            try:
                cached_data = json.loads(cache_path.read_text(encoding="utf-8"))
                entries = _decode_cache(cached_data)
                _logger.warning(
                    "[bgm-catalog-client] fetch 失败 (%s),用 stale cache 兜底 entries=%d",
                    exc, len(entries),
                )
                return entries
            except Exception:
                pass
        raise

    # 写缓存 — 原子写
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = cache_path.with_suffix(cache_path.suffix + ".tmp")
        tmp.write_text(json.dumps({
            "fetched_at": int(time.time()),
            "entries": [
                {
                    "id": e.id, "title": e.title, "remote_url": e.remote_url,
                    "mood_tags": e.mood_tags, "style": e.style, "bpm": e.bpm,
                    "duration_sec": e.duration_sec, "license": e.license,
                    "note": e.note, "source": e.source, "url": e.relative_url,
                }
                for e in entries
            ],
        }, ensure_ascii=False, indent=None), encoding="utf-8")
        tmp.replace(cache_path)
    except OSError as exc:
        _logger.warning("[bgm-catalog-client] 缓存写失败,内存数据仍可用: %s", exc)

    return entries


def _decode_cache(data: dict[str, Any]) -> list[CatalogEntryRemote]:
    entries_raw = data.get("entries", [])
    if not isinstance(entries_raw, list):
        raise KeyError("cache schema: entries missing")
    out: list[CatalogEntryRemote] = []
    for d in cast(list[Any], entries_raw):
        if not isinstance(d, dict):
            continue
        d = cast(dict[str, Any], d)
        tags = cast(Any, d.get("mood_tags") or [])
        out.append(CatalogEntryRemote(
            id=str(d.get("id", "")),
            title=str(d.get("title", "")),
            remote_url=str(d.get("remote_url", "")),
            mood_tags=[str(t) for t in tags if isinstance(t, str)],
            style=str(d.get("style", "")),
            bpm=(int(d["bpm"]) if d.get("bpm") else None),
            duration_sec=float(d.get("duration_sec") or 0.0),
            license=str(d.get("license", "CC")),
            note=str(d.get("note", "")),
            source=str(d.get("source", "")),
            relative_url=str(d.get("url", "")),
        ))
    return out


def admin_file_url(entry_id: str, *, base: str | None = None) -> str:
    """构造 adudir.com 上的 file URL — ensure_local 拉这个."""
    base_url = (base or os.environ.get("ADUDIR_ADMIN_BASE") or _DEFAULT_ADMIN_BASE).rstrip("/")
    return f"{base_url}/bgm-catalog/file/{entry_id}"


__all__ = [
    "CatalogEntryRemote",
    "admin_file_url",
    "fetch_catalog_from_admin",
    "get_or_fetch_catalog",
]
