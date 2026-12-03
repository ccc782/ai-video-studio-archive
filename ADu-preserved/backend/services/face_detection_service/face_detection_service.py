"""Face detection on a single keyframe image.

Used by the uploaded-video pipeline: after transcript confirm, the handler
runs one keyframe per shot through here to get a face bounding box ratio.
Remotion's overlay-safe-zone logic reads that box and places the template
overlay in the complement region so the speaker's face isn't covered.

Design:
  • Haar cascade rather than a DNN model: ships bundled with OpenCV, no
    model download, zero extra install steps. Works well for talking-head
    video (face-on, decent lighting, face fills > 5% of the frame).
  • Returns the LARGEST detected face. Multi-face shots (two speakers)
    are rare for voiceover videos; when they happen we place the overlay
    around the dominant face.
  • Single-image input instead of video: the handler extracts one
    representative keyframe per shot using the existing video_probe
    keyframe extractor. That keeps this service stateless + testable.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from collections.abc import Sequence
from typing import Protocol, cast

_logger = logging.getLogger(__name__)


class FaceDetectionError(RuntimeError):
    """Raised on OpenCV/cascade-file failures that block detection from
    completing. Missing-face (no face in frame) is NOT an error — the
    service returns None and the caller falls back to a default safe zone.
    """


@dataclass(frozen=True)
class FaceRegionRatio:
    """Face bounding box in 0..1 ratios relative to the full image.
    ``x0,y0`` = top-left; ``x1,y1`` = bottom-right. Values outside 0..1
    are clamped. When the service returns ``None`` the caller treats the
    frame as face-free (no face detected in this keyframe).
    """
    x0: float
    y0: float
    x1: float
    y1: float


class FaceDetectionService(Protocol):
    def detect_largest_face(self, image_path: Path) -> FaceRegionRatio | None: ...

    def detect_faces(self, image_path: Path) -> list[FaceRegionRatio]:
        """检测**所有**人脸,按**从左到右**(x0 升序)返回。空 = 没检到。
        双人口播用它拿左/右两个 bbox(打码非说话方 / 给 MultiTalk 两个 mask)。"""
        ...


class FaceDetectionServiceImpl:
    """OpenCV Haar-cascade face detector. Lazy-loads the classifier on
    first use so import time stays fast; the cascade XML is bundled with
    the ``opencv-python-headless`` wheel we already depend on."""

    def __init__(self) -> None:
        # Defer opencv import so module import doesn't pay its cost on
        # startup — only the uploaded-video pipeline needs it.
        self._classifier: object | None = None

    def _ensure_classifier(self) -> object:
        if self._classifier is not None:
            return self._classifier
        try:
            import cv2  # type: ignore[import-untyped]
        except Exception as exc:
            raise FaceDetectionError(f"OpenCV import failed: {exc}") from exc
        xml_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"  # type: ignore[reportUnknownMemberType]
        # OpenCV cannot open a path with Chinese in it on Windows (an app installed under D:\\阿杜导演, 用户反馈 B261120-01):
        # the file is read by Python and handed to OpenCV from memory
        # (the same as video_reverse.content.load_cascade)
        clf = cv2.CascadeClassifier()  # type: ignore[reportUnknownMemberType]
        try:
            storage = cv2.FileStorage(Path(xml_path).read_text(encoding="utf-8"), cv2.FILE_STORAGE_READ | cv2.FILE_STORAGE_MEMORY)  # type: ignore[reportUnknownMemberType]
            try:
                clf.read(storage.getFirstTopLevelNode())  # type: ignore[reportUnknownMemberType]
            finally:
                storage.release()  # type: ignore[reportUnknownMemberType]
        except Exception as exc:
            raise FaceDetectionError(f"cascade file failed to load: {xml_path}") from exc
        if clf.empty():  # type: ignore[reportUnknownMemberType]
            raise FaceDetectionError(f"cascade file failed to load: {xml_path}")
        self._classifier = clf
        return clf

    def detect_largest_face(self, image_path: Path) -> FaceRegionRatio | None:
        """Detect faces in ``image_path`` and return the largest one as
        ratios. Returns ``None`` when no face is found. Raises
        ``FaceDetectionError`` only on hard failures (missing file,
        OpenCV error, cascade load failure)."""
        if not image_path.is_file():
            raise FaceDetectionError(f"image file not found: {image_path}")
        import cv2  # type: ignore[import-untyped]
        from services import cv_io
        clf = self._ensure_classifier()
        # 关键帧可能在中文路径下（工程目录、中文用户名），Windows 上 cv2.imread 打不开，经 cv_io 读字节再解码
        img = cv_io.imread(image_path)
        if img is None:
            raise FaceDetectionError(f"OpenCV could not read image: {image_path}")
        h, w = img.shape[:2]
        if h <= 0 or w <= 0:
            raise FaceDetectionError(f"image has zero dimensions: {image_path}")
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)  # type: ignore[reportUnknownMemberType]
        # detectMultiScale params tuned for talking-head frames:
        #   scaleFactor=1.1 — scan at 10% scale steps (balance speed/recall)
        #   minNeighbors=5 — reduces false positives; talking heads are
        #                    unambiguous enough that we can afford strictness
        #   minSize=(w*0.05, w*0.05) — ignore tiny faces (crowd in background
        #                    of a studio shot, or video-conf tile corners)
        min_side = max(30, int(min(w, h) * 0.05))
        faces = clf.detectMultiScale(  # type: ignore[reportUnknownMemberType]
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(min_side, min_side),
        )
        # OpenCV returns either numpy array of shape (N, 4) or empty tuple.
        if faces is None or len(faces) == 0:  # type: ignore[reportUnknownArgumentType]
            return None
        # Pick the largest by area — handles multi-face clips gracefully.
        largest = cast(
            "Sequence[int]",
            max(faces, key=lambda r: int(r[2]) * int(r[3])),  # type: ignore[reportUnknownLambdaType]
        )
        return _rect_to_ratio(largest, w, h)

    def detect_faces(self, image_path: Path) -> list[FaceRegionRatio]:
        """所有人脸,按从左到右(x0 升序)。空 = 没检到。双人口播取左/右两张脸。
        复用 detect_largest_face 的同一 Haar 检测,只是不取最大、而是全返+排序。"""
        if not image_path.is_file():
            raise FaceDetectionError(f"image file not found: {image_path}")
        import cv2  # type: ignore[import-untyped]
        from services import cv_io
        clf = self._ensure_classifier()
        img = cv_io.imread(image_path)  # 中文路径的原因同 detect_largest_face
        if img is None:
            raise FaceDetectionError(f"OpenCV could not read image: {image_path}")
        h, w = img.shape[:2]
        if h <= 0 or w <= 0:
            raise FaceDetectionError(f"image has zero dimensions: {image_path}")
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)  # type: ignore[reportUnknownMemberType]
        min_side = max(30, int(min(w, h) * 0.05))
        faces = clf.detectMultiScale(  # type: ignore[reportUnknownMemberType]
            gray, scaleFactor=1.1, minNeighbors=5, minSize=(min_side, min_side),
        )
        if faces is None or len(faces) == 0:  # type: ignore[reportUnknownArgumentType]
            return []
        rects = [cast("Sequence[int]", r) for r in faces]  # type: ignore[reportUnknownVariableType]
        regions = [_rect_to_ratio(r, w, h) for r in rects]
        # 从左到右,便于"左人/右人"指派。
        regions.sort(key=lambda fr: fr.x0)
        return regions


def _rect_to_ratio(rect: "Sequence[int]", w: int, h: int) -> FaceRegionRatio:
    """OpenCV (x,y,fw,fh) 像素框 → 0..1 比例框(clamp)。"""
    x = int(rect[0]); y = int(rect[1]); fw = int(rect[2]); fh = int(rect[3])
    return FaceRegionRatio(
        x0=max(0.0, min(1.0, x / w)),
        y0=max(0.0, min(1.0, y / h)),
        x1=max(0.0, min(1.0, (x + fw) / w)),
        y1=max(0.0, min(1.0, (y + fh) / h)),
    )
