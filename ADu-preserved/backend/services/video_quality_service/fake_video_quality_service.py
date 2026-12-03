"""Deterministic stub for tests — no opencv, no I/O."""

from __future__ import annotations

from pathlib import Path

from services.video_quality_service.video_quality_service import (
    QualityThresholds,
    VideoQualityReport,
)


class FakeVideoQualityService:
    """Returns canned ``VideoQualityReport`` values per ``str(path)``.

    Tests pre-set ``self.reports_by_path[path] = VideoQualityReport(...)``.
    Falls back to an empty report (no problems detected) if the path is
    not registered.
    """

    def __init__(self) -> None:
        self.reports_by_path: dict[str, VideoQualityReport] = {}
        self.calls: list[tuple[Path, int, float, float]] = []

    def analyze(
        self,
        media_path: Path,
        *,
        sample_fps: int = 5,
        trim_start_sec: float = 0.0,
        trim_end_sec: float = 0.0,
        thresholds: QualityThresholds | None = None,
    ) -> VideoQualityReport:
        del thresholds  # ignored by fake — caller injects pre-built reports
        self.calls.append((media_path, sample_fps, trim_start_sec, trim_end_sec))
        key = str(media_path)
        return self.reports_by_path.get(
            key,
            VideoQualityReport(duration_sec=0.0, sample_fps=sample_fps),
        )
