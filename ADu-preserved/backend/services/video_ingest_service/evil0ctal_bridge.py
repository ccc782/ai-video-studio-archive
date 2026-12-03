# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false, reportUnknownArgumentType=false, reportMissingImports=false
"""Runtime bridge between ADuDir and the vendored Evil0ctal crawlers.

Responsibilities:
  - Ensure the vendored package is registered as ``crawlers`` in sys.modules
    so upstream ``from crawlers.xxx`` imports resolve.
  - Apply runtime cookie overrides (the shipped config.yaml sample cookies
    are stale; we inject fresh cookies fetched from the admin panel).
  - Provide a blocking ``parse_single_video()`` callable for the sync
    ingest worker, while internally driving the vendored async code.
  - Capture the vendored package's noisy rich/print output to a dedicated
    file so failures are replayable during debugging.
"""

from __future__ import annotations

import asyncio
import contextlib
import io
import logging
import os
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any, cast

# Triggers the sys.modules["crawlers"] alias so imports below resolve.
from services.video_ingest_service import vendored_evil0ctal  # noqa: F401

# These imports are resolved via the alias above. Typing is deliberately
# loose — the vendored code has no type hints.
from crawlers.douyin.web import web_crawler as _douyin_wc  # type: ignore[import-untyped,import-not-found]
from crawlers.hybrid.hybrid_crawler import HybridCrawler  # type: ignore[import-untyped,import-not-found]
from crawlers.tiktok.web import web_crawler as _tiktok_wc  # type: ignore[import-untyped,import-not-found]

_logger = logging.getLogger(__name__)

# Cookie overrides protected by a lock because the vendored code stores them
# at module-level. Concurrent calls with different cookies would otherwise
# race (rare in Phase 1 since all users share the admin cookie, but cheap
# insurance).
_cookie_lock = threading.Lock()


def _netscape_to_header(text: str) -> str:
    """Convert a Netscape cookies.txt blob into a ``name=value; name=value`` header.

    The admin panel stores cookies in cookies.txt format (what yt-dlp / browser
    extensions export). The vendored Evil0ctal code pushes the string straight
    into the HTTP ``Cookie`` header, which httpx rejects with LocalProtocolError
    when it sees the ``# Netscape HTTP Cookie File`` preamble. If the blob is
    already a raw header (no tabs, no leading ``#``), return as-is.
    """
    stripped = text.strip()
    if not stripped:
        return ""
    # Heuristic: Netscape format always has tab-separated lines. A raw Cookie
    # header never contains tabs.
    if "\t" not in stripped and not stripped.startswith("#"):
        return stripped
    pairs: list[str] = []
    for raw_line in stripped.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        # Some exporters prefix HttpOnly cookies with "#HttpOnly_"; that's data,
        # not a comment. Strip it so the line parses normally.
        if line.startswith("#HttpOnly_"):
            line = line[len("#HttpOnly_"):]
        elif line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) < 7:
            continue
        name, value = parts[5], parts[6]
        if not name:
            continue
        pairs.append(f"{name}={value}")
    return "; ".join(pairs)


def override_cookies(*, douyin: str | None = None, tiktok: str | None = None) -> None:
    """Inject fresh cookies into the vendored crawlers' module-level config.

    Accepts both raw ``name=value; ...`` header strings and Netscape cookies.txt
    blobs — the admin panel uses the latter for yt-dlp compatibility.
    """
    if douyin:
        header = _netscape_to_header(douyin)
        if header:
            douyin_cfg: Any = _douyin_wc.config
            douyin_cfg["TokenManager"]["douyin"]["headers"]["Cookie"] = header
    if tiktok:
        header = _netscape_to_header(tiktok)
        if header:
            tiktok_cfg: Any = _tiktok_wc.config
            tiktok_cfg["TokenManager"]["tiktok"]["headers"]["Cookie"] = header


def _resolve_log_path() -> Path | None:
    """Where to persist vendored crawler output for post-mortem debugging.

    Writes to ``$ADUDIR_APP_DATA_DIR/logs/ingest-fallback-a.log`` if the env
    var is set (production/dev). In tests, returns None so logs go to stderr
    only.
    """
    base = os.environ.get("ADUDIR_APP_DATA_DIR")
    if not base:
        return None
    log_dir = Path(base) / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    return log_dir / "ingest-fallback-a.log"


@contextlib.contextmanager
def _capture_vendor_output(log_path: Path | None) -> Iterator[None]:
    """Route vendored stdout/stderr and the ``crawlers`` logger into log_path.

    Appends — we keep history across calls. If log_path is None (e.g. tests),
    just suppress stdout; crawlers logger stays on whatever root is configured.
    """
    if log_path is None:
        sink: io.TextIOBase = io.StringIO()
        handler: logging.Handler | None = None
        fp: Any = None
    else:
        fp = open(log_path, "a", encoding="utf-8", buffering=1)
        fp.write(f"\n\n===== ingest-fallback-a @ {time.strftime('%Y-%m-%d %H:%M:%S')} =====\n")
        fp.flush()
        sink = cast(io.TextIOBase, fp)
        handler = logging.StreamHandler(fp)
        handler.setLevel(logging.DEBUG)
        handler.setFormatter(logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s"))
        logging.getLogger("crawlers").addHandler(handler)

    try:
        with contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
            yield
    finally:
        if handler is not None:
            logging.getLogger("crawlers").removeHandler(handler)
        if fp is not None:
            fp.close()


def parse_single_video(url: str) -> dict[str, Any]:
    """Blocking wrapper around HybridCrawler.hybrid_parsing_single_video.

    Call from a worker thread only — uses asyncio.run() internally.
    Raises the underlying APIResponseError / ValueError if parsing fails;
    caller is expected to wrap into VideoIngestError.

    The vendored code's ``except httpx.RequestError: raise APIConnectionError(...)``
    drops the original exception, hiding whether it was a TLS handshake,
    timeout, connection reset, etc. We walk __context__ to surface it.
    """
    log_path = _resolve_log_path()
    try:
        with _cookie_lock, _capture_vendor_output(log_path):
            crawler: Any = HybridCrawler()
            coro: Any = crawler.hybrid_parsing_single_video(url, minimal=True)
            result: Any = asyncio.run(coro)
    except Exception as exc:
        root = exc
        while root.__context__ is not None and root.__context__ is not root:
            root = root.__context__
        if root is not exc:
            _logger.warning(
                "[ingest] fallback_a crawler failed: %s: %s (root cause: %s: %s)",
                type(exc).__name__, exc,
                type(root).__name__, root,
            )
        else:
            _logger.warning(
                "[ingest] fallback_a crawler failed: %s: %s",
                type(exc).__name__, exc,
            )
        raise
    if not isinstance(result, dict):
        raise RuntimeError(f"vendored crawler returned non-dict: {type(result).__name__}")
    return cast(dict[str, Any], result)


def pick_video_url(parsed: dict[str, Any]) -> str | None:
    """Return the best downloadable direct URL from a parsed result."""
    video_data = parsed.get("video_data")
    if not isinstance(video_data, dict):
        return None
    vd = cast(dict[str, Any], video_data)
    for key in ("nwm_video_url_HQ", "nwm_video_url", "wm_video_url_HQ", "wm_video_url"):
        url = vd.get(key)
        if isinstance(url, str) and url:
            return url
    return None
