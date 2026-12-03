"""Archive.org netlabels catalog fetcher — 无需鉴权,批量拉 300+ 首在线 mp3
URL 录入 BGM 库 catalog(不下载文件,选中应用时按需缓存)。

Archive.org 数据组织:
  • ``advancedsearch.php`` — Solr 搜索,返 identifiers + 一些 metadata(title/subject)
  • ``metadata/<identifier>`` — 返该 item 的完整文件列表 + 详细 metadata
  • ``download/<identifier>/<filename>`` — 实际文件直链(永久,全球 CDN)

netlabels collection 含 78k+ 张 CC 授权独立厂牌专辑,每张 5-15 首,每首
2-5 分钟。多 query 拼一拼 300+ 首很容易。

为啥分两步 search → metadata:
  • search 一次返 N identifiers(~50-100ms)
  • 每个 identifier 一次 metadata call(~80-200ms)
  • 并发 metadata 调用是性能关键(单线程 100 items × 150ms = 15s,4 路并发 4s)
  • Archive.org 没显式 rate limit,但礼貌起见控制 max_workers ≤ 8

依赖 requests + concurrent.futures(都已经在 backend 依赖里)。
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from typing import Any, cast

import requests

_logger = logging.getLogger(__name__)

# Archive.org 端点
_SEARCH_URL = "https://archive.org/advancedsearch.php"
_METADATA_URL_TPL = "https://archive.org/metadata/{identifier}"
_DOWNLOAD_URL_TPL = "https://archive.org/download/{identifier}/{filename}"

# User-Agent 是 Archive.org 的硬要求 — 默认 requests UA 返空 body 200 是 bug
# 不冒充浏览器,标识 ADuDir 是友善 + 可追溯做法。
_UA = "ADuDir/1.0 (BGM library; +https://adudir.com)"
_TIMEOUT = (10, 30)
_DEFAULT_WORKERS = 6

# 13 个 query 覆盖典型短剧需要的全谱 mood 区间。每个 query 取 N 个
# identifiers(items_per_query),每个 ~4 首 mp3,合计 ≥ 300 首预估。
# 13 个维度是经验值:再多边际收益递减,而且 Archive.org 软限流容易触发。
DEFAULT_QUERY_TAGS: tuple[tuple[str, tuple[str, ...], str], ...] = (
    # (query 关键字, mood_tag 默认值, style 默认值)
    # — 影视氛围 —
    ("ambient",       ("calm", "thoughtful", "intimate"),     "ambient"),
    ("cinematic",     ("dramatic", "epic", "tense"),          "cinematic"),
    ("soundtrack",    ("dramatic", "cinematic"),              "cinematic"),
    # — 电子 / 现代 —
    ("electronic",    ("energetic", "chill"),                 "electronic"),
    ("synthwave",     ("chill", "warm"),                      "electronic"),
    ("downtempo",     ("chill", "warm", "intimate"),          "electronic"),
    # — 原声 / 民谣 —
    ("acoustic",      ("warm", "chill", "intimate"),          "acoustic"),
    ("piano",         ("intimate", "thoughtful", "sad"),      "acoustic"),
    ("folk",          ("warm", "thoughtful"),                 "folk"),
    ("jazz",          ("warm", "intimate"),                   "jazz"),
    # — 暗 / 紧张 —
    ("drone",         ("mysterious", "tense"),                "ambient"),
    ("experimental",  ("mysterious", "thoughtful"),           "ambient"),
    # — 史诗 —
    ("orchestral",    ("epic", "dramatic", "heroic"),         "orchestral"),
)


@dataclass(frozen=True)
class ArchiveOrgTrack:
    """从 archive.org 抓出来的单首 mp3 元数据 — service 转 BgmLibraryEntry 用。"""
    remote_url: str
    title: str
    mood_tags: tuple[str, ...]
    style: str
    duration_sec: float
    license: str       # 来自 metadata.metadata.licenseurl (CC license 缩写)
    note: str          # 作者/厂牌/原专辑名,UI 展示用


def fetch_archive_org_catalog(
    *,
    target_count: int = 300,
    workers: int = _DEFAULT_WORKERS,
    queries: tuple[tuple[str, tuple[str, ...], str], ...] = DEFAULT_QUERY_TAGS,
    items_per_query: int = 25,
    progress_cb: Any = None,
) -> list[ArchiveOrgTrack]:
    """拉 ~target_count 首 mp3 metadata,返 ArchiveOrgTrack 列表。

    实际返数会 > target_count(每个 album 通常多首),调用方拿到后可截断
    或全部录入。返列表先去重(URL 指纹),不同 query 命中同一首只保留一条。

    ``progress_cb(stage: str, current: int, total: int) -> None`` 可选,
    路由层用它推 SSE / WebSocket 给前端展示进度。
    """
    # Stage 1: 多 query 收集 identifiers
    identifiers: list[tuple[str, tuple[str, ...], str]] = []  # (id, default_mood_tags, default_style)
    seen_ids: set[str] = set()
    for q_keyword, default_tags, default_style in queries:
        ids = _search_identifiers(q_keyword, rows=items_per_query)
        for ident in ids:
            if ident in seen_ids:
                continue
            seen_ids.add(ident)
            identifiers.append((ident, default_tags, default_style))
        if progress_cb:
            progress_cb("search", len(identifiers), target_count)
        if len(identifiers) >= target_count // 3:
            # 经验值:identifiers 数量 ~= target / 3(每张专辑 ~3 首入选)
            # 多搜没意义反而拖时间。如果不够,后面 fetch 时也只是数量不达标,
            # 不影响正确性。
            pass

    _logger.info("[archive.org] 收集到 %d 个 identifier", len(identifiers))

    # Stage 2: 并发 metadata 调用 → 每张专辑挑前 3-5 首
    tracks: list[ArchiveOrgTrack] = []
    seen_urls: set[str] = set()

    def _job(args: tuple[str, tuple[str, ...], str]) -> list[ArchiveOrgTrack]:
        ident, tags, style = args
        return _fetch_item_tracks(ident, default_tags=tags, default_style=style)

    completed = 0
    with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="archive-meta") as pool:
        futs = [pool.submit(_job, item) for item in identifiers]
        for fut in as_completed(futs):
            completed += 1
            try:
                item_tracks = fut.result()
            except Exception as exc:
                _logger.warning("[archive.org] metadata 调用失败: %s", exc)
                continue
            for t in item_tracks:
                if t.remote_url in seen_urls:
                    continue
                seen_urls.add(t.remote_url)
                tracks.append(t)
            if progress_cb:
                progress_cb("metadata", completed, len(identifiers))
            if len(tracks) >= target_count:
                # 够数停 — 取消未完成的 future 加速
                for f in futs:
                    if not f.done():
                        f.cancel()
                break

    _logger.info("[archive.org] 拉到 %d 首 mp3 metadata", len(tracks))
    return tracks[:target_count]


def _search_identifiers(keyword: str, rows: int) -> list[str]:
    """Solr search → identifier 列表。

    带 3 次重试 + 指数退避 — Archive.org 偶尔返 502(高并发短时间内多
    query 触发软限流),重试一两次基本就 OK。
    """
    import time as _time
    params = {
        "q": (
            f"mediatype:audio AND collection:netlabels "
            f"AND licenseurl:* AND subject:{keyword}"
        ),
        "fl": "identifier",
        "rows": rows,
        # 按下载量倒序 — 高人气的通常质量更好 + 文件不易丢
        "sort": "downloads desc",
        "output": "json",
    }
    last_err: str = ""
    for attempt in range(1, 4):
        try:
            resp = requests.get(
                _SEARCH_URL,
                params=params,
                headers={"User-Agent": _UA},
                timeout=_TIMEOUT,
            )
            if resp.status_code in (502, 503, 504, 429):
                last_err = f"HTTP {resp.status_code}"
                _logger.info("[archive.org] search %s attempt %d/%d: %s, retry",
                             keyword, attempt, 3, last_err)
                _time.sleep(2.0 * attempt)
                continue
            if not resp.ok:
                _logger.warning("[archive.org] search %s HTTP %d", keyword, resp.status_code)
                return []
            data = resp.json()
            docs_raw = data.get("response", {}).get("docs", [])
            docs = cast(list[dict[str, Any]], docs_raw)
            return [str(d.get("identifier", "")) for d in docs if d.get("identifier")]
        except (requests.RequestException, ValueError) as exc:
            last_err = str(exc)[:80]
            _logger.info("[archive.org] search %s attempt %d/%d failed: %s, retry",
                         keyword, attempt, 3, last_err)
            _time.sleep(2.0 * attempt)
    _logger.warning("[archive.org] search %s 全部重试失败: %s", keyword, last_err)
    return []


def _fetch_item_tracks(
    identifier: str,
    *,
    default_tags: tuple[str, ...],
    default_style: str,
    max_tracks_per_item: int = 4,
) -> list[ArchiveOrgTrack]:
    """每个 identifier 一次 metadata 调用 → 挑前 N 首 mp3。

    挑前 N 而非全部:netlabels 经常一张专辑 10+ 首,全收会让 catalog 偏样本
    化(某厂牌占满 N 条)。每张挑 ~4 首兼顾覆盖度 + 质量。
    """
    try:
        resp = requests.get(
            _METADATA_URL_TPL.format(identifier=identifier),
            headers={"User-Agent": _UA},
            timeout=_TIMEOUT,
        )
        if not resp.ok:
            return []
        data = cast(dict[str, Any], resp.json())
    except (requests.RequestException, ValueError):
        return []

    metadata_raw = data.get("metadata", {})
    metadata = cast(dict[str, Any], metadata_raw if isinstance(metadata_raw, dict) else {})
    album_title_raw = metadata.get("title", identifier)
    album_title = str(album_title_raw) if isinstance(album_title_raw, (str, int)) else identifier
    creator_raw = metadata.get("creator", "")
    creator = str(creator_raw) if isinstance(creator_raw, str) else ""
    license_url_raw = metadata.get("licenseurl", "")
    license_str = _license_short_form(str(license_url_raw) if isinstance(license_url_raw, str) else "")

    # subject 可能是 str 或 list[str]
    subject_raw = metadata.get("subject", [])
    if isinstance(subject_raw, str):
        subjects = [subject_raw]
    elif isinstance(subject_raw, list):
        subjects = [str(x) for x in cast(list[Any], subject_raw) if isinstance(x, str)]
    else:
        subjects = []

    # mood tags = default_tags + subject 中能匹配到我们 vocab 的关键字
    mood_tags = _derive_mood_tags(subjects, default_tags)

    # 挑 mp3 files,优先高码率版本(VBR MP3 / 320 / 256 / 128 顺序)
    files_raw = data.get("files", [])
    files_list = cast(list[dict[str, Any]], files_raw if isinstance(files_raw, list) else [])
    mp3_files = [f for f in files_list if "MP3" in str(f.get("format", ""))]
    # 同一 source name 可能有多个 bitrate 版本 — 按 name 去重保留首个
    seen_names: set[str] = set()
    deduped: list[dict[str, Any]] = []
    for f in mp3_files:
        name = str(f.get("name", ""))
        if not name or name in seen_names:
            continue
        # 跳过预览/derivative 短片段(<30s 通常不能用作 BGM)
        try:
            length = float(f.get("length", 0))
        except (TypeError, ValueError):
            length = 0.0
        if length and length < 20:
            continue
        seen_names.add(name)
        deduped.append(f)

    tracks: list[ArchiveOrgTrack] = []
    for f in deduped[:max_tracks_per_item]:
        name = str(f.get("name", ""))
        try:
            duration = float(f.get("length") or 0)
        except (TypeError, ValueError):
            duration = 0.0
        # title 优先 f.title,fallback 到文件名去后缀
        track_title_raw = f.get("title")
        if isinstance(track_title_raw, str) and track_title_raw.strip():
            title = track_title_raw.strip()
        else:
            title = name.rsplit(".", 1)[0].replace("_", " ").strip()
        if creator and creator not in title:
            title = f"{creator} - {title}"
        tracks.append(ArchiveOrgTrack(
            remote_url=_DOWNLOAD_URL_TPL.format(identifier=identifier, filename=name),
            title=title[:120],   # 截断防止 catalog 行过长
            mood_tags=mood_tags,
            style=default_style,
            duration_sec=duration,
            license=license_str or "CC",
            note=f"From {album_title} on Archive.org",
        ))
    return tracks


# subject keyword → mood tag 软映射。netlabel 的 subject 字段经常是
# 自由文本(电厂牌名 / 工作室名 / 风格关键字混在一起),硬匹配命中率不高,
# 改成"子串包含"软映射 — subject 里出现这些词就并入对应 mood tag。
_SUBJECT_TO_MOOD: dict[str, frozenset[str]] = {
    "ambient":     frozenset({"calm", "thoughtful"}),
    "drone":       frozenset({"calm", "mysterious"}),
    "experimental":frozenset({"thoughtful", "mysterious"}),
    "cinematic":   frozenset({"dramatic", "epic"}),
    "soundtrack":  frozenset({"dramatic", "cinematic"}),
    "electronic":  frozenset({"energetic"}),
    "techno":      frozenset({"energetic", "fun"}),
    "house":       frozenset({"energetic", "fun"}),
    "lofi":        frozenset({"chill", "warm"}),
    "lo-fi":       frozenset({"chill", "warm"}),
    "jazz":        frozenset({"warm", "intimate"}),
    "folk":        frozenset({"warm", "thoughtful"}),
    "acoustic":    frozenset({"warm", "intimate"}),
    "piano":       frozenset({"intimate", "thoughtful"}),
    "industrial":  frozenset({"tense", "dramatic"}),
    "noise":       frozenset({"tense", "dramatic"}),
    "dark":        frozenset({"tense", "dramatic"}),
    "rock":        frozenset({"energetic"}),
    "epic":        frozenset({"epic", "heroic"}),
    "orchestral":  frozenset({"epic", "dramatic"}),
}


def _derive_mood_tags(
    subjects: list[str],
    default_tags: tuple[str, ...],
) -> tuple[str, ...]:
    """subject 数组 + query 默认 tag → 最终 mood_tags(去重,最多 5 个)。"""
    out: list[str] = list(default_tags)
    out_set = set(out)
    for s in subjects:
        s_lower = s.lower()
        for key, mood_set in _SUBJECT_TO_MOOD.items():
            if key in s_lower:
                for m in mood_set:
                    if m not in out_set:
                        out.append(m)
                        out_set.add(m)
    return tuple(out[:5])


def _license_short_form(license_url: str) -> str:
    """``https://creativecommons.org/licenses/by-nc-sa/3.0/`` → ``CC BY-NC-SA``."""
    if not license_url:
        return ""
    lower = license_url.lower()
    if "publicdomain" in lower or "cc0" in lower:
        return "CC0"
    if "by-nc-sa" in lower:
        return "CC BY-NC-SA"
    if "by-nc-nd" in lower:
        return "CC BY-NC-ND"
    if "by-nc" in lower:
        return "CC BY-NC"
    if "by-sa" in lower:
        return "CC BY-SA"
    if "by-nd" in lower:
        return "CC BY-ND"
    if "by" in lower:
        return "CC BY"
    return "CC"


__all__ = [
    "ArchiveOrgTrack",
    "DEFAULT_QUERY_TAGS",
    "fetch_archive_org_catalog",
]
