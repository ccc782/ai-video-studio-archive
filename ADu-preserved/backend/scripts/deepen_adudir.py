"""深化重写 .adudir 分镜，但**保留原镜头**(及其已生成图/视频素材)。

与 generate_screenplay(整本重生成、丢素材)不同：让 LLM 输出一个有序分镜，
每项要么 {"reuse":"<原镜id>"}(原样保留那张卡，连同 imageHistory/videoUrl/
customVideoPrompt 等已生成素材)，要么是一张全新镜(materialize 成 pending 卡)。
这样既能按抖音打法(倒叙开场钩子 + 补全冲突/告白/新结局)重排深化，又不浪费已
生成的素材，画风保持统一。

用法(backend/ 下):
    .venv/bin/python -m scripts.deepen_adudir IN.adudir --plot plot.txt --min-shots 35 \
        --apply --out OUT.adudir
"""

from __future__ import annotations

import argparse
import copy
import json
import re
import sys
from pathlib import Path
from typing import Any, cast

import state  # noqa: E402,F401 — package registrations, mirrors other CLIs  # pyright: ignore[reportUnusedImport]
from popcut._json_typing import JsonDict, dict_list, as_str, first_list  # noqa: E402
from scripts.vlog_director_score import build_llm  # noqa: E402
from scripts.storyboard_polish import (  # noqa: E402
    normalize_movement, strip_speaker_label, VALID_SHOT_TYPES,
)
from scripts.polish_adudir import (  # noqa: E402
    load_adudir, asset_roster, asset_name_map, repack, stub_asset_prompt,
    _inject_at_refs,  # pyright: ignore[reportPrivateUsage]
    _name_to_id,  # pyright: ignore[reportPrivateUsage]
)
from popcut.seedance_guide import (  # noqa: E402 — 真实方法论常量
    SB_DURATION_TABLE as _SB_DURATION_TABLE,
    SB_CAMERA_CONDITIONS as _SB_CAMERA_CONDITIONS,
    SB_DIRECTION_RULES as _SB_DIRECTION_RULES,
    SB_BEAT_TAXONOMY as _SB_BEAT_TAXONOMY,
)
from handlers.popcut_handler import _DIRECTOR_SYSTEM_PROMPT  # noqa: E402  # pyright: ignore[reportPrivateUsage]


def originals_digest(pc: dict[str, Any]) -> tuple[list[JsonDict], str]:
    """返回 (原始 cards 列表, 给 LLM 看的原镜清单文本)。单列工程。"""
    amap = asset_name_map(pc)
    cards = dict_list(pc.get("shotCards"))
    lines: list[str] = []
    for c in cards:
        chs = "、".join(amap.get(as_str(i), "") for i in first_list(c.get("characterIds")) if amap.get(as_str(i)))
        scs = "、".join(amap.get(as_str(i), "") for i in first_list(c.get("sceneIds")) if amap.get(as_str(i)))
        desc = " ".join(as_str(c.get("description")).split())[:60]
        dlg = as_str(c.get("dialogue"))
        lines.append(f"{as_str(c.get('id'))} | {as_str(c.get('shotType'))}/{as_str(c.get('cameraMovement'))} "
                     f"{c.get('durationSec')}s | 场:{scs or '-'} 角:{chs or '-'} | {desc}"
                     + (f" | 台词「{dlg}」" if dlg else ""))
    return cards, "\n".join(lines)


def build_prompt(orig_text: str, min_shots: int, plot: str, aspect: str = "9:16") -> str:
    return (
        _DIRECTOR_SYSTEM_PROMPT
        + f"""

────────────────────────────────────────
【深化重写 · 保留原镜模式(抖音短剧)】
下面给你一部短剧的**原始分镜**(每镜带 id)和**新剧情深化要求**。请按【新剧情深化要求】
重排并深化成一个更有戏剧张力的完整分镜，硬性规则：

1. **镜头数 ≥ {min_shots}**。
2. **尽量复用原镜**：原镜已生成好素材，能用就用——复用时输出 {{"reuse":"<原镜id>"}}。
   每个原镜最多复用一次；实在不符合新结构的可以不用。
3. **开场结构按剧情选，不要默认套倒叙**。先判断本剧最适合的开场并在数组前用一句
   注释说明理由，再据此重排。三选一：① 顺叙直入(人物/悬念已够抓人时最稳)；② 冷开场
   in medias res(从有张力的中段切入再补前因)；③ 倒叙钩子(**仅当**全片确有一个足够
   强的名场面值得前置)——用**新镜**做钩，紧接"时间回到…"过渡再顺叙。没有强钩子点不要硬倒叙。
4. 单条连续(不分集)；画幅 {aspect}(沿用原镜构图比例，新镜也按 {aspect} 写)。
5. 一镜一动作、一镜一说话人；dialogue 只放纯台词(无"角色名："前缀)；单镜台词 ≤约68字
   (≤15.2s)，超了拆镜。
6. 戏剧结构以【新剧情深化要求】给出的剧情线为准；保证起承转合 + 低谷 + 高潮，
   情绪有起伏、有停顿、有爆点。不要套用任何与本剧无关的现成剧情模板。
7. description 写成可直接喂 AI 视频生成的叙事段落；方向语言用"走向/步入/向画面深处"，
   禁"走来/过来"；camera_movement 只填枚举(术语写进 camera_note)。

判断规则：
{_SB_DURATION_TABLE}

{_SB_CAMERA_CONDITIONS}

{_SB_DIRECTION_RULES}

{_SB_BEAT_TAXONOMY}

【输出契约】
只输出**一个 JSON 数组**(```json 围栏)，按最终分镜顺序排列，每项二选一：
- 复用原镜：{{"reuse":"shot-xxxx"}}
- 新镜：{{"shot_type","camera_movement","duration_sec","scene","characters":[],"props":[],
  "dialogue","description","lighting_note","sound_note","camera_note"}}
scene/characters/props 用名册原名；剧情需要新地点就起清晰的新名(前端会新建资产)。
不要输出数组以外任何文字。

────────────────────────────────────────
【原始分镜(可复用，id 照抄)】
{orig_text}

────────────────────────────────────────
【新剧情深化要求】
{plot}
"""
    )


def parse_items(reply: str) -> list[JsonDict]:
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", reply)
    body = fenced.group(1) if fenced else reply
    body = re.sub(r"<\|[^|]*\|>", "", body).strip()
    try:
        arr: Any = json.loads(body)
    except json.JSONDecodeError:
        mm = re.search(r"\[[\s\S]*\]", body)
        if not mm:
            return []
        try:
            arr = json.loads(mm.group(0))
        except json.JSONDecodeError:
            return []
    return dict_list(arr)


def assemble(items: list[JsonDict], pc: dict[str, Any]) -> tuple[list[JsonDict], list[str], int, int]:
    """组装最终 shotCards。返回 (cards, 新建资产, 复用数, 新镜数)。"""
    orig_by_id: dict[str, JsonDict] = {as_str(c.get("id")): c for c in dict_list(pc.get("shotCards"))}
    roster = asset_roster(pc)
    entries = cast(list[JsonDict], pc.setdefault("assetEntries", []))
    created: list[str] = []
    seq = 0
    used_reuse: set[str] = set()

    def ensure_asset(name: str, cat: str) -> str | None:
        name = (name or "").strip()
        if not name:
            return None
        i = _name_to_id(name, roster[cat])
        if i:
            return i
        nonlocal seq
        seq += 1
        new_id = f"ae-{cat}-gen-{seq}"
        new: JsonDict = {"id": new_id, "category": cat, "name": name,
               "description": name, "prompt": stub_asset_prompt(name, cat), "imageHistory": [],
               "selectedImageIndex": -1, "createdAt": 1777444100000 + seq}
        entries.append(new); roster[cat].append({"id": new_id, "name": name})
        created.append(f"{cat}:{name}")
        return new_id

    out: list[JsonDict] = []
    reused = newn = 0
    for it in items:
        rid = it.get("reuse")
        if rid:
            rid_s = as_str(rid)
            if rid_s in orig_by_id and rid_s not in used_reuse:
                out.append(copy.deepcopy(orig_by_id[rid_s])); used_reuse.add(rid_s); reused += 1
            continue
        if not isinstance(it.get("description"), str):
            continue
        seq += 1
        st = as_str(it.get("shot_type")) if it.get("shot_type") in VALID_SHOT_TYPES else "MS"
        mv = normalize_movement(str(it.get("camera_movement", "static")))
        char_ids: list[str] = []
        scene_ids: list[str] = []
        prop_ids: list[str] = []
        ordered: list[tuple[str, str]] = []
        for n in first_list(it.get("characters")):
            ns = as_str(n)
            i = ensure_asset(ns, "character")
            if i:
                char_ids.append(i); ordered.append((ns, "character"))
        scn = as_str(it.get("scene"))
        if scn:
            i = ensure_asset(scn, "scene")
            if i:
                scene_ids.append(i); ordered.append((scn, "scene"))
        for n in first_list(it.get("props")):
            ns = as_str(n)
            i = ensure_asset(ns, "prop")
            if i:
                prop_ids.append(i); ordered.append((ns, "prop"))
        desc = _inject_at_refs(str(it.get("description", "")), ordered)
        out.append({
            "id": f"shot-deepen-{seq}", "order": 0, "shotType": st, "cameraMovement": mv,
            "cameraSpeed": "normal",
            "durationSec": max(1, round(float(it.get("duration_sec", 5) or 5))),
            "description": desc, "dialogue": strip_speaker_label(str(it.get("dialogue", "") or "")),
            "lightingNote": str(it.get("lighting_note", "") or ""),
            "soundNote": str(it.get("sound_note", "") or ""),
            "cameraNote": str(it.get("camera_note", "") or ""),
            "characterIds": char_ids, "characterAppearanceIds": {}, "sceneIds": scene_ids,
            "propIds": prop_ids, "mentionMap": [],
            "imageStatus": "pending", "imageHistory": [], "selectedImageIndex": -1,
            "videoStatus": "pending",
        })
        newn += 1
    for i, c in enumerate(out):
        c["order"] = i + 1
    return out, created, reused, newn


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("adudir", type=Path)
    ap.add_argument("--plot", type=Path, required=True)
    ap.add_argument("--min-shots", type=int, default=35)
    ap.add_argument("--model", default="grok-3-latest")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--backend", help="走运行中的 app 后端(如 http://127.0.0.1:59584),用账号付费 LLM")
    ap.add_argument("--auth", help="--backend 的本地 Bearer token")
    args = ap.parse_args()

    manifest, pc = load_adudir(args.adudir)
    orig_cards, orig_text = originals_digest(pc)
    plot = args.plot.read_text(encoding="utf-8")
    aspect = as_str(pc.get("aspectRatio")) or "9:16"
    sysp = build_prompt(orig_text, args.min_shots, plot, aspect)

    print("=" * 72)
    print(f"工程: {manifest['project'].get('name')} | 原 {len(orig_cards)} 镜 → 目标 ≥{args.min_shots} 镜(保留原镜)")
    print("=" * 72)

    if args.backend:
        # 走运行中的阿杜导演后端:把完整生成指令作为 user 消息发 /api/popcut/chat，
        # 用账号登录态的付费模型(gemini-3.1-pro-preview 等)。不传 storyboard_context
        # 以免后端注入"打磨差分"指令——我们自带"深化重写"指令。
        import httpx
        body = {"messages": [{"role": "user", "content": sysp + "\n\n请严格按上述【输出契约】只输出 JSON 数组。"}],
                "model": args.model, "project_type": "screenplay", "agent": "screenplay"}
        r = httpx.post(f"{args.backend}/api/popcut/chat", json=body,
                       headers={"Authorization": f"Bearer {args.auth or ''}"}, timeout=300.0)
        r.raise_for_status()
        reply = r.json().get("content", "")
        print(f"  · 经活后端 {args.backend}  模型={args.model}  回复 {len(reply)} 字")
    else:
        llm = build_llm()
        reply = llm.chat(messages=[{"role": "user", "content": "请按要求重排深化，尽量复用原镜，倒叙开场。"}],
                         system_prompt=sysp, model=args.model, max_output_tokens=16000)
    items = parse_items(reply)
    reuse_ct = sum(1 for it in items if it.get("reuse"))
    print(f"\nLLM 返回 {len(items)} 项 (复用 {reuse_ct} / 新 {len(items)-reuse_ct})")
    if not items:
        print("⚠ 解析失败，尾部：\n" + reply[-400:]); return 1

    cards, created, reused, newn = assemble(items, pc)
    orig_ids = {as_str(c.get("id")) for c in orig_cards}
    print(f"组装: {len(cards)} 镜 (复用原镜 {reused}/{len(orig_cards)}, 新镜 {newn})")
    print("\n— 分镜概览 —")
    for i, c in enumerate(cards, 1):
        kind = "♻原" if as_str(c.get("id")) in orig_ids else "✦新"
        scn = "、".join(asset_name_map(pc).get(as_str(s), "") for s in first_list(c.get("sceneIds")))
        dlg = f"「{(c.get('dialogue') or '')[:22]}」" if c.get("dialogue") else ""
        print(f"  镜{i:>2} {kind} {c['shotType']}/{c['cameraMovement']} {c['durationSec']}s "
              f"{scn or '-'} | {(c.get('description') or '')[:34]} {dlg}")

    if args.apply:
        out = args.out or args.adudir.with_name(args.adudir.stem + "-深化保留.adudir")
        pc["shotCards"] = cards
        pc["episodes"] = []
        manifest["project"]["popcut"] = pc
        repack(args.adudir, manifest, out)
        print(f"\n✅ 写出 {len(cards)} 镜 (复用 {reused} 原镜素材) → {out}")
        if created:
            print(f"   新建资产: {'、'.join(created)}")
    else:
        print("\n(预览。确认后加 --apply --out <path>)")
    return 0 if len(cards) >= args.min_shots else 2


if __name__ == "__main__":
    sys.exit(main())
