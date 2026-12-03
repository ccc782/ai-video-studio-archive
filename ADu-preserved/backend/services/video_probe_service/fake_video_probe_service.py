"""Deterministic stub for handler tests — no subprocess, no ffmpeg install."""

from __future__ import annotations

from pathlib import Path
import threading

from services.video_probe_service.video_probe_service import VideoProbeCancelled, VideoProbeResult


class FakeVideoProbeService:
    """Writes 1x1 placeholder JPEGs for keyframe extracts, returns fixed metadata.

    Tests can read ``self.calls`` / ``self.keyframe_calls`` to assert what the
    handler invoked (e.g. "probed the uploaded file exactly once").
    """

    def __init__(
        self,
        *,
        duration_ms: int = 60_000,
        width: int = 1920,
        height: int = 1080,
        fps: float = 30.0,
        has_audio: bool = True,
    ) -> None:
        self._duration_ms = duration_ms
        self._width = width
        self._height = height
        self._fps = fps
        self._has_audio = has_audio
        self.calls: list[Path] = []
        self.keyframe_calls: list[tuple[Path, int, Path]] = []
        self.preview_frame_calls: list[tuple[Path, int, Path, int]] = []
        self.audio_calls: list[tuple[Path, Path]] = []
        self.audio_range_calls: list[tuple[Path, int, int | None]] = []
        self.timeline_view_calls: list[tuple[Path, int, int, Path]] = []

    def probe(self, video_path: Path) -> VideoProbeResult:
        self.calls.append(video_path)
        return VideoProbeResult(
            duration_ms=self._duration_ms,
            width=self._width,
            height=self._height,
            fps=self._fps,
            has_audio=self._has_audio,
            codec="h264",
        )

    def probe_cancellable(self, video_path: Path, *, cancel_event: threading.Event, work: Path) -> VideoProbeResult:
        if cancel_event.is_set():
            raise VideoProbeCancelled("fake probe acknowledged cancellation")
        return self.probe(video_path)

    def extract_keyframe(self, video_path: Path, timestamp_ms: int, out_path: Path) -> Path:
        self.keyframe_calls.append((video_path, timestamp_ms, out_path))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        # Tiny valid JPEG header — enough that downstream file-size checks pass.
        out_path.write_bytes(
            b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
            b"\xff\xdb\x00C\x00" + b"\x08" * 64
            + b"\xff\xd9"
        )
        return out_path

    def extract_preview_frame(
        self,
        video_path: Path,
        out_path: Path,
        *,
        preferred_timestamp_ms: int = 1_500,
        width: int = 480,
    ) -> Path:
        self.preview_frame_calls.append(
            (video_path, preferred_timestamp_ms, out_path, width),
        )
        return self.extract_keyframe(video_path, preferred_timestamp_ms, out_path)

    def extract_audio(self, video_path: Path, out_path: Path, *, start_ms: int = 0, end_ms: int | None = None) -> Path:
        """Write a tiny placeholder m4a — enough for file-existence + size
        checks downstream. Uploaded-video tests don't care about real audio
        content; they assert the handler staged SOME audio file and pointed
        transcribe at it."""
        self.audio_calls.append((video_path, out_path))
        self.audio_range_calls.append((video_path, start_ms, end_ms))
        if start_ms < 0 or (end_ms is not None and end_ms <= start_ms):
            raise ValueError('Invalid audio extraction range')
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(b"\x00\x00\x00\x18ftypM4A ")  # minimal m4a magic
        return out_path

    def build_timeline_view(
        self,
        video_path: Path,
        *,
        center_ms: int,
        window_ms: int,
        out_path: Path,
        filmstrip_frames: int = 6,
    ) -> Path:
        """Write a minimal PNG so tests can assert the Review Agent asked
        for a timeline view without actually running ffmpeg / Pillow."""
        del filmstrip_frames  # not honored by fake
        self.timeline_view_calls.append((video_path, center_ms, window_ms, out_path))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        # 1x1 PNG magic — valid enough to round-trip through Pillow if a
        # caller decides to open it.
        out_path.write_bytes(
            b"\x89PNG\r\n\x1a\n"
            b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90\x77\x53\xde"
            b"\x00\x00\x00\x0cIDAT\x08\x99\x63\x00\x01\x00\x00\x05\x00\x01"
            b"\x0d\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        return out_path

    def extract_keyframes_evenly(
        self, video_path: Path, count: int, out_dir: Path,
    ) -> list[tuple[int, Path]]:
        if count <= 0:
            return []
        out_dir.mkdir(parents=True, exist_ok=True)
        results: list[tuple[int, Path]] = []
        for i in range(1, count + 1):
            ts_ms = int(self._duration_ms * i / (count + 1))
            out_path = out_dir / f"frame_{i:03d}_{ts_ms}.jpg"
            self.extract_keyframe(video_path, ts_ms, out_path)
            results.append((ts_ms, out_path))
        return results
