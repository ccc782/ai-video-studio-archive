"""AuditAgent — cleanup log + character arcs.

Mirrors the reference HTML's "内容审计修订" + "角色弧线修正" blocks. Reads the
finalized EDL + all clip phrases (with gems / beat hints / pre-scan notes)
and produces:

  • ``cleanup_log``: what got ADDED (gems the editor would have missed),
                     REMOVED (repetitive / failed takes), REORDERED.
  • ``character_arcs``: per-cast-member narrative arc across the cut.
  • A free-text ``summary`` for the audit revision entry.

The agent's value: catches things a human editor might miss on a 39-minute
shoot. The LLM has seen ALL phrases; the human typically reviews only the
selected ranges.
"""

from __future__ import annotations

import logging
import time

from services.llm_service.llm_service import LLMService
from state.vlog_state import (
    VlogAuditRevision, VlogCharacterArc, VlogCleanupEntry, VlogClip,
    VlogEDL, VlogGoal,
)
from vlog._llm_utils import (
    VlogAgentError, as_list, as_obj, call_llm_with_retry, language_directive,
)

_logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = """You are a VLOG editor reviewing a draft cut. Your job has TWO outputs: (1) a structured rubric score on three independent axes, and (2) the legacy revision suggestions (additions / removals / reorders / character_arcs) that downstream UI already consumes.

You receive:
  • The current EDL summary (skeleton acts + scenes with their picked phrases)
  • The full phrase pool across all clips (with gem scores)
  • Cast list and the project's theme/tone
  • The project's narrative_mode (chronological / story_arc) and template id

═══ 3-AXIS RUBRIC (V3.5 — Adapted from CutClaw 2026-03 paper) ═══

Score each axis from 0.0 to 1.0. Score INDEPENDENTLY — a cut can ace temporal but bomb perceptual, etc.

1. SEMANTIC IDENTITY (review_score_semantic) — "Does the cut preserve who, what, why?"
   1.0 = every named person comes through with the right voice + relationship; cultural context preserved; gem-score 5 moments all used; theme delivered.
   0.5 = main thread reads but secondary characters thin; 1-2 gems left on the floor; cultural moments shortened past comprehension.
   0.0 = misnamed people, lost identity, top gems unused, theme not delivered.

2. TEMPORAL INTEGRITY (review_score_temporal) — "Does the cut respect time, speech, and pacing?"
   1.0 = no mid-syllable cuts; chronological mode honored (no clip reuse in chrono); breath room after emotional beats; pacing varies in service of story; range durations fit template band.
   0.5 = 1-2 awkward boundary cuts; pacing somewhat uniform; one clip reused unintentionally in chrono.
   0.0 = mid-word cuts everywhere, time order broken in chrono mode, clips reused 2+ times, pacing jittery or flat-line.

3. PERCEPTUAL QUALITY (review_score_perceptual) — "How does it LOOK and SOUND?"
   (Note: this axis is your best estimate from EDL metadata — without rendered pixels you can't catch jump-cuts visually. Lean on framing diversity, range counts per scene, subtitle density. A future visual_audit_agent will score this from rendered frames.)
   1.0 = framing diversity ≥3 per scene; subtitle density matches template; no obvious audio-pop risk (range boundaries on phrase ends, not mid-utterance).
   0.5 = some scenes monoframe (all close-ups); subtitle density off by one tier; a few boundary cuts on speech mid-stream.
   0.0 = monoframe everywhere; subtitle burst on a slow scene; every cut at a speech midpoint.

Then list 1-3 SPECIFIC issues (one per axis where applicable) in `review_axis_issues` — each ≤1 sentence with a scene_id reference. Example: "[s04 · temporal] mid-syllable cut at 00:01:23 inside 'fan-tas-tic'."

═══ OUTPUT — STRICT JSON object ═══

{
  "review_score_semantic": 0.0-1.0,
  "review_score_temporal": 0.0-1.0,
  "review_score_perceptual": 0.0-1.0,
  "review_axis_issues": [
    "[s04 · temporal] mid-syllable cut inside fan-tas-tic at 00:01:23.",
    "[s07 · semantic] Mom's emotional gem (clip C0103 phrase 14) is missing; would land the family arc."
  ],
  "summary": str,   // 1-3 sentences: top-line audit verdict + biggest axis to fix next
  "additions": [
    "Phrase X in clip C0103 (00:14:23) — mom says '我是医生' — top emotional gem currently unused. Suggest inserting in s05 before the Zen beat."
  ],
  "removals": [
    "Scene s07 ranges include phrase 23-26 (repeat of 'Hola' x4) — cut to 2 instances."
  ],
  "reorders": [
    "s06 (lead) and s04 (cultural insert) read better swapped — insert anchors the awe better."
  ],
  "character_arcs": [
    {"person": "Mom", "arc_zh": "从'温柔旁观者'到'文化对话者'", "key_scenes": ["s02", "s05", "s07b"]}
  ]
}

═══ GUIDELINES ═══

  - Score axes BEFORE writing summary/additions — your summary should pivot off the lowest axis.
  - additions: flag gem_score 4-5 phrases NOT in any current scene's ranges. Be specific: clip id + time + quote.
  - removals: only flag repetition / filler currently in the cut. Don't suggest removing scenes — only ranges or sub-parts.
  - reorders: prefer 1-3 high-impact swaps over many small ones. In chronological mode, reorders MUST preserve shoot-time order (no pulling later moments forward).
  - character_arcs: 1 arc per named cast member. Skip the host's own arc unless surprising.
  - Be specific: cite scene ids + phrase text.
  - Skip an output category by returning [] (empty array) — don't fabricate items.
  - The 3 axis scores are MANDATORY (numeric, not null). If you genuinely cannot judge an axis from the input, score it 0.7 and explain why in review_axis_issues.

Do not explain outside the JSON. No prose. No markdown."""


def run_audit(
    *,
    llm: LLMService,
    edl: VlogEDL,
    clips: list[VlogClip],
    goal: VlogGoal,
    model: str = "gemini-pro-latest",
) -> tuple[list[VlogCleanupEntry], list[VlogCharacterArc], VlogAuditRevision]:
    """Return (cleanup_log, character_arcs, revision_entry).

    Caller appends to the EDL's cleanup_log / character_arcs / audit_revision_log
    (rather than replacing — keeping iteration history).
    """
    used_phrase_keys = _collect_used_phrase_keys(edl)
    user_prompt = _render_user_prompt(
        edl=edl, clips=clips, goal=goal, used_keys=used_phrase_keys,
    )
    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_SYSTEM_PROMPT + language_directive(goal.primary_language),
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=6000,
            expect="object",
        )
    except VlogAgentError as exc:
        _logger.warning("AuditAgent fallback: %s", exc)
        rev = VlogAuditRevision(
            version=(edl.audit_revision_log[-1].version + 1 if edl.audit_revision_log else 1),
            timestamp=int(time.time() * 1000),
            summary=f"AuditAgent 失败：{exc}",
        )
        return [], [], rev

    data = as_obj(data)
    additions = [str(s).strip() for s in as_list(data.get("additions")) if isinstance(s, str)]
    removals = [str(s).strip() for s in as_list(data.get("removals")) if isinstance(s, str)]
    reorders = [str(s).strip() for s in as_list(data.get("reorders")) if isinstance(s, str)]
    cleanup: list[VlogCleanupEntry] = []
    # Translate the free-text suggestions into structured entries — anchor
    # at clip[0] + t=0 when the agent doesn't supply specific coords. Better
    # to have something in the log than to drop these.
    fallback_anchor = clips[0].id if clips else "unknown"
    for s in additions:
        cleanup.append(VlogCleanupEntry(
            type="added", anchor_source=fallback_anchor, anchor_time_s=0.0, reason=s,
        ))
    for s in removals:
        cleanup.append(VlogCleanupEntry(
            type="removed", anchor_source=fallback_anchor, anchor_time_s=0.0, reason=s,
        ))
    for s in reorders:
        cleanup.append(VlogCleanupEntry(
            type="reordered", anchor_source=fallback_anchor, anchor_time_s=0.0, reason=s,
        ))

    arcs: list[VlogCharacterArc] = []
    for a_raw in as_list(data.get("character_arcs")):
        a = as_obj(a_raw)
        if not a:
            continue
        person = str(a.get("person", "")).strip()
        arc = str(a.get("arc_zh", "")).strip()
        if not person or not arc:
            continue
        keys = as_list(a.get("key_scenes"))
        scene_ids = [str(k) for k in keys if isinstance(k, str)]
        arcs.append(VlogCharacterArc(
            person=person, arc_zh=arc, key_scene_ids=scene_ids,
        ))

    # V3.5 · 3-axis rubric scores. Optional in LLM output — if absent or
    # malformed, leave None so old / stub responses still parse. Clamp to
    # [0, 1] defensively (LLMs sometimes emit 5/10 scale).
    def _clamp_score(v: object) -> float | None:
        if isinstance(v, bool):  # bool is int — exclude
            return None
        if isinstance(v, (int, float)):
            return max(0.0, min(1.0, float(v)))
        return None
    s_sem = _clamp_score(data.get("review_score_semantic"))
    s_tmp = _clamp_score(data.get("review_score_temporal"))
    s_per = _clamp_score(data.get("review_score_perceptual"))
    # pyright-friendly narrowing: dict.get returns Any; explicit isinstance
    # tells the checker the comprehension's source is a list[Any].
    _axis_issues_raw = data.get("review_axis_issues")
    axis_issues: list[str] = []
    if isinstance(_axis_issues_raw, list):
        for s in _axis_issues_raw:  # type: ignore[reportUnknownVariableType]
            if isinstance(s, str) and s.strip():
                axis_issues.append(s.strip())

    # V3.5 · 30-second rule rhythm density guard. Casey Neistat's rule of
    # thumb: every 30s of cut should have ≥ 2 cuts. Long stretches with
    # no visual change lose viewer attention. We compute this from the
    # EDL geometry (LLM can't easily — too easy to miss windows). Stale
    # windows get appended as temporal issues + the temporal score gets
    # penalized so the rubric reflects the rhythm problem.
    rhythm_issues = rhythm_audit_30s_rule(edl)
    if rhythm_issues:
        axis_issues.extend(rhythm_issues)
        # Each flagged window subtracts 0.1 from temporal, cap -0.4 so a
        # plan with many stale windows isn't pinned to 0 (the LLM's
        # original assessment still counts).
        if s_tmp is not None:
            s_tmp = max(0.0, s_tmp - min(0.4, 0.1 * len(rhythm_issues)))

    rev = VlogAuditRevision(
        version=(edl.audit_revision_log[-1].version + 1 if edl.audit_revision_log else 1),
        timestamp=int(time.time() * 1000),
        summary=str(data.get("summary", "")).strip() or "（无总结）",
        additions=additions,
        removals=removals,
        arc_changes=[a.arc_zh for a in arcs],
        review_score_semantic=s_sem,
        review_score_temporal=s_tmp,
        review_score_perceptual=s_per,
        review_axis_issues=axis_issues,
    )
    return cleanup, arcs, rev


# ── 30-second rule rhythm density guard ──────────────────────────────────


def _collect_cuts_on_output_timeline(edl: VlogEDL) -> tuple[list[float], float]:
    """Walk the EDL scene-by-scene and emit each range's START time on
    the output timeline (in seconds). Returns (cut_times, total_duration)
    — the cut times are cut EVENTS (boundaries), the total duration is
    the FULL output length (last range's start + its rendered span).

    Without the total_duration, a 60s monoshot has cuts=[0.0] and we'd
    incorrectly think the cut is 0s long.
    """
    cuts: list[float] = []
    cursor = 0.0
    for scene in edl.scenes:
        for r in scene.ranges:
            cuts.append(cursor)
            duration = max(0.05, r.end - r.start)
            pad_in = (r.pad_in_ms or 50) / 1000.0
            pad_out = (r.pad_out_ms or 80) / 1000.0
            cursor += duration + pad_in + pad_out
    return cuts, cursor


def rhythm_audit_30s_rule(
    edl: VlogEDL,
    *,
    window_s: float = 30.0,
    min_cuts: int = 2,
    step_s: float = 5.0,
) -> list[str]:
    """Slide a ``window_s`` window through the output timeline; flag any
    window with fewer than ``min_cuts`` cuts as a rhythm break.

    Adjacent flagged windows are merged into a single span so a 90-second
    monoshot doesn't produce 13 nearly-identical issues — the reader sees
    one "output 12.0-102.0s · 节奏松弛" instead.

    Returns formatted strings ready to drop into ``review_axis_issues``;
    empty when the cut passes (most professionally-paced vlogs do).
    """
    cuts, total_dur = _collect_cuts_on_output_timeline(edl)
    if total_dur < window_s:
        return []   # whole cut is shorter than one window — rule N/A
    flagged: list[tuple[float, float]] = []
    t = 0.0
    # ``step_s`` granularity is a tradeoff: smaller = finer + more
    # redundant before merge; 5s is enough resolution at 30s windows.
    # The +step_s lets us check the final tail window even if it slightly
    # exceeds total_dur (we clamp the reported end to total_dur).
    while t + window_s <= total_dur + step_s:
        win_end = t + window_s
        count = sum(1 for c in cuts if t <= c < win_end)
        if count < min_cuts:
            flagged.append((t, min(win_end, total_dur)))
        t += step_s
    if not flagged:
        return []
    # Merge overlapping/adjacent flagged spans.
    merged: list[tuple[float, float]] = [flagged[0]]
    for s, e in flagged[1:]:
        if s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    return [
        (
            f"[output {s:.1f}-{e:.1f}s · temporal] 节奏松弛 "
            f"({window_s:.0f}s 窗口内 <{min_cuts} cut — Casey 30-sec rule "
            f"建议每段都有视觉变化)"
        )
        for s, e in merged
    ]


def _collect_used_phrase_keys(edl: VlogEDL) -> set[str]:
    """Phrase identity = ``f"{source}|{round(start, 3)}"`` — used to compute
    "what's NOT in the cut yet" inside the audit prompt."""
    used: set[str] = set()
    for scene in edl.scenes:
        for r in scene.ranges:
            used.add(f"{r.source}|{round(r.start, 3)}")
    return used


def _render_user_prompt(
    *,
    edl: VlogEDL,
    clips: list[VlogClip],
    goal: VlogGoal,
    used_keys: set[str],
) -> str:
    head = [
        f"Theme: {goal.theme}    Tone: {goal.tone}",
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max}s    Platform: {goal.platform}",
    ]
    if goal.cast:
        head.append("Cast: " + ", ".join(
            f"{c.get('role', '?')}={c.get('name', '?')}" for c in goal.cast
        ))

    head.append("")
    head.append("Current draft skeleton:")
    for blk in edl.skeleton:
        head.append(
            f"  {blk.act} {blk.label_zh} [{blk.output_range_s[0]:.1f}-{blk.output_range_s[1]:.1f}]"
            f" scenes={','.join(blk.scene_ids)}"
        )
    head.append("")
    head.append("Current draft scenes (id / label / type / picked ranges):")
    for scene in edl.scenes:
        head.append(
            f"  {scene.id} {scene.label_zh} ({scene.type}, pace={scene.pace}) "
            f"[{scene.output_range_s[0]:.1f}-{scene.output_range_s[1]:.1f}]"
        )
        for r in scene.ranges:
            head.append(
                f"    {r.source}[{r.start:07.3f}-{r.end:07.3f}] ⭐={r.gem_score} role={r.role}: {r.quote_verbatim[:80]}"
            )
    head.append("")
    head.append("FULL phrase pool — items with [*] are NOT in the current cut:")
    for clip in clips:
        head.append(f"  {clip.id} ({clip.label}, {clip.duration_s:.0f}s):")
        for p in clip.phrases:
            in_cut = f"{clip.id}|{round(p.start, 3)}" in used_keys
            star = "" if not p.gem_score or p.gem_score < 4 else " " + "⭐" * (p.gem_score - 3)
            marker = "  " if in_cut else " *"
            head.append(
                f"  {marker} [{p.start:07.3f}-{p.end:07.3f}] {p.speaker}{star}: {p.text[:90]}"
            )
    return "\n".join(head)
