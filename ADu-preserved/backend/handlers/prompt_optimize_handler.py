"""Prompt optimizer handler — rewrites a user's prompt per an instruction.

通用 PromptAIOptimize 按钮(图像/视频/配音/分镜各处)的后端。走裸 Gemini ``generateContent`` HTTP。

**根因(2026-06 修复)**: 之前用户反复遇到"优化结果半句截断 + 被翻成英文"。实测同一条 prompt
连打 6 次,4 次坏(截断在 62/82/131/161 字随机长度,其中 2 次还混英文)。根因不是提示词不够
严,而是 **``gemini-flash-latest`` 是 thinking 模型,而本处只给了 ``maxOutputTokens=1024``**:
思考 token 把输出预算随机吃光,答案就在随机位置半句停;思考还常"用英文推理"导致译走样。
对照:同仓其它能正常出完整中文的 Gemini 调用都给 4000~16384 token。

**源头修复(非提示词堆砌、非重试绕圈)**:
  1. ``thinkingConfig.thinkingBudget = 0`` —— 改写任务不需要思维链,关掉即不再吃预算、不再英文跑偏。
  2. ``maxOutputTokens`` 1024 → 8192 —— 即使思考没完全关掉,8192 也喂不满,答案必能写完。
  3. @图N（名）发送前换 __REF_i__ 占位符、收到后还原(纯前后处理,防模型改号/翻译引用)。
之后一次调用即可;仅保留确定性兜底(截断/翻译/结构坏 → 报错或退回原文,绝不把坏结果给用户)。
"""

from __future__ import annotations

import logging
import time
from threading import RLock
from typing import TYPE_CHECKING, Callable

from _routes._errors import HTTPError
from api_types import OptimizePromptRequest, OptimizePromptResponse
from gemini_endpoint import BASE_URL as _GEMINI_BASE
from handlers.base import StateHandlerBase
from handlers.prompt_optimize_common import (
    input_is_cjk,
    is_hard_broken,
    is_lang_mismatch,
    lang_rule,
    protect_asset_tags,
    restore_asset_tags,
)
from pydantic import BaseModel, Field, ValidationError
from services.interfaces import HTTPClient, HttpResponseLike, HttpTimeoutError, JSONValue
from state.app_state_types import AppState

if TYPE_CHECKING:
    from runtime_config.runtime_config import RuntimeConfig

logger = logging.getLogger(__name__)

# 输出预算。1024 会被 thinking token 吃光导致随机半句停 —— 给足 8192,改写答案(通常 <400 字)
# 必能写完。配合 thinkingBudget=0 双保险。
_MAX_OUTPUT_TOKENS = 8192
# finishReason == 这些(或拿不到)算正常收尾;其它(MAX_TOKENS/RECITATION/SAFETY/…)= 半句停。
_OK_FINISH_REASONS = frozenset({"STOP", "FINISH_REASON_STOP", "", "1"})


class _GeminiPart(BaseModel):
    text: str = ""


class _GeminiContent(BaseModel):
    parts: list[_GeminiPart] = Field(default_factory=list["_GeminiPart"])


class _GeminiCandidate(BaseModel):
    content: _GeminiContent = Field(default_factory=_GeminiContent)
    # generateContent 在半句停时仍返回 candidate,但带 finishReason=MAX_TOKENS/RECITATION/…
    finish_reason: str = Field(default="", alias="finishReason")


class _GeminiResponsePayload(BaseModel):
    candidates: list[_GeminiCandidate] = Field(min_length=1)


def _extract(payload: object) -> tuple[str, str]:
    """返回 (text, finish_reason)。text 为各 part 拼接(半句停时也可能有残文)。"""
    try:
        parsed = _GeminiResponsePayload.model_validate(payload)
    except ValidationError as exc:
        raise HTTPError(500, "GEMINI_PARSE_ERROR") from exc
    cand = parsed.candidates[0]
    text = "".join(p.text for p in cand.content.parts)
    return text, cand.finish_reason


def _is_truncated(finish_reason: str) -> bool:
    return finish_reason.upper() not in _OK_FINISH_REASONS


class PromptOptimizeHandler(StateHandlerBase):
    def __init__(
        self,
        state: AppState,
        lock: RLock,
        config: RuntimeConfig,
        http: HTTPClient,
        gemini_key_source: Callable[[], str] | None = None,
    ) -> None:
        super().__init__(state, lock, config)
        self._http = http
        # Lazy resolver so settings-UI updates + admin-panel key rotations
        # apply without a backend restart. Falls back to the app_settings
        # field alone when the composition root didn't wire a richer source
        # (e.g. tests).
        self._gemini_key_source: Callable[[], str] = (
            gemini_key_source if gemini_key_source is not None
            else (lambda: "")
        )

    def optimize(self, req: OptimizePromptRequest) -> OptimizePromptResponse:
        gemini_api_key = self._gemini_key_source().strip()
        if not gemini_api_key:
            raise HTTPError(400, "GEMINI_API_KEY_MISSING")

        # @图N（名称） 资源引用 → __REF_i__ 占位符,防模型改号/翻译;收到后还原。
        sanitized, tags = protect_asset_tags(req.text)
        src_cjk = input_is_cjk(req.text)
        rule = lang_rule(src_cjk)

        instruction = req.instruction.strip()
        direction_line = (
            f"优化方向：{instruction}"
            if instruction else
            "优化方向：未指定，默认做「润色 + 加强画面感 + 精简冗余」"
        )
        context_line = f"使用场景：{req.context.strip()}\n" if req.context.strip() else ""
        system_text = (
            rule + "\n"
            "你是资深视频/图像/配音/短剧制作助手。把用户的创作提示词改写得更专业、更有画面感。\n"
            "- 只输出改写后的 prompt 正文，不要解释、标题、引号\n"
            "- 保留人物/场景/动作等关键信息\n"
            "- 原文中以双下划线包裹的占位符（素材引用）必须原样保留，不得改写/删除/翻译；"
            "更不要自行编造、套用或新增任何占位符\n"
            "- 输出语言与原文一致，绝不翻译\n"
        )
        user_text = (
            f"{rule}\n\n"
            f"{context_line}{direction_line}\n\n"
            f"原 prompt：\n{sanitized}\n\n"
            f"请直接输出改写后的 prompt 正文。"
        )

        gemini_url = f"{_GEMINI_BASE}/v1beta/models/gemini-flash-latest:generateContent"
        contents: list[JSONValue] = [{"role": "user", "parts": [{"text": user_text}]}]
        system_instruction: dict[str, JSONValue] = {"parts": [{"text": system_text}]}
        generation_config: dict[str, JSONValue] = {
            "temperature": 0.7,
            "maxOutputTokens": _MAX_OUTPUT_TOKENS,
            # ★ 根因修复:gemini-flash-latest 是 thinking 模型,思考 token 会把输出预算吃光导致
            #   随机半句停 + 英文跑偏。改写任务不需要思维链,关掉(budget=0)即根治。
            "thinkingConfig": {"thinkingBudget": 0},
        }
        payload: dict[str, JSONValue] = {
            "contents": contents,
            "systemInstruction": system_instruction,
            "generationConfig": generation_config,
        }

        # 关掉思考 + 8192 预算后,单次调用即可,无需重试绕圈。仅保留确定性兜底:
        # 坏结果(截断/翻译/结构坏)绝不交给用户。
        response = self._call_gemini(gemini_url, gemini_api_key, payload)
        if response.status_code != 200:
            logger.error("Gemini optimize error: %s - %s", response.status_code, response.text)
            raise HTTPError(response.status_code, f"Gemini API error: {response.text}")

        raw, finish_reason = _extract(response.json())
        if _is_truncated(finish_reason):
            # 关思考 + 8192 后基本不会发生;真发生说明上游异常,报错让用户重试,绝不返残文。
            logger.warning("[prompt/optimize] unexpected truncation (finish=%s)", finish_reason)
            raise HTTPError(500, "提示词优化被模型中途截断，请再点一次优化。")

        optimized = _strip_wrapping_quotes(restore_asset_tags(raw.strip(), tags))
        if is_lang_mismatch(optimized, source_is_cjk=src_cjk):
            logger.warning("[prompt/optimize] language mismatch — returning original text")
            return OptimizePromptResponse(optimized=req.text)   # 被翻译 → 原样退回,绝不返英文
        if is_hard_broken(optimized, tags):
            raise HTTPError(500, "提示词优化结果结构异常（引用标签未还原干净），请再点一次优化。")
        return OptimizePromptResponse(optimized=optimized)

    def _call_gemini(
        self,
        url: str,
        api_key: str,
        payload: dict[str, JSONValue],
    ) -> HttpResponseLike:
        """单次 generateContent 调用,含连接级(ssl/eof/connection)重试。"""
        last_exc: Exception | None = None
        for attempt in range(3):
            try:
                return self._http.post(
                    url,
                    headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                    json_payload=payload,
                    timeout=30,
                )
            except HttpTimeoutError as exc:
                raise HTTPError(504, "Gemini API request timed out") from exc
            except Exception as exc:
                exc_str = str(exc).lower()
                is_retryable = "ssl" in exc_str or "eof" in exc_str or "connection" in exc_str
                if is_retryable and attempt < 2:
                    logger.warning("Gemini optimize error (attempt %d/3): %s", attempt + 1, exc)
                    time.sleep(1.5 * (attempt + 1))
                    last_exc = exc
                else:
                    raise HTTPError(500, str(exc)) from exc
        raise HTTPError(500, str(last_exc) if last_exc else "Gemini request failed after retries")


def _strip_wrapping_quotes(text: str) -> str:
    # Strip leading/trailing quote marks the model sometimes adds despite
    # being told not to; keeps the downstream textarea clean.
    if text.startswith(("“", '"', "「")) and text.endswith(("”", '"', "」")):
        return text[1:-1].strip()
    return text
