"""ClipAnalysisAgent — per-clip phrase enrichment.

Input: one clip's phrases + project brief (theme, cast, must-keep/cut hints).
Output: same phrase list with these fields filled:
  - ``language``         — auto-detected from text (BCP-47)
  - ``translation_zh``   — Chinese translation when source language ≠ zh
  - ``gem_score``        — 1-5 narrative value
  - ``beat_hint``        — candidate act in the 5-act skeleton
  - ``narrative_role``   — finer-grained editorial role (see _ROLES below)
  - ``cleanup_directive``— concrete cut instruction (delete / trim / keep)
  - ``insight``          — 1-sentence editorial note
  - ``audio_event``      — laugh/silence/etc, copied through

Plus a clip-level ``pre_scan_notes`` list flagging cross-phrase patterns
(repetitions, false starts, dead air).

Why so many fields? Real editors need to know not just "is this phrase
strong" but "WHY" and "WHAT DO I DO with it". The reference HTML annotates
each line with that intent — gem_score alone is too coarse to drive a cut.
"""

from __future__ import annotations

import logging
from typing import Any

from services.llm_service.llm_service import LLMService
from state.vlog_state import VlogClip, VlogGoal, VlogPhrase
from vlog._llm_utils import VlogAgentError, as_list, as_obj, call_llm_with_retry

_logger = logging.getLogger(__name__)


# Narrative role — finer than beat_hint. These align with the reference
# HTML's editorial vocabulary ("文化叠加", "角色弧线锚点", etc.).
_ROLES = {
    "hook_seed",            # hookable opening line, can be pulled forward
    "world_setup",          # establishes setting / who's who
    "cultural_overlay",     # cross-cultural moment (multilingual / belief / etc.)
    "emotional_anchor",     # the line we built to (rare, max gravity)
    "character_beat",       # reveals a person's character
    "comic_callback",       # laugh line, often calls back earlier setup
    "knowledge_insert",     # educational digression with payoff
    "reaction_moment",      # listener's response that completes the beat
    "silent_punctuation",   # near-silence that earns space around it
    "transition_filler",    # connective tissue, usable but not memorable
    "logistic_aside",       # logistics talk (where to go, what time), usually cut
}

# Cleanup directive — what to DO with this phrase at edit time.
_DIRECTIVES = {
    "keep_full",            # use the whole phrase
    "trim_to_punchline",    # cut to just the punch word(s) at the end
    "drop_intro",           # drop the first few words, start mid-phrase
    "drop_tail",            # drop trailing fillers
    "use_reaction_only",    # use the listener's reaction, not the speech
    "delete",               # don't use this phrase at all
    "dedupe_repeat",        # marks one of several near-duplicates — pick 1
    "split_punchline",      # split into two cuts at the natural beat
}

_BEATS = {"HOOK", "SETUP", "DISCOVERY", "PAYOFF", "REFLECTION", "BROLL", "TRANSITION", "OUTRO"}
_EVENTS = {"laugh", "silence", "gasp", "applause", "breath"}


_SYSTEM_PROMPT_TEMPLATE = """You are a senior VLOG editor analyzing one source clip's transcript for a {primary_lang_label}-audience cut. The primary language of the final cut is `{primary_lang}` ({primary_lang_label}). For EVERY phrase you receive, fill in a rich editorial annotation.

OUTPUT — STRICT JSON object:
{{
  "phrases": [
    {{
      "index": int (0-based, contiguous, matches input order),
      "language": BCP-47 code (zh, en, ru, ja, ko, ...),
      "translation": str | null,   // {primary_lang_label} translation if language != "{primary_lang}"; null otherwise
      "gem_score": int 1-5,
      "beat_hint": "HOOK"|"SETUP"|"DISCOVERY"|"PAYOFF"|"REFLECTION"|"BROLL"|"TRANSITION"|"OUTRO"|"NONE",
      "narrative_role": one of:
          "hook_seed" | "world_setup" | "cultural_overlay" | "emotional_anchor" |
          "character_beat" | "comic_callback" | "knowledge_insert" |
          "reaction_moment" | "silent_punctuation" | "transition_filler" | "logistic_aside",
      "cleanup_directive": one of:
          "keep_full" | "trim_to_punchline" | "drop_intro" | "drop_tail" |
          "use_reaction_only" | "delete" | "dedupe_repeat" | "split_punchline",
      "insight": short editorial note IN {primary_lang_label} (≤30 chars) explaining what this phrase IS in the cut,
      "audio_event": "laugh" | "silence" | "gasp" | "applause" | "breath" | null
    }}, ...
  ],
  "pre_scan_notes": [{primary_lang_label} strings, ≤8 items: cross-phrase patterns — repeats, false starts, dead air, dropped audio, mispronunciations, factual errors. Be specific: cite phrase indexes.]
}}

GEM SCORING (be DISCRIMINATING — most phrases are 2-3, not 5):
  5 = irreplaceable; pulling it would gut the cut. Golden quote / killer punchline / raw emotional peak. ≤ 1 per minute on average.
  4 = strong; the kind of beat a professional editor would protect.
  3 = useful connective tissue / setup / context.
  2 = filler-grade; cuttable.
  1 = bad take; false start / off-topic / dead air.

NARRATIVE ROLE — use the finer role even when beat_hint is set:
  hook_seed       — strong opener material, often punchline pulled forward to cold-open
  world_setup     — "this is the place / these are the people"
  cultural_overlay— cross-cultural touch (multilingual exchange, religious/ritual moment, "他们用阿门来理解佛")
  emotional_anchor— THE line we built to. Sparse, sacred. "他怕回去吃不到了"
  character_beat  — reveals a specific person's character / role / arc
  comic_callback  — laugh, often references an earlier setup
  knowledge_insert— short educational pivot that earns its time
  reaction_moment — listener's response (silence, gasp, "我正恍惚呢")
  silent_punctuation — near-silence that should be PRESERVED, not deleted
  transition_filler — connective, usable but skippable
  logistic_aside  — boring logistics talk (camera/wifi/time of day) — usually delete

CLEANUP DIRECTIVE (this is the ONE field a real editor will read first):
  keep_full          — use the whole phrase as-is
  trim_to_punchline  — cut everything but the last 1-2 words/clause
  drop_intro         — start mid-phrase to skip filler-y opening
  drop_tail          — stop before the trailing filler / "你知道" / "对吧"
  use_reaction_only  — the SPEECH is meh but a cutaway to the listener works
  delete             — don't use this phrase at all
  dedupe_repeat      — flag as one of multiple takes of same beat; editor picks one
  split_punchline    — break this phrase into 2 cuts at a natural beat

TRANSLATION:
  - For ANY phrase whose ``language`` != "{primary_lang}", fill ``translation`` with a natural {primary_lang_label} rendering. Match the speaker's register.
  - For phrases already in the primary language, set translation to null.
  - Mixed-language phrases → translation covers the whole phrase in {primary_lang_label}.

INSIGHT (written in {primary_lang_label}):
  - One short sentence (≤30 chars) saying what this phrase IS in the cut.

PRE_SCAN_NOTES — concrete cross-phrase findings (in {primary_lang_label}). Cite phrase indexes:
  - false start / dedupe candidates / dead air / mispronunciations / factual errors.

Do not explain. Do not include any text outside the JSON object."""


# Lookup table for the system prompt's localized language label. Add more
# entries as we expand supported primaries — the LLM understands any
# BCP-47 code, but spelling out a friendly name in the prompt produces
# noticeably more idiomatic output.
_PRIMARY_LANG_LABELS: dict[str, str] = {
    "zh": "Chinese",
    "en": "English",
    "ja": "Japanese",
    "ko": "Korean",
    "es": "Spanish",
    "ru": "Russian",
    "fr": "French",
    "de": "German",
    "pt": "Portuguese",
    "id": "Indonesian",
    "vi": "Vietnamese",
    "th": "Thai",
}


def _build_system_prompt(primary_lang: str) -> str:
    label = _PRIMARY_LANG_LABELS.get(primary_lang, primary_lang or "Chinese")
    return _SYSTEM_PROMPT_TEMPLATE.format(
        primary_lang=primary_lang or "zh",
        primary_lang_label=label,
    )


# Self-test at import time: catches any unescaped ``{...}`` literal in
# the prompt template before it surfaces as a runtime "/api/vlog/plan
# failed: 'foo, bar'" error far from the source.
def _selftest_prompt_template() -> None:
    try:
        _build_system_prompt("zh")
    except (KeyError, IndexError) as exc:
        raise RuntimeError(
            f"ClipAnalysisAgent prompt template has an unescaped "
            f"{{...}} literal: {exc!r}. Use double braces ({{{{...}}}}) "
            f"for any curly-brace text that isn't a format placeholder."
        ) from exc


_selftest_prompt_template()


def run_clip_analysis(
    *,
    llm: LLMService,
    clip: VlogClip,
    phrases: list[VlogPhrase],
    goal: VlogGoal,
    model: str = "gemini-pro-latest",
) -> tuple[list[VlogPhrase], list[str]]:
    """Score one clip's phrases and return enriched copies + pre-scan notes.

    Uses gemini-pro for the translation quality on multilingual content —
    Flash drops nuance on Russian/Japanese cross-cultural phrases.
    """
    if not phrases:
        return phrases, []

    user_prompt = _render_user_prompt(clip=clip, phrases=phrases, goal=goal)
    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_build_system_prompt(goal.primary_language),
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=16384,
            expect="object",
        )
    except VlogAgentError as exc:
        _logger.warning("ClipAnalysis fallback (LLM failed): %s", exc)
        return phrases, [f"ClipAnalysis 失败：{exc}"]

    scored = list(phrases)
    data_obj = as_obj(data)
    raw_phrases = as_list(data_obj.get("phrases"))
    for raw_item in raw_phrases:
        if not isinstance(raw_item, dict):
            continue
        item = as_obj(raw_item)
        idx = item.get("index")
        if not isinstance(idx, int) or idx < 0 or idx >= len(scored):
            continue
        base = scored[idx]
        # Accept both ``translation`` (new) and ``translation_zh`` (legacy)
        # — older prompt runs and migrated project.json files use the latter.
        translation = (
            _coerce_str(item.get("translation"))
            or _coerce_str(item.get("translation_zh"))
        )
        # User overrides win over LLM output — if the editor said
        # this phrase is gem=5 / role=X / cleanup=Y, force it regardless
        # of what the LLM returned.
        llm_gem = _coerce_gem(item.get("gem_score"))
        llm_role = _coerce_choice(item.get("narrative_role"), _ROLES)
        llm_cleanup = _coerce_choice(item.get("cleanup_directive"), _DIRECTIVES)
        scored[idx] = VlogPhrase(
            start=base.start,
            end=base.end,
            speaker=base.speaker,
            text=base.text,
            language=_coerce_str(item.get("language")) or base.language,
            translation=translation,
            gem_score=base.user_override_gem_score or llm_gem,
            beat_hint=_coerce_choice(item.get("beat_hint"), _BEATS, upper=True),
            narrative_role=base.user_override_role or llm_role,
            cleanup_directive=base.user_override_cleanup or llm_cleanup,
            audio_event=_coerce_choice(item.get("audio_event"), _EVENTS) or base.audio_event,
            insight=_coerce_str(item.get("insight")),
            # Preserve user overrides through re-analysis — they
            # represent the editor's source of truth.
            user_override_gem_score=base.user_override_gem_score,
            user_override_role=base.user_override_role,
            user_override_cleanup=base.user_override_cleanup,
            user_override_note=base.user_override_note,
        )

    notes_raw = as_list(data_obj.get("pre_scan_notes"))
    notes: list[str] = []
    for n in notes_raw:
        if isinstance(n, str) and n.strip():
            notes.append(n.strip())
    return scored, notes


def _render_user_prompt(
    *,
    clip: VlogClip,
    phrases: list[VlogPhrase],
    goal: VlogGoal,
) -> str:
    head = [
        f"Clip: {clip.id} ({clip.label}, kind={clip.kind}, duration={clip.duration_s:.1f}s)",
        f"Theme: {goal.theme or '(未填)'}",
        f"Tone: {goal.tone or '(未指定)'}",
        f"Platform: {goal.platform}  Aspect: {goal.aspect}",
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max}s",
    ]
    if goal.cast:
        head.append("Cast: " + ", ".join(
            f"{c.get('role', '?')}={c.get('name', '?')}"
            + (f" — {c['persona_note']}" if c.get('persona_note') else '')
            for c in goal.cast
        ))
    if goal.must_keep:
        head.append("MUST KEEP: " + " / ".join(goal.must_keep))
    if goal.must_cut:
        head.append("MUST CUT: " + " / ".join(goal.must_cut))
    # F05 — surface any user overrides BEFORE the phrase list so the LLM
    # treats them as constraints (not suggestions). Re-emit the same
    # gem_score / role / cleanup the editor chose, with a note.
    overrides = [
        (i, p) for i, p in enumerate(phrases)
        if (p.user_override_gem_score or p.user_override_role
            or p.user_override_cleanup)
    ]
    if overrides:
        head.append("")
        head.append("USER OVERRIDES — the editor manually corrected these "
                    "phrases. You MUST honor each override (do not change "
                    "the corrected field).")
        for i, p in overrides:
            bits: list[str] = []
            if p.user_override_gem_score is not None:
                bits.append(f"gem_score={p.user_override_gem_score}")
            if p.user_override_role:
                bits.append(f"narrative_role={p.user_override_role}")
            if p.user_override_cleanup:
                bits.append(f"cleanup_directive={p.user_override_cleanup}")
            note = f' — note: {p.user_override_note}' if p.user_override_note else ''
            head.append(f"  [{i}] {' / '.join(bits)}{note}")
    head.append("")
    head.append(f"Phrases ({len(phrases)} total) — line format: `[index] [start-end] speaker: text`")
    lines = [
        f"[{i}] [{p.start:07.3f}-{p.end:07.3f}] {p.speaker}: {p.text}"
        for i, p in enumerate(phrases)
    ]
    return "\n".join(head + lines)


def _coerce_str(v: Any) -> str | None:
    if isinstance(v, str) and v.strip():
        return v.strip()
    return None


def _coerce_gem(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int) and 1 <= value <= 5:
        return value
    return None


def _coerce_choice(value: Any, allowed: set[str], *, upper: bool = False) -> str | None:
    if not isinstance(value, str):
        return None
    v = value.strip()
    if upper:
        v = v.upper()
    else:
        v = v.lower()
    return v if v in allowed else None
