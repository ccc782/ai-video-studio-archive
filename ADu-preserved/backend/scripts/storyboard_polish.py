"""分镜打磨 (Storyboard Polish) — 命令行端到端验证工具。

阿杜导演的「分镜打磨」能力平时活在 Electron 对话框里（ScriptStudio 的
screenplay agent）。GUI 没法从无头环境驱动，所以这个 CLI 把同一条链路搬到
命令行：它复用**真实的** ``_STORYBOARD_POLISH_DIRECTIVE`` /
``_DIRECTOR_SYSTEM_PROMPT``，按 ``PopcutHandler.chat()`` 完全相同的方式拼
system prompt，再用真 LLM 跑一轮，最后把前端的解析/应用/校验逻辑忠实移植到
Python，打印「LLM 给的差分 → 校验结果 → 应用后的分镜表」。

这样能在没有界面的情况下验证 V1 真正不可自测的那一环：**真 LLM 在真指令下，
对真实分镜会不会产出可解析、契约合法、方法论达标的 storyboard-diff。**

用法（在 backend/ 下）::

    uv run python -m scripts.storyboard_polish --demo --mode rhythm
    uv run python -m scripts.storyboard_polish --demo --mode prompt
    uv run python -m scripts.storyboard_polish --demo --mode beats --model gemini-pro-latest
    uv run python -m scripts.storyboard_polish --project path/to/storyboard.json --prompt "看看节奏"
    uv run python -m scripts.storyboard_polish --demo --dry-run        # 不调 LLM，只看上下文/system prompt/夹具自带问题
    uv run python -m scripts.storyboard_polish --demo --show-prompt    # 额外打印拼好的 system prompt

LLM 凭据走和 vlog CLI 一样的 ``build_llm()``：优先 OpenAI 兼容
(``VLOG_LLM_BASE_URL`` + ``VLOG_LLM_API_KEY`` [+ ``VLOG_LLM_MODEL``])，否则
Gemini（``GEMINI_API_KEY`` / relay）。

``--project`` JSON 形状（角色/场景已按名字给出，CLI 不跑模糊解析）::

    {
      "assets": {"character": ["阿杜","母亲"], "scene": ["超市","家门口"], "prop": ["行李箱"]},
      "episodes": [                         # 多集；单集改用顶层 "shotCards"
        {"id": "ep1", "name": "第1集", "shotCards": [
          {"id":"card-1","order":1,"shot_type":"MS","camera_movement":"static",
           "duration_sec":5,"description":"...","dialogue":"","scene":"超市","characters":["阿杜"]}
        ]}
      ]
    }
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

import state  # noqa: E402,F401 — package registrations, mirrors other CLIs  # pyright: ignore[reportUnusedImport]
from scripts.vlog_director_score import build_llm  # noqa: E402
from handlers.popcut_handler import (  # noqa: E402
    _DIRECTOR_SYSTEM_PROMPT,  # pyright: ignore[reportPrivateUsage]
    _STORYBOARD_POLISH_DIRECTIVE,  # pyright: ignore[reportPrivateUsage]
)
from popcut._json_typing import JsonDict, as_str, dict_list

# ── 与前端一致的合法枚举 / 方向违规词 ────────────────────────────────────────
VALID_SHOT_TYPES = {"ECU", "CU", "MCU", "MS", "MWS", "WS", "EWS"}
VALID_MOVEMENTS = {"static", "push", "pull", "pan", "tilt", "track", "orbit", "handheld"}
# 与前端 SB_MOVEMENT_ALIASES 保持一致：散文运镜术语 → 枚举
MOVEMENT_ALIASES = {
    "dolly-in": "push", "dollyin": "push", "dolly_in": "push", "zoomin": "push",
    "zoom-in": "push", "zoom in": "push", "push-in": "push", "pushin": "push",
    "dolly-out": "pull", "dollyout": "pull", "dolly_out": "pull", "zoomout": "pull",
    "zoom-out": "pull", "zoom out": "pull", "pull-out": "pull", "pullout": "pull",
    "tracking": "track", "follow": "track", "dolly": "track",
    "panning": "pan", "tilting": "tilt", "orbiting": "orbit", "arc": "orbit",
    "shake": "handheld", "fixed": "static", "none": "static",
}


def normalize_movement(raw: str) -> str:
    if raw in VALID_MOVEMENTS:
        return raw
    k = raw.strip().lower()
    return k if k in VALID_MOVEMENTS else MOVEMENT_ALIASES.get(k, "static")


def strip_speaker_label(dialogue: str) -> str:
    return re.sub(r"^\s*[^：:\n]{1,12}[：:]\s*", "", dialogue).strip()


def _as_int(v: Any, default: int = 0) -> int:
    try:
        return int(v)  # pyright: ignore[reportArgumentType]
    except (TypeError, ValueError):
        return default


def _as_float(v: Any, default: float = 0.0) -> float:
    try:
        return float(v)  # pyright: ignore[reportArgumentType]
    except (TypeError, ValueError):
        return default


def _str_list(v: Any) -> list[str]:
    """JSON 值 → list[str];非 list 一律视为空。"""
    if not isinstance(v, list):
        return []
    return [str(x) for x in cast(list[Any], v)]
AUDIO_CAP_SEC = 15.2          # 合成口型音频上限
CN_CHARS_PER_SEC = 4.5        # 中文 TTS 语速
DIRECTION_VIOLATIONS = ("走来", "过来", "上前", "走过来", "迎面")


# ── 数据模型（镜像 ShotCard 相关字段）───────────────────────────────────────
@dataclass
class SbCard:
    id: str
    order: int
    shot_type: str
    camera_movement: str
    duration_sec: int
    description: str
    dialogue: str = ""
    scene: str = ""
    characters: list[str] = field(default_factory=lambda: [])

    @classmethod
    def from_dict(cls, d: JsonDict) -> "SbCard":
        return cls(
            id=str(d.get("id", "")),
            order=_as_int(d.get("order", 0)),
            shot_type=str(d.get("shot_type", "MS")),
            camera_movement=str(d.get("camera_movement", "static")),
            duration_sec=_as_int(d.get("duration_sec", 5) or 5, 5),
            description=str(d.get("description", "")),
            dialogue=str(d.get("dialogue", "") or ""),
            scene=str(d.get("scene", "") or ""),
            characters=_str_list(d.get("characters")),
        )


@dataclass
class SbProject:
    assets: dict[str, list[str]]          # {"character":[...],"scene":[...],"prop":[...]}
    episodes: list[tuple[str, str, list[SbCard]]]  # (episode_id, name, cards); 单集 id=""

    @classmethod
    def from_dict(cls, d: JsonDict) -> "SbProject":
        raw_assets = d.get("assets")
        assets_d: JsonDict = cast(JsonDict, raw_assets) if isinstance(raw_assets, dict) else {}
        assets = {
            "character": _str_list(assets_d.get("character")),
            "scene": _str_list(assets_d.get("scene")),
            "prop": _str_list(assets_d.get("prop")),
        }
        episodes: list[tuple[str, str, list[SbCard]]] = []
        raw_eps = dict_list(d.get("episodes"))
        if raw_eps:
            for ep in raw_eps:
                cards = [SbCard.from_dict(c) for c in dict_list(ep.get("shotCards"))]
                episodes.append((str(ep.get("id", "")), str(ep.get("name", "")), cards))
        else:
            cards = [SbCard.from_dict(c) for c in dict_list(d.get("shotCards"))]
            episodes.append(("", "单集", cards))
        return cls(assets=assets, episodes=episodes)

    @property
    def is_multi(self) -> bool:
        return len(self.episodes) > 1 or (len(self.episodes) > 0 and self.episodes[0][0] != "")

    def all_card_ids(self) -> set[str]:
        return {c.id for _, _, cards in self.episodes for c in cards}


# ── 上下文构造（忠实移植 ScriptStudio.buildStoryboardContext）────────────────
def build_storyboard_context(p: SbProject) -> str:
    def names(cat: str) -> str:
        return "、".join(p.assets.get(cat, [])) or "无"

    lines = [
        f"【资产名册】角色:{names('character')}；场景:{names('scene')}；道具:{names('prop')}"
    ]

    def fmt(c: SbCard) -> str:
        desc = re.sub(r"\s+", " ", c.description)[:140]
        dlg = f" | 台词:「{c.dialogue}」" if c.dialogue else ""
        chars = "、".join(c.characters) or "-"
        return (f"镜{c.order} id={c.id} | {c.shot_type} {c.camera_movement} "
                f"{c.duration_sec}s | 场景:{c.scene or '-'} | 角色:{chars} | {desc}{dlg}")

    for ep_id, name, cards in p.episodes:
        lines.append(f"\n[{name} episode_id={ep_id}]")
        for c in cards:
            lines.append(fmt(c))
    return "\n".join(lines)


def build_system_prompt(context: str) -> str:
    """与 PopcutHandler.chat() 的 director + 分镜打磨注入逐字一致。"""
    return (
        _DIRECTOR_SYSTEM_PROMPT
        + _STORYBOARD_POLISH_DIRECTIVE
        + "\n\n<分镜上下文>\n"
        + context.strip()
        + "\n</分镜上下文>\n"
    )


# ── 差分解析（忠实移植 lib/storyboard-assets.parseStoryboardDiffs）───────────
def parse_storyboard_diffs(content: str) -> list[dict[str, Any]]:
    fenced = re.search(r"```storyboard-diff\s*([\s\S]*?)```", content)
    open_m = re.search(r"```storyboard-diff\s*([\s\S]*)$", content)
    body = fenced.group(1) if fenced else (open_m.group(1) if open_m else None)
    if body is None:
        return []
    body = re.sub(r"<\|[^|]*\|>", "", body)
    body = re.sub(r"```\s*$", "", body).strip()
    try:
        parsed = json.loads(body, strict=False)
    except json.JSONDecodeError:
        arr = re.search(r"\[[\s\S]*\]", body)
        if not arr:
            return []
        try:
            parsed = json.loads(arr.group(0), strict=False)
        except json.JSONDecodeError:
            return []
    if not isinstance(parsed, list):
        return []
    ops: list[dict[str, Any]] = []
    for raw in dict_list(parsed):
        op = raw.get("op")
        if op not in ("insert_after", "edit", "split"):
            continue
        target_shot_id = raw.get("target_shot_id")
        if not isinstance(target_shot_id, str) or not isinstance(raw.get("cards"), list):
            continue
        cards = [c for c in dict_list(raw.get("cards"))
                 if isinstance(c.get("description"), str)]
        if not cards:
            continue
        if op == "edit" and len(cards) != 1:
            continue
        sev = raw.get("severity")
        ops.append({
            "op": op,
            "episode_id": as_str(raw.get("episode_id")) if isinstance(raw.get("episode_id"), str) else None,
            "target_shot_id": target_shot_id,
            "reasoning": as_str(raw.get("reasoning")),
            "severity": sev if sev in ("high", "medium", "low") else "medium",
            "cards": cards,
        })
    return ops


def strip_diff_block(content: str) -> str:
    out = re.sub(r"```storyboard-diff\s*[\s\S]*?```", "", content)
    out = re.sub(r"```storyboard-diff\s*[\s\S]*$", "", out)
    out = re.sub(r"<\|[^|]*\|>", "", out)
    return re.sub(r"\n{3,}", "\n\n", out).strip()


# ── 契约 + 方法论校验 ───────────────────────────────────────────────────────
def validate_ops(ops: list[dict[str, Any]], p: SbProject) -> list[str]:
    issues: list[str] = []
    ids = p.all_card_ids()
    roster_chars = set(p.assets.get("character", []))
    roster_scenes = set(p.assets.get("scene", []))
    for i, op in enumerate(ops):
        tag = f"[op{i} {op['op']} →{op['target_shot_id']}]"
        if op["target_shot_id"] not in ids:
            issues.append(f"{tag} 锚点 id 不在工程里（编造/笔误）")
        if op["op"] == "split" and len(op["cards"]) < 2:
            issues.append(f"{tag} split 必须 ≥2 镜，实际 {len(op['cards'])}")
        for j, c in enumerate(op["cards"]):
            ct = f"{tag} card{j}"
            st, mv = c.get("shot_type"), c.get("camera_movement")
            if st not in VALID_SHOT_TYPES:
                issues.append(f"{ct} 非法景别 {st!r}")
            if mv not in VALID_MOVEMENTS:
                alias = normalize_movement(str(mv))
                if str(mv).strip().lower() in MOVEMENT_ALIASES:
                    issues.append(f"{ct} 运镜术语 {mv!r}（边界已归一→{alias}，建议直接填枚举）")
                else:
                    issues.append(f"{ct} 非法运镜 {mv!r}（无法识别→降级 static）")
            dur = float(c.get("duration_sec", 0) or 0)
            dlg = str(c.get("dialogue", "") or "")
            desc = str(c.get("description", "") or "")
            if dlg and dur > AUDIO_CAP_SEC:
                issues.append(f"{ct} 台词镜 {dur}s 超 {AUDIO_CAP_SEC}s 音频上限，应拆")
            if dlg and len(dlg) > dur * CN_CHARS_PER_SEC:
                issues.append(f"{ct} 台词 {len(dlg)}字 > {dur}s×{CN_CHARS_PER_SEC} 容量")
            hit = [w for w in DIRECTION_VIOLATIONS if w in desc]
            if hit:
                issues.append(f"{ct} description 含模糊方向词 {hit}")
            for ch in _str_list(c.get("characters")):
                if ch not in roster_chars:
                    issues.append(f"{ct} 角色 {ch!r} 不在名册")
            sc = c.get("scene")
            if sc and sc not in roster_scenes:
                issues.append(f"{ct} 场景 {sc!r} 不在名册")
        if op["op"] == "split":
            multi = [c for c in op["cards"]
                     if len(c.get("characters") or []) > 1 and c.get("dialogue")]
            if multi:
                issues.append(f"{tag} split 后仍有台词镜含多角色（正反打应单说话人）")
    return issues


# ── 应用模拟（忠实移植 ProjectContext insert/split/edit + 重排 order）────────
def _renumber(cards: list[SbCard]) -> list[SbCard]:
    for i, c in enumerate(cards):
        c.order = i + 1
    return cards


def _materialize(card: JsonDict) -> SbCard:
    st = card.get("shot_type") if card.get("shot_type") in VALID_SHOT_TYPES else "MS"
    return SbCard(
        id=f"card-new-{id(card) & 0xffff:x}",
        order=0,
        shot_type=str(st),
        camera_movement=normalize_movement(str(card.get("camera_movement", "static"))),
        duration_sec=max(1, round(_as_float(card.get("duration_sec", 5) or 5, 5))),
        description=str(card.get("description", "")),
        dialogue=strip_speaker_label(str(card.get("dialogue", "") or "")),
        scene=str(card.get("scene", "") or ""),
        characters=_str_list(card.get("characters")),
    )


def apply_ops(p: SbProject, ops: list[dict[str, Any]]) -> SbProject:
    for ep_id, _name, cards in p.episodes:
        for op in ops:
            target_ep = op["episode_id"]
            if target_ep is None:
                # 单集工程 episode_id 可空；多集时锚点必须落在本集
                if p.is_multi and not any(c.id == op["target_shot_id"] for c in cards):
                    continue
            elif target_ep != ep_id:
                continue
            idx = next((k for k, c in enumerate(cards) if c.id == op["target_shot_id"]), None)
            if idx is None:
                continue
            mats = [_materialize(c) for c in dict_list(op["cards"])]
            if op["op"] == "insert_after":
                cards[idx + 1:idx + 1] = mats
            elif op["op"] == "split":
                cards[idx:idx + 1] = mats
            elif op["op"] == "edit":
                cards[idx:idx + 1] = mats
        _renumber(cards)
    return p


# ── 报告 ────────────────────────────────────────────────────────────────────
def render_shotlist(p: SbProject) -> str:
    out: list[str] = []
    for ep_id, name, cards in p.episodes:
        out.append(f"  [{name}{f' {ep_id}' if ep_id else ''}] {len(cards)} 镜")
        for c in cards:
            mark = "＋" if c.id.startswith("card-new-") else "  "
            dlg = f"「{c.dialogue}」" if c.dialogue else ""
            out.append(f"   {mark}镜{c.order:>2} {c.shot_type:>3}/{c.camera_movement:<8}"
                       f"{c.duration_sec}s {c.scene or '-'} {dlg} {c.description[:48]}")
    return "\n".join(out)


# ── 内置 demo：归途2 超市段（编码真实痛点）─────────────────────────────────
def demo_project() -> SbProject:
    raw = {
        "assets": {
            "character": ["阿杜", "母亲", "店员"],
            "scene": ["超市", "家门口", "客厅"],
            "prop": ["行李箱", "购物袋"],
        },
        "episodes": [{
            "id": "ep1", "name": "第1集",
            "shotCards": [
                # 痛点 1：超市整段"一句话带过"——只有一镜，剧情进展过快
                {"id": "card-1", "order": 1, "shot_type": "WS", "camera_movement": "static",
                 "duration_sec": 5, "scene": "超市", "characters": ["阿杜"], "dialogue": "",
                 "description": "阿杜在超市买了点东西就出来了。"},
                # 痛点 2：多说话人挤在一镜（应拆正反打）
                {"id": "card-2", "order": 2, "shot_type": "MS", "camera_movement": "static",
                 "duration_sec": 6, "scene": "家门口", "characters": ["阿杜", "母亲"],
                 "dialogue": "阿杜：妈我回来了。母亲：怎么也不提前说一声。",
                 "description": "阿杜拎着行李箱站在家门口，母亲开门，两人对话。"},
                # 痛点 3：方向语言违规 + 朝镜走无 dolly-in
                {"id": "card-3", "order": 3, "shot_type": "MWS", "camera_movement": "static",
                 "duration_sec": 5, "scene": "客厅", "characters": ["母亲"], "dialogue": "",
                 "description": "母亲从厨房走来，脸上带着笑。"},
                # 痛点 4：台词超 15.2s 上限
                {"id": "card-4", "order": 4, "shot_type": "CU", "camera_movement": "static",
                 "duration_sec": 16, "scene": "客厅", "characters": ["阿杜"],
                 "dialogue": "其实这些年我在外面过得也不容易，每次想给家里打电话又怕你们担心，"
                             "工作上的压力没人能说，夜里一个人的时候特别想家，但又觉得混不出样子没脸回来。",
                 "description": "阿杜坐在沙发上，红着眼眶倾诉。"},
            ],
        }],
    }
    return SbProject.from_dict(raw)


MODE_PROMPTS = {
    "rhythm": "帮我诊断这版分镜的节奏，哪里分镜不足、剧情进展过快，需要补镜的给出建议。",
    "beats": "在合适的镜头之间补充剧情 beat，增加代入感，把一带而过的场景做得有过程。",
    "prompt": "逐镜检查提示词问题：多说话人、方向语言、台词超时长、引用不存在的角色/场景，给出改写或拆分建议。",
}


def main() -> int:
    ap = argparse.ArgumentParser(description="分镜打磨 CLI 端到端验证")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--demo", action="store_true", help="用内置归途2超市段夹具")
    src.add_argument("--project", type=Path, help="storyboard JSON 路径")
    ap.add_argument("--mode", choices=list(MODE_PROMPTS), help="快捷意图（等价对话框 chip）")
    ap.add_argument("--prompt", help="自定义用户消息（覆盖 --mode）")
    ap.add_argument("--model", default="gemini-pro-latest", help="LLM model（默认 gemini-pro-latest）")
    ap.add_argument("--dry-run", action="store_true", help="不调 LLM，只看上下文/校验夹具自带问题")
    ap.add_argument("--show-prompt", action="store_true", help="额外打印拼好的 system prompt")
    args = ap.parse_args()

    if args.demo:
        proj = demo_project()
    else:
        proj = SbProject.from_dict(json.loads(args.project.read_text(encoding="utf-8")))

    context = build_storyboard_context(proj)
    system_prompt = build_system_prompt(context)
    user_msg: str = args.prompt or MODE_PROMPTS.get(args.mode or "rhythm", MODE_PROMPTS["rhythm"])

    print("=" * 72)
    print("分镜打磨 CLI — 输入分镜")
    print("=" * 72)
    print(render_shotlist(proj))
    print("\n— 分镜上下文（发给 LLM 的 storyboard_context）—")
    print(context)
    if args.show_prompt:
        print("\n— system prompt —")
        print(system_prompt)

    if args.dry_run:
        print("\n(dry-run) 跳过 LLM。仅自检夹具：注入是否生效 / 指令是否含契约 token：")
        ok_inject = "分镜打磨模式" in system_prompt and "storyboard-diff" in system_prompt
        print(f"  · 打磨指令已注入: {'✓' if ok_inject else '✗'}")
        return 0

    print(f"\n— 调 LLM（model={args.model}）—\n  用户消息: {user_msg}")
    llm = build_llm()
    reply = llm.chat(
        messages=[{"role": "user", "content": user_msg}],
        system_prompt=system_prompt,
        model=args.model,
    )

    print("\n" + "=" * 72)
    print("LLM 自然语言部分")
    print("=" * 72)
    print(strip_diff_block(reply) or "(空)")

    ops = parse_storyboard_diffs(reply)
    print("\n" + "=" * 72)
    print(f"解析出 {len(ops)} 条差分")
    print("=" * 72)
    if not ops:
        print("⚠ 未解析到 storyboard-diff 块。原始回复尾部：")
        print(reply[-600:])
        return 1
    for i, op in enumerate(ops):
        print(f"\n[{i}] {op['op']}  severity={op['severity']}  锚点={op['target_shot_id']}"
              f"  ep={op['episode_id'] or '-'}  cards={len(op['cards'])}")
        print(f"    理由: {op['reasoning']}")
        for c in op["cards"]:
            dlg = f"「{c.get('dialogue')}」" if c.get("dialogue") else ""
            print(f"    + {c.get('shot_type')}/{c.get('camera_movement')} "
                  f"{c.get('duration_sec')}s {c.get('scene','-')} "
                  f"{'、'.join(c.get('characters') or []) or '-'} "
                  f"{dlg} {str(c.get('description',''))[:56]}")

    issues = validate_ops(ops, proj)
    print("\n" + "=" * 72)
    print(f"契约 + 方法论校验：{len(issues)} 个问题")
    print("=" * 72)
    for it in issues:
        print(f"  ✗ {it}")
    if not issues:
        print("  ✓ 全部通过")

    applied = apply_ops(proj, ops)
    print("\n" + "=" * 72)
    print("应用差分后的分镜表（＋ = 新镜）")
    print("=" * 72)
    print(render_shotlist(applied))
    return 0 if not issues else 2


if __name__ == "__main__":
    sys.exit(main())
