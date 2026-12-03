"""分镜自动打磨闭环 (autopolish) —— score → 改最弱维 → apply → 重评 → 取最优。

设计见 docs/STORYBOARD_AUTOPOLISH_DESIGN.md。闭合短剧评分体系的最后一环:
评分已能判"需打磨"+ 指出最弱维,本模块据此让 LLM 产**针对最弱维的 bridge-plan**
(apply_plan 格式,非 storyboard-diff),应用后重评,只在分数提升时接受,有界 + 取最优。

安全:仅离线 .adudir → 新文件,不碰 live 工程 / 不走付费 live 路径;可逆(原文件不动);
≤N 轮 + 无进步即停 + lint 闸门(改坏 lint 的清单丢弃)+ 输出永不劣于输入。

复用:score_project(已可注入 llm)/ apply_plan / load_craft / build_context。新增唯一 LLM 调用 = 产清单。
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

from popcut._json_typing import JsonDict
from popcut._json_utils import loads_json_loose
from popcut.craft import load_craft
from popcut.polish_plan import PlanError, apply_plan
from scripts.polish_adudir import build_context, load_adudir, repack
from scripts.popcut_score import DIMENSIONS, score_project

DEFAULT_ROUNDS = 3
DEFAULT_TARGET = 38.0

_PLAN_SYSTEM = """你是短剧分镜打磨师。给定一份分镜 + 它在某一维度上的评分短板 + 该维度方法论,
请产出一份**最小改动清单**,只针对该短板维度改,把这版分镜在该维度上提上去。
只输出 JSON(无任何多余文字),严格用这个 schema:
{"version":1,"changes":[
  {"ref":"E1#3","action":"modify","description":"...","dialogue":"...","speaker":"角色名",
   "durationSec":6,"shotType":"CU","cameraMovement":"push"},
  {"ref":"after E1#3","action":"new","description":"(new 必填)","characters":"角色名,角色名",
   "scene":"场景名","props":"","audio":"环境音/动作音效"}
]}
铁律:
- ref 用 E<集>#<order>;**new 必须**带 after/before 锚点(如 after E1#3);modify/delete 用裸 E<集>#<order>。
- action ∈ modify/new/delete/keep。new 的 description 必填。
- characters/scene/props 是逗号分隔的**资产名**,必须是分镜上下文里已出现的名字(别造新名)。
- shotType ∈ ECU/CU/MCU/MS/MWS/WS/EWS;cameraMovement ∈ static/push/pull/pan/tilt/track/orbit/handheld。
- 只改与该短板相关的镜,改动尽量少;不确定就少改。"""

_DIM_CN = dict(DIMENSIONS)


@dataclass
class AutopolishRound:
    round: int
    weakest: str
    before_total: float
    after_total: float
    accepted: bool
    note: str = ""


@dataclass
class AutopolishResult:
    best: JsonDict
    start_total: float
    final_total: float
    passed: bool
    start_lint_errors: int = 0
    final_lint_errors: int = 0
    rounds: list[AutopolishRound] = field(default_factory=list["AutopolishRound"])


def _gen_plan_prompt(pc: JsonDict, weakest: str, rationale: str, issues: list[str]) -> str:
    rubric = load_craft(weakest, "scoring")
    ctx = build_context(pc)
    issue_txt = ("\n".join(f"- {i}" for i in issues)) or "(评委未列具体条目)"
    return (
        f"【最弱维度】{_DIM_CN.get(weakest, weakest)}（{weakest}）\n"
        f"【评委对该维的判语】{rationale}\n【该维具体问题】\n{issue_txt}\n\n"
        f"【该维度方法论(作为改的判据)】\n{rubric}\n\n"
        "────────────────────────────────────────\n"
        f"【当前分镜(逐镜)】\n{ctx}\n\n"
        "请产出只针对该维度的最小改动清单 JSON。"
    )


def autopolish(
    pc: JsonDict, *, rounds: int = DEFAULT_ROUNDS, target: float = DEFAULT_TARGET,
    model: str = "gemini-flash-latest", llm: Any = None,
) -> AutopolishResult:
    """闭环打磨。``llm`` 不传则各 score/gen 步用 score_project 默认(CLI build_llm)。"""
    if llm is None:
        from scripts.vlog_director_score import build_llm
        llm = build_llm()

    best = copy.deepcopy(pc)
    best_v = score_project(best, model=model, llm=llm)
    start_total = best_v.total
    start_lint_errors = len(best_v.lint_blocking)
    log: list[AutopolishRound] = []

    for rnd in range(1, max(1, rounds) + 1):
        if best_v.passed or best_v.total >= target:
            break
        weakest = best_v.weakest_key
        wdim = next((d for d in best_v.dimensions if d.key == weakest), None)
        rationale = wdim.rationale if wdim else ""
        issues = wdim.issues if wdim else []

        reply = llm.chat(
            messages=[{"role": "user", "content": _gen_plan_prompt(best, weakest, rationale, issues)}],
            system_prompt=_PLAN_SYSTEM, model=model)
        try:
            plan = loads_json_loose(reply)
        except ValueError:
            log.append(AutopolishRound(rnd, weakest, best_v.total, best_v.total, False, "清单非 JSON,停"))
            break
        if not isinstance(plan, dict):
            log.append(AutopolishRound(rnd, weakest, best_v.total, best_v.total, False, "清单非对象,停"))
            break
        plan_d = cast(JsonDict, plan)
        if not plan_d.get("changes"):
            log.append(AutopolishRound(rnd, weakest, best_v.total, best_v.total, False, "空清单,停"))
            break

        candidate = copy.deepcopy(best)
        try:
            applied = apply_plan(candidate, plan_d)
        except PlanError as exc:
            log.append(AutopolishRound(rnd, weakest, best_v.total, best_v.total, False, f"清单非法:{exc}"))
            break
        # 只阻断**本轮动过的镜头**产生的硬错误。旧工程可能自带大量 lint
        # 债务；若按 applied.lint.ok（全工程）拦截，一份只改了干净镜头的
        # 合法清单也永远无法被接受，autopolish 对真实旧工程等于不可用。
        # apply_plan.blocking_errors 已按 touched_refs 做了增量隔离，与 live
        # project-bridge 的应用语义保持一致。
        if applied.blocking_errors:
            log.append(AutopolishRound(rnd, weakest, best_v.total, best_v.total, False, "本轮改动产生 lint 硬错误,丢弃"))
            continue

        cand_v = score_project(applied.popcut, model=model, llm=llm)
        if cand_v.total <= best_v.total:
            log.append(AutopolishRound(rnd, weakest, best_v.total, cand_v.total, False, "无提升,停"))
            break
        log.append(AutopolishRound(rnd, weakest, best_v.total, cand_v.total, True))
        best, best_v = applied.popcut, cand_v

    return AutopolishResult(
        best=best,
        start_total=start_total,
        final_total=best_v.total,
        passed=best_v.passed,
        start_lint_errors=start_lint_errors,
        final_lint_errors=len(best_v.lint_blocking),
        rounds=log,
    )


def render(r: AutopolishResult) -> str:
    out = ["=" * 64, f"自动打磨闭环 · {r.start_total:.1f} → {r.final_total:.1f}"
           + ("  ✅ 可进生产" if r.passed else "  ⚠️ 仍需人工"), "=" * 64]
    for rd in r.rounds:
        flag = "✓接受" if rd.accepted else "✗" + (rd.note or "")
        out.append(f"  第{rd.round}轮 最弱「{_DIM_CN.get(rd.weakest, rd.weakest)}」 "
                   f"{rd.before_total:.1f}→{rd.after_total:.1f}  {flag}")
    if not r.rounds:
        out.append("  (起始即达标,无需打磨)")
    if r.final_lint_errors:
        out.append(
            f"  ⛔ 仍有 {r.final_lint_errors} 项存量/当前 lint 硬错误"
            f"（起始 {r.start_lint_errors} 项），请先跑出片体检"
        )
    out.append("=" * 64)
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="分镜自动打磨闭环(离线 .adudir)")
    ap.add_argument("adudir", type=Path)
    ap.add_argument("--rounds", type=int, default=DEFAULT_ROUNDS)
    ap.add_argument("--target", type=float, default=DEFAULT_TARGET)
    ap.add_argument("--model", default="gemini-flash-latest")
    ap.add_argument("--out", type=Path, default=None, help="默认 <in>.polished.adudir")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    manifest, pc = load_adudir(args.adudir)
    r = autopolish(pc, rounds=args.rounds, target=args.target, model=args.model)

    # 把打磨后的 best 放回 manifest 并落新文件(原文件不动)。
    proj = manifest.get("project")
    if isinstance(proj, dict):
        proj["popcut"] = r.best  # type: ignore[index]
    out = args.out or args.adudir.with_suffix(".polished.adudir")
    repack(args.adudir, manifest, out)

    if args.json:
        print(json.dumps({
            "start_total": r.start_total, "final_total": r.final_total, "passed": r.passed,
            "start_lint_errors": r.start_lint_errors,
            "final_lint_errors": r.final_lint_errors,
            "out": str(out),
            "rounds": [{"round": x.round, "weakest": x.weakest, "before": x.before_total,
                        "after": x.after_total, "accepted": x.accepted, "note": x.note}
                       for x in r.rounds],
        }, ensure_ascii=False, indent=2))
    else:
        print(render(r))
        print(f"\n已落:{out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
