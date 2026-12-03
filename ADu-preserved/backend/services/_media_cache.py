"""Shared byte-budget LRU eviction for stock-media download caches.

Pexels and Pixabay both download files into a per-provider directory and
cap it at a byte budget. The eviction logic — sort by mtime (LRU proxy),
delete oldest-first until the directory is back under a target fraction of
the cap — was copy-pasted char-for-char into both services. Extracted here
so the real logic (the 80% high-water-mark + mtime ordering) lives once and
can be tested once.

Not a general CacheManager: this is deliberately a single stateless
function over a directory. The services keep owning their own cache_dir,
download flow, and per-URL locking — only the eviction sweep is shared.
"""

from __future__ import annotations

import logging
from pathlib import Path

_logger = logging.getLogger(__name__)

# When the cache exceeds its byte cap, evict down to this fraction of the
# cap (not just to the cap) so we don't re-trigger a sweep on the very next
# download. 0.8 = drop to 80%, leaving 20% headroom.
_EVICT_TARGET_FRACTION = 0.8


def evict_cache_dir_to_limit(
    cache_dir: Path | None,
    max_bytes: int,
    *,
    label: str = "media-cache",
) -> int:
    """Evict oldest files (by mtime) from ``cache_dir`` until its total
    size is at or under ``_EVICT_TARGET_FRACTION`` of ``max_bytes``.

    No-op when the directory is missing or already under the cap. Returns
    the number of files deleted (0 when nothing was over budget). Eviction
    is best-effort: a file that can't be stat'd or unlinked (concurrent
    download mid-write, permission error) is logged and skipped, never
    raised — the caller is on a post-download path and a failed sweep must
    not fail the download.
    """
    if cache_dir is None:
        return 0
    try:
        entries = [p for p in cache_dir.iterdir() if p.is_file()]
    except OSError as exc:
        _logger.warning("[%s] cache dir not iterable, skipping eviction: %s", label, exc)
        return 0

    # (path, size, mtime) snapshot — stat each once. Files that vanish
    # between iterdir and stat (concurrent eviction / cleanup) are dropped.
    stats: list[tuple[Path, int, float]] = []
    for p in entries:
        try:
            st = p.stat()
        except OSError:
            continue
        stats.append((p, st.st_size, st.st_mtime))

    total = sum(size for _, size, _ in stats)
    if total <= max_bytes:
        return 0

    target = int(max_bytes * _EVICT_TARGET_FRACTION)
    stats.sort(key=lambda t: t[2])  # oldest mtime first (LRU)
    deleted = 0
    for p, size, _ in stats:
        if total <= target:
            break
        try:
            p.unlink()
            total -= size
            deleted += 1
        except OSError as exc:
            _logger.warning("[%s] failed to evict %s: %s", label, p, exc)
    return deleted
