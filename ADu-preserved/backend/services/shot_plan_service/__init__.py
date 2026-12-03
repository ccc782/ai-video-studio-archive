"""V4 Stage B — 叙事级分镜规划 service。

依赖 Stage A 的 ``StoryUnderstanding``；不直接调用 Stage A 服务 — V4 编排
（``popcut/reference_v4/process.py``）负责把 A 的产物喂给 B。
"""

from .shot_plan_service import (
    GeminiShotPlanService,
    PlannedShot,
    ShotPlan,
    ShotPlanError,
    ShotPlanService,
)

__all__ = [
    "ShotPlan",
    "ShotPlanError",
    "ShotPlanService",
    "GeminiShotPlanService",
    "PlannedShot",
]
