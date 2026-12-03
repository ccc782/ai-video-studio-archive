"""参考视频翻拍 V4 — top-down 故事理解 → 叙事级分镜规划。

跟 V3 (``popcut/reference_v3/``) 的根本不同：
  • V3: bottom-up — PySceneDetect 物理切镜 → 每段独立 VLM → 频次聚合实体
    问题：单段独立分析，丢失叙事；同一角色被多次独立命名；场景不区分
    recurring vs oneshot；prompt 信息密度低
  • V4: top-down — Gemini 看整片做"故事理解"（主角识别 + 场景一致性
    + 节拍） → 再次喂 Gemini 做叙事级分镜规划（直接产 Seedance prompt）
    → ffmpeg 按规划的 time_range 切片（不再用 PSD 驱动分析）

PoC 实测（2026-05-14 / 131s 短剧片段）：
  • 主角识别 3/3 准确（含狗 = 主角）
  • 场景一致性 2 recurring + 6 oneshot 全部正确分类
  • 跨阶段 ID 引用一致性 100%（21 镜 0 例幻觉）
  • 单镜 prompt 中位数 327 字（V3 ~80 字）
  • 总耗时 183s（V3 ~120s；超目标 90s 但质量天差地别）

V3 文件保留作 fallback（admin-panel 开关切换），V4 稳定 30 天后再清理。
"""

from .process import (
    ProcessV4Cancelled,
    ProcessV4Result,
    ProcessV4Shot,
    V4ReferenceFrame,
    process_reference_video_v4,
)

__all__ = [
    "process_reference_video_v4",
    "ProcessV4Result",
    "ProcessV4Shot",
    "V4ReferenceFrame",
    "ProcessV4Cancelled",
]
