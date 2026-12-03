"""Local, project-scoped diagnostics for subtitle ASR runs."""

from __future__ import annotations

import json
import os
import time
from dataclasses import asdict
from pathlib import Path
from typing import Any, cast

from services.subtitle_service.audio_chunking import TranscribeEvent


ASR_ALGORITHM_VERSION = "vad-local-timing-v2"
ASR_DIAGNOSTICS_SCHEMA_VERSION = 1


def transcribe_event_payload(event: TranscribeEvent) -> dict[str, object]:
    """Convert an event, including provider raw/normalized timing, to JSON."""

    return cast("dict[str, object]", asdict(event))


def write_asr_diagnostics(
    diagnostics_dir: Path,
    *,
    project_id: str,
    started_at: float,
    payload: dict[str, object],
) -> Path:
    """Atomically persist one local diagnostic artifact and return its path."""

    diagnostics_dir.mkdir(parents=True, exist_ok=True)
    completed_at = time.time()
    document: dict[str, Any] = {
        "schema_version": ASR_DIAGNOSTICS_SCHEMA_VERSION,
        "algorithm_version": ASR_ALGORITHM_VERSION,
        "project_id": project_id,
        "started_at": started_at,
        "completed_at": completed_at,
        **payload,
    }
    path = diagnostics_dir / f"asr-run-{int(started_at * 1000)}.json"
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(
        json.dumps(document, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(tmp, path)
    return path
