"""最后一公里 · 招牌「一键收尾(One-Tap Finish)」确定性编排骨架。

升级方案命门:一键收尾是**写死安全顺序的确定性流水线,不是 AI agent**。
顺序与去重叠确定性,AI 只在每个子步内部做内容无关判断;每个**改 clip 的子步**
落地前过机械闸门一(check_tighten_only)自检 —— 任一子步越界(重排/换源/拉长)
整步拒绝,绝不让一键收尾改叙事顺序。

本骨架编排已落地的确定性核心(Tidy 合拢 / 统一过场),并预留声音子步(响度/避让,
不改 clip 拓扑、单独走音频管线)。每步带 reason + gate 自检结果,产出一个总提案。
"""

from __future__ import annotations

from typing import Any, TypedDict

from .finishing_tidy import plan_close_gaps
from .finishing_transition import ClipTransition, plan_unify_transitions
from .lastmile_gates import ClipSnapshot, check_tighten_only

# 写死的安全顺序(定稿:统一响度→整理修复→视觉垃圾→…→统一过场→…)。
# 这里先编排已落地的确定性步骤;其余子步接入时插入对应位置,顺序不交给 AI。
FINISHING_ORDER = ["tidy_close_gaps", "unify_transitions"]


class StepResult(TypedDict):
    step: str
    reason: str
    changes: int
    gateViolations: list[str]   # 空 = 过闸门;非空 = 该步被拒
    accepted: bool


class FinishingPlan(TypedDict):
    steps: list[StepResult]
    summary: str
    allAccepted: bool


def plan_finishing(
    clips: list[ClipSnapshot],
    transitions: list[ClipTransition] | None = None,
    *,
    unify_style: str = "hardcut",
    dissolve_sec: float = 0.5,
) -> FinishingPlan:
    """按写死顺序编排确定性收尾子步,每个改 clip 的步过 D1 闸门自检。"""
    steps: list[StepResult] = []

    # 1 · 整理:合拢空隙(改 clip 位置)→ 必须过收紧不重排
    tidy = plan_close_gaps(clips)
    gate = check_tighten_only(tidy["before"], tidy["after"])
    moved = sum(
        1 for a, b in zip(
            sorted(tidy["before"], key=lambda c: str(c.get("id"))),
            sorted(tidy["after"], key=lambda c: str(c.get("id"))),
        ) if abs(float(a.get("startTime", 0)) - float(b.get("startTime", 0))) > 1e-6
    )
    steps.append({
        "step": "tidy_close_gaps",
        "reason": f"合拢 {len(tidy['gaps'])} 处空隙;{len(tidy['overlaps'])} 处重叠仅报告待裁决",
        "changes": moved,
        "gateViolations": gate,
        "accepted": gate == [],
    })

    # 2 · 统一过场(只改转场属性,不动 clip 序列 → 拓扑无变化,天然过闸门)
    if transitions:
        tchanges = plan_unify_transitions(transitions, unify_style, dissolve_sec)  # type: ignore[arg-type]
        steps.append({
            "step": "unify_transitions",
            "reason": f"统一过场为「{unify_style}」,调整 {len(tchanges)} 处",
            "changes": len(tchanges),
            "gateViolations": [],
            "accepted": True,
        })

    all_accepted = all(s["accepted"] for s in steps)
    total_changes = sum(s["changes"] for s in steps)
    summary = "、".join(f"{s['step']}({s['changes']})" for s in steps if s["changes"]) or "无可收尾项"
    return {
        "steps": steps,
        "summary": f"一键收尾:{summary}(共 {total_changes} 处改动)",
        "allAccepted": all_accepted,
    }


def accepted_steps(plan: FinishingPlan) -> list[dict[str, Any]]:
    """只取过闸门、可落地的步骤(被拒的整步丢弃,不静默放行越界)。"""
    return [dict(s) for s in plan["steps"] if s["accepted"]]
