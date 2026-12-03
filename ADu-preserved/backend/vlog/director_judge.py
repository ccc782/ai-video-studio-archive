"""Director-perspective quality judge for VLOG EDLs (V3.5+).

The structural ``vlog_quality_score`` rubric measures *did the pipeline
produce well-formed JSON*. This module measures *would a senior vlog
director accept this cut as a publishable piece*. It uses a strong LLM
as judge, feeding it the EDL + the full phrase pool + brief context, and
asks for a 9-dimension 0-10 score plus specific failure points.

The output drives the ``vlog_auto_polish`` CLI loop: when a dimension
scores low, the feedback is converted to ``VlogAuditRevision`` shape and
re-injected through ``replan_with_audit_feedback`` so the next plan
explicitly tries to fix the cited problem.

Cost: one Gemini Pro call per scoring pass (≈ ¥0.05-0.10 / project).
Returns a structured ``DirectorVerdict`` dataclass — never throws on
malformed LLM output; falls back to zero-score with diagnostic reason.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, dataclass, field
from typing import Any

from services.llm_service.llm_service import LLMService
from state.vlog_state import VlogClip, VlogEDL, VlogGoal
from vlog._llm_utils import (
    VlogAgentError,
    as_list,
    as_obj,
    call_llm_with_retry,
    language_directive,
)
from vlog.murch_score import from_director_dims

_logger = logging.getLogger(__name__)


# ── Verdict dataclasses ──────────────────────────────────────────────────


@dataclass
class DirectorDimensionScore:
    key: str
    label: str
    weight: int                # max sub-score (sum to 100 across dims)
    score: float = 0.0         # 0..weight
    rationale: str = ""        # 1-2 sentence why this score
    issues: list[str] = field(default_factory=list[str])  # specific failures


@dataclass
class DirectorVerdict:
    """Full director-judge output. Used by auto_polish to decide whether
    to iterate + what feedback to inject for the next plan."""
    score_total: float                   # 0..100
    dimensions: list[DirectorDimensionScore] = field(
        default_factory=list[DirectorDimensionScore],
    )
    summary: str = ""                    # 2-4 sentences top-line verdict
    biggest_gap: str = ""                # the single most impactful fix
    pass_threshold_met: bool = False     # total ≥ 90, each dim ≥ 70 %, 情绪过硬门
    raw_reply: str = ""                  # for debugging when scores look off
    # Murch Rule of Six 复合分(情绪优先)—— 9 维投影到六轴再加权,情绪是硬门。
    # 治"结构分虚高但不打动人":一个 story/结构满分但情绪垮的片,murch 分照样低。
    murch_score: float = 0.0             # 0..100 情绪加权复合分
    emotion_gate_passed: bool = False    # 情绪轴 ≥ 0.6(不可被其它维度翻盘)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


# 9 director dimensions × weights summing to 100.
# Each dimension's failure mode is mapped to a 3-axis rubric channel
# (see _DIM_TO_AXIS) so feedback can be re-injected through the
# existing replan_with_audit_feedback path.
_DIM_DEFINITIONS: list[tuple[str, str, int, str]] = [
    ("hook",            "开场钩子",       12, "前 3-8s 是否抓住观众；用了'金句前置/反差/快闪'之一"),
    ("story_arc",       "叙事弧",         15, "整片是否有清晰的开端 → 推进 → 落点；不是单纯片段拼接"),
    ("character",       "人物立体",       10, "命名人物是否各有声音、行为线、立体感；不是背景板"),
    ("pacing",          "节奏",          12, "镜头时长、cut 密度、情绪起伏；30s 内有视觉变化（Casey rule）"),
    ("quote_selection", "金句拣选",       15, "用了真金句吗？被高分句子放在主线位置吗？冗余被剪掉吗？"),
    ("emotional_arc",   "情感曲线",       12, "情绪有累积有落点；不平、不突兀；有真实的高潮"),
    ("narration",       "旁白与文案",     8,  "scene_goal / narration_suggestion 是否具体可执行，避免'编导式'空话"),
    ("closing",         "收尾",          8,  "最后 10-20s 是否有真正的'落'；不戛然而止、不强行点题"),
    ("scene_flow",      "场次衔接",       8,  "相邻场过渡自然；不重复使用素材；时序在 chronological 模式下不乱"),
]

# Map each dimension to a 3-axis rubric channel for feedback re-injection.
# semantic = WHAT we're saying (story, character, quotes, narration)
# temporal = WHEN/HOW LONG (pacing, scene_flow, hook timing)
# perceptual = HOW IT FEELS (emotional_arc, closing impact)
_DIM_TO_AXIS: dict[str, str] = {
    "hook":            "temporal",      # opening timing critical
    "story_arc":       "semantic",
    "character":       "semantic",
    "pacing":          "temporal",
    "quote_selection": "semantic",
    "emotional_arc":   "perceptual",
    "narration":       "semantic",
    "closing":         "perceptual",
    "scene_flow":      "temporal",
}


# ── Prompt ───────────────────────────────────────────────────────────────


_SYSTEM_PROMPT = """You are a SENIOR VLOG DIRECTOR reviewing a finalized cut for publishable quality. You have 10+ years editing long-form family / travel / lifestyle vlogs (think Casey Neistat / Peter McKinnon / Sam Kolder / 影视飓风 caliber). Your job is to score this cut on 9 dimensions from a director's perspective and identify the single biggest gap that, if fixed, would push the cut closest to "publish-ready".

DO NOT score for "did the pipeline produce JSON" or "are there scenes" — that's an engineering check, not a director's. Score for whether the cut MOVES an actual viewer, has a story, lands emotionally, paces well, and uses its raw material wisely.

You receive:
  • The full EDL: skeleton acts + scenes (with scene_goal, narration_suggestion, tags) + ranges (with quote_verbatim, gem_score, role)
  • The COMPLETE phrase pool across all clips (gem_score, beat_hint, text) — so you can see what was LEFT OUT
  • Brief: theme, tone, target length, cast (with relations)
  • Template lock (if any) and narrative_mode
  • If a previous polish round ran: prior verdict's biggest_gap (use this to avoid re-flagging fixed issues)

OUTPUT — STRICT JSON object (no prose outside JSON):

{
  "dimensions": [
    {
      "key": "hook",            // MUST match one of the 9 dimension keys below
      "score": 0-10,             // float, your assessment
      "rationale": str,          // 1-2 sentence why this score
      "issues": [str, ...]       // 0-3 specific failure points with scene_id refs
    },
    ... exactly 9 entries, one per dimension key
  ],
  "summary": str,              // 2-4 sentences top-line verdict
  "biggest_gap": str           // the SINGLE most impactful fix
}

═══ 9 DIMENSIONS (key + weight + criterion) ═══

1. hook (12pts) — 开场钩子
   First 3-8s must hook the viewer. Used 金句前置 / 反差开场 / 快闪蒙太奇 / 在路上开场 one of these patterns. 0 = generic establishing shot dragging into a slow setup. 10 = first line lands punch within 2s.

2. story_arc (15pts) — 叙事弧
   The cut tells a story with a beginning, an escalation, and a landing — not a string of moments. 0 = random montage with no spine. 10 = clear three-act flow you can summarize in one sentence.

3. character (10pts) — 人物立体
   Named cast (mom/dad/kid/etc.) each get a distinct voice and a small arc visible in the cut. 0 = everyone is background. 10 = each named person has at least one moment where you understand who they are.

4. pacing (12pts) — 节奏
   Cut density matches the template (e.g. 20/min family / 40/min food) AND varies in service of story (fast → slow at emotional beats). 0 = monoshot dragging or uniformly jittery. 10 = Casey 30-sec rule respected + variation at right moments.

5. quote_selection (15pts) — 金句拣选
   Top gem_score (4-5) phrases are USED in the cut, especially at hook / climax / closing positions. Filler (gem_score ≤ 2) compressed or cut. 0 = top gems unused, filler in spotlight. 10 = every gem is placed at maximum-impact moment.

6. emotional_arc (12pts) — 情感曲线
   The cut accumulates emotion across scenes and lands a peak before resolving. Not flat (uniform vibe). Not jagged (jumpy). 0 = no emotional buildup. 10 = clear peak with proper setup.

7. narration (8pts) — 旁白与文案
   scene_goal + narration_suggestion are SPECIFIC + actionable for a real editor (use template's reference voice). Avoid generic "show family bonding" — prefer "在 45s 内立起亲家两边四个人，谁是谁、谁说什么". 0 = editorial buzzwords. 10 = every scene's note is a concrete shooting/cutting directive.

8. closing (8pts) — 收尾
   Last 10-20s lands — uses 静默重击 / 落点 / 日记式总结. Not "and they all ate dinner. The end." 0 = unhinged stop. 10 = scripted feeling-out into credits.

9. scene_flow (8pts) — 场次衔接
   Adjacent scenes share a thread or contrast meaningfully. No same-clip reuse (in chronological mode). Time order honored. 0 = scenes feel pasted with no thread. 10 = each cut feels inevitable.

═══ SCORING DISCIPLINE ═══

• Be tough. Most vlogs publishable on YouTube/B站 score 60-75 across dimensions. 90+ means this is genuinely "I'd send this to my client" quality.
• Cite SCENE IDS in issues (e.g. "[s04] 节奏散，应该缩到 6s 但拖到 14s").
• If you'd give 7+, the dimension is publishable; below 7 needs specific named work.
• biggest_gap MUST be specific enough that a junior editor can act on it without ambiguity.

Do not explain outside the JSON. No prose. No markdown."""


# ── Renderers ─────────────────────────────────────────────────────────────


def _render_user_prompt(
    *,
    edl: VlogEDL,
    clips: list[VlogClip],
    goal: VlogGoal,
    prior_biggest_gap: str | None = None,
) -> str:
    head: list[str] = []
    head.append("═══ BRIEF ═══")
    head.append(f"Theme: {goal.theme or '(unspecified)'}")
    head.append(f"Tone: {goal.tone or '(unspecified)'}")
    head.append(
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max}s"
    )
    head.append(f"Platform: {goal.platform}   Aspect: {goal.aspect}")
    if goal.cast:
        head.append("Cast:")
        for c in goal.cast:
            head.append(f"  • {c.get('role','?')} = {c.get('name','?')}"
                        + (f" — {c['persona_note']}" if c.get('persona_note') else ""))
    if goal.template_id:
        head.append(
            f"Template: {goal.template_id}   narrative_mode: {goal.narrative_mode}"
        )
    if prior_biggest_gap:
        head.append("")
        head.append("PRIOR POLISH ROUND'S BIGGEST GAP (don't re-flag if fixed):")
        head.append(prior_biggest_gap)

    # P0-V — clip_id → compact visual line for the judge's camera evidence.
    from vlog.visual_analysis_agent import render_visual_line
    _clip_visual: dict[str, str] = {
        c.id: render_visual_line(c) for c in clips if c.visual is not None
    }

    # EDL summary
    head.append("")
    head.append("═══ EDL ═══")
    head.append(f"Scenes: {len(edl.scenes)}   Sources: {len(edl.sources)}")
    cursor = 0.0
    for scene in edl.scenes:
        n_r = len(scene.ranges)
        slot_dur = scene.output_range_s[1] - scene.output_range_s[0]
        head.append(
            f"\n[{scene.id}] {scene.label_zh}  type={scene.type}  pace={scene.pace}  "
            f"output_slot={slot_dur:.1f}s  ranges={n_r}"
        )
        if scene.scene_goal or scene.notes:
            head.append(f"  goal: {scene.scene_goal or scene.notes}")
        if scene.scene_tags:
            head.append(f"  tags: {', '.join(scene.scene_tags)}")
        for ri, r in enumerate(scene.ranges):
            dur = r.end - r.start
            head.append(
                f"  R{ri+1}: src={r.source}[{r.start:.1f}-{r.end:.1f}]"
                f" ({dur:.1f}s)  role={r.role}  gem={r.gem_score}"
                f"  \"{(r.quote_verbatim or '')[:80]}\""
            )
            if r.visual_note:
                head.append(f"      visual: {r.visual_note}")
            # P0-V — what the camera ACTUALLY shows in this range's source
            # (vision-model profile). Lets the 视听 axis judge framing
            # diversity / picture quality from evidence, not guesswork.
            seen = _clip_visual.get(r.source, "")
            if seen:
                head.append(f"      camera: {seen}")
        cursor = scene.output_range_s[1]
    head.append(f"\nTotal output: ~{cursor:.0f}s")

    # Full phrase pool — so judge can see what's NOT used
    head.append("")
    head.append("═══ FULL PHRASE POOL (what was AVAILABLE) ═══")
    used_keys: set[str] = set()
    for s in edl.scenes:
        for r in s.ranges:
            used_keys.add(f"{r.source}|{round(r.start, 3)}")
    for clip in clips:
        if clip.kind != "main" or not clip.phrases:
            continue
        head.append(f"\n## {clip.id} ({clip.label}):")
        for p in clip.phrases[:40]:  # cap per clip
            key = f"{clip.id}|{round(p.start, 3)}"
            used_mark = "✓" if key in used_keys else " "
            gem = f"⭐{p.gem_score}" if p.gem_score else "."
            head.append(
                f"  {used_mark} [{p.start:6.1f}-{p.end:6.1f}] {gem}  "
                f"{p.speaker or 'S?'}  {(p.text or '')[:90]}"
            )

    return "\n".join(head)


# ── Public API ───────────────────────────────────────────────────────────


def _summarize_llm_error(raw: str) -> tuple[str, str]:
    """Collapse a verbose provider error (esp. Gemini's multi-KB 429 JSON
    blob) into a one-line ``(reason, actionable_hint)`` pair so the verdict
    summary stays readable in the CLI / UI instead of dumping a wall of JSON.

    Recognizes the common terminal cases; otherwise falls back to the first
    ~160 chars of the message. Pure string heuristics — no JSON parse, so a
    truncated/garbled error can't make this throw."""
    low = raw.lower()
    if "prepayment credits are depleted" in low or "billing" in low:
        return (
            "Gemini 账户余额耗尽（prepay depleted）",
            "去 AI Studio 充值该 key，或换一个有额度的凭据后重跑",
        )
    if "resource_exhausted" in low or "quota" in low or "429" in low:
        return (
            "Gemini 配额/速率超限（429 RESOURCE_EXHAUSTED）",
            "等配额恢复、降低并发，或给 key 充值后重跑",
        )
    if "需要登录" in raw or "api key not valid" in low or "401" in low or "unauthorized" in low:
        return (
            "凭据无效或未登录",
            "设置有效的 GEMINI_API_KEY（AIza 直连 或 JWT+relay）后重跑",
        )
    if "timeout" in low or "timed out" in low:
        return ("LLM 请求超时", "网络/代理拥堵，稍后重试或切换节点")
    # Generic fallback — keep it short.
    head = raw.strip().splitlines()[0] if raw.strip() else raw
    return (head[:160], "看后端日志定位后重试")


def judge_director(
    *,
    llm: LLMService,
    edl: VlogEDL,
    clips: list[VlogClip],
    goal: VlogGoal,
    prior_biggest_gap: str | None = None,
    model: str = "gemini-pro-latest",
) -> DirectorVerdict:
    """Send the EDL + phrase pool to a director-grade LLM judge and parse
    the 9-dim verdict. Never raises — falls back to zero-score verdict
    with diagnostic ``summary`` when the LLM call or parse fails."""
    user_prompt = _render_user_prompt(
        edl=edl, clips=clips, goal=goal,
        prior_biggest_gap=prior_biggest_gap,
    )
    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_SYSTEM_PROMPT + language_directive(goal.primary_language),
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=4000,
            expect="object",
        )
    except VlogAgentError as exc:
        reason, hint = _summarize_llm_error(str(exc))
        return DirectorVerdict(
            score_total=0.0,
            summary=f"DirectorJudge LLM 失败：{reason}",
            biggest_gap=hint,
        )

    if not isinstance(data, dict):
        return DirectorVerdict(
            score_total=0.0,
            summary="DirectorJudge 回复不是 JSON object",
        )
    data = as_obj(data)

    # Parse dimensions
    raw_dims = as_list(data.get("dimensions"))
    dim_map: dict[str, DirectorDimensionScore] = {}
    for d_raw in raw_dims:
        d = as_obj(d_raw)
        if not d:
            continue
        key = str(d.get("key", "")).strip()
        if not key:
            continue
        raw_score = d.get("score")
        try:
            sc = float(raw_score) if isinstance(raw_score, (int, float)) else 0.0
        except (TypeError, ValueError):
            sc = 0.0
        sc = max(0.0, min(10.0, sc))   # clamp 0-10
        issues_raw = as_list(d.get("issues"))
        issues = [
            str(s).strip() for s in issues_raw
            if isinstance(s, str) and s.strip()
        ][:5]
        dim_map[key] = DirectorDimensionScore(
            key=key, label="", weight=0,
            score=sc,
            rationale=str(d.get("rationale", "")).strip(),
            issues=issues,
        )

    # Hydrate canonical 9-dim list with weights; missing dims default 0.
    dims: list[DirectorDimensionScore] = []
    for key, label, weight, _criterion in _DIM_DEFINITIONS:
        got = dim_map.get(key)
        if got is None:
            dims.append(DirectorDimensionScore(
                key=key, label=label, weight=weight,
                rationale="（judge 未返回此维度）",
            ))
        else:
            got.label = label
            got.weight = weight
            # Project the 0-10 score onto the weight slot.
            got.score = got.score * weight / 10.0
            dims.append(got)

    total = sum(d.score for d in dims)
    summary = str(data.get("summary", "")).strip()
    biggest_gap = str(data.get("biggest_gap", "")).strip()
    pass_total = total >= 90.0
    pass_per_dim = all(
        (d.score / d.weight if d.weight else 0) >= 0.7 for d in dims
    )
    # Murch Rule of Six:把 9 维归一到 0..1 投影到六轴,拿情绪优先复合分 + 硬门。
    # 情绪门槛未过 → 无论 total 多高都不算"可发布"(治结构分虚高)。
    dim_norm = {d.key: (d.score / d.weight if d.weight else 0.0) for d in dims}
    murch = from_director_dims(dim_norm)
    return DirectorVerdict(
        score_total=total,
        dimensions=dims,
        summary=summary or "（无总结）",
        biggest_gap=biggest_gap or "（judge 未指出最大 gap）",
        pass_threshold_met=pass_total and pass_per_dim and murch.gate_passed,
        murch_score=murch.composite,
        emotion_gate_passed=murch.gate_passed,
    )


# Localized labels for the dim/axis tag shown in the audit panel
# (``[character · semantic]``). zh is the common case; other languages fall
# back to the English enum (still readable, and the issue text itself is
# localized by the LLM via ``language_directive``).
_DIM_LABELS_ZH: dict[str, str] = {
    "hook": "开场钩子", "story_arc": "叙事弧", "character": "人物",
    "pacing": "节奏", "quote_selection": "选句", "emotional_arc": "情绪曲线",
    "narration": "旁白", "closing": "收尾", "scene_flow": "场次衔接",
}
_AXIS_LABELS_ZH: dict[str, str] = {
    "semantic": "语义", "temporal": "时序", "perceptual": "视听",
}


def critic_should_revise(verdict: DirectorVerdict) -> bool:
    """B5 默认 critic 闭环的裁决:是否值得触发一次自动修订?

    条件:**判官给出了真实评分(score_total>0)且情绪硬门未过**。
    - `score_total>0` 守卫:排除 judge LLM 失败/空回复的零分兜底 verdict —— 那是"没信号"
      不是"情绪弱",不该据此花钱重跑(也让 fake-LLM 桩的 {"ok":true}→全零 verdict 不触发,
      现有 plan 测试不受影响)。
    - 情绪门是 Murch"永远不要为别的牺牲情绪"的硬约束:情绪不过 = 片子打动不了人 = 必修。
    """
    return verdict.score_total > 0.0 and not verdict.emotion_gate_passed


def verdict_to_audit_revision_payload(
    verdict: DirectorVerdict, *, primary_language: str = "en",
) -> dict[str, Any]:
    """Convert a director verdict into the shape ``VlogAuditRevision``
    expects, so it can be appended to ``edl.audit_revision_log`` and
    automatically picked up by ``replan_with_audit_feedback``.

    ``primary_language`` localizes the ``[dim · axis]`` tag prefix on each
    issue (zh → ``[人物 · 语义]``); the issue text itself is already in the
    cut's language because ``judge_director`` applied ``language_directive``.

    Maps the 9 director dimensions to 3 axes via ``_DIM_TO_AXIS``:
      • semantic = story / character / quotes / narration (avg)
      • temporal = hook / pacing / scene_flow (avg)
      • perceptual = emotional_arc / closing (avg)
    """
    zh = (primary_language or "").strip().lower() == "zh"
    by_axis: dict[str, list[float]] = {"semantic": [], "temporal": [], "perceptual": []}
    issues_by_axis: dict[str, list[str]] = {"semantic": [], "temporal": [], "perceptual": []}
    for d in verdict.dimensions:
        axis = _DIM_TO_AXIS.get(d.key)
        if axis is None or d.weight == 0:
            continue
        by_axis[axis].append(d.score / d.weight)   # normalize 0-1
        dim_lbl = _DIM_LABELS_ZH.get(d.key, d.key) if zh else d.key
        axis_lbl = _AXIS_LABELS_ZH.get(axis, axis) if zh else axis
        for iss in d.issues:
            tag = f"[{dim_lbl} · {axis_lbl}]"
            issues_by_axis[axis].append(f"{tag} {iss}")

    def _avg(xs: list[float]) -> float | None:
        return sum(xs) / len(xs) if xs else None

    # Flatten issues — keep top 6 to avoid prompt bloat.
    all_issues = (
        issues_by_axis["semantic"]
        + issues_by_axis["temporal"]
        + issues_by_axis["perceptual"]
    )[:6]
    return {
        "summary": verdict.summary,
        "additions": [verdict.biggest_gap] if verdict.biggest_gap else [],
        "removals": [],
        "arc_changes": [],
        "review_score_semantic": _avg(by_axis["semantic"]),
        "review_score_temporal": _avg(by_axis["temporal"]),
        "review_score_perceptual": _avg(by_axis["perceptual"]),
        "review_axis_issues": all_issues,
    }


__all__ = [
    "judge_director",
    "critic_should_revise",
    "DirectorDimensionScore",
    "DirectorVerdict",
    "verdict_to_audit_revision_payload",
    "_DIM_DEFINITIONS",
    "_DIM_TO_AXIS",
]
