"""Auto-polish loop CLI — drives the *judge → re-plan with feedback →
judge* cycle until the cut scores ≥ 90 from a director's perspective.

This is the closed-loop quality automation:
    1. Run DirectorJudge against the current EDL.
    2. If pass (≥90 + ≥70 per dim) → done.
    3. Else: convert verdict → VlogAuditRevision shape → append to EDL
       audit_revision_log → trigger replan_with_audit_feedback.
    4. Wait for the daemon thread to finish (pipeline_stage → idle).
    5. Re-judge. Stop if no improvement vs prior round (anti-divergence).
    6. Cap at ``--max-rounds`` (default 3) total iterations.

Cost: each round = 1 judge call (¥0.05) + 1 full plan re-run (¥0.5-1.5).
Default max-rounds=3 caps a single polish at roughly ¥5.

Usage:
    cd backend
    uv run python -m scripts.vlog_auto_polish <project_id>
    uv run python -m scripts.vlog_auto_polish --max-rounds 2 <pid>
    uv run python -m scripts.vlog_auto_polish --dry-run <pid>   # judge only

Requires the same provider access as the live app. Use explicit LLM env vars
or authenticated in-memory bootstrap; no desktop credential cache is read.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable

from scripts.credential_loader import configure_gemini_relay_for_user_token

configure_gemini_relay_for_user_token()

import state  # noqa: E402,F401 — initializes package registrations  # pyright: ignore[reportUnusedImport]
from scripts.vlog_director_score import build_llm  # noqa: E402
from scripts.vlog_quality_score import load_project  # noqa: E402
from services.elevenlabs_scribe_service.fake_scribe_service import (  # noqa: E402
    FakeScribeService,
)
from services.llm_service.llm_service import LLMService  # noqa: E402
from state.vlog_state import VlogAuditRevision, VlogProject  # noqa: E402
from vlog.director_judge import (  # noqa: E402
    DirectorVerdict, judge_director, verdict_to_audit_revision_payload,
)

if TYPE_CHECKING:
    from handlers.vlog_handler import VlogHandler


def run_polish_loop(
    *,
    llm: LLMService,
    fetch_project: Callable[[], VlogProject | None],
    on_replan: Callable[[DirectorVerdict], bool] | None = None,
    max_rounds: int = 3,
    target_total: float = 90.0,
    dry_run: bool = False,
    model: str = "gemini-pro-latest",
    log: Callable[[str], None] = print,
) -> list[dict[str, Any]]:
    """Pure orchestration of the polish iteration — no argparse, no IO
    beyond the injected ``fetch_project`` / ``on_replan`` callbacks.

    Termination conditions (any wins, checked in order):
      1. Verdict passes threshold OR score ≥ ``target_total`` → stop SUCCESS
      2. ``dry_run`` → stop after first judgment
      3. Round ≥ 2 AND score didn't improve > 1.0 vs last → stop CONVERGED
      4. Round == ``max_rounds`` → stop EXHAUSTED
      5. ``on_replan`` returns False → stop REPLAN_FAILED

    Returns a list of per-round dicts ``{round, score, pass, biggest_gap,
    summary, ts}`` — the same shape ``main()`` persists to --log-file. The
    last entry's ``score`` is the final outcome.
    """
    rounds_log: list[dict[str, Any]] = []
    last_total = -1.0
    prior_gap: str | None = None

    for round_n in range(1, max_rounds + 1):
        log(f"━━━ Round {round_n} ━━━")
        proj_now = fetch_project()
        if proj_now is None or proj_now.edl is None:
            log("ERR: project disappeared mid-polish")
            return rounds_log
        log(f"  judging {len(proj_now.edl.scenes)} scenes, "
            f"{sum(len(s.ranges) for s in proj_now.edl.scenes)} ranges...")
        verdict = judge_director(
            llm=llm, edl=proj_now.edl, clips=proj_now.clips, goal=proj_now.goal,
            prior_biggest_gap=prior_gap,
            model=model,
        )
        # Circuit-breaker: a failed judge call returns score_total=0 with
        # NO dimension scores (LLM error / non-JSON reply). Injecting that
        # into the audit log would replan against garbage feedback — abort
        # the loop and leave the EDL untouched instead.
        if not verdict.dimensions:
            log(f"  ⚠ judge failed ({verdict.summary}) — aborting polish, "
                "EDL untouched")
            rounds_log.append({
                "round": round_n, "score": None, "pass": False,
                "biggest_gap": verdict.biggest_gap, "summary": verdict.summary,
                "error": True, "ts": time.time(),
            })
            return rounds_log
        rounds_log.append({
            "round": round_n,
            "score": verdict.score_total,
            "pass": verdict.pass_threshold_met,
            "biggest_gap": verdict.biggest_gap,
            "summary": verdict.summary,
            "ts": time.time(),
        })

        if verdict.pass_threshold_met or verdict.score_total >= target_total:
            log(f"\n🎯 Target met — stop at round {round_n}.")
            return rounds_log
        if dry_run:
            log("\n(dry-run mode: skipping replan)")
            return rounds_log
        if round_n >= 2 and verdict.score_total <= last_total + 1.0:
            log(f"\n⏹ Convergence — score didn't improve "
                f"({last_total:.1f} → {verdict.score_total:.1f}). Stop.")
            return rounds_log
        last_total = verdict.score_total
        prior_gap = verdict.biggest_gap

        if round_n == max_rounds:
            log(f"\n⏹ Max rounds reached. Final: {verdict.score_total:.1f}")
            return rounds_log

        log("  injecting verdict → audit_revision_log + triggering replan...")
        if on_replan is None:
            log("  (no replan callback — stopping)")
            return rounds_log
        ok = on_replan(verdict)
        if not ok:
            log("  ⚠ replan callback returned False — bailing")
            return rounds_log

    return rounds_log


def _build_handler(root: Path) -> "VlogHandler":
    """Build a VlogHandler directly (without spinning up FastAPI) so we
    can call handler.replan_with_audit_feedback in-process. We don't
    need scribe / video_prober for the polish flow (audit + plan only).

    The handler reads + writes ``<root>/<project_id>/vlog/project.json``
    so the polish loop's mutations land on the same file the user's
    Electron app reads.
    """
    from handlers.vlog_handler import VlogHandler
    llm = build_llm()
    return VlogHandler(
        data_root=root,
        scribe=FakeScribeService(),
        llm=llm,
        video_prober=None,
    )


def _wait_for_idle(
    handler: "VlogHandler", project_id: str, timeout_s: float = 900.0,
) -> bool:
    """Poll the handler's project state until pipeline_stage transitions
    out of an async-running phase, or timeout. Returns True on clean
    finish, False on timeout / error state."""
    deadline = time.monotonic() + timeout_s
    last_stage: str | None = None
    while time.monotonic() < deadline:
        p = handler.get(project_id)
        if p is None:
            return False
        if p.pipeline_stage != last_stage:
            print(f"  · stage: {p.pipeline_stage}"
                  + (f" / {p.plan_progress_stage}" if p.plan_progress_stage else ""))
            last_stage = p.pipeline_stage
        if p.pipeline_stage in ("idle", "ready"):
            return True
        if p.pipeline_stage == "error":
            print(f"  ⚠ pipeline_error: {p.pipeline_error}")
            return False
        time.sleep(2.0)
    return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--root", type=Path,
        default=Path.home() / "Movies" / "ADu Director Assets",
    )
    parser.add_argument("--model", default="gemini-pro-latest")
    parser.add_argument("--max-rounds", type=int, default=3,
                        help="Polish iteration cap (default: 3)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Judge once and exit (no replan trigger)")
    parser.add_argument("--target-total", type=float, default=90.0,
                        help="Total score threshold to stop early (default: 90)")
    parser.add_argument("--log-file", type=Path, default=None,
                        help="Append round-by-round JSON to this file")
    parser.add_argument("project_id")
    args = parser.parse_args()

    from scripts.vlog_director_score import resolve_gemini_credential
    oai_ready = bool(
        os.environ.get("VLOG_LLM_BASE_URL", "").strip()
        and os.environ.get("VLOG_LLM_API_KEY", "").strip()
    )
    cred, cred_source = resolve_gemini_credential()
    if not oai_ready and not cred:
        print(
            "ERR: no LLM credential found. Either set VLOG_LLM_BASE_URL + "
            "VLOG_LLM_API_KEY (OpenAI-compatible provider, e.g. x.ai), or "
            "GEMINI_API_KEY (AIza key for direct Google, or your JWT with "
            "GEMINI_BASE_URL=https://relay.openaicut.com), or run the Electron "
            "ADUDIR_USER_ACCESS_TOKEN with GEMINI_BASE_URL set to the relay.",
            file=sys.stderr,
        )
        return 2
    if oai_ready:
        print(f"  · credential source: OpenAI-compatible "
              f"({os.environ.get('VLOG_LLM_BASE_URL')})")
    else:
        print(f"  · credential source: {cred_source}")

    proj = load_project(args.root, args.project_id)
    if proj is None:
        print(f"ERR: project not found: {args.project_id}")
        return 2
    if proj.edl is None:
        print(f"ERR: project has no EDL — run /plan in app first.")
        return 2

    print(f"Starting auto-polish: {args.project_id}")
    print(f"  · max rounds: {args.max_rounds}")
    print(f"  · target total: {args.target_total}")
    print(f"  · dry-run: {args.dry_run}")
    print()

    llm = build_llm()
    handler = None if args.dry_run else _build_handler(args.root)

    def _real_replan(verdict: DirectorVerdict) -> bool:
        """Persist verdict → audit_revision_log → trigger replan → wait."""
        assert handler is not None
        proj_handler = handler.get(args.project_id)
        if proj_handler is None or proj_handler.edl is None:
            print("ERR: handler can't see the project")
            return False
        payload = verdict_to_audit_revision_payload(
            verdict, primary_language=proj_handler.goal.primary_language)
        new_rev = VlogAuditRevision(
            version=(proj_handler.edl.audit_revision_log[-1].version + 1
                     if proj_handler.edl.audit_revision_log else 1),
            timestamp=int(time.time() * 1000),
            **payload,
        )
        with handler._lock:  # type: ignore[attr-defined]
            proj_handler.edl.audit_revision_log.append(new_rev)
            handler._persist_locked(proj_handler)  # type: ignore[attr-defined]
        try:
            handler.replan_with_audit_feedback(args.project_id, model=args.model)
        except Exception as exc:  # noqa: BLE001
            print(f"  ⚠ replan trigger failed: {exc}")
            return False
        return _wait_for_idle(handler, args.project_id, timeout_s=900.0)

    def _log_with_render(msg: str) -> None:
        """Loop's logger; also dumps render_verdict whenever a round entry
        appears. Lets us reuse the rich CLI output without baking it into
        the pure loop."""
        print(msg)

    rounds_log = run_polish_loop(
        llm=llm,
        fetch_project=lambda: load_project(args.root, args.project_id),
        on_replan=None if args.dry_run else _real_replan,
        max_rounds=args.max_rounds,
        target_total=args.target_total,
        dry_run=args.dry_run,
        model=args.model,
        log=_log_with_render,
    )
    # Render verdicts after the loop (cheap, the log dicts have enough).
    for r in rounds_log:
        score_s = f"{r['score']:.1f}" if r["score"] is not None else "ERR"
        print(f"  round {r['round']}: {score_s}  "
              f"pass={r['pass']}  gap={r['biggest_gap'][:80]}")

    # Persist round log.
    if args.log_file:
        args.log_file.parent.mkdir(parents=True, exist_ok=True)
        with args.log_file.open("a", encoding="utf-8") as f:
            for r in rounds_log:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        print(f"\nLog appended → {args.log_file}")

    final_score = rounds_log[-1]["score"] if rounds_log else 0.0
    return 0 if (final_score or 0.0) >= args.target_total else 1


if __name__ == "__main__":
    sys.exit(main())
