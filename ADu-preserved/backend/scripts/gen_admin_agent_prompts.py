"""Generate the admin-panel agent-prompt seed from the Electron backend's
in-code system-prompt constants (the single source of truth).

Why this exists
---------------
admin-panel 的 Agent.system_prompt 会经 ``/api/app/agents`` 下发给桌面端,
并以 **server override > preset > in-code default** 的优先级**遮蔽 in-code 常量**。
此前 admin 的种子是手抄快照,in-code 改了(如新增"参考视频翻拍"路径)而种子没同步,
线上实际生效的是旧 prompt。这个生成器让 in-code 成为唯一真源:每次 prompt 改动后
重跑本脚本 → 刷新 ``admin-panel/backend/agent_prompts_seed.json`` →
``migrate_sync_prompts.py`` 消费该 JSON 写库,彻底消除漂移。

用法::

    cd backend && uv run python -m scripts.gen_admin_agent_prompts
    # 然后部署 admin-panel(JSON 随 rsync 上传)+ 在服务器跑 migrate_sync_prompts.py

agent 名 → in-code 常量的映射与 ``popcut_handler.chat()`` 等 ``_get_prompt(name, CONST)``
调用点一一对应;新增/重命名 agent 时同步改下面的 ``_AGENT_CONSTS``。
"""

from __future__ import annotations

import json
from pathlib import Path

import handlers.popcut_handler as ph

# agent name(admin DB key)→ in-code 常量名。用 getattr(按字符串取)而非直接 import
# 私有常量,避免 pyright reportPrivateUsage;也让映射一目了然、可校验。
_AGENT_CONSTS: dict[str, str] = {
    "director-agent": "_DIRECTOR_SYSTEM_PROMPT",
    "art-designer-agent": "_ART_DESIGNER_SYSTEM_PROMPT",
    "script-analysis-reviewer": "_SCRIPT_ANALYSIS_REVIEW_PROMPT",
    "compliance-reviewer": "_COMPLIANCE_REVIEW_PROMPT",
    "storyboard-artist-agent": "_STORYBOARD_ARTIST_SYSTEM_PROMPT",
    "video-creator-agent": "_VIDEO_CREATOR_SYSTEM_PROMPT",
    "voiceover-agent": "_VOICEOVER_SYSTEM_PROMPT",
    "commerce-agent": "_COMMERCE_SYSTEM_PROMPT",
    "translation-agent": "_TRANSLATION_SYSTEM_PROMPT",
    "editor-agent": "_EDITOR_AGENT_SYSTEM_PROMPT",
    "ai-project-agent": "_AI_PROJECT_SYSTEM_PROMPT",
    "shot-list-parser": "_SHOT_LIST_PARSER_PROMPT",
    "video-outline-reviewer": "_VIDEO_OUTLINE_REVIEW_PROMPT",
}

_OUT = (
    Path(__file__).resolve().parents[2]
    / "admin-panel" / "backend" / "agent_prompts_seed.json"
)


def build_seed() -> dict[str, str]:
    seed: dict[str, str] = {}
    for name, const in _AGENT_CONSTS.items():
        value = getattr(ph, const, None)
        if not isinstance(value, str) or not value.strip():
            raise SystemExit(f"[gen] 常量 {const} 缺失或为空 — 检查 _AGENT_CONSTS 映射")
        seed[name] = value
    return seed


def main() -> None:
    seed = build_seed()
    _OUT.write_text(
        json.dumps(seed, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    total = sum(len(v) for v in seed.values())
    print(f"[gen] 写入 {_OUT}")
    print(f"[gen] {len(seed)} 个 agent,共 {total} 字符")


if __name__ == "__main__":
    main()
