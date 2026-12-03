"""EditorialBlueprintAgent — "先想后剪" 的推理优先编导蓝图(P0-3)。

2026-06 OSS 调研(四视角收敛)一致结论:AI 剪辑"不可用"的根因不在技术管线,
而在缺**编导判断层**——全局叙事状态 + 情绪优先级 + 跨段冲突消解。Crayotter /
Prompt-Driven Agentic(arXiv 2509.16811)的解法:在选镜/产结构化时间轴**之前**,
先跑一个「不调工具、纯深度推理」的阶段,产出情绪曲线 + 节奏 + 旁白密度 + 冷开/
收尾策略的紧凑蓝图,再让 narrative / edl agent 按它施工。这样"问题出在素材 / 蓝图 /
执行哪一层"可追踪,也把编导判断从执行里剥离。

**关键设计(降认知负载 + 省 API,契合零额外付费约束)**:单次 LLM 调用,但 schema
**先写 `reasoning` 散文、再填结构化字段** —— 让模型"先想后填",拿到"推理先于结构"
的质量收益却只花一次调用(研究说:绝不让模型同时既推理又产结构化输出)。

**零管线重写**:蓝图不新增任何 state 类型;通过 :meth:`EditorialBlueprint.to_hint_text`
渲染成 ``run_narrative`` 早已接受的 ``narrative_strategy_hint`` 字符串喂下去 —— 纯增强。
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any

from services.llm_service.llm_service import LLMService
from state.vlog_state import VlogClip, VlogGoal
from vlog._llm_utils import (
    VlogAgentError, as_float, as_list, as_obj, as_str, call_llm_with_retry,
)

_logger = logging.getLogger(__name__)

# 旁白密度枚举。方向(2026-06-25 用户拍板):旁白很重要、音乐蒙太奇是失败思路。
# 讲述型 vlog 默认 medium/full;sparse 仅给纯风光集。见 docs/VLOG_PIPELINE_RESTRUCTURE_2026-06.md。
_DENSITY_VALUES = {"sparse", "medium", "full"}
_DEFAULT_DENSITY = "medium"


@dataclass(frozen=True)
class EmotionBeat:
    """情绪曲线上的一个节拍。position/intensity 均 0..1。"""
    position: float          # 0..1 在片中的相对位置
    intensity: float         # 0..1 情绪强度(低谷≈0.2,峰值≈0.9)
    note: str                # 这个节拍是什么(如 "雪山下雪·静默重击"/"想家低谷")


@dataclass(frozen=True)
class EditorialBlueprint:
    """一集 VLOG 的编导蓝图 —— 先于选镜的"想清楚要讲什么、情绪怎么走"。"""

    reasoning: str = ""                  # 模型的散文推理(强制先想;不下发,供调试)
    emotional_spine: str = ""            # 一句话情感主线
    story_arc: str = ""                  # 故事弧:开端→推进→高潮→落点(一两句)
    emotion_curve: list[EmotionBeat] = field(default_factory=list[EmotionBeat])
    pacing_plan: str = ""                # 快慢振荡描述
    narration_density: str = _DEFAULT_DENSITY   # sparse|medium|full
    narration_rationale: str = ""        # 为何这个密度
    # ★ 整片旁白脚本(故事脊柱)—— 有序的第一人称旁白句,取代 edl 顺手产的空话。
    #   第 1 句即钩子;每句加画面外的信息/情绪,禁复述画面里已有的。
    narration_script: list[str] = field(default_factory=list[str])
    cold_open: str = ""                  # 冷开场钩子(第一句旁白/画面)
    closing: str = ""                    # 收尾落点
    key_quotes: list[str] = field(default_factory=list[str])   # 原声金句锚(与旁白分工)
    silent_strike_notes: str = ""        # 静默重击建议位

    def to_hint_text(self) -> str:
        """渲染成 run_narrative 的 narrative_strategy_hint 字符串(编导指令块)。
        只下发对下游有用的决策,不下发 reasoning 散文。"""
        lines: list[str] = ["【编导蓝图 · 先想后剪(动手选镜前的顶层决策)】"]
        if self.emotional_spine:
            lines.append(f"情感主线:{self.emotional_spine}")
        if self.story_arc:
            lines.append(f"故事弧:{self.story_arc}")
        if self.narration_script:
            script = "  ".join(f"[{i+1}]{s}" for i, s in enumerate(self.narration_script))
            lines.append(f"旁白脚本(故事脊柱,画面服务它):{script}")
        if self.emotion_curve:
            beats = "  ".join(
                f"{b.position*100:.0f}%↕{b.intensity:.1f}·{b.note}"
                for b in self.emotion_curve
            )
            lines.append(f"情绪曲线:{beats}")
        if self.pacing_plan:
            lines.append(f"节奏:{self.pacing_plan}")
        lines.append(
            f"旁白密度:{self.narration_density}"
            + (f"({self.narration_rationale})" if self.narration_rationale else "")
        )
        if self.cold_open:
            lines.append(f"冷开场钩子:{self.cold_open}")
        if self.closing:
            lines.append(f"收尾落点:{self.closing}")
        if self.key_quotes:
            lines.append("原声金句锚:" + " / ".join(self.key_quotes))
        if self.silent_strike_notes:
            lines.append(f"静默重击位:{self.silent_strike_notes}")
        return "\n".join(lines)


def parse_blueprint(
    data: Any, *, default_density: str = _DEFAULT_DENSITY,
) -> EditorialBlueprint:
    """把(可能脏的)LLM 产物解析成 EditorialBlueprint。

    容错:字段缺失取默认、类型错走 as_* 兜底、密度非法回落 default_density、
    情绪曲线里坏节拍跳过。绝不抛(解析失败也给个空蓝图,下游照跑)。

    ``default_density``:LLM 没给合法密度时的兜底 —— 由风格模板决定(治愈→sparse、
    总结→full),让不同 VLOG 类型有不同旁白密度默认。
    """
    d = as_obj(data)
    # 有些模型会把结果包一层(如 {"blueprint": {...}});解一层。
    if "emotional_spine" not in d and "emotion_curve" not in d:
        for v in d.values():
            inner = as_obj(v)
            if "emotional_spine" in inner or "emotion_curve" in inner:
                d = inner
                break

    curve: list[EmotionBeat] = []
    for raw in as_list(d.get("emotion_curve")):
        b = as_obj(raw)
        if not b:
            continue
        pos = max(0.0, min(1.0, as_float(b.get("position"))))
        inten = max(0.0, min(1.0, as_float(b.get("intensity"), 0.5)))
        curve.append(EmotionBeat(position=pos, intensity=inten,
                                 note=as_str(b.get("note"))))
    curve.sort(key=lambda x: x.position)

    density = as_str(d.get("narration_density"), default_density).strip().lower()
    if density not in _DENSITY_VALUES:
        density = default_density if default_density in _DENSITY_VALUES else _DEFAULT_DENSITY

    quotes = [as_str(q).strip() for q in as_list(d.get("key_quotes")) if as_str(q).strip()]
    script = [as_str(s).strip() for s in as_list(d.get("narration_script")) if as_str(s).strip()]

    return EditorialBlueprint(
        reasoning=as_str(d.get("reasoning")),
        emotional_spine=as_str(d.get("emotional_spine")),
        story_arc=as_str(d.get("story_arc")),
        emotion_curve=curve,
        pacing_plan=as_str(d.get("pacing_plan")),
        narration_density=density,
        narration_rationale=as_str(d.get("narration_rationale")),
        narration_script=script,
        cold_open=as_str(d.get("cold_open")),
        closing=as_str(d.get("closing")),
        key_quotes=quotes,
        silent_strike_notes=as_str(d.get("silent_strike_notes")),
    )


_SYSTEM_PROMPT = """You are a SENIOR VLOG DIRECTOR doing the "thinking" pass that happens BEFORE any cut is made — the step amateur auto-editors skip, which is why their output feels like a soulless slideshow. You do NOT pick source ranges here. You decide the EDITORIAL INTENT and, crucially, you WRITE THE NARRATION SPINE: what story this footage tells, how emotion rises and falls, and the actual first-person narration that carries it.

Direction: this is a NARRATION-DRIVEN STORY VLOG (a person telling a story over their footage + b-roll). Narration is the SPINE and it matters enormously — but it must be STORYTELLING narration, not filler. Do NOT do a music-montage.

Core principles (from studying why AI edits fail):
1. EMOTION FIRST. A cut serves the viewer's feeling before information. Structure/completeness is worthless if it doesn't move someone.
2. TELL A STORY, NOT A LIST OF PLACES. Find ONE emotional throughline (a change, a discovery, a feeling) and make every beat ladder up it.
3. THE NARRATION IS A REAL SCRIPT. Write it. It carries the story between the moments the footage can't speak for itself.

NARRATION DISCIPLINE (this is why the old cuts were "unusable" — the narration was generic filler):
- The FIRST narration line IS the hook — a promise/tension/feeling in the first 3 seconds. Never open with silence or "今天带大家…".
- Every line must ADD what the picture cannot show — inner thought, context, stakes, feeling. NEVER narrate what is already visible on screen ("这是一座山" over a shot of a mountain = banned).
- First-person, spoken, authentic. BAN "编导式空话" / generic pathos ("这一刻真美好", "让我们一起感受"). Be specific to THIS trip/day/person.
- Compression: total narration chars ≈ video_seconds × 4.5 (Chinese speaking-rate budget). Leave breathing room — not wall-to-wall.
- Division of labor: original-audio quotes = real emotional peaks (let them play); narration = connective tissue + reflection between them. They must not talk over each other.

THINK FIRST, THEN STRUCTURE. Write free-form reasoning in `reasoning` FIRST (what's the spine? the arc? the hook? the landing?), THEN fill the fields — including the ACTUAL narration script.

OUTPUT — STRICT JSON object, `reasoning` field FIRST:
{
  "reasoning": str,                     // prose thinking — write this BEFORE the fields below
  "emotional_spine": str,               // ONE sentence: the emotional throughline
  "story_arc": str,                     // 开端→推进→高潮→落点 in one or two sentences
  "narration_script": [str, ...],       // THE ACTUAL first-person narration lines, in order. Line 1 = the hook. Follow every discipline rule above. This is the spine the whole cut is built on.
  "emotion_curve": [                    // 4-7 beats, ordered by position
    {"position": float 0..1, "intensity": float 0..1, "note": str}
  ],
  "pacing_plan": str,                   // pacing in one or two sentences (where to breathe, where to move)
  "narration_density": "sparse"|"medium"|"full",   // default medium; sparse only for pure-scenery episodes
  "narration_rationale": str,
  "cold_open": str,                     // the first-second hook (the opening narration line or moment)
  "closing": str,                       // the final landing beat (show-don't-tell, not a preachy summary)
  "key_quotes": [str, ...],             // 2-4 original-audio lines to protect as real emotional peaks
  "silent_strike_notes": str            // where to let live sound breathe (BGM ducks) — usually the emotional peak
}

Write everything in the cut's primary language. Be concrete and specific to THIS footage — generic answers are useless."""


def _render_user_prompt(clips: list[VlogClip], goal: VlogGoal, style: Any = None) -> str:
    """把主题/时长/平台/基调 + 风格模板的编导哲学 + 各 clip 金句摘要喂给蓝图 agent。"""
    head: list[str] = [
        f"主题:{goal.theme or '(未指定)'}",
        f"目标时长:{goal.target_length_s_min:.0f}-{goal.target_length_s_max:.0f}s"
        if getattr(goal, "target_length_s_min", None) is not None else "目标时长:(未指定)",
        f"平台:{getattr(goal, 'platform', '') or '(未指定)'}",
        f"基调:{getattr(goal, 'tone', '') or '(未指定)'}",
        f"主语言:{getattr(goal, 'primary_language', '') or 'zh'}",
    ]
    # 🎬 风格模板的剪辑大师编导哲学 —— 让"这类片子该怎么想"按 VLOG 类型分化。
    if style is not None and getattr(style, "editorial_philosophy", ""):
        head += [
            "",
            f"═══ 本片风格:{getattr(style, 'label_zh', '')}({getattr(style, 'name', '')})—— 按这套大师思路剪 ═══",
            f"剪辑灵魂:{style.editorial_philosophy}",
            f"情绪弧:{getattr(style, 'emotional_arc', '')}",
            f"旁白密度:{getattr(style, 'narration_density_default', 'medium')}(这类片就该这个密度,除非素材明显不符)",
            f"开场钩子风格:{getattr(style, 'hook_style', '')}",
            f"必须保护(绝不能剪掉):{getattr(style, 'protect', '')}",
            "→ 你的情绪曲线/旁白脚本/节奏都要贴合这套风格,不要用通用套路。",
        ]
    head += [
        "",
        "素材金句摘要(每条 clip 的高分句 gem 4-5):",
    ]
    for c in clips:
        gems = [p.text for p in getattr(c, "phrases", [])
                if (getattr(p, "gem_score", 0) or 0) >= 4
                and getattr(p, "text", "").strip()]
        label = getattr(c, "id", "?")
        if gems:
            head.append(f"  [{label}] " + " | ".join(gems[:6]))
        else:
            head.append(f"  [{label}] (无高分台词,画面/环境素材)")
    head.append("")
    head.append("按上面的原则,先在 reasoning 里想清楚,再产出编导蓝图 JSON。")
    return "\n".join(head)


def run_editorial_blueprint(
    *,
    llm: LLMService,
    clips: list[VlogClip],
    goal: VlogGoal,
    model: str = "gemini-pro-latest",
) -> EditorialBlueprint:
    """跑"先想后剪"蓝图 agent。返回 EditorialBlueprint(解析容错,不抛)。

    用法:把返回值 .to_hint_text() 传给 run_narrative(narrative_strategy_hint=...),
    让 5 幕骨架按编导蓝图施工。这是选镜前的顶层编导判断层。
    """
    if not clips:
        raise VlogAgentError("no clips supplied to EditorialBlueprintAgent")
    # 🎬 按 goal 的风格模板取剪辑大师编导哲学(不同 VLOG 类型不同思路+旁白密度默认)。
    from vlog.blueprint_quality import banned_phrases_in  # 局部 import 避免循环
    from vlog.style_templates import get_template
    style = get_template(getattr(goal, "template_id", None))
    user_prompt = _render_user_prompt(clips, goal, style)

    # 质量闸门(validate 跑在 retry 环内):旁白命中编导式空话 → 打回重写。
    # stash 最后一次可解析产物:模型 3 次都嘴硬时降级接受(闸门是提质不是自杀开关)。
    last_data: dict[str, Any] = {}
    def _quality_gate(d: object) -> None:
        last_data["d"] = d
        cand = parse_blueprint(d, default_density=style.narration_density_default)
        bad = banned_phrases_in(cand.narration_script)
        if bad:
            raise VlogAgentError(
                f"旁白纪律违规(编导式空话):{'、'.join(bad[:3])} —— 重写,要具体到本片")

    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=4096,
            expect="object",
            validate=_quality_gate,
        )
    except VlogAgentError:
        if "d" not in last_data:
            raise                      # 从没解析成功过 → 真失败,向上抛(handler fail-soft)
        _logger.warning("blueprint 质量重试用尽,降级接受最后一版(空话未除净)")
        data = last_data["d"]
    # 密度兜底用风格模板的默认(治愈→sparse、总结→full),而非全局 medium。
    bp = parse_blueprint(data, default_density=style.narration_density_default)
    _logger.info(
        "editorial blueprint[%s]: spine=%r density=%s beats=%d quotes=%d",
        style.name, bp.emotional_spine[:40], bp.narration_density,
        len(bp.emotion_curve), len(bp.key_quotes),
    )
    return bp
