"""视觉相似度算法 — dHash 感知哈希 + 帧采样。

为什么是 dHash 而不是 SSIM：
  • dHash 算一次 = 64-bit int，比较 = Hamming 距离（一行 popcount）
  • SSIM 需要逐像素卷积，对 1080p 视频每秒 30 帧实时跑慢
  • 视觉去无聊只需"大致相同"判定，dHash 距离 ≤ 5 ≈ 视觉无变化
  • 远超 SSIM > 0.95 的精度需求

返回 ``FrameHash`` 列表后，调用方在外部做窗口对比（如"连续 800ms 帧
dhash 距离都 ≤ 3 → 候选静态片段"）。
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

import numpy as np

_logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class FrameHash:
    """单帧的感知哈希。"""
    time_sec: float
    dhash: int          # 64-bit Hamming-distance friendly
    width: int
    height: int


@dataclass
class SimilarityResult:
    """analyze_video 返回值。"""
    video_path: str
    fps_sampled: float          # 实际采样帧率（可能 < 视频 fps）
    frames: list[FrameHash] = field(default_factory=list[FrameHash])


class VisualSimilarityService(Protocol):
    def analyze_video(
        self,
        video_path: Path,
        sample_fps: float = 2.0,
        max_frames: int = 1800,
    ) -> SimilarityResult:
        """以 sample_fps 采样并算 dHash。max_frames 防止超长视频内存爆。"""
        ...

    def compare_hashes(self, a: int, b: int) -> int:
        """Hamming 距离。0 = 完全相同。"""
        ...


class VisualSimilarityServiceImpl:
    def analyze_video(
        self,
        video_path: Path,
        sample_fps: float = 2.0,
        max_frames: int = 1800,
    ) -> SimilarityResult:
        if not video_path.exists():
            raise FileNotFoundError(f"video not found: {video_path}")

        import cv2  # type: ignore[import-untyped]

        cap = cv2.VideoCapture(str(video_path))
        if not cap.isOpened():
            raise RuntimeError(f"cv2 cannot open {video_path}")

        try:
            src_fps = float(cap.get(cv2.CAP_PROP_FPS)) or 30.0
            frame_interval = max(1, int(round(src_fps / sample_fps)))
            actual_sample_fps = src_fps / frame_interval

            hashes: list[FrameHash] = []
            frame_idx = 0
            sampled = 0
            while sampled < max_frames:
                ret, frame = cap.read()
                if not ret:
                    break
                if frame_idx % frame_interval == 0:
                    h = _dhash(frame)
                    height, width = frame.shape[:2]
                    hashes.append(FrameHash(
                        time_sec=frame_idx / src_fps,
                        dhash=h,
                        width=int(width),
                        height=int(height),
                    ))
                    sampled += 1
                frame_idx += 1
        finally:
            cap.release()

        return SimilarityResult(
            video_path=str(video_path),
            fps_sampled=actual_sample_fps,
            frames=hashes,
        )

    def compare_hashes(self, a: int, b: int) -> int:
        return compare_dhashes(a, b)


def image_dhash(
    image_path: Path,
    *,
    normalized_region: tuple[float, float, float, float] | None = None,
) -> int:
    """Return the same dHash used by video sampling for one extracted frame.

    Voiceover cut review already stages exact before/after JPEGs with the
    shared video-probe service. Hashing those images here keeps the cut
    continuity check on the repository's existing similarity contract
    instead of growing a second frame-difference implementation.
    """
    if not image_path.is_file():
        raise FileNotFoundError(f"image not found: {image_path}")
    from services import cv_io

    # 截图落在工程目录下，路径可能含中文；Windows 上 cv2.imread 打不开，经 cv_io 读字节再解码
    frame = cv_io.imread(image_path)
    if frame is None:
        raise RuntimeError(f"cv2 cannot read image: {image_path}")
    if normalized_region is not None:
        height, width = frame.shape[:2]
        x0, y0, x1, y1 = normalized_region
        left = max(0, min(width - 1, int(round(min(x0, x1) * width))))
        top = max(0, min(height - 1, int(round(min(y0, y1) * height))))
        right = max(left + 1, min(width, int(round(max(x0, x1) * width))))
        bottom = max(top + 1, min(height, int(round(max(y0, y1) * height))))
        frame = frame[top:bottom, left:right]
    return _dhash(frame)


def compare_dhashes(a: int, b: int) -> int:
    """Hamming distance for two 64-bit dHashes. 0 means visually equal."""
    return (a ^ b).bit_count()


def _dhash(frame: np.ndarray, hash_size: int = 8) -> int:
    """dHash 算法 — 缩放 → 灰度 → 相邻像素比较 → 64 bit 整数。

    步骤：
      1. resize to (hash_size + 1, hash_size) = 9×8
      2. grayscale
      3. 水平相邻像素：left > right ? 1 : 0
      4. 拼成 64-bit 整数
    """
    import cv2  # type: ignore[import-untyped]

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (hash_size + 1, hash_size), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    bits = diff.flatten()
    result = 0
    for bit in bits:
        result = (result << 1) | int(bit)
    return result
