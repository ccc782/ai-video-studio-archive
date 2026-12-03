"""Deterministic fake — no OpenCV dependency, no image I/O.

Handler tests need a face-detection plug that produces predictable output
without running a real detector; this returns the configured result for
every call. Tracks call paths so tests can assert the handler actually
ran detection per shot.
"""

from __future__ import annotations

from pathlib import Path

from services.face_detection_service.face_detection_service import FaceRegionRatio


class FakeFaceDetectionService:
    def __init__(
        self,
        *,
        result: FaceRegionRatio | None = FaceRegionRatio(x0=0.35, y0=0.15, x1=0.65, y1=0.55),
        faces: list[FaceRegionRatio] | None = None,
    ) -> None:
        self._result = result
        # 多脸结果(双人口播测试用)。None → 回退成 [result](单脸)或 []。
        self._faces = faces
        self.calls: list[Path] = []

    def detect_largest_face(self, image_path: Path) -> FaceRegionRatio | None:
        self.calls.append(image_path)
        return self._result

    def detect_faces(self, image_path: Path) -> list[FaceRegionRatio]:
        self.calls.append(image_path)
        if self._faces is not None:
            return sorted(self._faces, key=lambda fr: fr.x0)
        return [self._result] if self._result is not None else []
