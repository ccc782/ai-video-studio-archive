"""Face detection service — detects the speaker's face bounding box in a
keyframe so Remotion overlays can be placed in the empty region and not
cover their face.

Thin wrapper around OpenCV's Haar cascade. Pure-Python consumers + no GPU
dependency, so it runs on any dev machine. Accurate enough for talking-
head scenarios (subject face-on, well-lit, fills > 5% of frame).
"""

from services.face_detection_service.face_detection_service import (
    FaceDetectionError,
    FaceDetectionService,
    FaceDetectionServiceImpl,
    FaceRegionRatio,
)
from services.face_detection_service.fake_face_detection_service import (
    FakeFaceDetectionService,
)

__all__ = [
    "FaceDetectionError",
    "FaceDetectionService",
    "FaceDetectionServiceImpl",
    "FaceRegionRatio",
    "FakeFaceDetectionService",
]
