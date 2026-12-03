"""Director-judge CLI — runs a senior-director LLM judge against one
project's EDL and prints a 9-dimension score (max 100) plus the single
biggest gap. Pure scoring; no mutations.

Usage:
    cd backend
    uv run python -m scripts.vlog_director_score <project_id>
    uv run python -m scripts.vlog_director_score --root /custom <project_id>
    uv run python -m scripts.vlog_director_score --model gemini-pro-latest <pid>

Default root: ``~/Movies/ADu Director Assets``.

Use GEMINI_API_KEY for direct Google, or ADUDIR_USER_ACCESS_TOKEN for the
automatically selected relay. Controlled maintenance may use
ADMIN_SERVICE_TOKEN to fetch the legacy raw Gemini key in memory.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

from scripts.credential_loader import (  # noqa: E402
    configure_gemini_relay_for_user_token,
    resolve_gemini_credential as _resolve_bootstrap_gemini_credential,
)

# gemini_endpoint caches its base URL at import time. Configure the relay
# before importing state/handlers when this script is authenticated by JWT.
configure_gemini_relay_for_user_token()

# Initialize state first to break circular deps.
import state  # noqa: E402,F401  # pyright: ignore[reportUnusedImport]
from handlers.vlog_handler import _hydrate_project  # type: ignore  # noqa: E402
from scripts.vlog_quality_score import load_project   # noqa: E402
from services.llm_service.gemini_llm_service import GeminiLLMService  # noqa: E402
from services.llm_service.llm_service import LLMService  # noqa: E402
from vlog.director_judge import (  # noqa: E402
    DirectorVerdict, judge_director,
)


def resolve_gemini_credential() -> tuple[str, str]:
    """Resolve a Gemini-routable credential + a human label for its source.

    The CLI can hit Gemini two ways (see ``gemini_endpoint.py``):
      • DIRECT — ``GEMINI_BASE_URL`` unset → talks to Google directly; the
        credential must be a real ``AIza…`` API key.
      • RELAY  — ``GEMINI_BASE_URL=https://relay.openaicut.com`` → the
        credential must be the end-user's JWT (the live app's path).

    ``ADMIN_SERVICE_TOKEN`` is the admin-panel service token, not a Gemini
    credential. The shared script loader may use it only to fetch the legacy
    raw Gemini key into memory. Priority:

      1. ``GEMINI_API_KEY`` env — explicit, wins. Put your AIza key (direct)
         or your JWT (with GEMINI_BASE_URL=relay) here.
      2. ``ADUDIR_USER_ACCESS_TOKEN`` — end-user JWT for the Gemini relay.
      3. Authenticated legacy bootstrap — raw key fetched using a controlled
         ``ADMIN_SERVICE_TOKEN``; never persisted.

    Returns ``(key, source_label)``; ``key`` is "" when nothing is found.
    """
    # File-backed credential — for long pipeline runs on short-lived JWTs
    # (the app's relay path uses 1h user access tokens). The file is
    # re-read on every LLM call (see build_llm), so an external refresher
    # can rotate the token mid-run without restarting the pipeline.
    kf = os.environ.get("GEMINI_API_KEY_FILE", "").strip()
    if kf and Path(kf).is_file():
        return Path(kf).read_text(encoding="utf-8").strip(), f"GEMINI_API_KEY_FILE ({kf})"

    key, source = _resolve_bootstrap_gemini_credential()
    return key, source if key else "(none found)"


class _PinnedModelLLM:
    """Wrap an LLMService so every ``chat`` uses one fixed model, ignoring
    the caller's ``model`` argument. The plan agents hard-code Gemini model
    names (``gemini-flash-latest`` etc.) internally; when routing the whole
    pipeline through a non-Gemini OpenAI-compatible provider we must override
    those names or the upstream 404s on an unknown model."""

    def __init__(self, inner: LLMService, model: str) -> None:
        self._inner = inner
        self._model = model

    def chat(
        self, *, messages: list[dict[str, str]], system_prompt: str,
        model: str = "", permissive_safety: bool = False,
        max_output_tokens: int | None = None, response_schema: Any = None,
        fail_on_truncation: bool = False,
    ) -> str:
        return self._inner.chat(
            messages=messages, system_prompt=system_prompt,
            model=self._model, permissive_safety=permissive_safety,
            max_output_tokens=max_output_tokens, response_schema=response_schema,
            fail_on_truncation=fail_on_truncation,
        )


def build_llm() -> LLMService:
    """Build an LLMService for the CLI. Two providers, in priority order:

      1. OpenAI-compatible (env ``VLOG_LLM_BASE_URL`` + ``VLOG_LLM_API_KEY``,
         optional ``VLOG_LLM_MODEL``) — lets the CLI use any funded
         OpenAI-shaped endpoint (x.ai Grok, the Codex proxy, etc.) when the
         Gemini key is unavailable / out of credit. The model is *pinned*
         so the plan agents' hard-coded Gemini model names don't leak through.
      2. Gemini — credential resolved via ``resolve_gemini_credential`` and
         routed per ``GEMINI_BASE_URL`` (direct Google or relay).

    Prints the chosen provider so a failed run is diagnosable at a glance."""
    oai_base = os.environ.get("VLOG_LLM_BASE_URL", "").strip()
    oai_key = os.environ.get("VLOG_LLM_API_KEY", "").strip()
    if oai_base and oai_key:
        from services.llm_service.chatgpt_llm_service import ChatGPTLLMService
        default_model = "gpt-5.6-terra" if "codex.adudir.com" in oai_base else "grok-3-latest"
        model = os.environ.get("VLOG_LLM_MODEL", default_model).strip()
        print(f"  · LLM: OpenAI-compatible {oai_base}  (model pinned: {model})",
              file=sys.stderr)
        inner = ChatGPTLLMService(base_url=oai_base, api_key=oai_key, model=model)
        return _PinnedModelLLM(inner, model)

    from gemini_endpoint import BASE_URL, IS_OVERRIDDEN

    key, source = resolve_gemini_credential()
    mode = f"RELAY → {BASE_URL}" if IS_OVERRIDDEN else "DIRECT → Google"
    if key:
        print(f"  · Gemini credential: {source}  |  route: {mode}",
              file=sys.stderr)
    else:
        print(
            "WARN: no LLM credential found — set VLOG_LLM_BASE_URL+VLOG_LLM_API_KEY "
            "for an OpenAI-compatible provider, or GEMINI_API_KEY (AIza key for "
            "direct, or JWT with GEMINI_BASE_URL=relay). The call will fail.",
            file=sys.stderr,
        )
    # Callback re-resolves on EVERY call — with GEMINI_API_KEY_FILE this
    # picks up token rotations mid-run (1h relay JWTs vs multi-hour
    # pipelines); for env/static sources it just returns the same value.
    return GeminiLLMService(api_key=lambda: resolve_gemini_credential()[0])


def render_verdict(v: DirectorVerdict) -> str:
    PASS = 90.0
    MIN_PER_DIM = 0.7
    lines: list[str] = []
    lines.append("=" * 72)
    lines.append(f"DIRECTOR-JUDGE 总分: {v.score_total:.1f} / 100")
    lines.append("=" * 72)
    lines.append("")
    for d in v.dimensions:
        pct = (d.score / d.weight * 100) if d.weight else 0
        bar_full = int(round(pct / 5))
        bar = "█" * bar_full + "░" * (20 - bar_full)
        mark = "✗" if pct < MIN_PER_DIM * 100 else "✓"
        lines.append(
            f"  {mark} {d.label:12s} {d.score:5.1f}/{d.weight:2d}  "
            f"[{bar}] {pct:5.1f}%"
        )
        if d.rationale:
            lines.append(f"      理由: {d.rationale[:120]}")
        for iss in d.issues:
            lines.append(f"      · {iss}")
    lines.append("")
    lines.append(f"📝 总结: {v.summary}")
    lines.append(f"🎯 最大 gap: {v.biggest_gap}")
    lines.append("")
    lines.append("=" * 72)
    if v.pass_threshold_met:
        lines.append(f"✅ PASS — {v.score_total:.1f} ≥ {PASS}，所有维度 ≥ 70%")
    else:
        weakest = [d for d in v.dimensions if (d.score / d.weight if d.weight else 0) < MIN_PER_DIM]
        if v.score_total >= PASS:
            lines.append(
                f"⚠️  NEAR PASS — 总分 {v.score_total:.1f} ≥ {PASS} 但 "
                f"{len(weakest)} 维度 < 70%: " + ", ".join(d.key for d in weakest)
            )
        else:
            lines.append(
                f"❌ FAIL — 总分 {v.score_total:.1f} < {PASS}，缺 "
                f"{PASS - v.score_total:.1f} 分"
            )
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--root", type=Path,
        default=Path.home() / "Movies" / "ADu Director Assets",
    )
    parser.add_argument("--model", default="gemini-pro-latest")
    parser.add_argument("--json", action="store_true",
                        help="Output full verdict as JSON (for piping)")
    parser.add_argument("project_id")
    args = parser.parse_args()

    proj = load_project(args.root, args.project_id)
    if proj is None:
        print(f"ERR: project not found: {args.project_id}")
        return 2
    if proj.edl is None:
        print(f"ERR: project has no EDL — run /plan first")
        return 2

    llm = build_llm()
    print(f"Judging {args.project_id} ({len(proj.edl.scenes)} scenes, "
          f"{sum(len(s.ranges) for s in proj.edl.scenes)} ranges)...")
    verdict = judge_director(
        llm=llm, edl=proj.edl, clips=proj.clips, goal=proj.goal,
        model=args.model,
    )
    if args.json:
        print(json.dumps(verdict.to_dict(), ensure_ascii=False, indent=2))
    else:
        print(render_verdict(verdict))
    return 0 if verdict.pass_threshold_met else 1


if __name__ == "__main__":
    sys.exit(main())
