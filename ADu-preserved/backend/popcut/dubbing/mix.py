"""Stage 4 — separate each shot clip into vocals + environment, keep env.

Decision (locked with product): keep the original ambient/BGM, drop the
original (Seedance-generated) dialogue. So for each shot clip we run
``AudioSeparationService`` and keep ONLY the instrumental stem. The dubbed
dialogue (stage 3) is layered on top by the timeline/export.

A per-clip separation failure is non-fatal: that clip simply has no ambient
stem and the timeline mutes its original audio (clean dub, no environment).
This stage never blocks the dub on a flaky separator.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import TYPE_CHECKING, Callable

if TYPE_CHECKING:
    # Type-only import: the dubbing pure-function layer stays runtime-decoupled
    # from services/, but reuses the single canonical AudioSeparationService
    # Protocol instead of re-declaring a structural shim. (统一标准: 人声分离
    # 全工程只此一套协议/实现，见 docs/TECH_STACK_STANDARDS.md)
    from services.audio_separation_service import AudioSeparationService

logger = logging.getLogger(__name__)

ProgressFn = Callable[[float, str], None]


def extract_ambient(
    *,
    separator: "AudioSeparationService",
    shot_clips: list[tuple[str, Path]],  # [(shot_id, clip_path), ...]
    progress_cb: ProgressFn | None = None,
) -> dict[str, str]:
    """Return ``{shot_id: instrumental_path}`` for clips that separated cleanly.

    Shots whose separation failed are simply absent from the result map.
    """
    out: dict[str, str] = {}
    n = len(shot_clips)
    for i, (shot_id, clip_path) in enumerate(shot_clips):
        try:
            result = separator.separate(clip_path)
            out[shot_id] = str(result.instrumental_path)
        except Exception as exc:  # noqa: BLE001 — per-clip failure is non-fatal
            logger.warning(
                "[dubbing/mix] separation failed for shot %s (%s); "
                "clip will have no ambient stem",
                shot_id, exc,
            )
        if progress_cb is not None:
            progress_cb((i + 1) / max(1, n), f"环境声分离 {i + 1}/{n}")
    return out
