"""NarrativeInsightAgent — cross-scene story-level insight.

Runs AFTER ClipAnalysisAgent (per-phrase enrichment) and BEFORE EDLAgent
(per-scene cut). Reads ALL phrases across ALL clips with their gem_score /
narrative_role / cleanup_directive annotations, and produces:

  • ``character_arcs``        — per-named-cast-member arc across the cut
  • ``key_threads``           — recurring themes that bind scenes together
  • ``delete_candidates``     — phrases the editor should drop (concrete refs)
  • ``hidden_gems``           — high-value phrases that easily get missed
  • ``hook_candidates``       — 3-5 phrases that could open the cut
  • ``payoff_candidates``     — 3-5 phrases that could close it

The output is *informational* for the EDLAgent (which still picks the actual
scenes) and is also persisted on the EDL so the user can read these
insights directly in the UI. Mirrors what a real co-editor sitting next to
the user would point out before cutting begins.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any

from services.llm_service.llm_service import LLMService
from state.vlog_state import (
    VlogCharacterArc, VlogClip, VlogGoal,
)
from vlog._llm_utils import (
    VlogAgentError, as_list, as_obj, call_llm_with_retry,
)

_logger = logging.getLogger(__name__)


@dataclass
class VlogKeyThread:
    """A recurring theme that spans multiple phrases / scenes."""
    label_zh: str               # "妈妈的隐藏战略" / "语言在家庭里的流动"
    summary_zh: str             # 1-2 sentence description
    phrase_refs: list[str] = field(default_factory=list[str])
    """References as ``"<clip_id>:<phrase_index>"`` strings the editor can jump to."""


@dataclass
class VlogPhraseRef:
    """Pointer to a specific phrase + why it matters."""
    clip_id: str
    phrase_index: int
    quote_excerpt: str          # ≤60 chars, for editor preview
    reason_zh: str              # one-line editorial rationale


@dataclass
class VlogNarrativeInsight:
    """The agent's complete output blob. Persisted under VlogEDL.insight."""
    summary_zh: str             # 2-3 sentence overall read of the material
    narrative_strategy: str = ""    # 100-200 字 strategy paragraph
    emotional_core_top3: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    hidden_punchlines: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    cleanup_concrete: list[str] = field(default_factory=list[str])
    character_arcs: list[VlogCharacterArc] = field(default_factory=list[VlogCharacterArc])
    key_threads: list[VlogKeyThread] = field(default_factory=list[VlogKeyThread])
    delete_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    hidden_gems: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    hook_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    payoff_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])


_SYSTEM_PROMPT_TEMPLATE = """You are the senior story consultant on a VLOG cut — equivalent to the co-editor a director leans on before cutting begins. The primary language of the final cut is `{primary_lang}` ({primary_lang_label}); write ALL editorial copy in {primary_lang_label}. You've already scored each phrase per-clip. NOW you read across the ENTIRE shoot to surface insights only visible at the whole-film level: emotional anchors, hidden gems, repetitions that need trimming, the strategic angle that ties it all together.

You receive:
  • Theme + cast + must-keep / must-cut
  • Every phrase across every clip with language, gem_score, narrative_role, cleanup_directive, insight (filled by an earlier pass)

OUTPUT — STRICT JSON object (ALL ``*_zh``-suffixed fields are written in {primary_lang_label}):
{{
  "summary_zh": str,                  // 2-3 sentence {primary_lang_label} read of the material as a whole
  "narrative_strategy": str,          // 100-200 字 {primary_lang_label} 段落，告诉剪辑师"本集主线是什么 / 不要陷入什么 / 情感落在哪一场 / 欢笑落在哪几场 / 景观落在哪 / 文化锚点是什么"。范式："本集主线是'两边父母第一次见面'。不要陷入对白堆砌——用 翻译来回 + 反应镜 + 桌上手势 编织氛围。'亲家'这个概念俄罗斯没有对应词，是本集独特的文化锚点。情感落在 S11，欢笑落在 S04/S06/S10，景观落在 S12（阆中古城）。"
  "emotional_core_top3": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤80 chars, "reason_zh": str }}
    // EXACTLY 0-3 phrases — the ⭐⭐⭐ emotional anchors of the whole cut.
    // These are the lines the entire episode pivots on. Rank by how much
    // gravity each one carries, NOT by gem_score. A 5-min cut typically has
    // 1-2 anchors, a 10-min cut might have 3. If the shoot has no real
    // emotional landing, return an EMPTY array — don't manufacture pathos.
  ],
  "hidden_punchlines": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤80 chars, "reason_zh": str }}
    // 3-6 funny / clever / running-gag moments the editor might bury in
    // the middle. Reference: "S04 阿里巴巴的阿里 — '她说阿里巴巴就知道了'
    // 一句话把'Ali'塞进中国老人记忆里". Distinct from hook_candidates
    // (those are openers) — these are MID-CUT gold.
  ],
  "cleanup_concrete": [
    str
    // Concrete trim recommendations with phrase counts. Reference style:
    //   "S02 '拿铁'出现 7 次 → 剪成 3 次节奏点"
    //   "S01 '你好'重复 5+ 次 → 留 2 段最有眼神交流的"
    //   "S05 退休年龄翻译来回 6 轮 → 压缩到 3 轮 + 阿杜爸自嘲落点"
    // One string per recurring filler / repeat / overlong exchange. Cite
    // the SCENE id or clip id if you can pin it, and ALWAYS include
    // current count → target count. 3-8 entries total.
  ],
  "character_arcs": [
    {{
      "person": str,                  // matches a name in the cast list when possible
      "arc_zh": str,                  // 1-2 sentences describing the person's journey across the cut
      "key_phrase_refs": ["<clip_id>:<phrase_index>", ...]   // 2-5 anchoring phrases
    }}
  ],
  "key_threads": [
    {{
      "label_zh": str,                // ≤12 chars, theme name
      "summary_zh": str,              // 1-2 sentence explanation
      "phrase_refs": ["<clip_id>:<phrase_index>", ...]
    }}
  ],
  "delete_candidates": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤60 chars, "reason_zh": str }}
  ],
  "hidden_gems": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤60 chars, "reason_zh": str }}
    // gem_score ≥4 phrases that are NOT obvious from local context. Different
    // from hidden_punchlines (those are funny) — these are quiet standouts.
  ],
  "hook_candidates": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤60 chars, "reason_zh": str }}
    // 3-5 phrases that could open the film as cold-open
  ],
  "payoff_candidates": [
    {{ "ref": "<clip_id>:<phrase_index>", "excerpt": str ≤60 chars, "reason_zh": str }}
    // 3-5 phrases that could close it
  ]
}}

QUALITY BAR:
  - narrative_strategy: MUST name specific lines / specific scenes. "Tell a heartwarming story" is useless; "情感落在 S11，欢笑落在 S04/S06/S10" is useful.
  - emotional_core_top3: cite the actual quote in `excerpt`. Reference range: "我可以放心了 / I can very calm down" type lines — moments where everything else falls away.
  - hidden_punchlines: must be ACTUALLY funny — not "smiles". A real beat someone would laugh / pause at.
  - cleanup_concrete: count → count format is non-negotiable. "Trim repetition in scene X" without a number is worthless to the editor.
  - character_arcs: ONE arc per named person. Skip the host. Be specific: "从'温柔旁观者'到'文化对话者 + 隐藏战略家'" not "interesting".
  - key_threads: 2-5 threads. Each must span ≥2 clips. Concrete ("妈妈的社媒大计" yes, "亲情" no).
  - delete_candidates: only phrases with cleanup_directive=='delete' or 'dedupe_repeat'. No fabrication.
  - hidden_gems: surprising standout (≥4 gem_score, narrative_role in {{cultural_overlay, emotional_anchor, character_beat}}).
  - hook/payoff_candidates: rank by how they'd READ as openers/closers.

EVERY ref MUST be valid — clip_id from inventory, phrase_index in range.

Do not explain. Do not include any text outside the JSON object."""


_LANG_LABELS: dict[str, str] = {
    "zh": "Chinese", "en": "English", "ja": "Japanese", "ko": "Korean",
    "es": "Spanish", "ru": "Russian", "fr": "French", "de": "German",
    "pt": "Portuguese", "id": "Indonesian", "vi": "Vietnamese", "th": "Thai",
}


def _build_system_prompt(primary_lang: str) -> str:
    label = _LANG_LABELS.get(primary_lang, primary_lang or "Chinese")
    return _SYSTEM_PROMPT_TEMPLATE.format(
        primary_lang=primary_lang or "zh",
        primary_lang_label=label,
    )


def _selftest_prompt_template() -> None:
    """Catch unescaped ``{...}`` in the prompt template at import time
    instead of after the user spends 30s waiting for /plan."""
    try:
        _build_system_prompt("zh")
    except (KeyError, IndexError) as exc:
        raise RuntimeError(
            f"NarrativeInsightAgent prompt template has an unescaped "
            f"{{...}} literal: {exc!r}. Use double braces ({{{{...}}}}) "
            f"for any curly-brace text that isn't a format placeholder."
        ) from exc


_selftest_prompt_template()


def run_narrative_insight(
    *,
    llm: LLMService,
    clips: list[VlogClip],
    goal: VlogGoal,
    user_profile_hint: str | None = None,
    model: str = "gemini-pro-latest",
) -> VlogNarrativeInsight:
    """Cross-scene insight pass. Heavy LLM call — feed all phrases once."""
    user_prompt = _render_user_prompt(clips=clips, goal=goal, user_profile_hint=user_profile_hint)
    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_build_system_prompt(goal.primary_language),
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=12000,
            expect="object",
        )
    except VlogAgentError as exc:
        _logger.warning("NarrativeInsight failed: %s", exc)
        return VlogNarrativeInsight(summary_zh=f"洞察生成失败：{exc}")

    if not isinstance(data, dict):
        return VlogNarrativeInsight(summary_zh="洞察生成失败：非 JSON 对象")
    obj = as_obj(data)

    cleanup_raw = obj.get("cleanup_concrete")
    cleanup: list[str] = []
    if isinstance(cleanup_raw, list):
        for s in as_list(cleanup_raw):
            if isinstance(s, str) and s.strip():
                cleanup.append(s.strip())

    out = VlogNarrativeInsight(
        summary_zh=_str(obj.get("summary_zh")) or "（无总结）",
        narrative_strategy=_str(obj.get("narrative_strategy")) or "",
        emotional_core_top3=_parse_refs(obj.get("emotional_core_top3"))[:3],
        hidden_punchlines=_parse_refs(obj.get("hidden_punchlines")),
        cleanup_concrete=cleanup,
        character_arcs=_parse_arcs(obj.get("character_arcs")),
        key_threads=_parse_threads(obj.get("key_threads")),
        delete_candidates=_parse_refs(obj.get("delete_candidates")),
        hidden_gems=_parse_refs(obj.get("hidden_gems")),
        hook_candidates=_parse_refs(obj.get("hook_candidates")),
        payoff_candidates=_parse_refs(obj.get("payoff_candidates")),
    )
    return out


def _render_user_prompt(
    *, clips: list[VlogClip], goal: VlogGoal,
    user_profile_hint: str | None = None,
) -> str:
    head = [
        f"Theme: {goal.theme or '(未填)'}",
        f"Tone: {goal.tone or '(未指定)'}",
        f"Platform: {goal.platform}    Aspect: {goal.aspect}",
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max}s",
    ]
    if goal.cast:
        head.append("Cast: " + ", ".join(
            f"{c.get('role', '?')}={c.get('name', '?')}"
            for c in goal.cast
        ))
    if goal.must_keep:
        head.append("MUST KEEP: " + " / ".join(goal.must_keep))
    if goal.must_cut:
        head.append("MUST CUT: " + " / ".join(goal.must_cut))
    head.append("")
    if user_profile_hint:
        head.append("")
        head.append("USER PROFILE (cross-project preferences — bias your reads):")
        head.append(user_profile_hint)
        head.append("")
    head.append("All phrases across all clips (indexed):")
    for c in clips:
        head.append(f"# {c.id} ({c.label}, {c.kind}, {c.duration_s:.0f}s):")
        for i, p in enumerate(c.phrases):
            extras: list[str] = []
            if p.gem_score:
                extras.append(f"⭐{p.gem_score}")
            if p.narrative_role:
                extras.append(p.narrative_role)
            if p.cleanup_directive and p.cleanup_directive != "keep_full":
                extras.append(f"!{p.cleanup_directive}")
            tag = (" " + " ".join(extras)) if extras else ""
            # Use new ``translation`` field; fall back to legacy ``translation_zh``
            # for projects analyzed before the primary-language refactor.
            translation_str = p.translation or p.translation_zh
            trans = f"  /译: {translation_str}" if translation_str else ""
            head.append(f"  [{i}] {p.speaker}: {p.text}{tag}{trans}")
    return "\n".join(head)


def _str(v: Any) -> str | None:
    if isinstance(v, str) and v.strip():
        return v.strip()
    return None


def _parse_arcs(v: Any) -> list[VlogCharacterArc]:
    if not isinstance(v, list):
        return []
    out: list[VlogCharacterArc] = []
    for item_raw in as_list(v):
        if not isinstance(item_raw, dict):
            continue
        item = as_obj(item_raw)
        person = _str(item.get("person"))
        arc = _str(item.get("arc_zh"))
        if not person or not arc:
            continue
        # key_phrase_refs land in key_scene_ids field — UI shows them as refs.
        refs = as_list(item.get("key_phrase_refs"))
        scene_ids = [x for x in refs if isinstance(x, str)]
        out.append(VlogCharacterArc(person=person, arc_zh=arc, key_scene_ids=scene_ids))
    return out


def _parse_threads(v: Any) -> list[VlogKeyThread]:
    if not isinstance(v, list):
        return []
    out: list[VlogKeyThread] = []
    for item_raw in as_list(v):
        if not isinstance(item_raw, dict):
            continue
        item = as_obj(item_raw)
        label = _str(item.get("label_zh"))
        summary = _str(item.get("summary_zh"))
        if not label or not summary:
            continue
        refs = as_list(item.get("phrase_refs"))
        out.append(VlogKeyThread(
            label_zh=label,
            summary_zh=summary,
            phrase_refs=[x for x in refs if isinstance(x, str)],
        ))
    return out


def _parse_refs(v: Any) -> list[VlogPhraseRef]:
    if not isinstance(v, list):
        return []
    out: list[VlogPhraseRef] = []
    for item_raw in as_list(v):
        if not isinstance(item_raw, dict):
            continue
        item = as_obj(item_raw)
        ref = _str(item.get("ref"))
        if not ref or ":" not in ref:
            continue
        clip_id, _, idx_str = ref.partition(":")
        try:
            idx = int(idx_str)
        except ValueError:
            continue
        out.append(VlogPhraseRef(
            clip_id=clip_id.strip(),
            phrase_index=idx,
            quote_excerpt=_str(item.get("excerpt")) or "",
            reason_zh=_str(item.get("reason_zh")) or "",
        ))
    return out
