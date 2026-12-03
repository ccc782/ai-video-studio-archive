"""Tolerant JSON-object extraction for LLM replies — dubbing pipeline shared.

extract / profile / translate 以前各自复制一份「剥 ``` 围栏 + json.loads」，且只认
「回复**以**围栏开头」——真模型常在围栏前加一句话（"好的，以下是结果："），那三份
都会直接解析失败。这里统一成一个更宽容的提取器：

  1. 找**任意位置**的 ```…``` 围栏块（含 ```json 标头），取块内内容；
  2. 整体直接当 JSON 解析；
  3. 还不行 → 取首个花括号平衡的 ``{...}`` 子串再试。

解析不出返回 ``{}``，由调用方决定回落还是 raise（translate 必须 raise，
extract/profile 回落不阻断）。
"""

from __future__ import annotations

import json
import re
from typing import Any, cast

_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL | re.IGNORECASE)


def _try_obj(s: str) -> dict[str, Any] | None:
    try:
        v: Any = json.loads(s)
    except json.JSONDecodeError:
        return None
    return cast(dict[str, Any], v) if isinstance(v, dict) else None


def parse_json_object(raw: str) -> dict[str, Any]:
    """LLM 回复 → dict（顶层必须是 JSON object）。解析不出 → ``{}``。"""
    s = (raw or "").strip()
    if not s:
        return {}
    m = _FENCE_RE.search(s)
    if m and m.group(1).strip():
        s = m.group(1).strip()
    obj = _try_obj(s)
    if obj is not None:
        return obj
    # 兜底：首个花括号平衡的 {...} 块（容忍 JSON 前后混了说明文字）。
    start = s.find("{")
    if start < 0:
        return {}
    depth = 0
    for i in range(start, len(s)):
        c = s[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                obj = _try_obj(s[start:i + 1])
                return obj if obj is not None else {}
    return {}
