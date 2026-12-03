"""Reference video V2 — 多阶段翻拍 pipeline。

V0 (popcut/reference_video.py) 留作 fallback 不动;V2 是新分支:

    Stage 1  analysis.py        全局理解(整段抽帧 + ASR → Gemini Pro)
    Stage 2  shot_plan.py       (next commit)镜头拆解 + 关联角色/场景
    Stage 3  apply.py           (next commit)落到 popcut.assets + shotCards

每个 stage 都是无状态纯函数,持久化由调用层负责。
"""

from .analysis import analyze_reference_video
from .shot_plan import (
    ReferenceShotPlan,
    ReferenceShotPlanError,
    plan_reference_shots,
)

__all__ = [
    "analyze_reference_video",
    "plan_reference_shots",
    "ReferenceShotPlan",
    "ReferenceShotPlanError",
]
