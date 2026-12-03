"""视觉相似度 service — 相邻帧对比（v2.1 B-1e）。

用途：智能去无聊检测 — 相邻关键帧 dHash 距离 < 5（或 SSIM > 0.95）→
视觉无变化，候选裁剪片段。

依赖：opencv-python-headless 已装（无需新增）。dHash 自己实现 20 行。
"""

from .visual_similarity_service import (
    VisualSimilarityService,
    VisualSimilarityServiceImpl,
    FrameHash,
    SimilarityResult,
    compare_dhashes,
    image_dhash,
)

__all__ = [
    "VisualSimilarityService",
    "VisualSimilarityServiceImpl",
    "FrameHash",
    "SimilarityResult",
    "compare_dhashes",
    "image_dhash",
]
