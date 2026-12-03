"""v2.1 §D-1 — Humanizer HTTP 路由 (字幕 / 文案 通用)。

后端 humanizer service 已 ship（v2.1 §B-6），voiceover.plan() 内部直调。
本路由把 service 暴露 HTTP 让 SubtitleGenerationModal / 翻译助手 / 任意
modal 都能从前端直接调，不依赖具体 handler。

单 endpoint:
  POST /api/humanize
    in: texts[], style, lang, max_expansion
    out: [{ original, humanized, style_used, from_cache }, ...]

批量 — 一次接收多条字幕，逐条调 humanizer。失败的条返原文 + error_msg。
"""

from __future__ import annotations

import logging
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from state import get_state_service
from vendor_wording import plain_vendor_text

_logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/humanize", tags=["humanize"])


HumanizerStyleLiteral = Literal[
    "casual", "professional", "energetic", "warm", "witty", "documentary",
]


class HumanizeRequest(BaseModel):
    texts: list[str] = Field(..., max_length=200)  # 单次最多 200 条
    style: HumanizerStyleLiteral = "casual"
    style_seed: str = ""
    lang: Literal["zh", "en"] = "zh"
    max_expansion: float = Field(default=1.15, ge=1.0, le=2.0)


class HumanizeResult(BaseModel):
    original: str
    humanized: str
    style_used: str
    style_seed: str
    from_cache: bool = False
    error: str | None = None


class HumanizeResponse(BaseModel):
    results: list[HumanizeResult]


@router.post("", response_model=HumanizeResponse)
def humanize_texts(
    req: HumanizeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> HumanizeResponse:
    """批量润色 — 逐条调 humanizer，单条失败不影响其它条。"""
    humanizer = getattr(handler, "humanizer", None)
    if humanizer is None:
        raise HTTPError(503, "Humanizer service not configured")

    from services.humanizer_service import HumanizerRequest as HReq
    results: list[HumanizeResult] = []
    for text in req.texts:
        if not text or not text.strip():
            results.append(HumanizeResult(
                original=text, humanized=text,
                style_used=req.style, style_seed=req.style_seed,
                from_cache=False,
            ))
            continue
        try:
            r = humanizer.humanize(HReq(
                text=text, style=req.style,  # type: ignore[arg-type]
                style_seed=req.style_seed, lang=req.lang,
                max_expansion=req.max_expansion,
            ))
            results.append(HumanizeResult(
                original=r.original, humanized=r.humanized,
                style_used=r.style_used, style_seed=r.style_seed,
                from_cache=r.from_cache,
            ))
        except Exception as exc:  # noqa: BLE001
            _logger.warning("[humanize] failed for text len=%d: %s", len(text), exc)
            results.append(HumanizeResult(
                original=text, humanized=text,
                style_used=req.style, style_seed=req.style_seed,
                from_cache=False, error=plain_vendor_text(str(exc))[:200],
            ))

    return HumanizeResponse(results=results)
