"""Anchor dialogue lines to real speech onset by running ASR per shot clip.

The extract stage time-anchors each dialogue line inside its shot. Without ASR
it **even-splits** the whole shot duration, so the first line of every shot
lands at ms=0 — the shot's start. But the character usually starts speaking
*partway into* the shot (action / reaction beats first), so the dubbed audio
plays early and drifts out of sync once projected onto the editing timeline.

So before building lines we run ASR on each clip to recover the real speech
window ``[first_onset, last_offset]``; ``extract._timed_spans`` then anchors the
first line at ``first_onset`` instead of 0.

Engine-agnostic: the caller passes a ``transcribe`` callable that maps a clip
path to ``list[AsrSegment]``. The dubbing handler prefers the **free local
whisper.cpp** (the same Tier-0 engine the VLOG assistant uses) and only falls
back to the billed cloud multilang ASR when whisper isn't installed. The
``engine`` tag is folded into the cache key so switching engines never serves a
stale cross-engine result.

Results are cached on disk keyed by (clip path, mtime, engine). The generated
clips are immutable artifacts, so a cache hit is exact — we never re-transcribe
the same clip with the same engine twice (free, but ffmpeg+whisper still cost
wall-clock).
"""

from __future__ import annotations

import hashlib
import json
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable, cast

from .types import AsrSegment, ShotInput

logger = logging.getLogger(__name__)

_ASR_MAX_WORKERS = 4


def _cache_key(clip: Path, engine: str) -> str:
    """Stable key from path + mtime + engine — immutable clips never re-ASR."""
    try:
        mtime = clip.stat().st_mtime_ns
    except OSError:
        mtime = -1
    digest = hashlib.sha1(f"{engine}\0{clip}".encode("utf-8")).hexdigest()[:16]
    return f"{digest}_{mtime}"


def _load_cache(cache_dir: Path, key: str) -> list[AsrSegment] | None:
    try:
        raw: Any = json.loads((cache_dir / f"{key}.json").read_text("utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(raw, list):
        return None
    out: list[AsrSegment] = []
    for seg in cast(list[Any], raw):
        if isinstance(seg, dict):
            seg_d = cast(dict[str, Any], seg)
            out.append(AsrSegment(
                text=str(seg_d.get("text", "")),
                start_ms=int(seg_d.get("start_ms", 0)),
                end_ms=int(seg_d.get("end_ms", 0)),
            ))
    return out


def _save_cache(cache_dir: Path, key: str, segs: list[AsrSegment]) -> None:
    payload = [
        {"text": s.text, "start_ms": s.start_ms, "end_ms": s.end_ms} for s in segs
    ]
    tmp = cache_dir / f"{key}.json.tmp"
    out = cache_dir / f"{key}.json"
    try:
        cache_dir.mkdir(parents=True, exist_ok=True)
        tmp.write_text(json.dumps(payload, ensure_ascii=False), "utf-8")
        tmp.replace(out)
    except OSError as exc:
        logger.warning("[dubbing/asr] cache write failed for %s: %s", key, exc)


def _asr_one(
    transcribe: Callable[[Path], list[AsrSegment]],
    engine: str,
    clip: Path,
    cache_dir: Path,
) -> list[AsrSegment]:
    key = _cache_key(clip, engine)
    cached = _load_cache(cache_dir, key)
    if cached is not None:
        return cached
    segs = [s for s in transcribe(clip) if s.end_ms > s.start_ms]
    _save_cache(cache_dir, key, segs)
    return segs


def anchor_shots_with_asr(
    *,
    transcribe: Callable[[Path], list[AsrSegment]],
    engine: str,
    shots: list[ShotInput],
    cache_dir: Path,
    progress_cb: Callable[[float, str], None] | None = None,
    max_workers: int = _ASR_MAX_WORKERS,
) -> None:
    """Fill ``shot.asr_segments`` for shots that carry a clip but no segments.

    ``transcribe`` maps a clip path → ``list[AsrSegment]`` (the handler builds
    it from local whisper or the cloud ASR). ``engine`` tags the disk cache.

    Best-effort & per-shot isolated: a clip whose ASR fails (or returns no
    speech) is left with ``asr_segments=None`` so ``_timed_spans`` falls back
    to even-split for *that shot only*. Mutates the ShotInput objects in place.
    """
    todo = [s for s in shots if s.clip_path and not s.asr_segments]
    if not todo:
        return
    total = len(todo)
    done = 0

    def work(shot: ShotInput) -> None:
        try:
            segs = _asr_one(transcribe, engine, Path(shot.clip_path), cache_dir)
            if segs:
                shot.asr_segments = segs
        except Exception as exc:  # noqa: BLE001 — never block extract on ASR
            logger.warning(
                "[dubbing/asr] clip ASR failed (shot=%s): %s", shot.shot_id, exc
            )

    with ThreadPoolExecutor(max_workers=max(1, min(max_workers, total))) as pool:
        futures = [pool.submit(work, s) for s in todo]
        for fut in as_completed(futures):
            fut.result()  # work() swallows errors; this only re-raises pool bugs
            done += 1
            if progress_cb:
                progress_cb(done / total, f"ASR 校时 {done}/{total}")
