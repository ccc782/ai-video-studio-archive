"""Fake StoryUnderstandingService — 测试用，不调网络。

支持三种模式（跟 FakeScriptReverseService 同模式）：
  • 默认：返回固定的"古装权谋"理解，3 主角 + 2 配角 + 2 recurring + 2 oneshot
    + 2 prop + 3 beats，够 V4 编排测试用
  • ``override=...`` 注入特定 fixture
  • ``should_raise=True`` 模拟服务失败（测降级路径）

记录调用细节（``last_input``、``call_count``）便于断言。
"""

from __future__ import annotations

from pathlib import Path

from .story_understanding_service import (
    NarrativeBeat,
    StoryProp,
    StoryProtagonist,
    StoryScene,
    StoryUnderstanding,
    StoryUnderstandingError,
)


# fixture 字段尽量真实，让 ShotPlanService 的测试可以引用其中的 id /
# name / prompt_seed 不需要重新构造。
_DEFAULT_FIXTURE = StoryUnderstanding(
    logline="落魄少爷被未婚妻退婚，被迫领悟人间冷暖",
    genre="古装权谋",
    tone="压抑克制，低饱和，大量近景与剪影",
    pacing="slow",
    visual_style="手持镜头，大量过肩，低光暖调，浅景深",
    protagonists=[
        StoryProtagonist(
            id="p1", name="少爷", role="男主",
            screen_time_pct=70, visual_anchor_ts=3.2,
            appearances=[(0.0, 30.0), (45.0, 90.0)],
            arc="从傲气到隐忍，意识到自己一无所有",
            prompt_seed="一个二十多岁的中国古装少爷，长袍束发，俊朗忧郁",
        ),
        StoryProtagonist(
            id="p2", name="未婚妻", role="女主",
            screen_time_pct=20, visual_anchor_ts=8.0,
            appearances=[(7.0, 15.0), (50.0, 60.0)],
            arc="决绝退婚的强势女主",
            prompt_seed="一位古装女子，端庄冷艳，红衣翠钿",
        ),
    ],
    supporting_cast=[
        StoryProtagonist(
            id="sc1", name="管家", role="忠仆",
            screen_time_pct=5, visual_anchor_ts=20.0,
            appearances=[(20.0, 22.0)],
            arc="陪伴主角的老仆",
            prompt_seed="五十多岁的中国古装管家，弯腰躬身",
        ),
    ],
    recurring_scenes=[
        StoryScene(
            id="s1", name="府邸正厅",
            appearances=[(0.0, 10.0), (45.0, 55.0), (80.0, 90.0)],
            visual_anchor_ts=2.0,
            prompt_seed="一座典型的中式古代府邸正厅，雕梁画栋，红木桌椅",
            lock_consistency=True,
        ),
    ],
    oneshot_scenes=[
        StoryScene(
            id="os1", name="后花园",
            appearances=[(30.0, 40.0)],
            visual_anchor_ts=35.0,
            prompt_seed="一处中式后花园，假山流水，桃花盛开",
            lock_consistency=False,
        ),
    ],
    key_props=[
        StoryProp(
            id="kp1", name="退婚书",
            appearances=[(10.0, 12.0), (55.0, 57.0)],
            visual_anchor_ts=11.0,
            prompt_seed="一张折叠整齐的古代退婚书，朱砂印泥",
        ),
    ],
    narrative_beats=[
        NarrativeBeat(
            beat_idx=1, time_range=(0.0, 30.0),
            intent="建立主角的傲气与未婚妻关系",
            tension=2, dialogue_summary="主角向未婚妻许诺。",
        ),
        NarrativeBeat(
            beat_idx=2, time_range=(30.0, 60.0),
            intent="未婚妻当众退婚，主角颜面尽失",
            tension=5, dialogue_summary="未婚妻递出退婚书。",
        ),
        NarrativeBeat(
            beat_idx=3, time_range=(60.0, 90.0),
            intent="主角在府邸独酌，意识到人生败局",
            tension=4, dialogue_summary="主角自言自语，悔不当初。",
        ),
    ],
    inferred_script_md="# 第一场 府邸正厅\n[场景：少爷与未婚妻品茶]\n少爷：他日娶你过门。\n未婚妻：（冷笑）",
    raw_response_chars=0,
)


class FakeStoryUnderstandingService:
    def __init__(
        self,
        override: StoryUnderstanding | None = None,
        *,
        should_raise: bool = False,
    ) -> None:
        self._override = override
        self._should_raise = should_raise
        self.call_count = 0
        self.last_input: Path | None = None

    def understand(self, video_path: Path) -> StoryUnderstanding:
        self.call_count += 1
        self.last_input = video_path
        if self._should_raise:
            raise StoryUnderstandingError("fake failure (test)")
        return self._override or _DEFAULT_FIXTURE


__all__ = ["FakeStoryUnderstandingService"]
