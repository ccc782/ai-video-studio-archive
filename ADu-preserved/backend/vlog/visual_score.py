"""视觉信号打分(B6)—— 给选材提供"画面维度"的分,治"无对白片只能看转录→掉 0→流水账"。

方向(2026-06 调研 M2 根因):EDL 选材若只看 gem_score(转录/语义),无对白旅行素材
转录≈空就选不出来。解法=选材看画面:视觉显著性/美学 + **运动**。本模块提供**现在就能
跑、无 torch、无需真素材**的运动信号(ffmpeg signalstats YDIF = 帧间亮度差 = 运动量),
喂给 `murch_score.selection_score` 的 motion 入参。

**分层**:
- ✅ **motion(本模块,ffmpeg YDIF)**:纯 ffmpeg,零额外依赖,静态片→0、动态片→高。现在可用。
- ⏳ **visual/aesthetic(saliency + NIMA/LAION 美学)**:是 docs 里的 Lighthouse(Apache-2.0)/
  NIMA 升级路线,需 torch + 真素材 A/B。未接入前 `visual` 返回中性 0.5(不偏袒)。

失败(ffmpeg 不在/坏文件)→ 优雅回退中性 0.5,绝不抛。
"""
from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass

# YDIF(0..255 亮度差均值)归一化到 0..1 的软标度。~8 视作"相当动态"。可调。
_MOTION_SCALE = 8.0
_NEUTRAL = 0.5


@dataclass(frozen=True)
class VisualSignals:
    """一条素材的视觉信号(各 0..1)。喂 selection_score 的 visual/motion。"""
    motion: float = _NEUTRAL     # 运动量(ffmpeg YDIF,真信号)
    visual: float = _NEUTRAL     # 视觉/美学(saliency+NIMA 升级路线,暂中性)


def _mean_ydif(path: str, sample_fps: float = 2.0, max_seconds: float = 20.0) -> "float | None":
    """跑 ffmpeg signalstats 取平均 YDIF(帧间亮度差=运动量)。失败/无值→None。
    抽样 sample_fps 帧/秒、最多 max_seconds,控成本。"""
    try:
        proc = subprocess.run(
            ["ffmpeg", "-hide_banner", "-nostats", "-t", f"{max_seconds:.1f}",
             "-i", path, "-vf", f"fps={sample_fps},signalstats,metadata=print",
             "-an", "-f", "null", "-"],
            capture_output=True, text=True, timeout=60,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    vals = [float(m) for m in re.findall(r"YDIF=([0-9.]+)", proc.stderr)]
    # 首帧 YDIF 恒为 0(无前帧),丢弃避免拉低均值。
    vals = [v for v in vals[1:]] if len(vals) > 1 else vals
    if not vals:
        return None
    return sum(vals) / len(vals)


def motion_score(path: str) -> float:
    """素材运动量 0..1(0=静态,1=非常动态)。ffmpeg 失败→中性 0.5。"""
    ydif = _mean_ydif(path)
    if ydif is None:
        return _NEUTRAL
    return max(0.0, min(1.0, ydif / _MOTION_SCALE))


def visual_signals(path: str) -> VisualSignals:
    """一条素材的视觉信号。motion 用真 ffmpeg YDIF;visual 暂中性(待 NIMA/Lighthouse)。"""
    return VisualSignals(motion=motion_score(path), visual=_NEUTRAL)


def rank_clips_by_motion(clip_paths: "list[str]") -> "list[tuple[str, float]]":
    """按运动量给素材降序排(动态优先)—— 选材时把**无对白片**按此排,动态高光排前、
    静态废镜靠后(治流水账:别平均分配时长、别让呆镜占位)。返回 [(path, motion), …]。
    这是 B6 视觉选材的直接消费入口,与 B3 `selection_score` 的 motion 入参同源。"""
    scored = [(p, motion_score(p)) for p in clip_paths]
    scored.sort(key=lambda x: -x[1])
    return scored
