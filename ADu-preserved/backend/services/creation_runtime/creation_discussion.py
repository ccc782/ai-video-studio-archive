"""Deterministic projection for the pre-project creative discussion."""

from __future__ import annotations

import re
from dataclasses import dataclass

from services.creation_runtime.creation_intent_router import (
    recommend_creation_products,
)
from state.creation_session_state import (
    AttachmentKind,
    CreationProjectType,
    CreationSession,
    IntakeAttachmentRef,
    ProjectTypeCandidate,
)


@dataclass(frozen=True)
class CreationDiscussionProjection:
    objective: str
    turn_count: int
    candidates: list[ProjectTypeCandidate]
    recommended_type: CreationProjectType | None
    brief_ready: bool


_CORRECTION_PREFIX = re.compile(
    r"^(?:改成|改为|不是|不要|别|还是|另外|补充|再加|保留|去掉|但)",
)


def _project_objective(user_points: list[str]) -> str:
    """Keep a concise working brief while retaining short corrections."""
    if not user_points:
        return ""
    newest = user_points[-1].strip()
    meaningful_length = len("".join(newest.split()))
    if meaningful_length >= 20 and not _CORRECTION_PREFIX.search(newest):
        return newest[-1_200:]
    return "；".join(user_points[-2:])[-1_200:]


def project_creation_discussion(
    session: CreationSession,
    *,
    user_text: str,
    attachments: list[IntakeAttachmentRef],
) -> CreationDiscussionProjection:
    """Project a discussion turn without creating or launching a project."""
    user_points = [
        message.text.strip()
        for message in session.messages
        if message.role == "user" and message.text.strip()
    ]
    normalized_text = user_text.strip()
    if normalized_text:
        user_points.append(normalized_text)

    # Keep the brief useful and bounded while the full conversation remains in
    # ``messages``. A complete new direction replaces the old summary; a short
    # correction keeps enough context to remain actionable.
    objective = _project_objective(user_points)
    attachment_kinds: list[AttachmentKind] = [
        attachment.kind for attachment in attachments
    ]
    candidates, _automatic_selection = recommend_creation_products(
        text=objective,
        attachment_kinds=attachment_kinds,
        explicit_type=None,
    )
    strongest_confidence = candidates[0].confidence if candidates else 0.0
    topic_video_signal = re.search(
        r"(?:做|拍|制作|策划).{0,8}(?:一条|一个|一期|系列)?.{0,12}(?:视频|内容)|"
        r"(?:观众|受众|职场人|小白|初学者|科普|教程|知识分享|讲清楚)",
        objective,
        flags=re.IGNORECASE,
    )
    if not attachments and topic_video_signal and strongest_confidence < 0.70:
        alternatives = [
            candidate for candidate in candidates
            if candidate.project_type != "voiceover"
        ][:2]
        candidates = [ProjectTypeCandidate(
            project_type="voiceover",
            confidence=0.82,
            reason="主题、目标观众或知识表达方向明确，可先形成口播首稿",
            route_id="voiceover.topic-to-video",
        ), *alternatives]
    strongest = candidates[0] if candidates else None
    recommended_type = (
        strongest.project_type
        if strongest is not None and strongest.confidence >= 0.70
        else None
    )
    meaningful_length = len("".join(objective.split()))
    brief_ready = recommended_type is not None and (
        bool(attachments)
        or meaningful_length >= 12
        or len(user_points) >= 2
    )
    return CreationDiscussionProjection(
        objective=objective,
        turn_count=len(user_points),
        candidates=candidates,
        recommended_type=recommended_type,
        brief_ready=brief_ready,
    )


__all__ = ["CreationDiscussionProjection", "project_creation_discussion"]
