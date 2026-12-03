"""模板合同 JSON Schema → 给助手读的字段摘要(阿杜接活)。

模板的公开 schema 往往几十万字符(motion-kit 约 20 万)，助手按 12000 字一页翻要十几次，
既费额度又慢。这里把它压成缩进的字段清单：路径、类型/可选值、必填、范围、一句话说明。
  · oneOf/anyOf 的各分支(如 segments 的每种 control)共有的字段只列一次(「每种都有」)；
  · 重复的说明只在第一次出现时写；
  · 「^[*]*(?:[^*][*]*){0,N}$」这类字数限制写成「≤N字」。
摘要只用于理解合同；提交方案仍以模板服务的校验为准(报错会写明哪一处不合)。
"""

from __future__ import annotations

import json
import re
from typing import Any

_LENGTH_PATTERN = re.compile(r"^\^\[\*\]\*\(\?:\[\^\*\]\[\*\]\*\)\{0,(\d+)\}\$$")
_MAX_DEPTH = 16


def _short(text: str, limit: int = 80) -> str:
    clean = " ".join(str(text).split())
    return clean if len(clean) <= limit else clean[: limit - 1] + "…"


def _type(node: dict[str, Any]) -> str:
    if "const" in node:
        return "=" + json.dumps(node["const"], ensure_ascii=False)
    if "enum" in node:
        values = node["enum"]
        head = "|".join(json.dumps(v, ensure_ascii=False) for v in values[:12])
        return head + ("|…" if len(values) > 12 else "")
    kind = node.get("type")
    if isinstance(kind, list):
        kind = "|".join(str(k) for k in kind)
    if kind is None and ("oneOf" in node or "anyOf" in node):
        kind = "其一"
    extras: list[str] = []
    pattern = node.get("pattern")
    if isinstance(pattern, str):
        match = _LENGTH_PATTERN.match(pattern)
        extras.append(f"≤{match.group(1)}字" if match else f"格式 {pattern[:40]}")
    for key, label in (("minimum", "≥"), ("maximum", "≤"), ("minItems", "至少"), ("maxItems", "至多"),
                       ("maxLength", "长≤"), ("default", "默认")):
        if key in node:
            extras.append(f"{label}{json.dumps(node[key], ensure_ascii=False)[:30]}")
    return (kind or "任意") + (f"({', '.join(extras)})" if extras else "")


class _Digest:
    def __init__(self) -> None:
        self.lines: list[str] = []
        self.seen: set[str] = set()

    def _desc(self, node: dict[str, Any]) -> str:
        text = node.get("description")
        if not isinstance(text, str) or not text.strip():
            return ""
        key = text.strip()
        if key in self.seen:
            return ""
        self.seen.add(key)
        return " — " + _short(key)

    def walk(self, node: Any, name: str, required: bool, depth: int, skip: frozenset[str] = frozenset()) -> None:
        if not isinstance(node, dict) or depth > _MAX_DEPTH:
            return
        indent = "  " * depth
        if name:
            self.lines.append(f"{indent}{name}{'' if required else '?'}: {_type(node)}{self._desc(node)}")
        child = depth + (1 if name else 0)
        must = set(node.get("required") or [])
        for key, value in (node.get("properties") or {}).items():
            if key not in skip:
                self.walk(value, key, key in must, child)
        if isinstance(node.get("items"), dict):
            self.walk(node["items"], "[每项]", True, child)
        if isinstance(node.get("additionalProperties"), dict):
            self.walk(node["additionalProperties"], "{任意键}", True, child)
        branches = [b for b in (node.get("oneOf") or node.get("anyOf") or []) if isinstance(b, dict)]
        if not branches:
            return
        objects = [b for b in branches if isinstance(b.get("properties"), dict) and b["properties"]]
        common: frozenset[str] = frozenset()
        if len(objects) >= 3:
            shared = set.intersection(*(set(b["properties"]) for b in objects))
            common = frozenset(k for k in shared
                               if len({json.dumps(b["properties"][k], sort_keys=True) for b in objects}) == 1)
            if common:
                self.lines.append(f"{'  ' * child}<每种都有>")
                first = objects[0]
                first_required = set(first.get("required") or [])
                for key in sorted(common):
                    self.walk(first["properties"][key], key, key in first_required, child + 1)
        for index, branch in enumerate(branches):
            label = next((f"{key}={json.dumps(value['const'], ensure_ascii=False)}"
                          for key, value in (branch.get("properties") or {}).items()
                          if isinstance(value, dict) and "const" in value),
                         f"第{index + 1}种" if branch.get("properties") else _type(branch))
            self.lines.append(f"{'  ' * child}<{label}>{self._desc(branch)}")
            inner = _Digest.__new__(_Digest)
            inner.lines, inner.seen = self.lines, self.seen
            must_branch = set(branch.get("required") or [])
            for key, value in (branch.get("properties") or {}).items():
                if key not in common and not (isinstance(value, dict) and "const" in value):
                    inner.walk(value, key, key in must_branch, child + 1)
            if isinstance(branch.get("items"), dict):
                inner.walk(branch["items"], "[每项]", True, child + 1)


def schema_digest(schema: Any) -> str:
    """字段摘要文本；schema 不是对象时返回空串。"""
    if not isinstance(schema, dict):
        return ""
    digest = _Digest()
    digest.walk(schema, "", True, 0)
    return "\n".join(digest.lines)
