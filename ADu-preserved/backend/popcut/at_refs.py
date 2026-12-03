"""``@图N（名称）`` 引用标签的单一真源(语法 + 提取)。

此前这条正则在 seedance_lint / alias_detect / shot_readiness / action_beats 各抄一份
``@图\\d+（([^）]*)）``,且都有同一个**嵌套全角括号 bug**:资产/外观名本身带 `（）`
(如「陈建国（成年）」)时,``[^）]*`` 在第一个 `）` 处截断,捕获成「陈建国（成年」。

集中到这里,并把内容改成**容许一层嵌套括号**:常见情形(`@图1（林薇）`)行为与旧版
完全一致;带一层括号的名字(`@图1（陈建国（成年））`)也能正确取到「陈建国（成年）」。
多引用不过度贪婪(`@图1（林薇）…@图2（陈默）` → ['林薇','陈默'])。
"""

from __future__ import annotations

import re

# 内容 = 任意非括号字符 或 一层平衡的（…）。外层 @图N（ … ）。
AT_REF_RE = re.compile(r"@图\d+（((?:[^（）]|（[^（）]*）)*)）")


def extract_at_ref_names(text: str) -> list[str]:
    """从描述里取出所有 @图N（名称） 的「名称」(顺序保留,含重复)。"""
    if not text:
        return []
    return AT_REF_RE.findall(text)


def strip_at_refs(text: str) -> str:
    """把 @图N（名称） 替换成裸「名称」(去引用标记,只留语义)。"""
    if not text:
        return text
    return AT_REF_RE.sub(r"\1", text)


__all__ = ["AT_REF_RE", "extract_at_ref_names", "strip_at_refs"]
