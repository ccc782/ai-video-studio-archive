"""Real VideoIngestService — yt-dlp primary, two fallback routes.

Routes: yt-dlp (generic sites), fallback_a (vendored Evil0ctal crawler, free
but needs a fresh Douyin cookie), fallback_b (TikHub paid API, Douyin only;
needs the ``tikhub-api-key`` provider credential).
"""

from __future__ import annotations

import json as _json
import hashlib
import logging
import os as _os
import tempfile
import time
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any, assert_never, cast

from services.video_ingest_service.video_ingest_service import (
    IngestMetadata,
    IngestProgress,
    IngestResult,
    IngestRoute,
    IngestRouteConcrete,
    VideoIngestError,
)
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)


# Sites that need fresh cookies for the yt-dlp extractor. Mirrors PopCut's
# extract_video domain mapping so both download paths share the same cookie
# conventions (~/.popcut/cookies/<site>.txt and admin-panel shared cookies).
_SITE_DOMAINS: list[tuple[str, list[str]]] = [
    ("douyin", ["douyin.com", "iesdouyin.com"]),
    ("tiktok", ["tiktok.com"]),
    ("bilibili", ["bilibili.com", "b23.tv"]),
    ("kuaishou", ["kuaishou.com"]),
    ("xiaohongshu", ["xiaohongshu.com", "xhslink.com"]),
    ("youtube", ["youtube.com", "youtu.be"]),
]

_ADMIN_BASE = "https://adudir.com/api"
_COOKIE_CACHE: dict[tuple[str, str], tuple[str, float]] = {}
_COOKIE_CACHE_TTL = 300  # 5 minutes


def clear_admin_cookie_cache() -> None:
    """Drop authenticated site-cookie material on login/logout rotation."""
    _COOKIE_CACHE.clear()


def _match_site(url: str) -> str | None:
    for site, domains in _SITE_DOMAINS:
        if any(d in url for d in domains):
            return site
    return None


def _fetch_admin_cookie(site: str) -> str:
    """Fetch a shared cookie from the admin panel; cached for 5 min.

    Duplicates the minimal cookie-fetch helper from PopCut's handler to avoid
    a cross-package import cycle (services → handlers → state → app_handler → handlers).
    """
    import user_token

    user_access_token = user_token.get() or ""
    service_token = _os.environ.get("ADMIN_SERVICE_TOKEN", "").strip()
    if user_access_token:
        auth_marker = hashlib.sha256(user_access_token.encode()).hexdigest()[:16]
        url = f"{_ADMIN_BASE}/client/site-cookies/by-site/{site}"
        headers = {"Accept": "application/json", "Authorization": f"Bearer {user_access_token}"}
    elif service_token:
        auth_marker = hashlib.sha256(service_token.encode()).hexdigest()[:16]
        url = f"{_ADMIN_BASE}/site-cookies/by-site/{site}"
        headers = {"Accept": "application/json", "X-Service-Token": service_token}
    else:
        return ""

    cache_key = (site, auth_marker)
    now = time.monotonic()
    cached = _COOKIE_CACHE.get(cache_key)
    if cached and (now - cached[1]) < _COOKIE_CACHE_TTL:
        return cached[0]

    try:
        req = urllib.request.Request(url, headers=headers)
        with home_urlopen(req, timeout=10) as resp:
            data = cast(dict[str, Any], _json.loads(resp.read()))
            content = str(data.get("cookie_content", "")).strip()
            if content:
                _COOKIE_CACHE[cache_key] = (content, now)
            return content
    except Exception as exc:
        _logger.debug("[ingest] admin cookie fetch failed for %s: %s", site, exc)
        if cached:
            return cached[0]
        return ""


class VideoIngestServiceImpl:
    """Production VideoIngestService.

    Uses yt-dlp as the primary route; Douyin/TikTok skip it and go to the
    Evil0ctal crawler, then TikHub. ``tikhub_api_key`` is resolved lazily per
    download so a key added in the admin panel is picked up without restart.
    """

    def __init__(self, *, tikhub_api_key: Callable[[], str] | None = None) -> None:
        self._tikhub_api_key = tikhub_api_key or (lambda: _os.environ.get("TIKHUB_API_KEY", "").strip())

    def download(
        self,
        *,
        source: str,
        dest_dir: Path,
        preferred_route: IngestRoute,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        dest_dir.mkdir(parents=True, exist_ok=True)

        routes = self._resolve_routes(preferred_route, source)
        failures: list[tuple[IngestRouteConcrete, str]] = []

        for route in routes:
            try:
                return self._run_route(route, source=source, dest_dir=dest_dir, on_progress=on_progress)
            except Exception as exc:  # noqa: BLE001 — record and try next route
                _logger.warning("[ingest] route=%s failed: %s", route, exc)
                failures.append((route, str(exc)))
                continue

        raise VideoIngestError(
            f"All ingest routes failed for source={source!r}",
            attempted_routes=failures,
        )

    # ────────────────────────────────────────────────────────────────────────
    # Internals
    # ────────────────────────────────────────────────────────────────────────

    @staticmethod
    def _resolve_routes(preferred: IngestRoute, source: str) -> list[IngestRouteConcrete]:
        if preferred != "auto":
            return [preferred]
        # yt-dlp's Douyin/TikTok extractor is structurally broken (needs X-Bogus
        # signatures it doesn't implement) — skip it and go straight to Evil0ctal.
        if _match_site(source) in {"douyin", "tiktok"}:
            return ["fallback_a", "fallback_b"]
        return ["yt-dlp", "fallback_a", "fallback_b"]

    def _run_route(
        self,
        route: IngestRouteConcrete,
        *,
        source: str,
        dest_dir: Path,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        if route == "yt-dlp":
            return self._run_yt_dlp(source=source, dest_dir=dest_dir, on_progress=on_progress)
        if route == "fallback_a":
            return self._run_fallback_a(source=source, dest_dir=dest_dir, on_progress=on_progress)
        if route == "fallback_b":
            return self._run_fallback_b(source=source, dest_dir=dest_dir, on_progress=on_progress)
        assert_never(route)

    def _run_yt_dlp(
        self,
        *,
        source: str,
        dest_dir: Path,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        import yt_dlp  # type: ignore[import-untyped]

        output_template = str(dest_dir / "original.%(ext)s")

        def hook(status: dict[str, Any]) -> None:
            phase = status.get("status")
            if phase == "downloading":
                total = status.get("total_bytes") or status.get("total_bytes_estimate") or 0
                downloaded = status.get("downloaded_bytes") or 0
                percent = (downloaded / total * 100.0) if total else 0.0
                on_progress(IngestProgress(route="yt-dlp", percent=percent, message="下载中"))
            elif phase == "finished":
                on_progress(IngestProgress(route="yt-dlp", percent=99.0, message="下载完成，处理元数据"))

        ydl_opts: dict[str, Any] = {
            "outtmpl": output_template,
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            # Ingest owns only the source video. Keep subtitle sidecars
            # explicitly disabled so a user-level yt-dlp config or future
            # default change cannot leak extra files into the project source
            # directory (captioning is handled by a separate pipeline).
            "writesubtitles": False,
            "writeautomaticsub": False,
            "progress_hooks": [hook],
            "format": "best[ext=mp4]/best",
            "merge_output_format": "mp4",
            "socket_timeout": 30,
        }

        matched_site = _match_site(source)
        cookie_tmpfile, cookies_source = self._apply_cookies(ydl_opts, matched_site, source)
        if matched_site:
            _logger.info(
                "[ingest] site=%s cookies=%s",
                matched_site,
                cookies_source or "NONE",
            )

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:  # type: ignore[reportArgumentType]
                info = cast(dict[str, Any], ydl.extract_info(source, download=True))
        finally:
            if cookie_tmpfile is not None and cookie_tmpfile.exists():
                cookie_tmpfile.unlink(missing_ok=True)

        resolved_path = self._resolve_downloaded_path(dest_dir, info)
        metadata = self._extract_metadata(info, source=source)

        on_progress(IngestProgress(route="yt-dlp", percent=100.0, message="完成"))
        return IngestResult(route="yt-dlp", video_path=str(resolved_path), metadata=metadata)

    def _run_fallback_a(
        self,
        *,
        source: str,
        dest_dir: Path,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        """Parse + download via the vendored Evil0ctal HybridCrawler."""
        from services.video_ingest_service import evil0ctal_bridge as bridge

        matched_site = _match_site(source)
        if matched_site not in {"douyin", "tiktok"}:
            # HybridCrawler supports douyin/tiktok/bilibili; Phase 1 wires the
            # first two. Bilibili reuses yt-dlp route reliably today.
            raise VideoIngestError(
                f"fallback_a 不支持该平台: {matched_site or 'unknown'}",
                attempted_routes=[("fallback_a", f"unsupported site={matched_site}")],
            )

        cookie = _fetch_admin_cookie(matched_site)
        if not cookie:
            _logger.warning("[ingest] fallback_a running without admin cookie for %s", matched_site)
        if matched_site == "douyin":
            bridge.override_cookies(douyin=cookie or None)
        elif matched_site == "tiktok":
            bridge.override_cookies(tiktok=cookie or None)

        on_progress(IngestProgress(route="fallback_a", percent=2.0, message="解析视频信息中"))
        try:
            parsed = bridge.parse_single_video(source)
        except Exception as exc:
            raise VideoIngestError(
                f"fallback_a 解析失败: {exc}",
                attempted_routes=[("fallback_a", str(exc))],
            ) from exc

        direct_url = bridge.pick_video_url(parsed)
        if not direct_url:
            raise VideoIngestError(
                "fallback_a 未返回可下载的直链",
                attempted_routes=[("fallback_a", f"no video url in {list(parsed.keys())}")],
            )

        on_progress(IngestProgress(route="fallback_a", percent=10.0, message="下载中"))
        target_path = dest_dir / "original.mp4"
        self._download_direct(direct_url, target_path, on_progress, route="fallback_a")

        metadata = self._extract_metadata_from_vendor(parsed, source=source)
        on_progress(IngestProgress(route="fallback_a", percent=100.0, message="完成"))
        return IngestResult(route="fallback_a", video_path=str(target_path), metadata=metadata)

    def _run_fallback_b(
        self,
        *,
        source: str,
        dest_dir: Path,
        on_progress: Callable[[IngestProgress], None],
    ) -> IngestResult:
        """Parse via TikHub (paid) and download the direct CDN URL."""
        from services.video_ingest_service import tikhub_client

        matched_site = _match_site(source)
        if matched_site != "douyin":
            raise VideoIngestError(
                f"fallback_b 不支持该平台: {matched_site or 'unknown'}",
                attempted_routes=[("fallback_b", f"unsupported site={matched_site}")],
            )
        api_key = self._tikhub_api_key()
        if not api_key:
            raise VideoIngestError(
                "fallback_b 未配置 TikHub key (后台 tikhub-api-key)",
                attempted_routes=[("fallback_b", "missing tikhub-api-key")],
            )

        on_progress(IngestProgress(route="fallback_b", percent=2.0, message="解析视频信息中"))
        try:
            aweme = tikhub_client.fetch_douyin_aweme(source, api_key)
        except tikhub_client.TikHubError as exc:
            raise VideoIngestError(
                f"fallback_b 解析失败: {exc}",
                attempted_routes=[("fallback_b", str(exc))],
            ) from exc

        direct_url = tikhub_client.pick_douyin_play_url(aweme)
        if not direct_url:
            raise VideoIngestError(
                "fallback_b 未返回可下载的直链",
                attempted_routes=[("fallback_b", "no play_addr in aweme_detail")],
            )

        on_progress(IngestProgress(route="fallback_b", percent=10.0, message="下载中"))
        target_path = dest_dir / "original.mp4"
        self._download_direct(direct_url, target_path, on_progress, route="fallback_b")

        metadata = self._extract_metadata_from_tikhub(aweme, source=source)
        on_progress(IngestProgress(route="fallback_b", percent=100.0, message="完成"))
        return IngestResult(route="fallback_b", video_path=str(target_path), metadata=metadata)

    @staticmethod
    def _extract_metadata_from_tikhub(aweme: dict[str, Any], *, source: str) -> IngestMetadata:
        metadata: IngestMetadata = {"source_url": source}
        desc = aweme.get("desc")
        if isinstance(desc, str):
            metadata["caption"] = desc
        author = aweme.get("author")
        if isinstance(author, dict):
            nick = cast(dict[str, Any], author).get("nickname")
            if isinstance(nick, str):
                metadata["author"] = nick
        # Douyin aweme durations are always milliseconds.
        duration = aweme.get("duration")
        if isinstance(duration, (int, float)) and duration > 0:
            metadata["duration_seconds"] = float(duration) / 1000.0
        return metadata

    @staticmethod
    def _download_direct(
        url: str,
        target: Path,
        on_progress: Callable[[IngestProgress], None],
        *,
        route: IngestRouteConcrete,
    ) -> None:
        """Stream a direct URL to disk using httpx, reporting 10–99% progress."""
        import httpx

        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            ),
            "Referer": "https://www.douyin.com/",
        }
        with httpx.stream("GET", url, headers=headers, follow_redirects=True, timeout=60.0) as resp:
            resp.raise_for_status()
            total_hdr = resp.headers.get("content-length")
            total = int(total_hdr) if total_hdr and total_hdr.isdigit() else 0
            written = 0
            with target.open("wb") as f:
                for chunk in resp.iter_bytes(chunk_size=1 << 16):
                    if not chunk:
                        continue
                    f.write(chunk)
                    written += len(chunk)
                    if total:
                        percent = 10.0 + (written / total) * 89.0
                        on_progress(IngestProgress(route=route, percent=percent, message="下载中"))

    @staticmethod
    def _extract_metadata_from_vendor(parsed: dict[str, Any], *, source: str) -> IngestMetadata:
        metadata: IngestMetadata = {"source_url": source}
        desc = parsed.get("desc")
        if isinstance(desc, str):
            metadata["caption"] = desc
        author = parsed.get("author")
        if isinstance(author, dict):
            nick = author.get("nickname")  # type: ignore[reportUnknownMemberType]
            if isinstance(nick, str):
                metadata["author"] = nick
        duration = parsed.get("duration")
        if isinstance(duration, (int, float)) and duration > 0:
            # Some branches return milliseconds; >10k implies ms.
            metadata["duration_seconds"] = float(duration) / 1000.0 if duration > 10000 else float(duration)
        return metadata

    @staticmethod
    def _apply_cookies(
        ydl_opts: dict[str, Any],
        matched_site: str | None,
        url: str,
    ) -> tuple[Path | None, str | None]:
        """Attach cookies to yt-dlp opts using the same tiers as PopCut extract_video.

        Returns (tmpfile_to_cleanup, source_label). tmpfile_to_cleanup must be
        unlinked by the caller after yt-dlp finishes (None if no tmpfile was
        created).
        """
        if not matched_site:
            return None, None

        # Tier 1: admin panel shared cookies (best-effort; shared across users).
        cookie_content = _fetch_admin_cookie(matched_site)
        if cookie_content:
            fd, tmp_path = tempfile.mkstemp(suffix=f"_{matched_site}.txt")
            _os.close(fd)
            tmpfile = Path(tmp_path)
            tmpfile.write_text(cookie_content, encoding="utf-8")
            ydl_opts["cookiefile"] = str(tmpfile)
            return tmpfile, "admin-panel"

        # Tier 2: local <app_data>/cookies/{site}.txt
        from services.app_paths import app_data_root
        local_cookie = app_data_root() / "cookies" / f"{matched_site}.txt"
        if local_cookie.exists():
            ydl_opts["cookiefile"] = str(local_cookie)
            return None, f"local:{local_cookie}"

        # Tier 3: browser cookie extraction (best-effort probe).
        import yt_dlp  # type: ignore[import-untyped]
        for browser in ("chrome", "edge", "safari", "firefox"):
            try:
                probe_opts: dict[str, Any] = {
                    "quiet": True,
                    "no_warnings": True,
                    "cookiesfrombrowser": (browser,),
                    "simulate": True,
                }
                with yt_dlp.YoutubeDL(probe_opts) as probe:  # type: ignore[reportArgumentType]
                    probe.extract_info(url, download=False)
                ydl_opts["cookiesfrombrowser"] = (browser,)
                return None, f"browser:{browser}"
            except Exception:
                continue
        return None, None

    @staticmethod
    def _resolve_downloaded_path(dest_dir: Path, info: dict[str, Any]) -> Path:
        # yt-dlp may append ext; check explicit requested_downloads first.
        requested: Any = info.get("requested_downloads")
        if isinstance(requested, list) and requested:  # type: ignore[reportUnknownArgumentType]
            first: Any = requested[0]  # type: ignore[reportUnknownVariableType]
            if isinstance(first, dict):
                filepath: Any = first.get("filepath")  # type: ignore[reportUnknownMemberType, reportUnknownVariableType]
                if isinstance(filepath, str):
                    return Path(filepath)
        # Fallback: search for original.* in dest_dir
        matches = sorted(dest_dir.glob("original.*"))
        if matches:
            return matches[0]
        raise VideoIngestError(
            "yt-dlp did not produce a file in the destination directory",
            attempted_routes=[("yt-dlp", "no output file")],
        )

    @staticmethod
    def _extract_metadata(info: dict[str, Any], *, source: str) -> IngestMetadata:
        metadata: IngestMetadata = {"source_url": source}
        author = info.get("uploader") or info.get("creator")
        if isinstance(author, str):
            metadata["author"] = author
        caption = info.get("description") or info.get("title")
        if isinstance(caption, str):
            metadata["caption"] = caption
        duration = info.get("duration")
        if isinstance(duration, (int, float)):
            metadata["duration_seconds"] = float(duration)
        width = info.get("width")
        if isinstance(width, int):
            metadata["width"] = width
        height = info.get("height")
        if isinstance(height, int):
            metadata["height"] = height
        return metadata
