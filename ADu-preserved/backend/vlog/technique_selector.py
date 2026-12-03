"""TechniqueSelectorAgent — picks 4-7 editing patterns for this cut.

Sits between NarrativeInsightAgent and NarrativeAgent in the plan pipeline:

  insight (narrative_strategy, gems, arcs)
       │
       ▼
  select_techniques  ← THIS module
       │  (4-7 picks from technique_library.py with scope + rationale)
       ▼
  narrative (skeleton + scenes informed by techniques)
       │
       ▼
  edl (per-scene cuts apply scene-scoped techniques)

The agent's job is NOT to invent patterns — it's to PICK from the bundled
catalog according to the senior-editor heuristic encoded in the prompt:

  • Always-on for multilingual family content: 翻译来回 + 双语回响.
  • Opener: pick ONE based on material strength signals (gem density,
    motion footage, climax magnitude).
  • Body: 2-3 picks reflecting the dominant material type.
  • Emotional: 1-2 if a real emotional_anchor exists.
  • Closing: ONE matched to the strongest payoff candidate.

Output schema matches state.vlog_state.VlogSelectedTechnique:
  { technique_id, scope, rationale_zh }
"""

from __future__ import annotations

import logging

from services.llm_service.llm_service import LLMService
from state.vlog_state import (
    VlogClip, VlogGoal, VlogSelectedTechnique, VlogTechnique, VlogTemplate,
)
from vlog._llm_utils import VlogAgentError, as_list, as_obj, call_llm_with_retry
from vlog.narrative_insight_agent import VlogNarrativeInsight
from vlog.technique_library import all_techniques, get_technique

_logger = logging.getLogger(__name__)


_LANG_LABELS: dict[str, str] = {
    "zh": "Chinese", "en": "English", "ja": "Japanese", "ko": "Korean",
    "es": "Spanish", "ru": "Russian", "fr": "French", "de": "German",
    "pt": "Portuguese", "id": "Indonesian", "vi": "Vietnamese", "th": "Thai",
}


_SYSTEM_PROMPT_TEMPLATE = """You are a senior VLOG editor selecting 4-7 named editing techniques to deploy on ONE cut. The primary language of the final cut is `{primary_lang}` ({primary_lang_label}) — write ALL rationale text in {primary_lang_label}.

YOU DO NOT INVENT TECHNIQUES. You PICK from a fixed catalog of named patterns that ships with the editor. Each technique has an id, label, section (opener / body / emotional / closing / rhythm), and a specific moment-or-material trigger.

You receive:
  • Theme + cast + must-keep / must-cut
  • The narrative insight already produced (summary, narrative_strategy, emotional_core_top3, hidden_punchlines, cleanup_concrete, character_arcs)
  • Material signals across all clips: gem count by score, multilingual phrase count, comedy beats, b-roll-eligible silent phrases, total runtime
  • The TECHNIQUE CATALOG — list of options with id, section, when_to_use, how_to_execute

You PICK 4-7 techniques and assign each a scope: `global` (applies cut-wide), `act:HOOK|SETUP|DISCOVERY|PAYOFF|REFLECTION`, or `scene:<id>` (you'll usually leave scene-specific picks to the EDLAgent — focus your picks on global + act here).

OUTPUT — STRICT JSON object:
{{
  "techniques": [
    {{
      "technique_id": str,         // must match a catalog id exactly
      "scope": "global" | "act:<HOOK|SETUP|DISCOVERY|PAYOFF|REFLECTION>",
      "rationale_zh": str          // 1-2 sentences in {primary_lang_label}: why THIS cut benefits from this technique. Reference specific phrase content, character, or material density when possible.
    }},
    ...
  ]
}}

SELECTION HEURISTIC (follow this discipline — don't pick by vibe):

1. **MULTILINGUAL BASELINE** — if the material has ≥30% non-primary-language phrases:
   - ALWAYS include `translation_back_and_forth` at scope `global`.
   - If emotional anchors are bilingual → ALSO include `bilingual_echo` at scope `global` or `act:PAYOFF`.

2. **OPENER — pick EXACTLY ONE**:
   - If insight.emotional_core_top3 contains a line strong enough to thesis-lead → `pulled_forward_quote` at `act:HOOK`.
   - Else if there are ≥6 high-energy beats (gem≥4 + short phrase) → `fast_flash_opener` at `act:HOOK`.
   - Else if material has substantial in-motion footage (car/walking/POV) → `in_motion_intro` at `act:HOOK`.
   - Else if a single climax is way stronger than its buildup → `reverse_hook` at `act:HOOK`.
   - Else if there's a visually absurd moment with no context → `pattern_interrupt_opener` at `act:HOOK`.
   - DEFAULT: `in_motion_intro`.

3. **BODY (2-3 picks)**:
   - `b_roll_under_vo` is near-universal — include unless the talking-head footage is exceptionally clean and the runtime is short (<2min).
   - `reaction_cut_rhythm` if multi-person scenes dominate.
   - `detail_string` if there's a location-rich scene (market / temple / kitchen).
   - `match_cut_on_action` if there are ≥2 transition pairs with shared motion.
   - `punchline_compression` if there are ≥3 gem comedy beats.
   - `midpoint_comedy_revive` if runtime ≥4min AND you have comedy material — to fight the mid-cut sag.
   - `knowledge_insert` if there's a recurring cultural object/word/custom (≤2 inserts cut-wide).
   - `cross_scene_callback` if a word/object/gesture echoes across scenes.

4. **EMOTIONAL (1-2 picks, only if signal exists)**:
   - `silent_beat_after_heavy_line` if emotional_core_top3 has ≥1 entry.
   - `slowdown_close_up` for the act:PAYOFF approach.
   - `micro_expression_hold` if you have specific reaction-shot footage with subtle expressions.

5. **CLOSING — pick EXACTLY ONE**:
   - Strong thesis-line payoff → `payoff_landing` at `act:REFLECTION`.
   - Opener had a clear visual motif → `visual_callback_to_opener` at `act:REFLECTION`.
   - Heavy emotional ending → `quiet_exit` at `act:REFLECTION`.
   - Series content / next-episode tease → `title_card_outro` at `act:REFLECTION`.

6. **RHYTHM (optional, 0-1)**:
   - `j_cut_into_scene` if there are loud-into-quiet or quiet-into-loud transitions.
   - `l_cut_outro` if reflective lines benefit from landing over the next scene's visuals.

CONSTRAINTS:
  - 4-7 total picks. No more, no less.
  - Each technique_id MUST appear in the catalog provided.
  - Don't pick two openers or two closers. ONE each.
  - Rationale must reference SPECIFIC material content (a phrase, a character, a count) — not generic "this works for emotional moments". Bad: "增加情感深度". Good: "薇拉妈说的'I can very calm down'是 emotional_core_top3 之首，必须让它落在静默里".

Do not explain. Do not include any text outside the JSON object."""


def _build_system_prompt(primary_lang: str) -> str:
    label = _LANG_LABELS.get(primary_lang, primary_lang or "Chinese")
    return _SYSTEM_PROMPT_TEMPLATE.format(
        primary_lang=primary_lang or "zh",
        primary_lang_label=label,
    )


def _selftest_prompt_template() -> None:
    try:
        _build_system_prompt("zh")
    except (KeyError, IndexError) as exc:
        raise RuntimeError(
            f"TechniqueSelector prompt template has an unescaped "
            f"{{...}} literal: {exc!r}. Use double braces for any literal braces."
        ) from exc


_selftest_prompt_template()


def run_select_techniques(
    *,
    llm: LLMService,
    clips: list[VlogClip],
    goal: VlogGoal,
    insight: VlogNarrativeInsight | None,
    user_profile_hint: str | None = None,
    model: str = "gemini-pro-latest",
) -> list[VlogSelectedTechnique]:
    """Pick 4-7 techniques for this cut. Returns scope-tagged selections.

    Failure mode: returns a small default-pick set (translation +
    b_roll_under_vo + in_motion_intro + payoff_landing) so the rest of the
    pipeline still has SOMETHING to work with.
    """
    catalog = all_techniques()
    # V3 — fold template's must_use / forbidden lists into the project's
    # pin/ban semantics. Template lock-in is the strongest constraint:
    # if the family-reunion template forbids fast_flash_opener, the LLM
    # should never receive it as an option, and even if it hallucinates
    # one, the post-filter drops it. Order of merging: template baseline,
    # then user's per-project pinned/banned ride ON TOP (user overrides
    # the template by pinning a forbidden id, etc.).
    from vlog.template_library import get_template  # lazy: avoid circular
    template = get_template(goal.template_id) if goal.template_id else None
    template_must_use: list[str] = list(template.must_use_techniques) if template else []
    template_forbidden: set[str] = set(template.forbidden_techniques) if template else set()
    user_prompt = _render_user_prompt(
        clips=clips, goal=goal, insight=insight, catalog=catalog,
        user_profile_hint=user_profile_hint,
        template=template,
    )
    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_build_system_prompt(goal.primary_language),
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=4000,
            expect="object",
        )
    except VlogAgentError as exc:
        _logger.warning("TechniqueSelector failed, using defaults: %s", exc)
        return _default_techniques(goal)

    if not isinstance(data, dict):
        _logger.warning("TechniqueSelector returned non-object, using defaults")
        return _default_techniques(goal)

    raw = as_obj(data).get("techniques")
    out: list[VlogSelectedTechnique] = []
    # User's banned set ∪ template's forbidden set. User pins override
    # below (pin > ban > forbidden) so we'll subtract pinned next.
    banned = set(goal.banned_techniques or []) | template_forbidden
    banned -= set(goal.pinned_techniques or [])
    if isinstance(raw, list):
        seen_ids: set[str] = set()
        for raw_item in as_list(raw):
            if not isinstance(raw_item, dict):
                continue
            item = as_obj(raw_item)
            tid = str(item.get("technique_id", "")).strip()
            if not tid or tid in seen_ids:
                continue
            # Validate against the catalog — silently drop fabricated ids.
            if get_technique(tid) is None:
                _logger.warning("TechniqueSelector picked unknown id: %s", tid)
                continue
            # F06 — drop banned techniques even if LLM ignored constraints.
            if tid in banned:
                _logger.info("TechniqueSelector dropped banned: %s", tid)
                continue
            seen_ids.add(tid)
            scope = str(item.get("scope", "global")).strip()
            if not (scope == "global" or scope.startswith("act:") or scope.startswith("scene:")):
                scope = "global"
            rationale = str(item.get("rationale_zh", "")).strip()
            out.append(VlogSelectedTechnique(
                technique_id=tid, scope=scope, rationale_zh=rationale,
            ))

    # V3 — template must_use forced in (template guarantees these are
    # appropriate for the type, e.g. translation_back_and_forth on a
    # family reunion vlog). Skipped if the user explicitly banned the id
    # via pin/ban — user always wins.
    user_banned = set(goal.banned_techniques or [])
    for mid in template_must_use:
        if get_technique(mid) is None:
            continue
        if mid in user_banned:
            continue
        if any(s.technique_id == mid for s in out):
            continue
        out.insert(0, VlogSelectedTechnique(
            technique_id=mid, scope="global",
            rationale_zh="（模板锁定 — 该类型 vlog 的核心手法）",
        ))
    # F06 — force user-pinned techniques in. Prepend so they get rendered
    # first. Pinned beats template (user > template).
    for pid in (goal.pinned_techniques or []):
        if get_technique(pid) is None:
            continue
        if any(s.technique_id == pid for s in out):
            continue
        out.insert(0, VlogSelectedTechnique(
            technique_id=pid, scope="global",
            rationale_zh="（剪辑师 📌 pin — 必须保留）",
        ))
    # Clamp to 4-7. If LLM returned fewer, top up with defaults; if more, trim.
    if len(out) < 4:
        for fallback in _default_techniques(goal):
            if fallback.technique_id not in {t.technique_id for t in out}:
                if fallback.technique_id in banned:
                    continue
                out.append(fallback)
            if len(out) >= 4:
                break
    if len(out) > 7:
        # When trimming, preserve pinned entries — they go first so simple
        # slice keeps them.
        out = out[:7]
    return out


def _default_techniques(goal: VlogGoal) -> list[VlogSelectedTechnique]:
    """Safe-default picks when the LLM fails or returns garbage.

    Covers: opener, body workhorse, emotional anchor, closing — across all
    multilingual family-travel material. Not optimal but always functional.
    """
    is_multilingual = len(goal.cast) >= 2  # weak signal but better than nothing
    out: list[VlogSelectedTechnique] = [
        VlogSelectedTechnique(
            technique_id="in_motion_intro", scope="act:HOOK",
            rationale_zh="默认开场 — 旅行/出行类素材通用安全选项。",
        ),
        VlogSelectedTechnique(
            technique_id="b_roll_under_vo", scope="global",
            rationale_zh="默认 body 主线 — 旁白底 + B-roll 几乎适用所有 talking-head 场景。",
        ),
        VlogSelectedTechnique(
            technique_id="payoff_landing", scope="act:REFLECTION",
            rationale_zh="默认收尾 — 把最强落点完整保留，给情绪空间。",
        ),
    ]
    if is_multilingual:
        out.append(VlogSelectedTechnique(
            technique_id="translation_back_and_forth", scope="global",
            rationale_zh="跨语种家庭默认基线 — 必须保留翻译三拍循环。",
        ))
    else:
        out.append(VlogSelectedTechnique(
            technique_id="reaction_cut_rhythm", scope="global",
            rationale_zh="默认 body 补充 — 反应镜节奏适用绝大多数多人场景。",
        ))
    return out


def _render_user_prompt(
    *,
    clips: list[VlogClip],
    goal: VlogGoal,
    insight: VlogNarrativeInsight | None,
    catalog: list[VlogTechnique],
    user_profile_hint: str | None = None,
    template: VlogTemplate | None = None,
) -> str:
    head: list[str] = []
    # V3 · template lock-in is the first thing the LLM should read.
    if template is not None:
        head.append("═══ TEMPLATE LOCK-IN ═══")
        head.append(
            f"Template: {template.label_zh} ({template.id}) — "
            f"{template.description_zh}"
        )
        if template.must_use_techniques:
            head.append(
                "MUST INCLUDE (template baseline — will be force-added if you skip): "
                + ", ".join(template.must_use_techniques)
            )
        if template.encouraged_techniques:
            head.append(
                "STRONGLY ENCOURAGED for this type: "
                + ", ".join(template.encouraged_techniques)
            )
        if template.forbidden_techniques:
            head.append(
                "FORBIDDEN — do NOT pick (post-filter drops them anyway): "
                + ", ".join(template.forbidden_techniques)
            )
        head.append("═══ END TEMPLATE LOCK-IN ═══")
        head.append("")
    head.extend([
        f"Theme: {goal.theme or '(未填)'}",
        f"Tone: {goal.tone or '(未指定)'}",
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max}s",
        f"Platform: {goal.platform}    Aspect: {goal.aspect}",
        f"Primary language: {goal.primary_language}",
    ])
    if goal.cast:
        head.append("Cast: " + ", ".join(
            f"{c.get('role', '?')}={c.get('name', '?')}"
            for c in goal.cast
        ))

    # Material signals — give the LLM the counts that drive the heuristic.
    head.append("")
    head.append("Material signals:")
    gem_5_count = 0
    gem_4_count = 0
    short_high_energy = 0  # <2s with gem≥4
    multilingual_count = 0
    silent_count = 0
    total_phrase = 0
    for c in clips:
        for p in c.phrases:
            total_phrase += 1
            score = p.gem_score or 0
            if score == 5:
                gem_5_count += 1
            elif score == 4:
                gem_4_count += 1
            if score >= 4 and (p.end - p.start) < 2.0:
                short_high_energy += 1
            if p.language and p.language != (goal.primary_language or "zh"):
                multilingual_count += 1
            if p.audio_event == "silence":
                silent_count += 1
    head.append(
        f"  gems: ⭐5 × {gem_5_count} · ⭐4 × {gem_4_count} · "
        f"short-high-energy (<2\", gem≥4) × {short_high_energy}"
    )
    if total_phrase > 0:
        head.append(
            f"  non-primary-language phrases: {multilingual_count} / {total_phrase} "
            f"({100*multilingual_count/total_phrase:.0f}%)"
        )
    head.append(f"  silent / b-roll-friendly phrases: {silent_count}")
    head.append(f"  total clip runtime: {sum(c.duration_s for c in clips):.0f}s")
    head.append(f"  target cut length: {goal.target_length_s_min}-{goal.target_length_s_max}s")

    if insight is not None:
        head.append("")
        head.append("Narrative insight (already computed):")
        if insight.summary_zh:
            head.append(f"  summary: {insight.summary_zh}")
        if insight.narrative_strategy:
            head.append(f"  strategy: {insight.narrative_strategy}")
        if insight.emotional_core_top3:
            head.append(
                f"  emotional_core_top3 ({len(insight.emotional_core_top3)} picks): "
                + " / ".join(
                    (r.quote_excerpt or f"{r.clip_id}#{r.phrase_index}")[:40]
                    for r in insight.emotional_core_top3
                )
            )
        if insight.hidden_punchlines:
            head.append(f"  hidden_punchlines × {len(insight.hidden_punchlines)}")
        if insight.cleanup_concrete:
            head.append(f"  cleanup_concrete × {len(insight.cleanup_concrete)}")
        if insight.character_arcs:
            head.append(
                "  character_arcs: "
                + " / ".join(f"{a.person}={a.arc_zh[:30]}" for a in insight.character_arcs)
            )

    # F14 — accumulated cross-project user profile. Bias selection toward
    # the editor's historical preferences without overriding hard pin/ban.
    if user_profile_hint:
        head.append("")
        head.append("USER PROFILE (cross-project preferences — bias toward these):")
        head.append(user_profile_hint)
    # F06 — editor's hard constraints on the technique selection.
    if goal.pinned_techniques:
        head.append("")
        head.append("USER PINNED TECHNIQUES — these MUST appear in your output:")
        for tid in goal.pinned_techniques:
            head.append(f"  • {tid} (mandatory)")
    if goal.banned_techniques:
        head.append("")
        head.append("USER BANNED TECHNIQUES — these MUST NOT appear in your output:")
        for tid in goal.banned_techniques:
            head.append(f"  • {tid} (forbidden)")
    head.append("")
    head.append("TECHNIQUE CATALOG (pick from these):")
    for t in catalog:
        head.append(
            f"  [{t.id}] section={t.section} | {t.label_zh} ({t.label_en})"
        )
        head.append(f"      when: {t.when_to_use}")
        if t.compatible_scene_types:
            head.append(f"      scene_types: {', '.join(t.compatible_scene_types)}")

    return "\n".join(head)


__all__ = ["run_select_techniques"]
