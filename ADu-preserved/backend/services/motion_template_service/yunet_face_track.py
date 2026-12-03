"""Person tracking without Vision (总指挥 11-15): OpenCV's YuNet face detector, the same contract as face_track.swift.

    python -I -B yunet_face_track.py <dir> <step> <model.onnx>
      -> per sampled .jpg (sorted; every <step>-th), "file cx cy w h" normalized to the picture, top-left origin, 4
         decimals; "file none" when no face is found. The face taken is the widest one, as Vision's script takes it.

Runs with the Motion toolchain's Python (numpy and opencv-python-headless are already there) and the YuNet model the app
ships for 美颜 (services/beauty_models, MIT, OpenCV Zoo); nothing new is installed. YuNet's box is calibrated to Vision's
face rectangle (BOX_TO_VISION, measured on the same footage) so templates frame a person the same way on both systems.
"""
from __future__ import annotations

import os
import sys
from typing import Any, cast

# YuNet's box is narrower and taller than Vision's face rectangle, whose centre also sits a little lower. Measured on
# the same frames of three talking-head clips, 572 pairs (docs/windows-adaptation-handoff.md, 第 35 项): Vision ≈ YuNet
# scaled about its centre by (W, H), its centre moved down by DY of YuNet's height.
BOX_TO_VISION = {"W": 1.217, "H": 0.863, "DY": 0.041}
SCORE_THRESHOLD = 0.6
NMS_THRESHOLD = 0.3


def read_image(path: str):  # type: ignore[no-untyped-def]
    """cv2.imread cannot open a non-ASCII path on Windows (a Chinese user name); decode the bytes instead."""
    import cv2
    import numpy as np
    data = np.fromfile(path, dtype=np.uint8)
    return cv2.imdecode(data, cv2.IMREAD_COLOR) if data.size else None


def create_detector(model: str, size: tuple[int, int]):  # type: ignore[no-untyped-def]
    """OpenCV cannot read an ONNX file at a non-ASCII path on Windows either (Windows 真机 11-16: the model is copied into
    the run's folder, under a Chinese user name's profile): the model's bytes are given to it instead."""
    import cv2
    import numpy as np
    weights = np.fromfile(model, dtype=np.uint8)
    return cv2.FaceDetectorYN.create("onnx", weights, np.empty(0, np.uint8), size, SCORE_THRESHOLD, NMS_THRESHOLD, 5000)


def to_vision(x: float, y: float, w: float, h: float, width: int, height: int) -> tuple[float, float, float, float]:
    """A YuNet box (pixels) as Vision's normalized centre and size, clipped to the picture."""
    x0, y0, x1, y1 = max(0.0, x), max(0.0, y), min(float(width), x + w), min(float(height), y + h)
    bw, bh = max(0.0, x1 - x0), max(0.0, y1 - y0)
    cx, cy = x0 + bw / 2, y0 + bh / 2 + BOX_TO_VISION["DY"] * bh
    # the tracking contract (motion/tracking_review.py TrackingPoint): every value in (0, 1]
    return _unit(cx / width), _unit(cy / height), _unit(bw * BOX_TO_VISION["W"] / width), _unit(bh * BOX_TO_VISION["H"] / height)


def _unit(value: float) -> float:
    return min(1.0, max(0.0001, value))


def main(argv: list[str]) -> int:
    if len(argv) != 4:
        print("usage: yunet_face_track.py <dir> <step> <model.onnx>", file=sys.stderr)
        return 2
    folder, model = argv[1], argv[3]
    try:
        step = max(1, int(argv[2]))
    except ValueError:
        step = 30
    detector = None
    size: tuple[int, int] | None = None
    files = sorted(name for name in os.listdir(folder) if name.endswith(".jpg"))
    for index, name in enumerate(files):
        if index % step:
            continue
        image = read_image(os.path.join(folder, name))
        if image is None:
            continue  # as Vision's script: an unreadable picture prints nothing
        height, width = image.shape[:2]
        if detector is None:
            detector = create_detector(model, (width, height))
        if size != (width, height):
            detector.setInputSize((width, height))
            size = (width, height)
        found: object = detector.detect(image)[1]
        faces = cast(Any, found)
        if faces is None or len(faces) == 0:
            print(f"{name} none")
            continue
        best = max(faces, key=lambda row: float(row[2]))
        cx, cy, w, h = to_vision(float(best[0]), float(best[1]), float(best[2]), float(best[3]), width, height)
        print(f"{name} {cx:.4f} {cy:.4f} {w:.4f} {h:.4f}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
