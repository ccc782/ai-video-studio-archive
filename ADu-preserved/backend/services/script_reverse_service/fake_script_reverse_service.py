"""Fake ``ScriptReverseService`` — 测试用,不调网络。

支持三种模式:
  • 默认:返回固定的"古装权谋"反拆,字段都填上,够下游 prompt 拼装用
  • ``override=...`` 注入特定 fixture
  • ``should_raise=True`` 模拟服务失败(测降级路径)

记录调用细节(``last_input``, ``call_count``)便于断言。
"""

from __future__ import annotations

from pathlib import Path

from .script_reverse_service import ScriptReverse, ScriptReverseError


_DEFAULT_FIXTURE = ScriptReverse(
    logline="落魄少爷被未婚妻退婚,被迫领悟人间冷暖",
    genre="古装权谋",
    tone="压抑克制,低饱和,大量近景与剪影",
    pacing="slow",
    character_arcs={
        "少爷": "从傲气到隐忍,意识到自己一无所有",
        "未婚妻": "决绝退婚的强势女主",
    },
    visual_style="手持镜头,大量过肩,低光暖调,浅景深",
    key_themes=["退婚书", "空酒杯", "雨夜街角"],
)


class FakeScriptReverseService:
    def __init__(
        self,
        override: ScriptReverse | None = None,
        *,
        should_raise: bool = False,
    ) -> None:
        self._override = override
        self._should_raise = should_raise
        self.call_count = 0
        self.last_input: Path | None = None

    def reverse(self, video_path: Path) -> ScriptReverse:
        self.call_count += 1
        self.last_input = video_path
        if self._should_raise:
            raise ScriptReverseError("fake failure (test)")
        return self._override or _DEFAULT_FIXTURE


__all__ = ["FakeScriptReverseService"]
