"""``adudir project`` 动词族 —— 外部 agent 深度打磨 .adudir 工程的文件路径。

与 live bridge(/api/project-bridge)共用同一套引擎(popcut.polish_plan +
popcut.seedance_lint),语义零分叉;区别只在数据通路:这里离线读写 .adudir 文件,
bridge 在线作用于运行中 app 的工程。

    adudir project dump   IN.adudir [--ep N] [--json]      # 工程 → agent 可读 JSON
    adudir project lint   IN.adudir [--json]               # 规范校验,违规 exit 1
    adudir project apply  IN.adudir plan.json -o OUT.adudir [--force]
    adudir project diff   A.adudir B.adudir [--json]       # 两版逐镜对比
    adudir project voices IN.adudir [--set 角色=voiceId] [-o OUT.adudir]

打磨协议(agent 视角):dump → 通读 → 写 plan.json(契约见 polish_plan docstring)
→ lint/apply → diff 自查 → 交付 OUT.adudir。
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
import zipfile
from pathlib import Path
from typing import Any, cast

from popcut._json_typing import JsonDict, as_str, dict_list
from popcut.polish_plan import PlanError, apply_plan
from popcut.seedance_lint import lint_popcut


# ── .adudir IO(与 scripts/polish_adudir.py 同语义;此处独立实现避免拖入其 LLM 依赖) ──

def _load(p: Path) -> tuple[JsonDict, JsonDict]:
    with zipfile.ZipFile(p) as z:
        manifest: Any = json.loads(z.read("manifest.json").decode("utf-8"))
    if not isinstance(manifest, dict):
        raise SystemExit(f"{p}: manifest.json 不是对象")
    mani = cast(JsonDict, manifest)
    project: Any = mani.get("project") or {}
    pc: Any = cast(JsonDict, project).get("popcut") if isinstance(project, dict) else None
    if not isinstance(pc, dict):
        raise SystemExit(f"{p}: 不是短剧工程(缺少短剧数据)")
    return mani, cast(JsonDict, pc)


def _repack(src: Path, manifest: JsonDict, out: Path) -> None:
    """复制原包(媒体不动),只替换 manifest.json。"""
    if out.resolve() != src.resolve():
        shutil.copyfile(src, out)
    out.chmod(0o644)
    # zip 追加同名条目即覆盖读取(归途2 验证过);用 ZIP_DEFLATED 保持体积。
    # 同名警告是该技巧的预期产物,压掉以免污染 --json 输出。
    import warnings
    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", message="Duplicate name")
        with zipfile.ZipFile(out, "a", compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False))


def _episodes(pc: JsonDict) -> list[tuple[int, list[JsonDict]]]:
    eps = dict_list(pc.get("episodes"))
    if eps:
        return [(i + 1, dict_list(e.get("shotCards"))) for i, e in enumerate(eps)]
    return [(1, dict_list(pc.get("shotCards")))]


def _shot_row(ep_num: int, c: JsonDict, names: dict[str, str]) -> JsonDict:
    return {
        "ref": f"E{ep_num}#{c.get('order')}",
        "id": c.get("id"),
        "shotType": c.get("shotType"),
        "durationSec": c.get("durationSec"),
        "scene": [names.get(as_str(i), i) for i in dict_or_strs(c.get("sceneIds"))],
        "characters": [names.get(as_str(i), i) for i in dict_or_strs(c.get("characterIds"))],
        "speaker": names.get(as_str(c.get("speakerId")), "") if c.get("speakerId") else "",
        "description": c.get("description") or "",
        "dialogue": c.get("dialogue") or "",
        "soundNote": c.get("soundNote") or "",
        "hasVideo": bool(c.get("videoPath") or c.get("videoUrl") or c.get("videoHistory")),
        "promptUpdatedAt": c.get("promptUpdatedAt"),
    }


def dict_or_strs(v: Any) -> list[str]:
    if not isinstance(v, list):
        return []
    return [x for x in v if isinstance(x, str)]  # pyright: ignore[reportUnknownVariableType]


def _names(pc: JsonDict) -> dict[str, str]:
    return {as_str(a.get("id")): as_str(a.get("name"))
            for a in dict_list(pc.get("assetEntries")) if a.get("id")}


# ── 子命令 ───────────────────────────────────────────────────────────────────

def cmd_dump(args: argparse.Namespace) -> int:
    _, pc = _load(Path(args.adudir))
    names = _names(pc)
    out: JsonDict = {
        "aspectRatio": pc.get("aspectRatio"),
        "videoGenModel": pc.get("videoGenModel"),
        "script": pc.get("scriptContent") or "",
        "assets": [{"category": a.get("category"), "name": a.get("name"),
                    "voiceId": a.get("voiceId"), "prompt": a.get("prompt") or a.get("description") or ""}
                   for a in dict_list(pc.get("assetEntries"))],
        "episodes": [],
    }
    eps_out: list[JsonDict] = []
    for ep_num, cards in _episodes(pc):
        if args.ep and ep_num != args.ep:
            continue
        eps_out.append({"episode": ep_num,
                        "shots": [_shot_row(ep_num, c, names) for c in cards]})
    out["episodes"] = eps_out
    print(json.dumps(out, ensure_ascii=False, indent=None if args.json else 1))
    return 0


def cmd_lint(args: argparse.Namespace) -> int:
    _, pc = _load(Path(args.adudir))
    report = lint_popcut(pc)
    if args.json:
        print(json.dumps(report.to_dict(), ensure_ascii=False))
    else:
        for i in report.issues:
            mark = "✗" if i.severity == "error" else "⚠"
            print(f"  {mark} [{i.code}] {i.ref}: {i.message}")
        print(f"\n{'✗ ' + str(len(report.errors)) + ' error' if report.errors else '✓ 0 error'}, "
              f"{len(report.warnings)} warning, 共 {sum(1 for _ in report.issues)} 条")
    return 0 if report.ok else 1


def cmd_apply(args: argparse.Namespace) -> int:
    src = Path(args.adudir)
    mani, pc = _load(src)
    plan_raw: Any = json.loads(Path(args.plan).read_text(encoding="utf-8"))
    if not isinstance(plan_raw, dict):
        print("plan 必须是 JSON 对象", file=sys.stderr)
        return 1
    try:
        result = apply_plan(pc, cast(JsonDict, plan_raw))
    except PlanError as exc:
        print(f"✗ 改动清单被拒绝: {exc}", file=sys.stderr)
        return 1
    lint = result.lint
    assert lint is not None
    blocking = result.blocking_errors
    if blocking and not args.force:
        print(f"✗ 本次动过的镜有 {len(blocking)} 个 error(--force 可强行写出):", file=sys.stderr)
        for i in blocking[:20]:
            print(f"    [{i.code}] {i.ref}: {i.message}", file=sys.stderr)
        return 1
    legacy = [i for i in lint.errors if i not in blocking]
    if legacy:
        print(f"  ℹ 工程存量违规 {len(legacy)} 条(未被本次清单触碰,不阻断;`project lint` 可查全量)",
              file=sys.stderr)
    out = Path(args.out)
    _repack(src, mani, out)
    summary: JsonDict = {"out": str(out), **result.to_dict()}
    print(json.dumps(summary, ensure_ascii=False) if args.json else
          f"✓ 已应用 改{result.applied.get('modify', 0)}/新{result.applied.get('new', 0)}/"
          f"删{result.applied.get('delete', 0)} → {out}"
          + ("".join(f"\n  ⚠ {w}" for w in result.warnings)))
    return 0


def cmd_diff(args: argparse.Namespace) -> int:
    _, pa = _load(Path(args.a))
    _, pb = _load(Path(args.b))

    def index(pc: JsonDict) -> dict[str, JsonDict]:
        names = _names(pc)
        return {as_str(r.get("id")): r
                for ep_num, cards in _episodes(pc)
                for r in (_shot_row(ep_num, c, names) for c in cards)}

    ia, ib = index(pa), index(pb)
    diffs: list[JsonDict] = []
    for sid, row in ib.items():
        old = ia.get(sid)
        if old is None:
            diffs.append({"kind": "added", "ref": row["ref"], "description": row["description"]})
        elif (old["description"], old["dialogue"]) != (row["description"], row["dialogue"]):
            diffs.append({"kind": "modified", "ref": row["ref"],
                          "old": {"description": old["description"], "dialogue": old["dialogue"]},
                          "new": {"description": row["description"], "dialogue": row["dialogue"]}})
    for sid, row in ia.items():
        if sid not in ib:
            diffs.append({"kind": "deleted", "ref": row["ref"], "description": row["description"]})
    if args.json:
        print(json.dumps({"diff_count": len(diffs), "diffs": diffs}, ensure_ascii=False))
    elif not diffs:
        print("✓ 两版逐镜一致")
    else:
        for d in diffs:
            print(f"  [{d['kind']}] {d['ref']}: {str(d.get('description') or d.get('new'))[:80]}")
        print(f"\n共 {len(diffs)} 处差异")
    return 0


def cmd_stats(args: argparse.Namespace) -> int:
    """生产进度 + 数据分析(出片率/重试/模型分布/待办镜)——控制台对接就绪。"""
    from popcut.production_stats import compute_production_stats, render_stats
    _, pc = _load(Path(args.adudir))
    stats = compute_production_stats(pc, ep_filter=args.ep)
    if args.json:
        print(json.dumps(stats, ensure_ascii=False))
    else:
        print(render_stats(stats))
    return 0


def cmd_readiness(args: argparse.Namespace) -> int:
    """出片就绪度预检(素材齐不齐能不能生成)——与 HTTP /readiness-shots 同引擎,离线版。"""
    from popcut.shot_readiness import readiness_for_popcut
    _, pc = _load(Path(args.adudir))
    rep = readiness_for_popcut(pc, pending_only=not args.all, ep_filter=args.ep)
    if args.json:
        print(json.dumps(rep.to_dict(), ensure_ascii=False))
        return 0
    print("=" * 56)
    print(f"出片就绪度 · {rep.model_message}")
    print(f"  就绪 {rep.ready_count} · 受阻 {rep.blocked_count}")
    for s in rep.shots:
        if not s.ready:
            fails = "; ".join(c.message for c in s.checks if not c.ok)
            print(f"  ✗ {s.ref}  {fails}")
    print("=" * 56)
    return 0  # 信息性(同 stats);受阻数读 blockedCount,不当失败退出


def cmd_aliases(args: argparse.Namespace) -> int:
    """别名/重复实体检测——与 HTTP /detect-aliases 同引擎,离线版。"""
    from popcut.alias_detect import detect_aliases
    _, pc = _load(Path(args.adudir))
    rep = detect_aliases(pc)
    if args.json:
        print(json.dumps(rep.to_dict(), ensure_ascii=False))
        return 0
    if not rep.has_findings:
        print("✓ 未发现别名/重复实体或未建资产的引用")
        return 0
    if rep.alias_clusters:
        print("疑似同一实体的不同叫法(建议统一/合并):")
        for c in rep.alias_clusters:
            print(f"  · {' / '.join(sorted(c.names))}")
    if rep.orphan_refs:
        print("被引用但未建资产(将丢参考图,建议补建):")
        print("  " + "、".join(rep.orphan_refs))
    return 0


def cmd_voices(args: argparse.Namespace) -> int:
    src = Path(args.adudir)
    mani, pc = _load(src)
    if args.set:
        plan: JsonDict = {"version": 1, "changes": [], "assets": []}
        sets: list[JsonDict] = []
        for pair in args.set:
            if "=" not in pair:
                print(f"--set 格式: 角色=voiceId(收到 {pair!r})", file=sys.stderr)
                return 1
            name, vid = pair.split("=", 1)
            sets.append({"name": name.strip(), "voiceId": vid.strip()})
        plan["assets"] = sets
        try:
            result = apply_plan(pc, plan)
        except PlanError as exc:
            print(f"✗ {exc}", file=sys.stderr)
            return 1
        lint = result.lint
        assert lint is not None
        bad = [i for i in lint.errors if i.code == "voice-unknown"]
        if bad and not args.force:
            for i in bad:
                print(f"✗ {i.ref}: {i.message}", file=sys.stderr)
            return 1
        out = Path(args.out or args.adudir)
        _repack(src, mani, out)
        print(f"✓ 已设置 {len(sets)} 个角色音色 → {out}")
        return 0
    rows = [{"name": a.get("name"), "voiceId": a.get("voiceId") or "",
             "voiceAudioPath": a.get("voiceAudioPath") or ""}
            for a in dict_list(pc.get("assetEntries")) if a.get("category") == "character"]
    print(json.dumps(rows, ensure_ascii=False) if args.json else
          "\n".join(f"  {r['name']}: {r['voiceId'] or r['voiceAudioPath'] or '（未设音色）'}" for r in rows))
    return 0


def add_project_parser(sub: Any) -> None:
    p = sub.add_parser("project", help=".adudir 工程打磨:dump/lint/apply/diff/stats/readiness/aliases/voices(与 live bridge 同引擎)")
    psub = p.add_subparsers(dest="project_cmd", required=True)

    d = psub.add_parser("dump", help="工程 → agent 可读 JSON(逐镜/资产/剧本)")
    d.add_argument("adudir")
    d.add_argument("--ep", type=int, default=0, help="只导某一集")
    d.set_defaults(project_func=cmd_dump)

    li = psub.add_parser("lint", help="Seedance 规范校验,违规 exit 1")
    li.add_argument("adudir")
    li.set_defaults(project_func=cmd_lint)

    a = psub.add_parser("apply", help="应用改动清单 plan.json(校验→应用→lint→重打包)")
    a.add_argument("adudir")
    a.add_argument("plan")
    a.add_argument("-o", "--out", required=True)
    a.add_argument("--force", action="store_true", help="lint 有 error 也强行写出")
    a.set_defaults(project_func=cmd_apply)

    df = psub.add_parser("diff", help="两版工程逐镜对比")
    df.add_argument("a")
    df.add_argument("b")
    df.set_defaults(project_func=cmd_diff)

    st = psub.add_parser("stats", help="生产进度+数据分析(出片率/重试/模型分布/待办镜),控制台对接就绪")
    st.add_argument("adudir")
    st.add_argument("--ep", type=int, default=0, help="只统计某一集")
    st.set_defaults(project_func=cmd_stats)

    rd = psub.add_parser("readiness", help="出片就绪度预检(素材齐不齐能不能生成),与 HTTP /readiness-shots 同引擎")
    rd.add_argument("adudir")
    rd.add_argument("--ep", type=int, default=0, help="只看该集(1-based);默认全工程")
    rd.add_argument("--all", action="store_true", help="含已出片镜;默认只看未出片镜")
    rd.add_argument("--json", action="store_true")
    rd.set_defaults(project_func=cmd_readiness)

    al = psub.add_parser("aliases", help="别名/重复实体检测(防别名炸库),与 HTTP /detect-aliases 同引擎")
    al.add_argument("adudir")
    al.add_argument("--json", action="store_true")
    al.set_defaults(project_func=cmd_aliases)

    v = psub.add_parser("voices", help="查看/设置角色音色(--set 角色=voiceId,校验 catalog)")
    v.add_argument("adudir")
    v.add_argument("--set", action="append", help="角色=voiceId(可多次)")
    v.add_argument("-o", "--out", help="输出路径(默认原地覆盖)")
    v.add_argument("--force", action="store_true")
    v.set_defaults(project_func=cmd_voices)


__all__ = ["add_project_parser"]
