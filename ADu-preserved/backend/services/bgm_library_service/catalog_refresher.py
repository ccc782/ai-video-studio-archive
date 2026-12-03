"""多源 catalog 采集 + 校验 + 整合 — 由管理员侧 CLI 跑,产出
``curated_catalog.json``,客户端启动时自动 ingest。

来源策略(多源冗余,单源 down 不影响整体):
  1. Archive.org netlabels — 78k+ CC 授权专辑,无鉴权,海量但需筛选
  2. OpenGameArt CC0 collections — 200+ 影视/游戏 BGM,质量较稳
  3. (后续可扩) Free Music Archive / Tribe of Noise / Pixabay scrape

为啥不在运行时拉:
  • 拉取慢(metadata 调用 + 校验 60-120s)
  • 用户每次开 modal 都拉 → 体验灾难
  • 链接失效在生成 catalog 时一次性过滤,运行时只读 JSON 几毫秒

产出 schema(curated_catalog.json):
  {
    "version": 1,                ← 版本号,客户端按这个决定是否 ingest 新条目
    "generated_at": 1730000000,
    "entries": [
      {
        "id": "bgm_xxx12345abcd",
        "title": "Track Name",
        "remote_url": "https://archive.org/download/...",
        "mood_tags": ["calm", "warm"],
        "style": "ambient",
        "bpm": null,
        "duration_sec": 124.5,
        "license": "CC BY",
        "note": "From album X on Archive.org",
        "source": "archive_org"   ← 源标识,UI 可按源分组
      },
      ...
    ]
  }
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from dataclasses import dataclass
from typing import Callable

from services.fs_utils import atomic_write_text

_logger = logging.getLogger(__name__)


@dataclass
class CuratedEntry:
    """curated_catalog.json 里的单条 entry。比 BgmLibraryEntry 少
    ``filename`` 字段(curated 全是 remote 模式),多 ``source`` 字段。"""
    id: str
    title: str
    remote_url: str
    mood_tags: list[str]
    style: str
    bpm: int | None
    duration_sec: float
    license: str
    note: str
    source: str   # "archive_org" / "opengameart" / etc.


def refresh_catalog(
    *,
    target_per_source: int = 200,
    validate: bool = True,
    progress_cb: Callable[[str, int, int], None] | None = None,
) -> list[CuratedEntry]:
    """跑所有 fetcher → 合并 → 去重 → URL 校验 → 返净化后的 entry 列表。

    Args:
        target_per_source: 每个源的目标拉取数。多源加起来 + 校验后剩下的
            常远 ≥ 300(单源失效不影响)。
        validate: 是否校验 URL 有效性。False 时跳过(开发用);生产应当 True。
        progress_cb: ``(stage: str, current: int, total: int) -> None``,
            CLI 用来打进度。stage 可能是 "fetch:archive_org" / "validate" / "dedup"。
    """
    all_entries: list[CuratedEntry] = []

    # ── 源 1: Archive.org netlabels ──────────────────────────────
    try:
        from services.bgm_library_service.archive_org_fetcher import (
            fetch_archive_org_catalog,
        )

        def _archive_progress(stage: str, cur: int, tot: int) -> None:
            if progress_cb:
                progress_cb(f"fetch:archive_org:{stage}", cur, tot)

        archive_tracks = fetch_archive_org_catalog(
            target_count=target_per_source,
            progress_cb=_archive_progress,
        )
        for tr in archive_tracks:
            all_entries.append(CuratedEntry(
                id=_mint_remote_id(tr.remote_url),
                title=tr.title,
                remote_url=tr.remote_url,
                mood_tags=list(tr.mood_tags),
                style=tr.style,
                bpm=None,
                duration_sec=tr.duration_sec,
                license=tr.license,
                note=tr.note,
                source="archive_org",
            ))
        _logger.info("[refresher] archive_org: %d entries", len(archive_tracks))
    except Exception as exc:
        _logger.warning("[refresher] archive_org failed: %s", exc)

    # ── 源 2: OpenGameArt CC0(已确认的 URL 列表)──────────────
    # 直链已在 seed_packs.py 里 curate 过,这里复用 — 这样保证至少 11 首
    # 高质量 CC0 即使 archive.org 全挂也能用作 fallback。
    try:
        from services.bgm_library_service.seed_packs import OPENGAMEART_CC0_PACK
        for tr in OPENGAMEART_CC0_PACK:
            all_entries.append(CuratedEntry(
                id=_mint_remote_id(tr.url),
                title=tr.title,
                remote_url=tr.url,
                mood_tags=list(tr.mood_tags),
                style=tr.style,
                bpm=tr.bpm,
                duration_sec=0.0,   # OpenGameArt 没有 duration metadata 顺便就拿
                license=tr.license,
                note=tr.note + (f" — {tr.attribution}" if tr.attribution else ""),
                source="opengameart",
            ))
        _logger.info("[refresher] opengameart: %d entries", len(OPENGAMEART_CC0_PACK))
    except Exception as exc:
        _logger.warning("[refresher] opengameart failed: %s", exc)

    # ── 源 3: Freesound CC0 music(scripts/fetch_freesound_seeds.py 预生成)──
    # preview-hq-mp3 公开 CDN、app 免 token 懒下载。大幅扩充 BGM 情绪覆盖。
    try:
        import json as _json
        from pathlib import Path as _Path
        from typing import Any as _Any, cast as _cast
        fs_path = _Path(__file__).resolve().parent / "freesound_bgm_seeds.json"
        if fs_path.exists():
            _doc = _cast("dict[str, _Any]", _json.loads(fs_path.read_text()))
            fs_entries = _cast("list[dict[str, _Any]]", _doc.get("entries") or [])
            for tr in fs_entries:
                ru = str(tr.get("remote_url") or "")
                if not ru:
                    continue
                all_entries.append(CuratedEntry(
                    id=_mint_remote_id(ru),
                    title=str(tr.get("title") or ""),
                    remote_url=ru,
                    mood_tags=list(tr.get("mood_tags") or []),
                    style=str(tr.get("style") or ""),
                    bpm=tr.get("bpm"),
                    duration_sec=float(tr.get("duration_sec") or 0.0),
                    license=str(tr.get("license") or "CC0"),
                    note=str(tr.get("note") or ""),
                    source="freesound",
                ))
            _logger.info("[refresher] freesound: %d entries", len(fs_entries))
    except Exception as exc:
        _logger.warning("[refresher] freesound failed: %s", exc)

    # ── 去重(同 URL 取首条)──────────────────────────────────
    seen_urls: set[str] = set()
    deduped: list[CuratedEntry] = []
    for e in all_entries:
        if e.remote_url in seen_urls:
            continue
        seen_urls.add(e.remote_url)
        deduped.append(e)
    _logger.info("[refresher] dedup: %d → %d", len(all_entries), len(deduped))

    # ── URL 校验 ─────────────────────────────────────────────
    if not validate:
        return deduped

    from services.bgm_library_service.url_validator import validate_urls_concurrent
    urls = [e.remote_url for e in deduped]
    check_results = validate_urls_concurrent(urls, progress_cb=progress_cb)
    valid: list[CuratedEntry] = []
    dropped_reasons: dict[str, int] = {}
    for e in deduped:
        result = check_results.get(e.remote_url)
        if result is not None and result.ok:
            valid.append(e)
        else:
            reason = (result.error if result else "no result") or "unknown"
            # 归类计数 — log 友好
            key = reason[:30]
            dropped_reasons[key] = dropped_reasons.get(key, 0) + 1
    _logger.info(
        "[refresher] validate: %d → %d (dropped %d). top drop reasons: %s",
        len(deduped), len(valid), len(deduped) - len(valid),
        sorted(dropped_reasons.items(), key=lambda kv: -kv[1])[:5],
    )
    return valid


def _mint_remote_id(remote_url: str) -> str:
    """跟 BgmLibraryServiceImpl.add_remote_entry 同一个 id mint 规则,
    保证后端 ingest 时 id 一致(去重判定准确)。"""
    digest = hashlib.sha1(remote_url.encode("utf-8")).hexdigest()[:12]
    return f"bgm_{digest}"


def write_catalog_json(
    entries: list[CuratedEntry],
    *,
    out_path: str,
    version: int,
) -> None:
    """写 catalog JSON。原子写(.tmp → rename)避免半途 crash 损坏文件。"""
    payload = {
        "version": version,
        "generated_at": int(time.time()),
        "entries": [
            {
                "id": e.id,
                "title": e.title,
                "remote_url": e.remote_url,
                "mood_tags": e.mood_tags,
                "style": e.style,
                "bpm": e.bpm,
                "duration_sec": e.duration_sec,
                "license": e.license,
                "note": e.note,
                "source": e.source,
            }
            for e in entries
        ],
    }
    atomic_write_text(out_path, json.dumps(payload, ensure_ascii=False, indent=2))
    _logger.info("[refresher] wrote %d entries to %s (version=%d)", len(entries), out_path, version)


__all__ = ["CuratedEntry", "refresh_catalog", "write_catalog_json"]
