"""VLOG 编导 A/B 台 —— 对一份已分析工程**重跑 plan 管线 + 真编导打分**,无需素材在线。

只吃转写+分析文本(clips[].phrases + gem_score),复刻 handler._plan_worker 的
四段编排(insight→techniques→narrative→edl/逐场→跨场去重),再用 director_judge
真模型打分。用来在改 narrative/edl agent 提示词时做 before/after 对比。

LLM 走 codex proxy(零额外付费):
    export VLOG_LLM_BASE_URL=https://codex.adudir.com/api/v1
    export VLOG_LLM_API_KEY=<chatgpt-proxy-api-key>
    export VLOG_LLM_MODEL=gpt-5.6-terra
    uv run python -m scripts.vlog_replan_score --project-json /tmp/lxl.json
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from handlers.vlog_handler import _dedupe_scene_ranges, _hydrate_project  # type: ignore  # noqa: E402
from scripts.vlog_director_score import build_llm, render_verdict  # noqa: E402
from state.vlog_state import VlogEDL, VlogScene, VlogSourceSummary  # noqa: E402
from vlog.director_judge import judge_director  # noqa: E402
from vlog.edl_agent import run_edl  # noqa: E402
from vlog.narrative_agent import run_narrative  # noqa: E402
from vlog.narrative_insight_agent import run_narrative_insight  # noqa: E402
from vlog.editorial_blueprint_agent import run_editorial_blueprint  # noqa: E402
from vlog.technique_selector import run_select_techniques  # noqa: E402


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-json", default="/tmp/lxl.json")
    ap.add_argument("--model", default="gpt-5.6-terra")
    ap.add_argument("--out-edl", default="", help="把重剪后的 EDL 写回一份 json(用于渲染)")
    ap.add_argument("--score-only", action="store_true", help="只给现有 EDL 打分,不重剪")
    args = ap.parse_args(argv)

    raw = json.loads(Path(args.project_json).read_text(encoding="utf-8"))
    proj = _hydrate_project(raw)
    llm = build_llm()
    model = args.model
    goal = proj.goal
    clips = proj.clips
    print(f"\n素材: {len(clips)} clips · primary={goal.primary_language} · "
          f"mode={goal.narrative_mode} · tpl='{goal.template_id}'", file=sys.stderr)

    if args.score_only:
        edl = proj.edl
        if edl is None:
            print("✗ 无 EDL"); return 2
    else:
        t0 = time.time()
        print("① insight…", file=sys.stderr)
        insight = run_narrative_insight(llm=llm, clips=clips, goal=goal, model=model)
        print("①b 编导蓝图(先想后剪)…", file=sys.stderr)
        strategy_hint = insight.narrative_strategy or ""
        try:
            bp = run_editorial_blueprint(llm=llm, clips=clips, goal=goal, model=model)
            print(f"    蓝图:主线={bp.emotional_spine[:30]!r} 密度={bp.narration_density} "
                  f"金句={len(bp.key_quotes)}", file=sys.stderr)
            bp_hint = bp.to_hint_text()
            strategy_hint = f"{bp_hint}\n\n{strategy_hint}".strip() if strategy_hint else bp_hint
        except Exception as e:  # noqa: BLE001
            print(f"    蓝图失败(降级仅用 insight):{e}", file=sys.stderr)
        print(f"② techniques…", file=sys.stderr)
        techniques = run_select_techniques(llm=llm, clips=clips, goal=goal,
                                           insight=insight, model=model)
        print(f"③ narrative(骨架+场次)…", file=sys.stderr)
        skeleton, scenes = run_narrative(
            llm=llm, clips=clips, goal=goal,
            narrative_strategy_hint=strategy_hint or None,
            techniques=techniques, model=model,
        )
        print(f"④ edl 逐场({len(scenes)} 场)…", file=sys.stderr)
        silent_ids = {c.id for c in clips if not c.phrases}
        used_broll: set[str] = set()
        filled: list[VlogScene] = []
        for i, sc in enumerate(scenes):
            print(f"   场 {i+1}/{len(scenes)}", file=sys.stderr)
            s = run_edl(llm=llm, scene=sc, clips=clips, goal=goal,
                        techniques=techniques, used_broll_clips=used_broll, model=model)
            filled.append(s)
            # 累积本场用掉的静默 b-roll clip id → 后续场不再重复同一空镜。
            used_broll.update(r.source for r in s.ranges if r.source in silent_ids)
        n_drop = _dedupe_scene_ranges(filled)
        sources = {
            c.id: VlogSourceSummary(id=c.id, path=c.path, label=c.label, kind=c.kind,
                                    duration_s=c.duration_s, fps=c.fps, rotation=c.rotation)
            for c in clips
        }
        edl = VlogEDL(version=3, generated_at=int(time.time() * 1000), goal=goal,
                      sources=sources, skeleton=skeleton, scenes=filled,
                      techniques=list(techniques))
        n_ranges = sum(len(s.ranges) for s in filled)
        print(f"  重剪完成: {len(filled)} 场 · {n_ranges} ranges · 跨场去重 -{n_drop} · "
              f"{time.time()-t0:.0f}s", file=sys.stderr)
        if args.out_edl:
            from dataclasses import asdict  # noqa: PLC0415
            raw["edl"] = asdict(edl)
            Path(args.out_edl).write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
            print(f"  EDL 已写回 {args.out_edl}", file=sys.stderr)

    print("⑤ 编导打分…", file=sys.stderr)
    verdict = judge_director(llm=llm, edl=edl, clips=clips, goal=goal, model=model)
    print(render_verdict(verdict))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
