"""Real end-to-end driver for the VLOG pipeline — runs an *actual* project
through 听写 → analyze → plan → director_judge (→ optional auto_polish) using
real funded providers, no fakes:

  • ASR     : ElevenLabs Scribe (``scribe_v1``) — direct api.elevenlabs.io
  • LLM     : whatever ``build_llm`` resolves (set VLOG_LLM_* for an
              OpenAI-compatible provider like x.ai Grok, else Gemini)
  • probe   : real ffmpeg via VideoProbeServiceImpl

Credentials come from explicit provider env vars or the authenticated Admin
bootstrap (``ADUDIR_USER_ACCESS_TOKEN``; controlled maintenance may use
``ADMIN_SERVICE_TOKEN``). They stay in process memory and are never read from
the removed plaintext desktop cache.

Usage:
    cd backend
    # Grok for the plan/judge brain, ElevenLabs for ASR:
    export VLOG_LLM_BASE_URL=https://api.x.ai/v1
    export VLOG_LLM_API_KEY=<xai-key>     # or use authenticated bootstrap
    export VLOG_LLM_MODEL=grok-3-latest
    uv run python -m scripts.vlog_real_e2e <project_id>
    uv run python -m scripts.vlog_real_e2e --polish <project_id>   # also auto_polish

    # Bootstrap a brand-new project from a footage folder + brief, then run:
    uv run python -m scripts.vlog_real_e2e \\
        --register-dir "/Volumes/SD/DCIM" --goal-json brief.json \\
        --polish <new_project_id>

    # Resume an interrupted run (transcripts already cached on disk):
    uv run python -m scripts.vlog_real_e2e --skip-transcribe --polish <pid>

Default root: ``~/Movies/ADu Director Assets``.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import TYPE_CHECKING, Any

from scripts.credential_loader import (
    configure_gemini_relay_for_user_token,
    resolve_provider_key,
)

configure_gemini_relay_for_user_token()

import state  # noqa: E402,F401 — initialize package registrations  # pyright: ignore[reportUnusedImport]
from scripts.vlog_director_score import build_llm, render_verdict  # noqa: E402
from vlog.director_judge import judge_director  # noqa: E402

if TYPE_CHECKING:
    from handlers.vlog_handler import VlogHandler
    from vlog.director_judge import DirectorVerdict


def _build_handler(root: Path) -> "VlogHandler":
    """Wire a VlogHandler with real ElevenLabs ASR + real ffmpeg probe +
    whatever LLM build_llm resolves. ElevenLabs is the default scribe, so a
    project whose goal.asr_engine is 'gemini' falls back to it (the resolver
    only honors engines present in the scribes map)."""
    from handlers.vlog_handler import VlogHandler
    from services.elevenlabs_scribe_service.real_scribe_service import (
        RealElevenLabsScribeService,
    )
    from services.video_probe_service import VideoProbeServiceImpl

    el_key = resolve_provider_key("elevenlabs")
    if not el_key:
        print("ERR: no ElevenLabs key (set ELEVENLABS_API_KEY or authenticated bootstrap).",
              file=sys.stderr)
        raise SystemExit(2)
    scribe = RealElevenLabsScribeService(
        api_key=el_key,
        endpoint="https://api.elevenlabs.io/v1/speech-to-text",  # direct, no relay
    )
    probe = VideoProbeServiceImpl()

    def _prober(video_path: Path) -> dict[str, object]:
        r = probe.probe(video_path)
        return {
            "duration_s": r.duration_ms / 1000.0,
            "width": r.width, "height": r.height,
            "fps": r.fps, "has_audio": r.has_audio, "codec": r.codec,
        }

    def _extract_audio(video_path: Path, out_path: Path) -> Path:
        return probe.extract_audio(video_path, out_path)

    return VlogHandler(
        data_root=root,
        scribe=scribe,
        llm=build_llm(),
        video_prober=_prober,
        audio_extractor=_extract_audio,
    )


def _wait_idle(handler: "VlogHandler", project_id: str, *, label: str,
               timeout_s: float) -> bool:
    """Block until pipeline_stage leaves the async-running phases (or the
    per-clip transcribe statuses settle). Returns True on clean finish."""
    deadline = time.monotonic() + timeout_s
    last: str | None = None
    while time.monotonic() < deadline:
        p = handler.get(project_id)
        if p is None:
            print(f"  [{label}] project vanished"); return False
        stage = p.pipeline_stage
        sub = p.plan_progress_stage or ""
        line = f"{stage}/{sub}" if sub else stage
        if line != last:
            print(f"  [{label}] stage={line}")
            last = line
        if stage == "error":
            print(f"  [{label}] ERROR: {p.pipeline_error}")
            return False
        if stage in ("idle", "ready"):
            return True
        time.sleep(2.0)
    print(f"  [{label}] TIMEOUT after {timeout_s:.0f}s")
    return False


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--root", type=Path,
        default=Path.home() / "Movies" / "ADu Director Assets",
    )
    parser.add_argument("--model", default="grok-3-latest")
    parser.add_argument("--polish", action="store_true",
                        help="After judging, run auto_polish to climb toward 90")
    parser.add_argument("--max-rounds", type=int, default=3)
    parser.add_argument("--register-dir", type=Path, default=None,
                        help="Bootstrap: register every video/image in this "
                             "folder as clips before running the pipeline "
                             "(idempotent — already-registered paths skip)")
    parser.add_argument("--goal-json", type=Path, default=None,
                        help="Patch the project's goal/brief from this JSON "
                             "file (VlogGoal field names) before planning")
    parser.add_argument("--skip-transcribe", action="store_true",
                        help="Resume: skip the ASR pass (transcripts cached)")
    parser.add_argument("--skip-analyze", action="store_true",
                        help="Resume: skip the gem-scoring pass")
    parser.add_argument("--skip-plan", action="store_true",
                        help="Resume: judge the existing EDL without replanning")
    parser.add_argument("project_id")
    args = parser.parse_args()

    handler = _build_handler(args.root)

    # ── 0. bootstrap (optional) ──
    if args.register_dir is not None:
        print(f"━━━ 0/4 bootstrap: register {args.register_dir} ━━━")
        handler.get_or_create(args.project_id)
        _, report = handler.register_directory(
            args.project_id, directory=args.register_dir, kind="main",
        )
        print(f"  ✓ added={len(report['added'])} "
              f"skipped={len(report['skipped'])} failed={len(report['failed'])}")
        for line in report["failed"][:10]:
            print(f"    ⚠ {line}")
    if args.goal_json is not None:
        patch: Any = json.loads(args.goal_json.read_text(encoding="utf-8"))
        handler.set_goal(args.project_id, patch)
        print(f"  ✓ goal patched from {args.goal_json}")
        print()

    proj = handler.get(args.project_id)
    if proj is None:
        print(f"ERR: project not found under {args.root}: {args.project_id}")
        return 2
    n_clips = len([c for c in proj.clips if c.kind == "main"])
    print(f"Project {args.project_id}: {len(proj.clips)} clips ({n_clips} main)")
    print(f"  ASR=ElevenLabs scribe_v1 (direct) · brain={args.model}")
    print()

    # ── 1. transcribe ──
    if args.skip_transcribe:
        print("━━━ 1/4 transcribe_all — SKIPPED (--skip-transcribe) ━━━")
    else:
        print("━━━ 1/4 transcribe_all (ElevenLabs) ━━━")
        handler.transcribe_all(args.project_id)
        if not _wait_idle(handler, args.project_id, label="transcribe",
                          timeout_s=7200):
            return 1
        proj = handler.get(args.project_id)
        assert proj is not None
        ready = [c for c in proj.clips if c.status == "ready"]
        n_phrases = sum(len(c.phrases) for c in ready)
        print(f"  ✓ {len(ready)}/{len(proj.clips)} clips ready, {n_phrases} phrases\n")
        if not ready:
            print("  no clips transcribed — abort")
            return 1

    # ── 2. analyze ──
    if args.skip_analyze:
        print("━━━ 2/4 analyze — SKIPPED (--skip-analyze) ━━━")
    else:
        print("━━━ 2/4 analyze (gem scoring) ━━━")
        handler.analyze(args.project_id, model=args.model)
        if not _wait_idle(handler, args.project_id, label="analyze",
                          timeout_s=3600):
            return 1
        print("  ✓ analyzed\n")

    # ── 3. plan ──
    if args.skip_plan:
        print("━━━ 3/4 plan — SKIPPED (--skip-plan, judging existing EDL) ━━━")
    else:
        print("━━━ 3/4 plan (narrative → edl) ━━━")
        handler.plan(args.project_id, model=args.model)
        if not _wait_idle(handler, args.project_id, label="plan", timeout_s=1800):
            return 1
    proj = handler.get(args.project_id)
    assert proj is not None
    if proj.edl is None:
        print("  plan produced no EDL — abort")
        return 1
    n_scenes = len(proj.edl.scenes)
    n_ranges = sum(len(s.ranges) for s in proj.edl.scenes)
    print(f"  ✓ EDL: {n_scenes} scenes, {n_ranges} ranges\n")

    # ── 4. director judge ──
    print("━━━ 4/4 director_judge (real LLM, real footage) ━━━")
    verdict = judge_director(
        llm=build_llm(), edl=proj.edl, clips=proj.clips, goal=proj.goal,
        model=args.model,
    )
    print(render_verdict(verdict))

    # ── optional auto_polish ──
    if args.polish and not verdict.pass_threshold_met:
        print("\n━━━ auto_polish (climb toward 90) ━━━")
        from scripts.vlog_auto_polish import run_polish_loop
        from scripts.vlog_quality_score import load_project
        from state.vlog_state import VlogAuditRevision
        from vlog.director_judge import verdict_to_audit_revision_payload

        def _replan(v: "DirectorVerdict") -> bool:
            ph = handler.get(args.project_id)
            if ph is None or ph.edl is None:
                return False
            payload = verdict_to_audit_revision_payload(
                v, primary_language=ph.goal.primary_language)
            rev = VlogAuditRevision(
                version=(ph.edl.audit_revision_log[-1].version + 1
                         if ph.edl.audit_revision_log else 1),
                timestamp=int(time.time() * 1000), **payload,
            )
            with handler._lock:  # type: ignore[attr-defined]
                ph.edl.audit_revision_log.append(rev)
                handler._persist_locked(ph)  # type: ignore[attr-defined]
            try:
                handler.replan_with_audit_feedback(args.project_id, model=args.model)
            except Exception as exc:  # noqa: BLE001
                print(f"  replan failed: {exc}")
                return False
            return _wait_idle(handler, args.project_id, label="replan", timeout_s=900)

        rounds = run_polish_loop(
            llm=build_llm(),
            fetch_project=lambda: load_project(args.root, args.project_id),
            on_replan=_replan,
            max_rounds=args.max_rounds,
            target_total=90.0,
            model=args.model,
        )
        for r in rounds:
            score_s = f"{r['score']:.1f}" if r["score"] is not None else "ERR"
            print(f"  round {r['round']}: {score_s}  pass={r['pass']}")
        final = (rounds[-1]["score"] if rounds else verdict.score_total) or 0.0
        return 0 if final >= 90.0 else 1

    return 0 if verdict.pass_threshold_met else 1


if __name__ == "__main__":
    sys.exit(main())
