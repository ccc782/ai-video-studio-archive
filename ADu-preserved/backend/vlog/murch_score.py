"""Murch Rule of Six —— 把奥斯卡剪辑师 Walter Murch 的"好剪辑点"六项加权
做成一个可复用的评分函数,给 VLOG 的编导判断一把**情绪优先**的尺。

来源(2026-06 调研):Murch《In the Blink of an Eye》的 Rule of Six —— 一个剪辑
点/一个镜头取舍好不好,按六个维度加权,且**牺牲顺序**是硬约束:宁可牺牲空间
连续也别牺牲视线,宁可牺牲节奏也别牺牲故事,**永远不要为别的牺牲情绪**。

    | 维度           | 权重 |
    |----------------|------|
    | Emotion 情绪   | 51%  |
    | Story 故事     | 23%  |
    | Rhythm 节奏    | 10%  |
    | Eye-trace 视线 | 7%   |
    | 2D 平面        | 5%   |
    | 3D 空间        | 4%   |

这直接治我们记忆里那个病根:旧的"结构完整度"评分会给出 97.7 的高分,而真编导
只给 16 —— 因为它把"有没有结构/信息全不全"当成质量,却对"能不能打动观众"无感。
Murch 权重把 51% 押在情绪上,并用 :func:`emotion_gate` 让情绪成为**其它五项加起来
也无法翻盘**的硬门槛。

纯逻辑、零 I/O、零依赖 —— 可被 edl_agent 选镜、director_judge 复合分、renderer
取舍共用。所有输入分数按 **0..1** 归一。
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field

# Rule of Six 权重(和为 1.0)。
MURCH_WEIGHTS: dict[str, float] = {
    "emotion": 0.51,
    "story": 0.23,
    "rhythm": 0.10,
    "eye_trace": 0.07,
    "plane_2d": 0.05,
    "space_3d": 0.04,
}

# 情绪硬门槛(0..1)。情绪低于此,无论其它五项多高,都判"未达可发布"。
# 0.6 = "情绪至少要及格偏上",对应 Murch"永远不要为别的牺牲情绪"。
EMOTION_GATE = 0.6

# 牺牲优先级(可牺牲 → 不可牺牲)。数字越大越不可牺牲,用于取舍冲突时排序。
SACRIFICE_ORDER: dict[str, int] = {
    "space_3d": 1,
    "plane_2d": 2,
    "eye_trace": 3,
    "rhythm": 4,
    "story": 5,
    "emotion": 6,
}


def _clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else 1.0 if x > 1.0 else x


@dataclass(frozen=True)
class MurchScore:
    """一次 Murch 评分的结果。"""

    composite: float                       # 0..100 加权复合分
    emotion: float                         # 0..1 情绪轴(单列出来,因为它是硬门)
    gate_passed: bool                      # 情绪是否过硬门槛
    axes: dict[str, float] = field(default_factory=dict[str, float])  # 各轴 0..1

    @property
    def publishable(self) -> bool:
        """既要复合分够高(≥70/100),又要情绪过硬门 —— 缺一不可发布。"""
        return self.gate_passed and self.composite >= 70.0


def murch_composite(
    axes: Mapping[str, float], *, emotion_gate: float = EMOTION_GATE,
) -> MurchScore:
    """按 Rule of Six 权重把六轴分数(各 0..1)聚成 0..100 复合分 + 情绪硬门。

    缺失的轴按 0 计(保守:没测到就不给分)。未知的 key 忽略。
    """
    clamped = {k: _clamp01(float(axes.get(k, 0.0))) for k in MURCH_WEIGHTS}
    composite = 100.0 * sum(clamped[k] * w for k, w in MURCH_WEIGHTS.items())
    emotion = clamped["emotion"]
    return MurchScore(
        composite=round(composite, 2),
        emotion=round(emotion, 4),
        gate_passed=emotion >= emotion_gate,
        axes=clamped,
    )


# 我们现有 9 个 director 维度 → Murch 六轴的映射。
# 每个 Murch 轴 = 若干 director 维度的均值(输入均为 0..1 归一分)。
#   emotion  ← 情感曲线 + 开场钩子 + 收尾(观众"被打动/被留住"的三处)
#   story    ← 叙事弧 + 金句拣选 + 人物 + 旁白(说的是什么/有没有故事)
#   rhythm   ← 节奏
#   eye_trace← 场次衔接(注意力在切点间是否平滑)
#   2D/3D    ← 暂用场次衔接做代理(视觉/空间连续性我们还没有像素级信号,
#              待接入 saliency/光流后替换,见蓝图 P2)
_DIR_TO_MURCH: dict[str, list[str]] = {
    "emotion": ["emotional_arc", "hook", "closing"],
    "story": ["story_arc", "quote_selection", "character", "narration"],
    "rhythm": ["pacing"],
    "eye_trace": ["scene_flow"],
    "plane_2d": ["scene_flow"],
    "space_3d": ["scene_flow"],
}


def selection_score(
    *, emotion: float, story: float = 0.0, visual: float = 0.0, motion: float = 0.0,
) -> float:
    """候选镜头/片段的 **Murch 加权保留分**(0..100,情绪优先)—— edl 选材排序用(R3/B3)。

    治 M2(选材看转录不看画面→流水账):选材分不再只看 gem(语义),而是
    **情绪为主(51%)+ 故事(23%)+ 视觉(16%)+ 运动(10%)** 的复合。**无对白片的分
    从 visual/motion 来,不再因转录空而掉 0**。各入参 0..1。

    映射:emotion→emotion(51%)、story→story(23%)、motion→rhythm(10%)、
    visual→eye_trace+plane_2d+space_3d(共 16%,视觉/构图/空间连续性的代理)。
    视觉信号接入前(B6/Lighthouse),visual/motion 可用现有 clip 级粗代理喂。
    """
    v = _clamp01(visual)
    return murch_composite({
        "emotion": emotion, "story": story, "rhythm": motion,
        "eye_trace": v, "plane_2d": v, "space_3d": v,
    }).composite


def from_director_dims(
    dim_scores: Mapping[str, float], *, emotion_gate: float = EMOTION_GATE,
) -> MurchScore:
    """把我们 9 维 director 分(各 0..1 归一)投影到 Murch 六轴再评分。

    让 director_judge 无需额外 LLM 调用,就能拿到一个"情绪优先"的复合分 + 硬门。
    某轴的贡献维度全缺时,该轴按 0 计。
    """
    axes: dict[str, float] = {}
    for murch_axis, dirs in _DIR_TO_MURCH.items():
        vals = [_clamp01(float(dim_scores[d])) for d in dirs if d in dim_scores]
        axes[murch_axis] = sum(vals) / len(vals) if vals else 0.0
    return murch_composite(axes, emotion_gate=emotion_gate)
