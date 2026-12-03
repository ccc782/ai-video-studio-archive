"""短剧编剧方法论 craft 模块 —— 单一真源(本目录下的 markdown 文件)。

与"风格预设"(prompt_presets,**替换型**人格底盘)正交:craft 是**叠加型**
能力模块,按场景追加注入,任何风格预设下都生效。

知识本体只存这一份,三个消费端:
1. **app 内置 LLM**:``popcut_handler.chat()`` 在分镜打磨/深化模式下叠加注入;
2. **外部 agent(Claude Code 等)**:``.claude/skills/short-drama-craft`` 薄路由
   skill 直接指到本目录读文件,不复制内容;
3. **admin-panel 热更新**:admin Skill 表里名为 ``craft-<模块名>`` 的行会以
   ``skill:craft-<模块名>`` 为 key 进入 prompt_overrides,优先于本地文件——
   线上调方法论不用发版。

模块清单(顺序即注入顺序):
  rhythm        四段节奏曲线 + 波形原则 + 秒级节拍 + 节奏诊断清单
  hooks         5 类钩子 + 阶段配比 + 题材避坑 + 致命缺陷清单
  satisfaction  爽感矩阵(压抑→释放) + 强度递进 + 打脸放大器
  opening       黄金 3 秒 + 前 30 秒三要素 + 禁用开场负面清单 + 6 大模板
  scoring       5 维 50 分诊断 rubric + before/after 对照输出格式

数字规则(时长档/台词字数/枚举)的机器把关在 ``popcut/seedance_lint.py``;
craft 管创作判断,lint 管硬规则,两边数值同源由 ``tests/test_craft.py`` pin。
"""

from __future__ import annotations

from pathlib import Path

_CRAFT_DIR = Path(__file__).resolve().parent

#: 全部模块名,顺序即默认注入顺序(诊断 rubric 放最后压轴)。
CRAFT_MODULES: tuple[str, ...] = ("rhythm", "hooks", "satisfaction", "opening", "scoring")

#: admin Skill 表热更新行的命名约定:craft-<模块名> → overrides key skill:craft-<模块名>
OVERRIDE_KEY_PREFIX = "skill:craft-"


def craft_path(name: str) -> Path:
    """Return the on-disk markdown path for a craft module."""
    if name not in CRAFT_MODULES:
        raise KeyError(f"未知 craft 模块: {name!r}(可选: {', '.join(CRAFT_MODULES)})")
    return _CRAFT_DIR / f"{name}.md"


def load_craft(*names: str, overrides: dict[str, str] | None = None) -> str:
    """Load craft modules, remote override first, local markdown fallback.

    ``overrides`` is the same prompt_overrides dict PopcutHandler holds
    (admin-panel 推送);key 约定 ``skill:craft-<name>``。无 override 时读
    本地 md。空 names 等价于全部模块。
    """
    picked = names or CRAFT_MODULES
    parts: list[str] = []
    for name in picked:
        path = craft_path(name)  # 顺带做名字校验
        text = (overrides or {}).get(f"{OVERRIDE_KEY_PREFIX}{name}", "")
        if not text.strip():
            text = path.read_text(encoding="utf-8")
        parts.append(text.strip())
    return "\n\n".join(parts)


__all__ = ["CRAFT_MODULES", "OVERRIDE_KEY_PREFIX", "craft_path", "load_craft"]
