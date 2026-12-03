"""Authoritative execution policy for project conversation actions."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


ExecutionPolicy = Literal[
    "auto_run",
    "confirm_cost",
    "confirm_destructive",
    "blocked",
]
ActionRiskLevel = Literal["R1", "R2", "R3"]

AUTO_RUN_CREDIT_LIMIT = 1_000

_KNOWN_LOCAL_CAPABILITIES = frozenset({
    "transcript.delete-range",
    "transcript.restore-range",
    "voiceover-confirm-transcript",
    "voiceover-local-refinement",
    "voiceover-missing-sfx",
    "translation-segment-lock",
    "translation-export",
    "translation-shift-timing",
    "translation-glossary",
    "timeline-health",
    "timeline-compress-gaps",
    "rough-cut.prepare",
    "timeline-tighten",
    "timeline-finish",
})

# These actions use a bounded model call whose product ceiling is comfortably
# below the confirmation threshold, but they are not presented as free.
_KNOWN_LOW_CREDIT_CAPABILITIES = frozenset({
    "voiceover-plan-draft",
})

_HIGH_IMPACT_CAPABILITIES = frozenset({
    "voiceover-replace-shot-media",
    "voiceover-reuse-style",
})


@dataclass(frozen=True)
class ActionExecutionPolicy:
    policy: ExecutionPolicy
    threshold_credits: int
    estimated_credits: int | None
    reason: str
    can_cancel: bool


def evaluate_action_execution_policy(
    *,
    capability_id: str,
    risk_level: ActionRiskLevel,
    estimated_credits: int | None,
    blockers: list[str],
    existing_content_count: int = 0,
    overwrites_existing_content: bool = False,
    overwrites_locked_content: bool = False,
    irreversible: bool = False,
    retryable: bool = True,
) -> ActionExecutionPolicy:
    """Resolve one policy without trusting the renderer to bypass confirmation."""
    normalized_capability = capability_id.strip()
    normalized_blockers = [item.strip() for item in blockers if item.strip()]
    resolved_credits = estimated_credits
    if (
        resolved_credits is None
        and normalized_capability in _KNOWN_LOCAL_CAPABILITIES
    ):
        resolved_credits = 0
    if normalized_blockers:
        return ActionExecutionPolicy(
            policy="blocked",
            threshold_credits=AUTO_RUN_CREDIT_LIMIT,
            estimated_credits=resolved_credits,
            reason="当前工程状态不满足执行条件",
            can_cancel=False,
        )
    replaces_existing_voiceover = (
        normalized_capability == "voiceover-plan-draft"
        and existing_content_count > 0
    )
    if (
        risk_level == "R3"
        or irreversible
        or overwrites_existing_content
        or overwrites_locked_content
        or replaces_existing_voiceover
        or normalized_capability in _HIGH_IMPACT_CAPABILITIES
        or not retryable
    ):
        return ActionExecutionPolicy(
            policy="confirm_destructive",
            threshold_credits=AUTO_RUN_CREDIT_LIMIT,
            estimated_credits=resolved_credits,
            reason="这项操作会覆盖既有内容或无法安全重试",
            can_cancel=False,
        )
    if (
        resolved_credits is None
        and normalized_capability in _KNOWN_LOW_CREDIT_CAPABILITIES
    ):
        return ActionExecutionPolicy(
            policy="auto_run",
            threshold_credits=AUTO_RUN_CREDIT_LIMIT,
            estimated_credits=None,
            reason="该能力已限制在低于 1000 积分的自动执行范围",
            can_cancel=True,
        )
    if resolved_credits is None:
        return ActionExecutionPolicy(
            policy="confirm_cost",
            threshold_credits=AUTO_RUN_CREDIT_LIMIT,
            estimated_credits=None,
            reason="当前无法得到可靠报价，执行前需要确认",
            can_cancel=True,
        )
    if resolved_credits >= AUTO_RUN_CREDIT_LIMIT:
        return ActionExecutionPolicy(
            policy="confirm_cost",
            threshold_credits=AUTO_RUN_CREDIT_LIMIT,
            estimated_credits=resolved_credits,
            reason=f"预计用量达到 {AUTO_RUN_CREDIT_LIMIT} 积分确认线",
            can_cancel=True,
        )
    return ActionExecutionPolicy(
        policy="auto_run",
        threshold_credits=AUTO_RUN_CREDIT_LIMIT,
        estimated_credits=resolved_credits,
        reason=(
            "本地或免费操作，直接开始"
            if resolved_credits == 0
            else f"预计 {resolved_credits} 积分，低于自动执行确认线"
        ),
        can_cancel=True,
    )


__all__ = [
    "AUTO_RUN_CREDIT_LIMIT",
    "ActionExecutionPolicy",
    "ActionRiskLevel",
    "ExecutionPolicy",
    "evaluate_action_execution_policy",
]
