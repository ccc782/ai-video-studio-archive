"""基于现有 .adudir 大纲深化重写成一个完整的戏剧性分镜剧本(≥N 镜)。

与 polish_adudir(增量补 beat)不同，这是**整本重写**：读现有分镜+资产+新剧情
要点 → 复用线上方法论常量调真 LLM → 生成 ≥N 镜的完整分镜 JSON → 为新场景/道具
自动建资产 → 替换 popcut.shotCards → 写回新 .adudir。

用法(backend/ 下，凭据见 docs/LLM_FEATURE_CLI_VERIFICATION.md §3.2):
    .venv/bin/python -m scripts.generate_screenplay IN.adudir --plot plot.txt --min-shots 35 \
        --apply --out OUT.adudir
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, cast

from popcut._json_typing import JsonDict, as_str, first_list
from scripts.vlog_director_score import build_llm  # noqa: E402
from scripts.storyboard_polish import (  # noqa: E402
    normalize_movement, strip_speaker_label, VALID_SHOT_TYPES,
)
from scripts.polish_adudir import (  # noqa: E402
    load_adudir, asset_roster, build_context,
    _inject_at_refs,  # pyright: ignore[reportPrivateUsage]
    _name_to_id,  # pyright: ignore[reportPrivateUsage]
    repack, episodes_of, stub_asset_prompt,
)
from popcut.seedance_guide import (  # noqa: E402 — 真实方法论常量
    SB_DURATION_TABLE as _SB_DURATION_TABLE,
    SB_CAMERA_CONDITIONS as _SB_CAMERA_CONDITIONS,
    SB_DIRECTION_RULES as _SB_DIRECTION_RULES,
    SB_BEAT_TAXONOMY as _SB_BEAT_TAXONOMY,
)
from handlers.popcut_handler import _DIRECTOR_SYSTEM_PROMPT  # noqa: E402  # pyright: ignore[reportPrivateUsage]


def build_gen_prompt(existing_ctx: str, min_shots: int, plot: str) -> str:
    return (
        _DIRECTOR_SYSTEM_PROMPT
        + f"""

────────────────────────────────────────
【整本剧本深化模式】
下面给你一个**已有的短剧分镜大纲**和一段**新的剧情深化要求**。请基于已有故事和
资产，重写出一个**结构完整、有戏剧张力、有代入感**的分镜剧本。

硬性要求：
1. **镜头数 ≥ {min_shots}**（这是底线，不够就继续展开冲突、反应、环境、动作分解）。
2. 复用已有**角色/场景/道具**时必须用名册里的**原名**；剧情需要新地点/道具时，
   起一个清晰的新名字（如「巴尔瑙尔咖啡馆」「南京大学校园」「南京街道·夫子庙」）。
3. 一镜一动作、一镜一说话人；台词镜 dialogue 只放纯台词（不带"角色名："前缀）；
   单镜台词 ≤ 约68字（合成口型 ≤15.2s）；超了就拆成多镜。
4. 戏剧结构要有**起承转合 + 低谷 + 高潮**：建立 → 升温 → 冲突(被拒) → 失落低谷 →
   真心告白 → 转机接受 → 团圆/新起点。情绪要有起伏，不要平铺直叙。
5. description 写成可直接喂 AI 视频生成的叙事段落（具体画面+光影+情绪+运镜起止），
   方向语言用"走向/步入/向画面深处"，禁用"走来/过来"。

判断规则（务必遵守）：
{_SB_DURATION_TABLE}

{_SB_CAMERA_CONDITIONS}

{_SB_DIRECTION_RULES}

{_SB_BEAT_TAXONOMY}

【输出契约】
只输出**一个 JSON 数组**（外面用 ```json 围栏），每个元素是一镜：
```json
[
  {{
    "shot_type": "ECU|CU|MCU|MS|MWS|WS|EWS",
    "camera_movement": "static|push|pull|pan|tilt|track|orbit|handheld",
    "duration_sec": 6,
    "scene": "场景名(名册原名 或 新场景名)",
    "characters": ["在画面里出镜的角色名"],
    "props": ["道具名"],
    "dialogue": "纯台词，无说话人无台词留空",
    "description": "具体画面叙事段落",
    "lighting_note": "",
    "sound_note": "",
    "camera_note": "镜头起止与速度"
  }}
]
```
- camera_movement 只填 8 个英文枚举之一（推近=push 拉远=pull），术语写进 camera_note。
- 数组按分镜先后顺序排列；不要输出数组以外的任何解释文字。

────────────────────────────────────────
【已有分镜大纲】
{existing_ctx}

────────────────────────────────────────
【新剧情深化要求】
{plot}
"""
    )


def parse_cards(reply: str) -> list[JsonDict]:
    """从回复里抠出 JSON 数组(容忍围栏缺失/EOS token/尾随文字)。"""
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", reply)
    body = fenced.group(1) if fenced else reply
    body = re.sub(r"<\|[^|]*\|>", "", body).strip()
    arr: Any
    try:
        arr = json.loads(body)
    except json.JSONDecodeError:
        mm = re.search(r"\[[\s\S]*\]", body)
        if not mm:
            return []
        try:
            arr = json.loads(mm.group(0))
        except json.JSONDecodeError:
            return []
    if not isinstance(arr, list):
        return []
    cards: list[JsonDict] = []
    for c in cast(list[Any], arr):
        if isinstance(c, dict) and isinstance(cast(JsonDict, c).get("description"), str):
            cards.append(cast(JsonDict, c))
    return cards


def _new_id(prefix: str, n: int) -> str:
    return f"{prefix}-gen-{n}"


def materialize_all(cards: list[JsonDict], pc: JsonDict) -> tuple[list[JsonDict], list[str]]:
    """物化为真实 ShotCard；为名册里没有的场景/道具/角色创建新 assetEntry。
    返回 (新 shotCards, 新建资产名列表)。"""
    roster = asset_roster(pc)
    entries = cast(list[JsonDict], pc.setdefault("assetEntries", []))
    created: list[str] = []
    seq = 0

    def ensure_asset(name: str, cat: str) -> str | None:
        name = (name or "").strip()
        if not name:
            return None
        i = _name_to_id(name, roster[cat])
        if i:
            return i
        nonlocal seq
        seq += 1
        new_id = _new_id(f"ae-{cat}", seq)
        new: JsonDict = {
            "id": new_id,
            "category": cat,
            "name": name,
            "description": name,
            "prompt": stub_asset_prompt(name, cat),
            "imageHistory": [],
            "selectedImageIndex": -1,
            "createdAt": 1777444000000 + seq,
        }
        entries.append(new)
        roster[cat].append({"id": new_id, "name": name})
        created.append(f"{cat}:{name}")
        return new_id

    out: list[JsonDict] = []
    for k, c in enumerate(cards, start=1):
        raw_st = c.get("shot_type")
        st = raw_st if raw_st in VALID_SHOT_TYPES else "MS"
        mv = normalize_movement(as_str(c.get("camera_movement", "static"), "static"))
        char_ids: list[str] = []
        scene_ids: list[str] = []
        prop_ids: list[str] = []
        ordered: list[tuple[str, str]] = []
        for cn in first_list(c.get("characters")):
            cn_s = as_str(cn)
            i = ensure_asset(cn_s, "character")
            if i:
                char_ids.append(i); ordered.append((cn_s, "character"))
        scn = as_str(c.get("scene"))
        if scn:
            i = ensure_asset(scn, "scene")
            if i:
                scene_ids.append(i); ordered.append((scn, "scene"))
        for pn in first_list(c.get("props")):
            pn_s = as_str(pn)
            i = ensure_asset(pn_s, "prop")
            if i:
                prop_ids.append(i); ordered.append((pn_s, "prop"))
        desc = _inject_at_refs(as_str(c.get("description", "")), ordered)
        out.append({
            "id": _new_id("shot", k),
            "order": k,
            "shotType": st,
            "cameraMovement": mv,
            "cameraSpeed": "normal",
            "durationSec": max(1, round(float(c.get("duration_sec", 5) or 5))),
            "description": desc,
            "dialogue": strip_speaker_label(str(c.get("dialogue", "") or "")),
            "lightingNote": str(c.get("lighting_note", "") or ""),
            "soundNote": str(c.get("sound_note", "") or ""),
            "cameraNote": str(c.get("camera_note", "") or ""),
            "characterIds": char_ids,
            "characterAppearanceIds": {},
            "sceneIds": scene_ids,
            "propIds": prop_ids,
            "mentionMap": [],
            "imageStatus": "pending",
            "imageHistory": [],
            "selectedImageIndex": -1,
            "videoStatus": "pending",
        })
    return out, created


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("adudir", type=Path)
    ap.add_argument("--plot", type=Path, required=True, help="新剧情深化要求(文本文件)")
    ap.add_argument("--min-shots", type=int, default=35)
    ap.add_argument("--model", default="grok-3-latest")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--out", type=Path)
    args = ap.parse_args()

    manifest, pc = load_adudir(args.adudir)
    existing_ctx = build_context(pc)
    plot = args.plot.read_text(encoding="utf-8")
    sysp = build_gen_prompt(existing_ctx, args.min_shots, plot)

    print("=" * 72)
    print(f"工程: {manifest['project'].get('name')} | 现有 "
          f"{sum(len(c) for _,_,c in episodes_of(pc))} 镜 → 目标 ≥{args.min_shots} 镜")
    print("=" * 72)

    llm = build_llm()
    reply = llm.chat(
        messages=[{"role": "user", "content": "请按要求生成完整分镜剧本。"}],
        system_prompt=sysp, model=args.model, max_output_tokens=16000,
    )
    cards = parse_cards(reply)
    print(f"\n生成镜数: {len(cards)}  (目标 ≥{args.min_shots})")
    if len(cards) < args.min_shots:
        print("⚠ 未达标，回复尾部：\n" + reply[-400:])

    # 概览
    roster_names = {
        as_str(cast(JsonDict, e).get("name"))
        for e in first_list(pc.get("assetEntries"))
        if isinstance(e, dict)
    }
    print("\n— 分镜概览 —")
    for i, c in enumerate(cards, 1):
        scn = c.get("scene", "")
        newmark = "🆕" if scn and scn not in roster_names else ""
        dlg = f"「{(c.get('dialogue') or '')[:24]}」" if c.get("dialogue") else ""
        print(f"  镜{i:>2} {c.get('shot_type')}/{c.get('camera_movement')} {c.get('duration_sec')}s "
              f"{scn}{newmark} | {str(c.get('description',''))[:38]} {dlg}")

    if not cards:
        return 1

    if args.apply:
        out = args.out or args.adudir.with_name(args.adudir.stem + "-剧本深化.adudir")
        new_cards, created = materialize_all(cards, pc)
        pc["shotCards"] = new_cards
        pc["episodes"] = []  # 保持单列
        manifest["project"]["popcut"] = pc
        repack(args.adudir, manifest, out)
        print(f"\n✅ 写出 {len(new_cards)} 镜 → {out}")
        if created:
            print(f"   新建资产 {len(created)} 个: {'、'.join(created)}")
    else:
        print("\n(仅预览。确认后加 --apply --out <path> 写回)")
    return 0 if len(cards) >= args.min_shots else 2


if __name__ == "__main__":
    sys.exit(main())
