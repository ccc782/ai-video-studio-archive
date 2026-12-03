"""Fake ShotPlanService — 测试用，不调网络。

支持三种模式（跟 FakeStoryUnderstandingService 同模式）：
  • 默认：返回 fixture shot list，引用 FakeStoryUnderstandingService 默认
    fixture 的 id（p1/p2/s1/os1/kp1）
  • ``override=...`` 注入特定 fixture
  • ``should_raise=True`` 模拟服务失败

记录 ``last_video_path`` + ``last_story`` 便于断言。
"""

from __future__ import annotations

from pathlib import Path

from services.story_understanding_service import StoryUnderstanding

from .shot_plan_service import PlannedShot, ShotPlan, ShotPlanError


# fixture 引用 FakeStoryUnderstandingService 默认产物的 id —
# 调用方可以串起来 A→B 整条流水线测端到端。
_DEFAULT_FIXTURE = ShotPlan(
    shots=[
        PlannedShot(
            shot_idx=1, time_range=(0.0, 5.0), beat_idx=1,
            character_ids=["p1"], scene_id="s1", prop_ids=[],
            shot_type="MS", camera_movement="fixed",
            lighting="府邸内暖黄油灯",
            action="少爷端起茶杯，目光望向窗外",
            emotion="若有所思",
            dialogue="他日娶你过门",
            prompt=(
                "[全局风格]：压抑克制，低饱和，大量近景与剪影；"
                "手持镜头，大量过肩，低光暖调，浅景深。"
                "[场景]：一座典型的中式古代府邸正厅，雕梁画栋，红木桌椅。"
                "[人物]：一个二十多岁的中国古装少爷，长袍束发，俊朗忧郁。"
                "[动作 + 情绪]：少爷端起茶杯，目光望向窗外，若有所思。"
                "[镜头语言]：MS 中景，fixed 固定机位，暖黄油灯。"
            ),
        ),
        PlannedShot(
            shot_idx=2, time_range=(5.0, 12.0), beat_idx=1,
            character_ids=["p1", "p2"], scene_id="s1", prop_ids=[],
            shot_type="MCU", camera_movement="pan",
            lighting="窗外日光斜入",
            action="未婚妻冷笑，转身背对少爷",
            emotion="决绝",
            dialogue="不必了",
            prompt=(
                "[全局风格]：压抑克制，低饱和，大量近景与剪影。"
                "[场景]：府邸正厅，雕梁画栋。"
                "[人物]：少爷与未婚妻同框，未婚妻红衣翠钿。"
                "[动作 + 情绪]：未婚妻冷笑转身背对，决绝。"
                "[镜头语言]：MCU 近景，pan 平移。"
            ),
        ),
    ],
    raw_response_chars=0,
)


class FakeShotPlanService:
    def __init__(
        self,
        override: ShotPlan | None = None,
        *,
        should_raise: bool = False,
    ) -> None:
        self._override = override
        self._should_raise = should_raise
        self.call_count = 0
        self.last_video_path: Path | None = None
        self.last_story: StoryUnderstanding | None = None

    def plan(
        self,
        video_path: Path,
        story: StoryUnderstanding,
    ) -> ShotPlan:
        self.call_count += 1
        self.last_video_path = video_path
        self.last_story = story
        if self._should_raise:
            raise ShotPlanError("fake failure (test)")
        return self._override or _DEFAULT_FIXTURE


__all__ = ["FakeShotPlanService"]
