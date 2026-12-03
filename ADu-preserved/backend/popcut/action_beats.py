"""镜头动作拍点的轻量阶段推断 —— trigger / peak / aftermath。

把一镜内部的动作节拍结构化成三阶段,供首尾帧生成策略与连续性判断使用:
  · trigger   触发 / 起始反应      → 首帧倾向取它(建立)
  · peak      动作峰值 / 张力最高   → 中间帧
  · aftermath 结果态 / 收束        → 尾帧倾向取它(承接下一镜)

移植自 Forget-C/Jellyfish ``services/studio/action_beats.py`` 的关键词打分 + 位置兜底算法
(纯确定性,无 LLM)。本项目暂无 ShotCard.action_beats 结构化字段,故额外提供
``phases_for_description``:把现有 description 按子句切分后同样推断,可直接作用于存量分镜。

reusable 引擎(像 seedance_lint / production_stats):未来 buildPrompt 的帧感知 prompt、
ShotCardPayload.action_beats 字段落地后共用同一套推断,语义零分叉。
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from popcut.at_refs import strip_at_refs

ActionBeatPhase = Literal["trigger", "peak", "aftermath"]

_TRIGGER_KEYWORDS: tuple[str, ...] = (
    "听到", "看到", "看见", "发现", "察觉", "突然", "骤然", "刚", "开始",
    "初次", "异响", "咔嚓", "响起", "推门", "转头", "回头", "睁眼", "抬头",
)
_AFTERMATH_KEYWORDS: tuple[str, ...] = (
    "呼吸急促", "喘", "余韵", "停留", "停住", "站定", "蹲着", "倒在", "保持",
    "恢复", "看向", "余波", "收束", "瘫", "松了口气", "渐渐", "缓缓落下",
)
_PEAK_KEYWORDS: tuple[str, ...] = (
    "脱手", "下坠", "落地", "捂住", "捂耳", "蹲下", "扑", "冲", "举起", "挥",
    "对峙", "爆发", "僵住", "下沉", "摔", "抓住", "撞", "拉扯", "嘶吼",
)

# 子句切分(中英文标点 + 顿号)。供 phases_for_description 用。
_CLAUSE_SEP_RE = re.compile(r"[，。！？；,.!?;\n]+")


@dataclass(frozen=True)
class ActionBeatPhaseItem:
    """单条动作拍点的阶段推断结果。"""
    text: str
    phase: ActionBeatPhase


def _count_hits(text: str, keywords: tuple[str, ...]) -> int:
    return sum(1 for kw in keywords if kw in text)


def infer_action_beat_phase(*, text: str, index: int, total: int) -> ActionBeatPhase:
    """单条拍点的阶段。优先级:aftermath 关键词 > trigger > peak > 位置兜底。

    位置兜底:首条 trigger;尾条(总数≥3)aftermath;其余 peak。
    """
    normalized = (text or "").strip()
    if not normalized:
        return "peak"

    aftermath = _count_hits(normalized, _AFTERMATH_KEYWORDS)
    trigger = _count_hits(normalized, _TRIGGER_KEYWORDS)
    peak = _count_hits(normalized, _PEAK_KEYWORDS)

    if aftermath > 0 and aftermath >= max(trigger, peak):
        return "aftermath"
    if trigger > 0 and trigger >= peak:
        return "trigger"
    if peak > 0:
        return "peak"

    if index == 0:
        return "trigger"
    if total >= 3 and index == total - 1:
        return "aftermath"
    return "peak"


def infer_action_beat_sequence(action_beats: list[str] | None) -> list[ActionBeatPhaseItem]:
    """动作拍点列表 → 带阶段的序列(空白条目剔除)。"""
    beats = [str(b).strip() for b in (action_beats or []) if str(b).strip()]
    total = len(beats)
    return [
        ActionBeatPhaseItem(text=t, phase=infer_action_beat_phase(text=t, index=i, total=total))
        for i, t in enumerate(beats)
    ]


def pick_action_beat_for_frame(
    frame_type: str, action_beats: list[str] | None,
) -> ActionBeatPhaseItem | None:
    """按帧类型挑主拍点:first→trigger、last→aftermath、其余→最后一个 peak(兜底中间)。"""
    seq = infer_action_beat_sequence(action_beats)
    if not seq:
        return None
    if frame_type == "first":
        return next((it for it in seq if it.phase == "trigger"), seq[0])
    if frame_type == "last":
        return next((it for it in seq if it.phase == "aftermath"), seq[-1])
    peaks = [it for it in seq if it.phase == "peak"]
    if peaks:
        return peaks[-1]
    return seq[min(len(seq) // 2, len(seq) - 1)]


def split_description_to_beats(description: str) -> list[str]:
    """把一段画面描述按子句切成拍点候选(剥 @图N（名）引用标记,只留动作语义)。"""
    if not description:
        return []
    text = strip_at_refs(description)
    return [c.strip() for c in _CLAUSE_SEP_RE.split(text) if c.strip()]


def phases_for_description(description: str) -> list[ActionBeatPhaseItem]:
    """对现有 description(无结构化 action_beats 时的存量分镜)直接做阶段推断。"""
    return infer_action_beat_sequence(split_description_to_beats(description))


__all__ = [
    "ActionBeatPhase", "ActionBeatPhaseItem",
    "infer_action_beat_phase", "infer_action_beat_sequence",
    "pick_action_beat_for_frame", "split_description_to_beats", "phases_for_description",
]
