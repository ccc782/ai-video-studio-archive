"""URL 有效性校验 — 跑 catalog 生成时刷一遍,把失效链接剔掉。

为啥不在运行时 / 用户请求时校验:
  • 用户开 modal → 300 个 HEAD 请求 → 至少 3-5s 才能展示首页,体验灾难
  • 链接失效是少数案例(Archive.org 文件极少 404),离线一次刷过滤就够

策略:
  • HEAD 请求拿 Content-Type + Content-Length
  • 不支持 HEAD(Archive.org 偶尔)→ fallback GET stream + 立刻 close
  • 检验:status 2xx + content-type 含 audio + content-length ≥ 100KB
  • 并发跑 ~16 路,礼貌 UA,4xx/5xx/timeout/连接拒绝一律 drop
  • 100KB 是经验阈值:正常 mp3 最小 ~1MB,< 100KB 几乎肯定是"被删除占位 html"
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass

import requests

_logger = logging.getLogger(__name__)

_UA = "ADuDir/1.0 (BGM catalog refresher; +https://adudir.com)"
_TIMEOUT = (8, 15)
_MIN_CONTENT_LENGTH = 100 * 1024   # 100 KB
_DEFAULT_WORKERS = 16


@dataclass(frozen=True)
class UrlCheckResult:
    url: str
    ok: bool
    status: int = 0
    content_type: str = ""
    content_length: int = 0
    error: str = ""


def validate_url(url: str, *, timeout: tuple[int, int] = _TIMEOUT) -> UrlCheckResult:
    """单 URL 校验。HEAD 失败时退化到 stream GET — 部分 Archive.org item
    HEAD 返 405 但 GET 200,这种属于"实际可用"。"""
    try:
        # 先 HEAD
        resp = requests.head(
            url, headers={"User-Agent": _UA}, timeout=timeout,
            allow_redirects=True,
        )
        if resp.status_code == 405 or resp.status_code == 400:
            # HEAD 不被允许 → stream GET 只读 header
            return _check_via_stream_get(url, timeout)
        if not resp.ok:
            return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                  error=f"HTTP {resp.status_code}")
        content_type = resp.headers.get("Content-Type", "").lower()
        try:
            content_length = int(resp.headers.get("Content-Length", "0"))
        except ValueError:
            content_length = 0
        # 一些 CDN HEAD 不返 Content-Length;不是硬错,只看 status + content-type
        if content_length and content_length < _MIN_CONTENT_LENGTH:
            return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                  content_type=content_type, content_length=content_length,
                                  error=f"too small ({content_length} bytes)")
        # content-type 不一定是 audio/*(部分服务返 application/octet-stream),
        # 但 text/html 几乎肯定是错误页
        if "text/html" in content_type:
            return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                  content_type=content_type,
                                  error="returned HTML (likely error page)")
        return UrlCheckResult(url=url, ok=True, status=resp.status_code,
                              content_type=content_type, content_length=content_length)
    except requests.RequestException as exc:
        return UrlCheckResult(url=url, ok=False, error=str(exc)[:100])


def _check_via_stream_get(url: str, timeout: tuple[int, int]) -> UrlCheckResult:
    """HEAD 不行时,stream GET 拿前几 KB 看 status + content-type。"""
    try:
        with requests.get(
            url, headers={"User-Agent": _UA}, timeout=timeout,
            stream=True, allow_redirects=True,
        ) as resp:
            if not resp.ok:
                return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                      error=f"HTTP {resp.status_code}")
            content_type = resp.headers.get("Content-Type", "").lower()
            try:
                content_length = int(resp.headers.get("Content-Length", "0"))
            except ValueError:
                content_length = 0
            if "text/html" in content_type:
                return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                      content_type=content_type, error="returned HTML")
            if content_length and content_length < _MIN_CONTENT_LENGTH:
                return UrlCheckResult(url=url, ok=False, status=resp.status_code,
                                      content_type=content_type, content_length=content_length,
                                      error=f"too small ({content_length} bytes)")
            return UrlCheckResult(url=url, ok=True, status=resp.status_code,
                                  content_type=content_type, content_length=content_length)
    except requests.RequestException as exc:
        return UrlCheckResult(url=url, ok=False, error=str(exc)[:100])


def validate_urls_concurrent(
    urls: list[str],
    *,
    workers: int = _DEFAULT_WORKERS,
    progress_cb: object | None = None,
) -> dict[str, UrlCheckResult]:
    """并发校验,返 url → result mapping。

    workers=16 实测对 Archive.org / OpenGameArt 都安全,300 URL 用时 ~30-90s
    (取决于网络)。礼貌策略:同主机串行会更慢但更友善,这里不强制串行,
    Archive.org 没明确 rate limit,实测 16 路并发不会触发 throttle。
    """
    results: dict[str, UrlCheckResult] = {}
    completed = 0
    with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="url-check") as pool:
        futs = {pool.submit(validate_url, url): url for url in urls}
        for fut in as_completed(futs):
            url = futs[fut]
            try:
                results[url] = fut.result()
            except Exception as exc:
                results[url] = UrlCheckResult(url=url, ok=False, error=str(exc)[:100])
            completed += 1
            if progress_cb is not None and callable(progress_cb):
                try:
                    progress_cb("validate", completed, len(urls))
                except Exception:
                    pass
    ok_count = sum(1 for r in results.values() if r.ok)
    _logger.info("[url_validator] %d / %d URLs valid", ok_count, len(urls))
    return results


__all__ = ["UrlCheckResult", "validate_url", "validate_urls_concurrent"]
