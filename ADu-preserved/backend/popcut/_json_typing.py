"""Raw-JSON → typed boundary helpers (pyright strict 友好).

lint/plan 引擎吃的是前端工程 JSON(manifest.popcut),字段天然是 ``Any``。
这里集中做"宽进严出"的强制收型,引擎主体代码保持 strict 零错误。
"""

from __future__ import annotations

from typing import Any, cast

JsonDict = dict[str, Any]


def dict_list(v: Any) -> list[JsonDict]:
    """JSON 值 → list[dict];非 list / 非 dict 元素一律丢弃。"""
    if not isinstance(v, list):
        return []
    return [cast(JsonDict, x) for x in cast(list[Any], v) if isinstance(x, dict)]


def as_str(v: Any, default: str = "") -> str:
    return v if isinstance(v, str) else default


def first_list(v: Any) -> list[Any]:
    """list → 原样;dict → 第一个 list 类型的 value;其它 → []。"""
    if isinstance(v, list):
        return cast(list[Any], v)
    if isinstance(v, dict):
        for item in cast(JsonDict, v).values():
            if isinstance(item, list):
                return cast(list[Any], item)
    return []


__all__ = ["JsonDict", "dict_list", "as_str", "first_list"]
