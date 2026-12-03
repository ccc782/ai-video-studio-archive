"""Fake Humanizer — 测试用，按规则简单替换不调 LLM。"""

from __future__ import annotations

import hashlib

from .humanizer_service import (
    HumanizerRequest,
    HumanizerResult,
    BANNED_OPENERS,
    BANNED_PATTERNS,
)


class FakeHumanizerService:
    """简易实现：去掉 banned 词，前缀加 "[humanized] "。"""

    def __init__(self) -> None:
        self.calls: list[HumanizerRequest] = []

    def humanize(self, request: HumanizerRequest) -> HumanizerResult:
        self.calls.append(request)
        if not request.text.strip():
            return HumanizerResult(
                original=request.text, humanized=request.text,
                style_used=request.style, style_seed=request.style_seed,
            )
        text = request.text
        for opener in BANNED_OPENERS:
            if text.startswith(opener):
                text = text[len(opener):].lstrip("，,. ")
                break
        for bad in BANNED_PATTERNS:
            text = text.replace(bad, "")
        return HumanizerResult(
            original=request.text,
            humanized=f"[humanized:{request.style}] {text}",
            style_used=request.style,
            style_seed=request.style_seed,
        )

    def pick_style_seed(self, project_id: str) -> str:
        # 与 real impl 一致：sha1 前 12 字符。跨进程 deterministic（Python
        # 内建 hash() 是 randomized，不能用于持久化 seed）。
        return hashlib.sha1(project_id.encode("utf-8")).hexdigest()[:12]
