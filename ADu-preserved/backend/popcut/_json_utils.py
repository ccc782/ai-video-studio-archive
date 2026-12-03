"""LLM 文本 → JSON 的五层渐进容错解析(pyright strict 友好)。

Gemini / GPT 产出"应该是 JSON"的文本时常见脏污:套 markdown 代码块、尾逗号、
全角引号「""」、单引号 dict、Python 字面量(True/False/None)、前后裹解说文字。
默认 ``json.loads`` 对这些一律 500。本模块把容错收口成一个 ``loads_json_loose``,
取代各处散落的"strip fence + 正则 [.*]"两层兜底。

借鉴 Forget-C/Jellyfish ``backend/app/chains/agents/base.py`` 的五层修复思路,
但不引入 LangChain —— 只移植纯解析逻辑。

层级(逐层降级,前一层失败才进下一层):
  1. 剥 markdown 代码围栏
  2. ``json.loads(strict=False)`` —— 容忍字符串内裸换行/制表符
  3. 修复(尾逗号 / 全角与花引号 → 直引号)后再 ``json.loads``
  4. ``ast.literal_eval`` —— 吃单引号 dict、Python True/False/None、元组
  5. 抠出首个平衡的 ``[...]`` 或 ``{...}`` 片段,对该片段重跑 2-4 层
"""

from __future__ import annotations

import ast
import json
import re
from typing import Any

_FENCE_OPEN = re.compile(r"^\s*```(?:json|json5|python)?\s*", re.IGNORECASE)
_FENCE_CLOSE = re.compile(r"\s*```\s*$")
_TRAILING_COMMA = re.compile(r",(\s*[}\]])")
# 全角 / 花引号 → 直引号(只对结构层有意义;裸文本里被改也无伤 JSON 结构)
_QUOTE_MAP = {
    "“": '"', "”": '"',   # “ ”
    "‘": "'", "’": "'",   # ‘ ’
    "「": '"', "」": '"',   # 「 」
    "〈": '"', "〉": '"',   # 〈 〉
}


def _strip_fence(raw: str) -> str:
    s = raw.strip()
    s = _FENCE_OPEN.sub("", s)
    s = _FENCE_CLOSE.sub("", s)
    return s.strip()


def _repair(s: str) -> str:
    """保守修复:去尾逗号 + 全角/花引号归一。不动字符串内容语义。"""
    for bad, good in _QUOTE_MAP.items():
        s = s.replace(bad, good)
    s = _TRAILING_COMMA.sub(r"\1", s)
    return s


def _extract_balanced(s: str) -> str | None:
    """抠出首个平衡括号片段(优先 ``[``,否则 ``{``),处理嵌套与字符串内括号。"""
    start = -1
    opener = closer = ""
    for i, ch in enumerate(s):
        if ch in "[{":
            start, opener = i, ch
            closer = "]" if ch == "[" else "}"
            break
    if start < 0:
        return None
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(s)):
        ch = s[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == opener:
            depth += 1
        elif ch == closer:
            depth -= 1
            if depth == 0:
                return s[start : i + 1]
    return None


def _try_json(s: str) -> tuple[bool, Any]:
    try:
        return True, json.loads(s, strict=False)
    except (json.JSONDecodeError, ValueError):
        return False, None


def _try_literal(s: str) -> tuple[bool, Any]:
    try:
        return True, ast.literal_eval(s)
    except (ValueError, SyntaxError, TypeError, MemoryError, RecursionError):
        return False, None


def loads_json_loose(raw: str) -> Any:
    """五层容错把 LLM 文本解析为 Python 对象;全失败抛 ``ValueError``。"""
    if not isinstance(raw, str) or not raw.strip():  # pyright: ignore[reportUnnecessaryIsInstance]
        raise ValueError("invalid JSON: 空输入")

    cleaned = _strip_fence(raw)

    # 层 2 / 3:原文 + 修复后各试一次 json
    for candidate in (cleaned, _repair(cleaned)):
        ok, data = _try_json(candidate)
        if ok:
            return data
    # 层 4:Python 字面量
    ok, data = _try_literal(_repair(cleaned))
    if ok:
        return data
    # 层 5:抠平衡片段重跑
    frag = _extract_balanced(cleaned)
    if frag is not None:
        for candidate in (frag, _repair(frag)):
            ok, data = _try_json(candidate)
            if ok:
                return data
        ok, data = _try_literal(_repair(frag))
        if ok:
            return data

    raise ValueError(f"invalid JSON — 无法解析: {cleaned[:200]}")


def extract_json_array(raw: str) -> list[Any]:
    """五层容错解析并断言结果是数组;非数组抛 ``ValueError``。"""
    data = loads_json_loose(raw)
    if not isinstance(data, list):
        raise ValueError("期望 JSON 数组,实得 " + type(data).__name__)
    return data  # pyright: ignore[reportUnknownVariableType]


__all__ = ["loads_json_loose", "extract_json_array"]
