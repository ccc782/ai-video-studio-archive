"""TikHub paid API — reliable Douyin parse route (ingest ``fallback_b``).

Douyin's web ``aweme/detail`` API rejects unsigned / stale-cookie requests
with 403, which breaks the vendored Evil0ctal crawler (``fallback_a``)
whenever the shared admin cookie goes stale. TikHub resolves share links
server-side and returns the full ``aweme_detail`` including direct CDN URLs.

The key is distributed as the ``tikhub-api-key`` provider credential from the
admin panel. ``api.tikhub.dev`` is TikHub's mainland-reachable host;
``api.tikhub.io`` is kept as a secondary host.
"""

from __future__ import annotations

from typing import Any, cast

TIKHUB_HOSTS: tuple[str, ...] = ("https://api.tikhub.dev", "https://api.tikhub.io")
_DOUYIN_SHARE_PATH = "/api/v1/douyin/web/fetch_one_video_by_share_url"


class TikHubError(Exception):
    """TikHub request failed on every host, or returned no usable video."""


def fetch_douyin_aweme(share_url: str, api_key: str, *, timeout: float = 30.0) -> dict[str, Any]:
    """Resolve a Douyin share/video URL into its ``aweme_detail`` dict."""
    import httpx

    errors: list[str] = []
    for host in TIKHUB_HOSTS:
        try:
            resp = httpx.get(
                f"{host}{_DOUYIN_SHARE_PATH}",
                params={"share_url": share_url},
                headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
                timeout=timeout,
            )
        except httpx.HTTPError as exc:
            errors.append(f"{host}: {type(exc).__name__}: {exc}")
            continue
        if resp.status_code in (401, 402, 403):
            # Key / balance problems are the same on every host — stop early.
            raise TikHubError(f"TikHub 鉴权或余额错误 HTTP {resp.status_code}: {resp.text[:200]}")
        if resp.status_code != 200:
            errors.append(f"{host}: HTTP {resp.status_code}: {resp.text[:200]}")
            continue
        body = cast(dict[str, Any], resp.json())
        data = body.get("data")
        aweme = cast(dict[str, Any], data).get("aweme_detail") if isinstance(data, dict) else None
        if not isinstance(aweme, dict):
            errors.append(f"{host}: 响应缺少 aweme_detail (code={body.get('code')})")
            continue
        return cast(dict[str, Any], aweme)
    raise TikHubError("; ".join(errors) or "TikHub 请求失败")


def pick_douyin_play_url(aweme: dict[str, Any]) -> str | None:
    """Best direct URL: highest-bitrate H.264 gear, else the default play_addr.

    ``video.play_addr`` alone is often a 576p rendition; the ``bit_rate`` gears
    carry 1080p. H.265 gears are skipped for decoder compatibility downstream.
    """
    video = aweme.get("video")
    if not isinstance(video, dict):
        return None
    video_d = cast(dict[str, Any], video)
    candidates: list[tuple[int, str]] = []
    gears = video_d.get("bit_rate")
    if isinstance(gears, list):
        for gear in cast(list[Any], gears):
            if not isinstance(gear, dict):
                continue
            g = cast(dict[str, Any], gear)
            if g.get("is_h265") or g.get("is_bytevc1"):
                continue
            url = _first_url(g.get("play_addr"))
            if url:
                rate = g.get("bit_rate")
                candidates.append((rate if isinstance(rate, int) else 0, url))
    if candidates:
        return max(candidates, key=lambda c: c[0])[1]
    return _first_url(video_d.get("play_addr"))


def _first_url(addr: object) -> str | None:
    if not isinstance(addr, dict):
        return None
    urls = cast(dict[str, Any], addr).get("url_list")
    if isinstance(urls, list):
        for url in cast(list[Any], urls):
            if isinstance(url, str) and url:
                return url
    return None
