"""参考视频翻拍 pipeline — 编排镜头切分 + VLM 反推提示词 + BGM 分离。

无状态纯函数集合，方便单测：
  • ``segment_reference_video``  scenedetect 切镜头 + 抽中间帧作缩略图
  • ``caption_reference_shots``  逐镜头跑 VideoCaptionService（VLM）
  • BGM 提取直接调 AudioSeparationService.separate()，没必要再封装
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from services.video_caption_service import (
    ShotCaption,
    VideoCaptionError,
    VideoCaptionService,
)
from services.video_probe_service import VideoProbeService
from vendor_wording import plain_vendor_text

_logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ReferenceShot:
    """一个被识别的镜头：时间区间 + 一张中间帧缩略图（前端预览用）。"""
    start_ms: int
    end_ms: int
    thumbnail_path: Path | None       # 抽帧失败时 None，前端降级显示占位


@dataclass(frozen=True)
class CaptionedShot:
    start_ms: int
    end_ms: int
    caption: ShotCaption | None       # None = 该镜头分析失败
    error: str | None                 # 失败原因（人话），caption 为 None 时填


def segment_reference_video(
    video_path: Path,
    *,
    probe: VideoProbeService,
    thumbnail_dir: Path,
) -> list[ReferenceShot]:
    """跑 scenedetect 切镜头 + 给每段抽一张中间帧作为前端预览缩略图。

    scenedetect 失败（短视频 / 解码错）回退到「整段视为单个镜头」，
    用 probe 拿总时长作 boundary。
    """
    boundaries = _detect_boundaries(video_path)
    if not boundaries:
        # Fallback: 整段当一个 shot
        try:
            probed = probe.probe(video_path)
            boundaries = [(0, max(1, probed.duration_ms))]
        except Exception as exc:
            _logger.warning("[reference_video] probe failed for %s: %s", video_path, exc)
            return []

    thumbnail_dir.mkdir(parents=True, exist_ok=True)
    out: list[ReferenceShot] = []
    for start_ms, end_ms in boundaries:
        if end_ms <= start_ms:
            continue
        mid_ms = (start_ms + end_ms) // 2
        thumb_path = thumbnail_dir / f"shot_{start_ms}_{end_ms}.jpg"
        thumb: Path | None
        try:
            probe.extract_keyframe(video_path, mid_ms, thumb_path)
            thumb = thumb_path
        except Exception as exc:
            _logger.warning(
                "[reference_video] thumbnail extract failed at %dms: %s",
                mid_ms, exc,
            )
            thumb = None
        out.append(ReferenceShot(
            start_ms=start_ms,
            end_ms=end_ms,
            thumbnail_path=thumb,
        ))
    return out


def caption_reference_shots(
    video_path: Path,
    boundaries: list[tuple[int, int]],
    *,
    caption_service: VideoCaptionService,
) -> list[CaptionedShot]:
    """对每个镜头跑 VLM。单镜头失败（API 错 / 解析错）只记 error 不阻塞其它。

    ``boundaries`` 由前端传入（用户可能合并/删除部分镜头），不直接复用
    ``segment_reference_video`` 的结果。
    """
    out: list[CaptionedShot] = []
    for start_ms, end_ms in boundaries:
        if end_ms <= start_ms:
            continue
        try:
            cap = caption_service.caption_shot(
                video_path, start_ms=start_ms, end_ms=end_ms,
            )
            out.append(CaptionedShot(
                start_ms=start_ms, end_ms=end_ms, caption=cap, error=None,
            ))
        except VideoCaptionError as exc:
            out.append(CaptionedShot(
                start_ms=start_ms, end_ms=end_ms,
                caption=None, error=plain_vendor_text(str(exc)),
            ))
        except Exception as exc:
            _logger.warning(
                "[reference_video] caption failed for %d-%d: %s",
                start_ms, end_ms, exc,
            )
            out.append(CaptionedShot(
                start_ms=start_ms, end_ms=end_ms,
                caption=None, error=f"未知错误: {exc}",
            ))
    return out


# ── helpers ───────────────────────────────────────────────────────────


def _detect_boundaries(video_path: Path) -> list[tuple[int, int]]:
    """直接复用 storyboard_service 已有的 scenedetect 封装，避免重复造。

    用 ``_detect_scene_boundaries`` 是有意为之 —— 那是个 module-private
    helper，不属于 storyboard_service 的公共 service API。我们这里跨模
    块调用以避免代码重复（30+ 行的 scenedetect 包装）。如果将来要把
    它提升为正式 service，再重构这一行。
    """
    from services.storyboard_service.storyboard_service_impl import (
        _detect_scene_boundaries,  # pyright: ignore[reportPrivateUsage]
    )
    return _detect_scene_boundaries(video_path)
