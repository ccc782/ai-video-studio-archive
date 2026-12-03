"""对一个真实 .adudir 工程包跑分镜打磨(调用线上同款 LLM 逻辑)。

读 .adudir → 按真实 popcut ShotCard schema 构造 storyboard_context →
复用 handlers.popcut_handler 的真实指令常量(与 /api/popcut/chat 的 chat()
逐字一致)调真 LLM → 解析 storyboard-diff → 校验。

这是"用 in-app 打磨功能完善真实短剧 + 顺带真实测试"的无头入口。默认只
**产出建议**(像 GUI 里的差分卡);加 --apply 才会应用并写回新 .adudir。

用法(backend/ 下，凭据见 docs/LLM_FEATURE_CLI_VERIFICATION.md §3.2):
    uv run python -m scripts.polish_adudir /path/to/x.adudir --mode rhythm
    uv run python -m scripts.polish_adudir /path/to/x.adudir --mode rhythm --apply --out /path/to/x-polished.adudir
"""

from __future__ import annotations

import argparse
import json
import sys
import zipfile
from pathlib import Path
from typing import cast

import state  # noqa: F401 — package registrations
from popcut._json_typing import JsonDict, as_str, dict_list, first_list  # noqa: E402
from scripts.vlog_director_score import build_llm  # noqa: E402
from scripts.storyboard_polish import (  # noqa: E402 — reuse the real, tested pieces
    build_system_prompt,
    parse_storyboard_diffs,
    strip_diff_block,
    MODE_PROMPTS,
    normalize_movement,
    strip_speaker_label,
    VALID_SHOT_TYPES,
)


def load_adudir(p: Path) -> tuple[JsonDict, JsonDict]:
    """Return (manifest, popcut). popcut is project.popcut (single source of truth)."""
    z = zipfile.ZipFile(p)
    manifest = cast(JsonDict, json.loads(z.read("manifest.json").decode("utf-8")))
    z.close()
    project = manifest.get("project")
    proj_dict = cast(JsonDict, project) if isinstance(project, dict) else {}
    pc = proj_dict.get("popcut")
    pc_dict = cast(JsonDict, pc) if isinstance(pc, dict) else {}
    return manifest, pc_dict


def asset_name_map(pc: JsonDict) -> dict[str, str]:
    return {as_str(e.get("id")): as_str(e.get("name")) for e in dict_list(pc.get("assetEntries"))}


def asset_roster(pc: JsonDict) -> dict[str, list[dict[str, str]]]:
    """{'character':[{id,name}], 'scene':[...], 'prop':[...]} in declared order."""
    out: dict[str, list[dict[str, str]]] = {"character": [], "scene": [], "prop": []}
    for e in dict_list(pc.get("assetEntries")):
        cat = as_str(e.get("category"))
        if cat in out:
            out[cat].append({"id": as_str(e.get("id")), "name": as_str(e.get("name"))})
    return out


def episodes_of(pc: JsonDict) -> list[tuple[str, str, list[JsonDict]]]:
    """Normalize to [(episode_id, name, cards)]; single-列 工程 → episode_id=''."""
    eps = dict_list(pc.get("episodes"))
    if eps:
        return [(as_str(e.get("id")), as_str(e.get("name")), dict_list(e.get("shotCards"))) for e in eps]
    return [("", "单集", dict_list(pc.get("shotCards")))]


def build_context(pc: JsonDict) -> str:
    """忠实复刻 ScriptStudio.buildStoryboardContext，但从真实 ShotCard 取字段。"""
    amap = asset_name_map(pc)
    roster = asset_roster(pc)

    def names(cat: str) -> str:
        return "、".join(a["name"] for a in roster[cat]) or "无"

    lines = [f"【资产名册】角色:{names('character')}；场景:{names('scene')}；道具:{names('prop')}"]

    def fmt(c: JsonDict) -> str:
        char_ids = [as_str(i) for i in first_list(c.get("characterIds"))]
        scene_ids = [as_str(i) for i in first_list(c.get("sceneIds"))]
        chs = "、".join(amap.get(i, "") for i in char_ids if amap.get(i))
        scs = "、".join(amap.get(i, "") for i in scene_ids if amap.get(i))
        desc = " ".join(as_str(c.get("description")).split())[:140]
        dlg = as_str(c.get("dialogue"))
        dseg = f" | 台词:「{dlg}」" if dlg else ""
        return (f"镜{c.get('order')} id={c.get('id')} | {c.get('shotType')} "
                f"{c.get('cameraMovement')} {c.get('durationSec')}s | 场景:{scs or '-'} | "
                f"角色:{chs or '-'} | {desc}{dseg}")

    for ep_id, name, cards in episodes_of(pc):
        lines.append(f"\n[{name} episode_id={ep_id}]")
        for c in cards:
            lines.append(fmt(c))
    return "\n".join(lines)


# ── 应用(materialize 到真实 ShotCard schema) ───────────────────────────────
_ASSET_STUB_PREFIX = {
    "character": "3D CG画面，精致渲染，注重光影对比，人物模型带有些许唯美风格。角色设定图，白色干净背景。",
    "scene": "3D CG画面，精致渲染，注重光影对比。单帧场景图，宽银幕构图。",
    "prop": "3D CG画面，精致渲染，注重光影对比。单帧道具图，干净背景。",
}


def stub_asset_prompt(name: str, cat: str) -> str:
    """给 CLI 新建的资产一个**非空占位 prompt**(风格前缀 + 名字),否则
    导入 app 后该资产'打不开/出不了图'。建议用户在 app 里用「AI 生成提示词」细化。"""
    prefix = _ASSET_STUB_PREFIX.get(cat, _ASSET_STUB_PREFIX["scene"])
    return f"{prefix}\n\n{name}。\n\n（占位提示词:建议在 app 里用「AI 生成提示词」按该{('角色' if cat=='character' else '场景' if cat=='scene' else '道具')}细化。）"


def _name_to_id(name: str, roster_cat: list[dict[str, str]]) -> str | None:
    """名字→assetId。LLM 常用名册里的变体名(如"巴尔瑙尔冰河畔" vs
    "巴尔瑙尔校园/冰河畔"),所以在精确/包含之外再加字符重叠度模糊匹配。"""
    name = (name or "").strip()
    if not name:
        return None
    for a in roster_cat:                       # 1) 精确
        if a["name"] == name:
            return a["id"]
    for a in roster_cat:                        # 2) 包含
        if name in a["name"] or a["name"] in name:
            return a["id"]
    # 3) 字符重叠度:|交集|/|较短者| ≥ 0.6 取最高分
    qs = set(name)
    best, best_score = None, 0.0
    for a in roster_cat:
        cs = set(a["name"])
        if not cs:
            continue
        score = len(qs & cs) / min(len(qs), len(cs))
        if score > best_score:
            best, best_score = a["id"], score
    return best if best_score >= 0.6 else None


def _inject_at_refs(description: str, ordered: list[tuple[str, str]]) -> str:
    """ordered = [(name, kind)] 按 角色→场景→道具 顺序; 给 description 里出现的名字
    注入 @图N（name）(首次提及加 @，遵循卡片现有风格)。N = 该卡引用列表里的序号。"""
    out = description or ""
    for idx, (name, _kind) in enumerate(ordered, start=1):
        if name and name in out and f"@图{idx}" not in out:
            out = out.replace(name, f"@图{idx}（{name}）", 1)
    return out


def materialize(card: JsonDict, roster: dict[str, list[dict[str, str]]],
                seq: int) -> JsonDict:
    st = as_str(card.get("shot_type")) if card.get("shot_type") in VALID_SHOT_TYPES else "MS"
    mv = normalize_movement(str(card.get("camera_movement", "static")))
    char_ids: list[str] = []
    scene_ids: list[str] = []
    prop_ids: list[str] = []
    ordered: list[tuple[str, str]] = []
    for cn in first_list(card.get("characters")):
        n = as_str(cn)
        i = _name_to_id(n, roster["character"])
        if i:
            char_ids.append(i); ordered.append((n, "character"))
    sc = as_str(card.get("scene"))
    if sc:
        i = _name_to_id(sc, roster["scene"])
        if i:
            scene_ids.append(i); ordered.append((sc, "scene"))
    for pn in first_list(card.get("props")):
        n = as_str(pn)
        i = _name_to_id(n, roster["prop"])
        if i:
            prop_ids.append(i); ordered.append((n, "prop"))
    desc = _inject_at_refs(str(card.get("description", "")), ordered)
    return {
        "id": f"shot-polish-{seq}",
        "order": 0,
        "shotType": st,
        "cameraMovement": mv,
        "cameraSpeed": "normal",
        "durationSec": max(1, round(float(card.get("duration_sec", 5) or 5))),
        "description": desc,
        "dialogue": strip_speaker_label(str(card.get("dialogue", "") or "")),
        "lightingNote": str(card.get("lighting_note", "") or ""),
        "soundNote": str(card.get("sound_note", "") or ""),
        "cameraNote": str(card.get("camera_note", "") or ""),
        "characterIds": char_ids,
        "characterAppearanceIds": {},
        "sceneIds": scene_ids,
        "propIds": prop_ids,
        "mentionMap": [],
        "imageStatus": "pending",
        "imageHistory": [],
        "selectedImageIndex": -1,
        "videoStatus": "pending",
    }


def apply_ops(pc: JsonDict, ops: list[JsonDict]) -> int:
    """就地把差分应用到 pc(insert_after/split/edit) + 重排 order。返回新增镜数。"""
    roster = asset_roster(pc)
    eps = dict_list(pc.get("episodes"))
    targets: list[tuple[JsonDict | None, list[JsonDict]]] = (
        [(e, dict_list(e.get("shotCards"))) for e in eps]
        if eps else [(None, dict_list(pc.get("shotCards")))])
    added = 0
    seq = 0
    for container, cards in targets:
        ep_id = as_str(container.get("id")) if container else ""
        for op in ops:
            tep = as_str(op.get("episode_id"))
            if tep and tep != ep_id:
                continue
            target_shot_id = as_str(op.get("target_shot_id"))
            idx = next((k for k, c in enumerate(cards) if as_str(c.get("id")) == target_shot_id), None)
            if idx is None:
                continue
            mats: list[JsonDict] = []
            for c in dict_list(op.get("cards")):
                seq += 1
                mats.append(materialize(c, roster, seq))
            op_kind = as_str(op.get("op"))
            if op_kind == "insert_after":
                cards[idx + 1:idx + 1] = mats; added += len(mats)
            elif op_kind == "split":
                cards[idx:idx + 1] = mats; added += len(mats) - 1
            elif op_kind == "edit" and mats:
                # 保留原 id / 资产 / 已生成历史，只覆盖创作字段
                orig = cards[idx]
                m0 = mats[0]
                for kk in ("shotType", "cameraMovement", "durationSec", "description",
                           "dialogue", "lightingNote", "soundNote", "cameraNote"):
                    orig[kk] = m0[kk]
                orig["customVideoPrompt"] = ""  # 触发按新 description 重新构 prompt
        for i, c in enumerate(cards):
            c["order"] = i + 1
        if container is not None:
            container["shotCards"] = cards
        else:
            pc["shotCards"] = cards
    return added


def repack(src: Path, manifest: JsonDict, out: Path) -> None:
    """复制原 zip 所有媒体条目 + 写入改后的 manifest.json。"""
    zin = zipfile.ZipFile(src)
    new_manifest = json.dumps(manifest, ensure_ascii=False, indent=2)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as zout:
        zout.writestr("manifest.json", new_manifest)
        for item in zin.infolist():
            if item.filename == "manifest.json":
                continue
            zout.writestr(item, zin.read(item.filename))
    zin.close()


def main() -> int:
    ap = argparse.ArgumentParser(description="对真实 .adudir 工程跑分镜打磨")
    ap.add_argument("adudir", type=Path)
    ap.add_argument("--mode", choices=list(MODE_PROMPTS), default="rhythm")
    ap.add_argument("--prompt")
    ap.add_argument("--model", default="grok-3-latest")
    ap.add_argument("--apply", action="store_true", help="应用差分并写回新 .adudir")
    ap.add_argument("--out", type=Path, help="--apply 时的输出路径")
    args = ap.parse_args()

    manifest, pc = load_adudir(args.adudir)
    ctx = build_context(pc)
    sysp = build_system_prompt(ctx)
    user_msg = args.prompt or MODE_PROMPTS[args.mode]

    print("=" * 72)
    print(f"工程: {manifest['project'].get('name')}  | 镜数: "
          f"{sum(len(c) for _,_,c in episodes_of(pc))}  | mode={args.mode}")
    print("=" * 72)

    llm = build_llm()
    reply = llm.chat(messages=[{"role": "user", "content": user_msg}],
                     system_prompt=sysp, model=args.model)

    print("\n— 诊断(自然语言) —")
    print(strip_diff_block(reply) or "(空)")

    ops = parse_storyboard_diffs(reply)
    print(f"\n— 解析出 {len(ops)} 条差分 —")
    for i, op in enumerate(ops):
        print(f"\n[{i}] {op['op']} severity={op['severity']} 锚点={op['target_shot_id']} "
              f"cards={len(op['cards'])}")
        print(f"    理由: {op['reasoning']}")
        for c in op["cards"]:
            dlg = f"「{c.get('dialogue')}」" if c.get("dialogue") else ""
            print(f"    + {c.get('shot_type')}/{c.get('camera_movement')} {c.get('duration_sec')}s "
                  f"场:{c.get('scene','-')} 角:{'、'.join(c.get('characters') or []) or '-'} "
                  f"{dlg} {str(c.get('description',''))[:54]}")

    if not ops:
        print("\n⚠ 未解析到差分。回复尾部：\n" + reply[-500:])
        return 1

    if args.apply:
        out = args.out or args.adudir.with_name(args.adudir.stem + "-polished.adudir")
        before = sum(len(c) for _, _, c in episodes_of(pc))
        added = apply_ops(pc, ops)
        after = sum(len(c) for _, _, c in episodes_of(pc))
        repack(args.adudir, manifest, out)
        print(f"\n✅ 已应用: {before} → {after} 镜 (+{added})  写出: {out}")
    else:
        print("\n(仅建议。确认后加 --apply --out <path> 写回新 .adudir)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
