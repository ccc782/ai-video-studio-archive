"""V3 Stage 2 — 全片级 Gemini 2.5 Pro 剧本反拆。对整段参考片调一次
Pro 模型,产出 logline / 角色弧线 / 风格基调,供下游 prompt 拼装合入
每个 shot 的生成 prompt。"""

from .script_reverse_service import (
    GeminiScriptReverseService,
    ScriptReverse,
    ScriptReverseError,
    ScriptReverseService,
)

__all__ = [
    "ScriptReverse",
    "ScriptReverseError",
    "ScriptReverseService",
    "GeminiScriptReverseService",
]
