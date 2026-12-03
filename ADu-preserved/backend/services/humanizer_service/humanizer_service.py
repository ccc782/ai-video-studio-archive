"""Humanizer 实现 — 用 LLM 重写 AI 生成的脚本，去掉模板腔调。

提示词工程要点（基于实测）：
  1. 不要说"重写"——LLM 会觉得任务太大，输出长度膨胀
     用"按当前节奏轻微调整"反而效果好
  2. 显式列出"AI 腔特征"：开头模板词（让我们/首先）、并列三件套、
     被动语态、抽象副词（深入地/全面地）、首尾呼应套话
  3. 给出 style_seed（同一 project 第一次 humanize 时随机选并固化）
     保证后续所有调用语气一致
  4. 用户可手动覆盖 style_seed 切风格（"换个更激昂的"）

缓存：内存 dict + (input_hash, style_seed) 做 key，避免重复 LLM 调用。
"""

from __future__ import annotations

import copy
import hashlib
import logging
from dataclasses import dataclass
from typing import Literal, Protocol

from services.llm_service.llm_service import LLMService

_logger = logging.getLogger(__name__)


# 风格语气词。第一次润色随机抽一个，落到 ProductionRun.decisions 里
# 作为 project 级别的"style_seed"。后续所有润色用同一 seed。
HumanizerStyle = Literal[
    "casual",        # 轻松日常（朋友聊天感）
    "professional",  # 专业稳重（演讲 / 讲座）
    "energetic",     # 激昂热情（短视频 hook）
    "warm",          # 温暖治愈（生活随笔）
    "witty",         # 机智俏皮（吐槽 / 评论）
    "documentary",   # 纪录片式（旁白）
]

DEFAULT_STYLE: HumanizerStyle = "casual"

_STYLE_BRIEFS: dict[HumanizerStyle, str] = {
    "casual":       "像朋友清楚讲解，短句自然，有停连感，但不靠口头填充词制造口语感",
    "professional": "稳重但不死板，避免堆叠形容词，举例时用具体数字而非'很多'",
    "energetic":    "短句 + 排比，节奏快，可以用感叹号但不要超过 1 句一个",
    "warm":         "句子稍长且舒缓，多用比喻和感官细节（看到/闻到/想起）",
    "witty":        "保留信息密度但加 1-2 处反差或自嘲，避免油腻和谐音梗",
    "documentary":  "客观第三人称，加'当时''那一年'这类时间锚点，禁用'我们'",
}

BANNED_OPENERS = [
    "让我们", "首先", "众所周知", "本文将", "在当今", "随着",
    "在这个", "你是否", "想象一下", "不知道你",
]

BANNED_PATTERNS = [
    "深入地", "全面地", "高效地", "至关重要", "不可或缺",
    "在这个快节奏的时代", "迈向新台阶", "助力", "赋能",
]


@dataclass
class HumanizerRequest:
    """单次润色请求。"""
    text: str
    style: HumanizerStyle = DEFAULT_STYLE
    # per-project 风格种子，保证多次调用语气一致
    style_seed: str = ""
    # 目标语种（zh / en）。其它语种走 ENGLISH 兜底
    lang: Literal["zh", "en"] = "zh"
    # 长度控制：output 字数不超过 input 字数的多少倍（防膨胀）
    max_expansion: float = 1.15


@dataclass
class HumanizerResult:
    original: str
    humanized: str
    style_used: HumanizerStyle
    style_seed: str
    from_cache: bool = False


class HumanizerService(Protocol):
    def humanize(self, request: HumanizerRequest) -> HumanizerResult:
        ...

    def pick_style_seed(self, project_id: str) -> str:
        """给 project 生成一次性风格 seed（落 ProductionRun.decisions 持久化）。"""
        ...


class HumanizerServiceImpl:
    def __init__(self, llm: LLMService, model: str = "gemini-flash-latest") -> None:
        self._llm = llm
        self._model = model
        # (input_hash, style, seed, lang) -> HumanizerResult
        self._cache: dict[str, HumanizerResult] = {}

    def humanize(self, request: HumanizerRequest) -> HumanizerResult:
        if not request.text.strip():
            return HumanizerResult(
                original=request.text, humanized=request.text,
                style_used=request.style, style_seed=request.style_seed,
            )

        cache_key = self._cache_key(request)
        cached = self._cache.get(cache_key)
        if cached is not None:
            # BUG #8 fix：返回 copy 避免 from_cache 字段污染原 cached 对象。
            # 之前 `cached.from_cache = True; return cached` 让所有同 key
            # 历史返回值的 from_cache 都被改成 True（同一引用）。
            cached_copy = copy.copy(cached)
            cached_copy.from_cache = True
            return cached_copy

        # BUG #7 fix：max_output_tokens 加 cap，防超长输入触发 100K+ tokens
        # （成本爆炸 / API 超时）。8000 是常见 chat completion 实用上限，
        # 对应 ~6000 中文字符或 ~16000 英文 tokens，覆盖 99% 正常旁白场景。
        _MAX_OUTPUT_TOKENS_CAP = 8000
        # Thinking models consume part of ``max_output_tokens`` before they
        # emit visible text. A character-derived budget of ~150 tokens for a
        # short Chinese sentence therefore ended with MAX_TOKENS and persisted
        # fragments such as "其实就是因为它能立刻抓住". Keep a practical
        # floor and reject truncated replies so the original sentence remains
        # intact whenever a provider still cannot finish.
        max_out = min(
            _MAX_OUTPUT_TOKENS_CAP,
            max(1024, int(len(request.text) * request.max_expansion * 3) + 100),
        )

        system_prompt = self._build_system_prompt(request)
        messages = [{"role": "user", "content": request.text}]

        try:
            output = self._llm.chat(
                messages=messages,
                system_prompt=system_prompt,
                model=self._model,
                max_output_tokens=max_out,
                fail_on_truncation=True,
            )
        except Exception as exc:
            _logger.warning("[humanizer] LLM call failed: %s; returning original", exc)
            return HumanizerResult(
                original=request.text, humanized=request.text,
                style_used=request.style, style_seed=request.style_seed,
            )

        humanized = output.strip()
        # 防膨胀兜底。Never slice generated prose at an arbitrary character:
        # doing so persisted clauses ending in punctuation such as "数字，".
        # A complete original sentence is always safer than a shorter broken
        # rewrite, and callers can still request another polish explicitly.
        if len(humanized) > len(request.text) * request.max_expansion * 1.2:
            _logger.warning("[humanizer] output exceeds max_expansion; keeping original")
            humanized = request.text

        result = HumanizerResult(
            original=request.text,
            humanized=humanized,
            style_used=request.style,
            style_seed=request.style_seed,
        )
        self._cache[cache_key] = result
        return result

    def pick_style_seed(self, project_id: str) -> str:
        """同 project_id 总是返回同一 seed（hash 派生）；
        后续若用户主动换 style，调方覆盖即可。"""
        return hashlib.sha1(project_id.encode("utf-8")).hexdigest()[:12]

    # ── private ───────────────────────────────────────────────────

    def _build_system_prompt(self, request: HumanizerRequest) -> str:
        style_brief = _STYLE_BRIEFS.get(request.style, _STYLE_BRIEFS[DEFAULT_STYLE])
        banned_openers = "、".join(BANNED_OPENERS)
        banned_patterns = "、".join(BANNED_PATTERNS)
        if request.lang == "en":
            return (
                "You are a script polisher. Given AI-generated narration, rewrite "
                "in a natural, conversational tone. Keep the same factual content "
                f"and length (±15%). Style: {request.style}. "
                "Avoid corporate jargon, em-dashes for drama, and 'In today's fast-paced world' clichés."
            )
        return (
            f"你是脚本润色助手。把下面这段 AI 生成的旁白改写成更自然的口语，"
            f"保留所有信息，长度尽量接近（±15%）。\n\n"
            f"【目标语气】{request.style} — {style_brief}\n"
            f"【禁止开头】{banned_openers}\n"
            f"【禁止用语】{banned_patterns}\n"
            f"【其它要求】"
            f"  • 不要用「嗯、啊、对、你知道吗」等口头填充词开头或串句\n"
            f"  • 不要并列三件套（短句堆叠）\n"
            f"  • 不要被动语态（如「被…所…」结构）\n"
            f"  • 不要首尾呼应套话\n"
            f"  • 保留专有名词和数字\n"
            f"  • 输出**只**包含改写后的文本，不要解释、不要标题"
        )

    def _cache_key(self, request: HumanizerRequest) -> str:
        raw = f"{request.text}|{request.style}|{request.style_seed}|{request.lang}"
        return hashlib.sha1(raw.encode("utf-8")).hexdigest()
