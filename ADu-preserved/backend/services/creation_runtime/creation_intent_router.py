"""Deterministic homepage intent routing for the three official products.

This layer only recommends a product. It never launches work, authorizes paid
operations or silently enters a Beta product. Strong, product-specific wording
may select an official product; ambiguous input remains unselected.
"""

from __future__ import annotations

import re

from state.creation_session_state import (
    AttachmentKind,
    CreationProjectType,
    ProjectTypeCandidate,
)

_ROUTES: dict[CreationProjectType, str | None] = {
    "motion": "motion.authored-film",
    "video-editing": "video-editing.conversational",
    "voiceover": "voiceover.topic-to-video",
    "translation": "translation.subtitle-workflow",
    "screenplay": None,
    "director-production": None,  # DECISIONS 42: offline
    "vlog": None,
    "commerce": None,
    "ai-project": None,
}

_OFFICIAL_TYPES: tuple[CreationProjectType, ...] = (
    "video-editing",
    "voiceover",
    "translation",
)


def _matches(text: str, patterns: tuple[str, ...]) -> bool:
    return any(re.search(pattern, text, flags=re.IGNORECASE) for pattern in patterns)


def _candidate(
    project_type: CreationProjectType,
    confidence: float,
    reason: str,
) -> ProjectTypeCandidate:
    return ProjectTypeCandidate(
        project_type=project_type,
        confidence=max(0.0, min(1.0, confidence)),
        reason=reason,
        route_id=_ROUTES[project_type],
    )


def recommend_creation_products(
    *,
    text: str,
    attachment_kinds: list[AttachmentKind],
    explicit_type: CreationProjectType | None,
) -> tuple[list[ProjectTypeCandidate], CreationProjectType | None]:
    """Return ranked candidates plus a safe automatic selection."""
    if explicit_type is not None:
        return ([
            _candidate(explicit_type, 1.0, "用户在首页显式选择创作结果")
        ], explicit_type)

    normalized = " ".join(text.strip().lower().split())
    has_media = any(kind in ("audio", "video") for kind in attachment_kinds)
    scores: dict[CreationProjectType, tuple[float, str]] = {}

    if _matches(normalized, (
        r"翻译成", r"目标语言", r"双语字幕", r"多语字幕", r"本地化",
        r"译制", r"translate\b", r"subtitles?\s+in\b", r"dub(?:bing)?\b",
    )):
        scores["translation"] = (0.98, "目标语言或多语言交付意图明确")
    elif _matches(normalized, (r"翻译", r"字幕翻译", r"translate")):
        scores["translation"] = (0.90, "包含明确的视频翻译意图")

    if _matches(normalized, (
        r"数字人(?:口播|出镜|视频)",
        r"(?:照片|人像).{0,10}(?:说话|口播|出镜|讲解)",
        r"(?:双人|两人|两位).{0,8}(?:数字人|对话口播)",
        r"(?:真人|开场视频).{0,10}(?:续讲|继续讲)",
        r"真人口播.*(?:包装|动画|重点|素材)",
        r"口播.*(?:包装|动态文字|动画|重点|讲解)",
        r"(?:文案|文章|脚本).*(?:做成|生成).*(?:口播|视频)",
        r"talking[ -]?head.*(?:package|graphics|animation)",
    )):
        scores["voiceover"] = (0.97, "真人口播包装或文案成片意图明确")
    elif _matches(normalized, (r"口播", r"真人出镜", r"知识讲解", r"talking[ -]?head")):
        scores["voiceover"] = (0.78, "包含口播或真人讲解信号")

    if _matches(normalized, (
        r"删(?:掉|除).*(?:停顿|废话|口误|重复)",
        r"(?:收紧|压缩).*(?:停顿|留白|节奏)",
        r"(?:粗剪|精剪|快剪|剪短|去口癖)",
        r"remove.*(?:pause|silence|filler)",
        r"rough cut|jump cut|trim",
    )):
        scores["video-editing"] = (0.97, "已有素材的删句或节奏剪辑目标明确")
    elif _matches(normalized, (r"剪辑", r"剪视频", r"加字幕", r"edit(?:ing)?\b", r"cut\b")):
        scores["video-editing"] = (0.82, "包含已有素材剪辑信号")

    # DECISIONS 42 (11-12): Studio (AI导演) is offline: never recommended; a short drama is the AI 短剧 product's (Beta)
    if _matches(normalized, (r"短剧", r"剧情", r"人物关系", r"分镜生成", r"screenplay")):
        scores["screenplay"] = (0.94, "命中 AI 短剧方向；Beta 需用户确认")
    if _matches(normalized, (r"vlog", r"旅行素材", r"旅程素材", r"生活记录")):
        scores["vlog"] = (0.94, "命中 VLOG 方向；Beta 需用户确认")

    if has_media:
        scores.setdefault("video-editing", (0.58, "已添加音视频，可建立可编辑时间线"))
        scores.setdefault("translation", (0.52, "已添加音视频，可识别并翻译字幕"))
        if "video" in attachment_kinds:
            scores.setdefault("voiceover", (0.46, "视频也可能用于真人口播包装"))

    if not scores:
        scores = {
            "video-editing": (0.36, "可以剪辑已有音视频素材"),
            "voiceover": (0.34, "可以从主题、文案或真人原片制作口播"),
            "translation": (0.32, "可以识别并翻译视频字幕"),
        }

    candidates = sorted(
        (
            _candidate(project_type, confidence, reason)
            for project_type, (confidence, reason) in scores.items()
        ),
        key=lambda item: (-item.confidence, item.project_type),
    )[:3]

    selected: CreationProjectType | None = None
    if candidates and candidates[0].project_type in _OFFICIAL_TYPES:
        runner_up = candidates[1].confidence if len(candidates) > 1 else 0.0
        if candidates[0].confidence >= 0.90 and candidates[0].confidence - runner_up >= 0.12:
            selected = candidates[0].project_type
    return candidates, selected


__all__ = ["recommend_creation_products"]
