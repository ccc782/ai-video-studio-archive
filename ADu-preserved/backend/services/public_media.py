"""Our own public media (media.openaicut.com: the music library's mirror, sound-effect packs, demo projects) fetched
straight, past the computer's proxy, and through the proxy only when the straight way cannot connect.

总指挥 11-16 (曲库每首 2–3 MB 下了 150 秒还没完): measured on the user's Mac the straight way was 420–850 KB/s and the proxy
(FlClash, an LA exit) 17–25 KB/s; a computer in China reaches R2 fine without one. Only these hosts: MotionGit's API, the
model calls and everything else keep the computer's network settings.

A download is cut only when it stops moving (no bytes for ``stall_s``), never for its total length, so a slow network
still finishes.
"""
from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

if TYPE_CHECKING:
    import requests

_logger = logging.getLogger(__name__)

PUBLIC_MEDIA_HOSTS = frozenset({"media.openaicut.com"})
# the straight way must connect within this long, or the proxy is tried
DIRECT_CONNECT_S = 5.0
# a download that brings no new bytes for this long is cut (requests' read timeout is the wait for each read)
STALL_S = 30.0


def is_public_media(url: str) -> bool:
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme == "https" and (parts.hostname or "").lower() in PUBLIC_MEDIA_HOSTS


def _direct_session() -> requests.Session:
    import requests

    session = requests.Session()
    session.trust_env = False  # no proxy from the environment nor the system's settings
    return session


def get_stream(url: str, *, headers: dict[str, str] | None = None, stall_s: float = STALL_S,
               connect_s: float = 15.0, **kwargs: Any) -> requests.Response:
    """``requests.get(url, stream=True)``: our public media straight first (a few seconds to connect), then through the
    computer's proxy if that fails before an answer; any other address as the computer's settings say."""
    import requests

    if is_public_media(url):
        session = _direct_session()
        try:
            return session.get(url, headers=headers, stream=True, timeout=(DIRECT_CONNECT_S, stall_s),
                               proxies={"http": "", "https": ""}, **kwargs)
        except requests.RequestException as exc:
            session.close()
            _logger.info("[public-media] 直连没连上，改走系统代理: %s (%s)", url, type(exc).__name__)
    return requests.get(url, headers=headers, stream=True, timeout=(connect_s, stall_s), **kwargs)
