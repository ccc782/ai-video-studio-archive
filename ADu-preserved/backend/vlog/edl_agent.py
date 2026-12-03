"""EDLAgent — per-scene take selection with word-snapped ranges.

Takes a skeleton + scene list (from NarrativeAgent) + all clips' phrases,
and fills in each scene's ``ranges[]`` — the actual source segments that
play in the cut. Output ranges' start/end are word-snapped to the nearest
ASR word boundary so the downstream renderer can produce clean cuts.

Plus per-scene editorial sugar: ``voiceover_line`` (recommended VO),
``overlays`` (花字), ``music_cue``, ``color_grade``, ``factual_corrections``.

Implementation note: we run the LLM ONE SCENE AT A TIME. Reasoning: each
scene only needs the candidate phrases inside its time budget — feeding the
agent all phrases for every scene would blow context and make it pick
sloppily. ~7s/scene at 14 scenes is still cheap (~$0.02 of LLM tokens).
"""

from __future__ import annotations

import logging
from typing import Any

from services.llm_service.llm_service import LLMService
from state.vlog_state import (
    VlogAuditRevision, VlogClip, VlogFactualCorrection, VlogGoal, VlogMusicCue,
    VlogOverlay, VlogPhrase, VlogRange, VlogScene, VlogSelectedTechnique,
    VlogTemplate, VlogWord,
)
from vlog import disfluency
from vlog._llm_utils import (
    VlogAgentError, as_list, as_obj, call_llm_with_retry,
)
from vlog.technique_library import get_technique

_logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = """You are a senior VLOG editor turning ONE scene into a director-grade shot list. You write at the depth a real cutter wants on day-of-edit: per-shot framing, music arc, caption design, narration paragraph.

You receive:
  • The scene's GOAL (one sentence — the function this scene must deliver)
  • The scene's tags (e.g. 笑点+文化梗 — shape your visual_note tone accordingly)
  • The scene's slot on the output timeline [in, out]
  • A pool of candidate phrases across all source clips, each with index, source_id, time bounds, speaker, gem_score, narrative_role, cleanup_directive, verbatim quote (and translation if non-primary).

OUTPUT — STRICT JSON object:
{
  "ranges": [
    {
      "source": str (clip id),
      "phrase_indexes": [int, ...],     // consecutive phrase indexes from the pool, contiguous within one source
      "role": "A_camera"|"reaction"|"cutaway"|"broll"|"insert",
      "reason": str,                    // 1 short sentence: why THIS take wins (clean delivery / only no-false-start / peak emotion). Avoid generic phrasing.
      "visual_note": str,               // DIRECTOR INSTRUCTION for this shot — concise (≤24 chars in primary language). Reference-script examples:
                                        //   "用堵车+雨刷+车流远景 1.5\" 开场，配呼吸感的环境音"
                                        //   "⭐ 节奏点：每说一个人，切一个人物特写 0.6\""
                                        //   "猫特写空镜，把节奏从'介绍人'切到'介绍家'"
                                        //   "3 个空镜，每个 ≤1.5\"，节奏渐慢，让 BGM 起来"
                                        //   "特写 + punch sound"
                                        // What to include: shot size (特写/远景/空镜) + transition style + sfx if any + pacing hint. Pin to THIS shot, not the scene as a whole.
      "is_killer_line": bool            // TRUE for the ONE line in the scene that's "本场最佳金句" — the line the editor should hold space around. At most ONE per scene; usually 0 for pure b-roll scenes.
    },
    ...
  ],
  "narration_suggestion": str | null,   // 2-3 sentence narration PARAGRAPH for this scene in primary language (NOT a single line — write what a voiceover would read over the cut). Reference-script example:
                                        //   "薇拉的爸妈已经在中国了。今天，是我的爸妈跟他们的第一次见面。我比他们紧张——两边人语言不通、菜系不通、退休年龄都不一样。一路堵车，我心里在想：'要是他们就这么坐下，第一句话该怎么说？'"
                                        // null for pure b-roll / silent transition scenes only. Otherwise write something — even imperfect narration is a better start than "(填空)".
  "music_note": str | null,             // Free-text scene music arc (≤40 chars). Examples: "静默 → 雨声/雨刷节奏 → 主标题处轻 BGM 起" / "切到温暖、轻快、有家庭感的钢琴 + 木吉他" / "BGM 转 lower-third 留白 1 拍"
  "subtitle_design_note": str | null,   // Free-text caption/title design intent (≤40 chars). Examples: "主标题压底：亲家见面 · 第一次" / "给每位首次出现的人物打下唇位字幕（堂姐妹 / 妹妹 / 阿杜爸 / 阿杜妈）" / "上下双语硬切字幕"
  "voiceover_line": str | null,         // Legacy single-line VO. Fill with the FIRST sentence of narration_suggestion for backward compat. null if narration_suggestion is null.
  "overlays": [
    {
      "text": str,
      "style": "title_main"|"subtitle"|"chyron"|"callout"|"correction_footnote",
      "start_in_scene_s": float,
      "duration_s": float,
      "anchor": "top"|"center"|"bottom_third"|"lower_third"|null
    }
  ],
  "music_cue": {
    "action": "start"|"continue"|"fade_out"|"silence",
    "mood": str,
    "start_in_scene_s": float,
    "fade_in_s": float|null,
    "fade_out_s": float|null
  } | null,
  "color_grade": "warm_cinematic"|"cool_zen"|"neutral_punch"|"none"|str|null,
  "factual_corrections": [
    { "claim_at_s": float, "issue": str, "correction": str, "suggest_overlay": bool }
  ],
  "applied_technique_ids": [str, ...]   // ids of the supplied techniques you ACTUALLY applied to this scene's cuts/visual_notes (subset of the IDs you were given). Empty array if none fit. Don't list a technique just because it was offered — list it only if your range picks / visual_notes reflect it.
}

HARD RULES:
  1. Only pick phrases from the pool. NEVER invent a source/time/phrase_index.
  2. ranges total runtime ≈ scene slot (±15%).
  3. Prefer high gem_score (4-5) when goal allows. cleanup_directive='delete' phrases are off-limits unless the goal needs them.
  4. Don't repeat the same phrase_index in two ranges.
  5. For b_roll-type scenes, return ranges with role='broll'/'cutaway' and narration_suggestion may still be filled (e.g. environmental description).
  6. ranges may interleave sources — A_camera + reaction shots feel more cinematic than long monologue blocks.
  7. Quote verbatim through phrase_indexes — never paraphrase. The renderer reads exact word boundaries.
  8. is_killer_line: the ONE "本场最佳金句" if there is one. Don't mark every emotional gem — be surgical. A scene can have zero killer lines.

QUALITY BAR FOR EDITORIAL FIELDS (these are what makes the script usable vs. an outline):
  • visual_note: must be ACTIONABLE on set / in NLE. "Establishing shot" is too vague. "三连切人脸特写 0.6\"" is good.
  • narration_suggestion: written in the host's voice — first person where natural, conversational, NOT corporate. Should sit on top of the cut like a confidant talking to camera.
  • music_note: arc-shaped ("静默 → 起 BGM → 推" beats single descriptors). One mood word + a transition direction.
  • subtitle_design_note: name placement, name treatment (lower-third / bottom-press), language stack (双语 / 单语).
  • factual_corrections: only when speaker states something verifiably wrong (year, statistic, name, location). Don't fabricate.

真剪辑师技法(来自人工方案,直接提质):
  • 笑点压腰法 — 笑点/反转的铺垫只留关键 1-2 词,落点(punchline)完整保留,落点后留 0.5-1s 静默/反应特写再切下一场。别把铺垫整段塞进来稀释笑点。
  • 翻译来回压缩 — 外语对白(薇拉)走"原语→翻译→反应"完整一轮即可;同一句来回翻译 ≥4 次的,压到最有眼神/最好笑的 2 次。
  • 保护清单(除非 goal 明确不要,否则必留):全片金句、反应镜/笑声(笑声本身就是一个 beat)、第一次体验镜(第一次见雪/第一次见牦牛)。这些优先于风景空镜。
  • is_killer_line + 静默重击 — 把本场最强金句/最大情绪 reveal 标 is_killer_line=true,并在 music_note 写"此处 BGM 静默重击 ~1.5s 只留现场声"(渲染器据 is_killer_line 执行硬静音)。
  • 价值落点结尾段(发现垃圾/怒怼这类):overlays 别用大花字色块压住人物原声字幕,留足原声空间(subtitle_design_note 写"纯字幕、不压花字");这种段落真实感 > 综艺感。

Do not explain. Do not include any text outside the JSON object."""


def run_edl(
    *,
    llm: LLMService,
    scene: VlogScene,
    clips: list[VlogClip],
    goal: VlogGoal,
    techniques: list[VlogSelectedTechnique] | None = None,
    audit_feedback: "VlogAuditRevision | None" = None,
    used_broll_clips: "set[str] | None" = None,
    model: str = "gemini-pro-latest",
) -> VlogScene:
    """Fill ``scene.ranges`` + editorial sugar based on candidate phrases.

    Returns a new VlogScene with ranges populated. Caller (handler) replaces
    the placeholder scene in ``edl.scenes`` with this result.

    ``techniques`` are the cut's globally-selected patterns; we filter to
    the ones applicable to THIS scene (global + matching act + matching
    scene_type) and inject them as constraints in the prompt. The agent
    fills ``applied_technique_ids`` to record which patterns it actually
    enacted on this scene.

    V3.5 · ``audit_feedback``: prior audit revision (3-axis scores +
    specific issues). When non-None, the same PREVIOUS REVIEW FEEDBACK
    block narrative_agent uses gets injected here so per-scene cuts
    address the auditor's complaints (e.g. mid-syllable cut at s04 →
    EDL agent should snap pad_in/pad_out to phrase boundaries this round).
    """
    pool_lines, pool_index = _build_phrase_pool(clips, scene, goal, used_broll_clips)
    # P0-V — clip-level visual context for clips that DO have speech (their
    # pool lines stay per-phrase; one compact visual line per clip tells the
    # agent what the camera actually shows so visual_note stops being
    # imagined). Silent clips already carry their visuals on BROLL entries.
    from vlog.visual_analysis_agent import render_visual_line
    visual_ctx = [
        f"  {c.id} {render_visual_line(c)}"
        for c in clips
        if c.phrases and c.visual is not None and render_visual_line(c)
    ][:40]
    if visual_ctx:
        pool_lines = (
            ["═══ SOURCE VISUALS (what the camera shows, per clip) ═══"]
            + visual_ctx
            + ["═══ CANDIDATE PHRASE POOL ═══"]
            + pool_lines
        )
    applicable_techs = _filter_applicable_techniques(scene, techniques or [])
    # V3 — pull template's rhythm rules + edl_prompt_addendum into the
    # per-scene prompt. EDLAgent is where word-level cut selection happens,
    # so this is the right place to enforce avg_cut_duration_sec and
    # cut_density_per_min as hard targets (Casey 30-second rule lives here).
    from vlog.template_library import get_template  # lazy
    template = get_template(goal.template_id) if goal.template_id else None
    is_chronological = (goal.narrative_mode or "chronological") == "chronological"
    user_prompt = _render_user_prompt(
        scene=scene, goal=goal, pool_lines=pool_lines,
        techniques=applicable_techs,
        template=template,
        is_chronological=is_chronological,
        audit_feedback=audit_feedback,
    )

    try:
        data = call_llm_with_retry(
            llm,
            system_prompt=_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            model=model,
            max_output_tokens=6000,
            expect="object",
        )
    except VlogAgentError as exc:
        _logger.warning("EDLAgent fallback for %s: %s", scene.id, exc)
        return scene  # caller can re-run

    ranges = _parse_ranges(data, pool_index)
    _enforce_one_killer_line(ranges)
    overlays = _parse_overlays(data)
    music = _parse_music(data)
    correctons = _parse_corrections(data)
    raw = as_obj(data)
    narration = _optional_str(raw.get("narration_suggestion"))
    vo_raw = _optional_str(raw.get("voiceover_line"))
    # Backfill legacy voiceover_line from narration's first sentence when
    # the agent only filled narration — keeps existing UI/exports working.
    if narration and not vo_raw:
        vo_raw = narration.split("。")[0].strip() + "。" if "。" in narration else narration
    music_note = _optional_str(raw.get("music_note"))
    subtitle_note = _optional_str(raw.get("subtitle_design_note"))
    grade = raw.get("color_grade")

    # Parse which of the applicable techniques the LLM said it actually
    # applied (returns by id). Validate against the input set so an LLM
    # can't fabricate a technique we didn't offer.
    applied_ids = _parse_applied_technique_ids(raw, applicable_techs)
    return VlogScene(
        id=scene.id,
        label_zh=scene.label_zh,
        type=scene.type,
        output_range_s=scene.output_range_s,
        ranges=ranges,
        voiceover_line=vo_raw,
        overlays=overlays,
        music_cue=music,
        color_grade=str(grade).strip() if isinstance(grade, str) and grade.strip() else None,
        pace=scene.pace,
        notes=scene.notes,
        factual_corrections=correctons,
        scene_goal=scene.scene_goal,
        scene_tags=list(scene.scene_tags),
        narration_suggestion=narration,
        music_note=music_note,
        subtitle_design_note=subtitle_note,
        applied_technique_ids=applied_ids,
    )


def _scene_act(scene: VlogScene) -> str | None:
    """Heuristic — first scene is HOOK, last is REFLECTION, others fall
    through act-name agnostic. EDLAgent doesn't know the skeleton, but
    we can map by scene_type for the common cases."""
    if scene.type == "cold_open":
        return "HOOK"
    if scene.type == "outro":
        return "REFLECTION"
    return None


def _filter_applicable_techniques(
    scene: VlogScene,
    techniques: list[VlogSelectedTechnique],
) -> list[VlogSelectedTechnique]:
    """Keep techniques whose scope matches this scene: global, matching
    act (via scene_type heuristic), or explicit scene:<id>."""
    act_hint = _scene_act(scene)
    out: list[VlogSelectedTechnique] = []
    for sel in techniques:
        if sel.scope == "global":
            out.append(sel)
            continue
        if sel.scope.startswith("scene:"):
            if sel.scope.split(":", 1)[1] == scene.id:
                out.append(sel)
            continue
        if sel.scope.startswith("act:"):
            sel_act = sel.scope.split(":", 1)[1]
            if act_hint and sel_act == act_hint:
                out.append(sel)
                continue
    # Also drop techniques whose compatible_scene_types excludes this scene.
    filtered: list[VlogSelectedTechnique] = []
    for sel in out:
        tech = get_technique(sel.technique_id)
        if tech is None:
            continue
        if tech.compatible_scene_types and scene.type not in tech.compatible_scene_types:
            continue
        filtered.append(sel)
    return filtered


def _parse_applied_technique_ids(
    raw: "dict[str, Any]",
    applicable: list[VlogSelectedTechnique],
) -> list[str]:
    """Read ``applied_technique_ids`` from LLM output, validate against
    the set we offered. Drop fabricated ids."""
    offered = {sel.technique_id for sel in applicable}
    out: list[str] = []
    seen: set[str] = set()
    for item in as_list(raw.get("applied_technique_ids")):
        if not isinstance(item, str):
            continue
        tid = item.strip()
        if tid and tid in offered and tid not in seen:
            seen.add(tid)
            out.append(tid)
    return out


def _enforce_one_killer_line(ranges: list[VlogRange]) -> None:
    """Cap killer_line flags to at most ONE per scene. If the agent flagged
    multiple, keep the highest gem_score. Prevents the badge from losing
    meaning when every gem becomes "the best line"."""
    killers = [(i, r) for i, r in enumerate(ranges) if r.is_killer_line]
    if len(killers) <= 1:
        return
    keep_idx = max(killers, key=lambda t: (t[1].gem_score, -t[0]))[0]
    for i, r in enumerate(ranges):
        if r.is_killer_line and i != keep_idx:
            r.is_killer_line = False


# ── Phrase pool construction ──────────────────────────────────────────────


def _build_phrase_pool(
    clips: list[VlogClip],
    scene: VlogScene,
    goal: VlogGoal,
    used_broll_clips: "set[str] | None" = None,
) -> tuple[list[str], dict[int, tuple[VlogClip, VlogPhrase]]]:
    """Render the candidate phrase pool as text lines + an index lookup.

    Heuristic: top gems first (score 4-5), then medium (3), capped by total
    phrase count to keep prompt within budget. The LLM only sees indexes it
    can reference — out-of-pool indexes are rejected at parse time.

    ``used_broll_clips``: clip ids whose SILENT b-roll was already consumed by
    earlier scenes this plan run. Such clips are dropped from THIS scene's
    silent-b-roll candidates so the same establishing/车载/河流 shot doesn't
    reappear in scene after scene (judge: 场次衔接 "素材重复 = 在填时长").
    Speech phrases are unaffected (different lines of one clip are fine; exact
    quote repeats are deduped downstream by ``_dedupe_scene_ranges``). A
    safety floor keeps ≥6 silent entries even if it means readmitting used
    clips, so a b-roll-heavy scene never starves.
    """
    used_broll = used_broll_clips or set()
    candidates: list[tuple[int, VlogClip, VlogPhrase]] = []
    cursor = 0
    for clip in clips:
        for phrase in clip.phrases:
            score = phrase.gem_score or 0
            # Skip dead-air or score-1 phrases for talking_head scenes; b-roll
            # scenes get them all so cutaways aren't filtered out.
            if scene.type not in ("b_roll", "cutaway") and score == 1:
                continue
            candidates.append((cursor, clip, phrase))
            cursor += 1

    # Sort by gem_score desc for prompt prominence; keep original index.
    candidates.sort(key=lambda t: -(t[2].gem_score or 0))

    cap = 200  # keep prompt bounded
    pool = candidates[:cap]
    lines: list[str] = []
    index: dict[int, tuple[VlogClip, VlogPhrase]] = {}
    for idx, clip, phrase in pool:
        star = ""
        if phrase.gem_score and phrase.gem_score >= 4:
            star = " " + ("⭐" * (phrase.gem_score - 3))
        beat = f" beat={phrase.beat_hint}" if phrase.beat_hint else ""
        lines.append(
            f"[{idx}] src={clip.id} [{phrase.start:07.3f}-{phrase.end:07.3f}] "
            f"{phrase.speaker}{beat}{star}: {phrase.text}"
        )
        index[idx] = (clip, phrase)

    # P0-V (2026-06) — SILENT clips enter the pool through their visual
    # profile. Before this, clips with no speech (45% of a real shoot) had
    # zero pool entries — the agent structurally COULD NOT pick them as
    # b-roll/cutaways. Each silent clip contributes windows around its
    # visual highlights (or the clip head when none) as synthetic
    # zero-text phrases; ``_parse_ranges`` handles them unchanged
    # (quote_verbatim ends up empty, role=broll per the LLM's pick).
    cursor = max(index.keys(), default=-1) + 1
    visual_entries = 0
    # Two passes: fresh (un-reused) silent clips first; reused ones only get
    # readmitted in pass 2 if pass 1 left fewer than _BROLL_FLOOR entries.
    _BROLL_FLOOR = 6
    silent_clips = [c for c in clips if not c.phrases]
    fresh = [c for c in silent_clips if c.id not in used_broll]
    stale = [c for c in silent_clips if c.id in used_broll]
    for pass_clips in (fresh, stale):
        if pass_clips is stale and visual_entries >= _BROLL_FLOOR:
            break  # enough fresh b-roll — don't readmit reused shots
        for clip in pass_clips:
            v = clip.visual
            if v is None or clip.duration_s <= 0.3:
                continue
            if "accidental" in v.quality_flags:
                continue  # pocket shots never belong in the pool
            if visual_entries >= 80:
                break  # prompt budget — favor speech + earliest silent clips
            warn = ""
            bad = [f for f in v.quality_flags
                   if f in ("blur", "shake", "overexposed", "underexposed", "obstructed")]
            if bad:
                warn = " ⚠" + ",".join(bad)
            windows: list[tuple[float, float]] = []
            for h in v.highlight_ts[:2]:
                ws = max(0.0, h - 1.0)
                windows.append((ws, min(clip.duration_s, ws + 4.0)))
            if not windows:
                windows.append((0.0, min(clip.duration_s, 6.0)))
            desc = " · ".join(x for x in (v.shot_type, v.visual_summary) if x)
            for ws, we in windows:
                if we - ws < 0.4:
                    continue
                synthetic = VlogPhrase(start=ws, end=we, speaker="BROLL", text="")
                lines.append(
                    f"[{cursor}] src={clip.id} [{ws:07.3f}-{we:07.3f}] "
                    f"BROLL{warn}: {desc or '(silent footage)'}"
                )
                index[cursor] = (clip, synthetic)
                cursor += 1
                visual_entries += 1
    return lines, index


# ── Parsing helpers ───────────────────────────────────────────────────────


def _parse_ranges(
    data: Any,
    pool: dict[int, tuple[VlogClip, VlogPhrase]],
) -> list[VlogRange]:
    if not isinstance(data, dict):
        return []
    raw = as_obj(data).get("ranges")
    if not isinstance(raw, list):
        return []
    out: list[VlogRange] = []
    used: set[int] = set()
    for r in as_list(raw):
        if not isinstance(r, dict):
            continue
        r = as_obj(r)
        src = str(r.get("source", "")).strip()
        indexes = r.get("phrase_indexes")
        if not src or not isinstance(indexes, list):
            continue
        # Resolve contiguous phrase range within one source clip.
        clip_phrases: list[VlogPhrase] = []
        clip: VlogClip | None = None
        for ix in as_list(indexes):
            if not isinstance(ix, int) or ix not in pool or ix in used:
                continue
            c, p = pool[ix]
            if c.id != src:
                continue
            clip = c
            clip_phrases.append(p)
            used.add(ix)
        if not clip or not clip_phrases:
            continue
        clip_phrases.sort(key=lambda p: p.start)
        # Word-snap: pull the first phrase's word_start and the last phrase's word_end.
        start = _word_snap_start(clip, clip_phrases[0])
        end = _word_snap_end(clip, clip_phrases[-1])
        if end <= start:
            continue
        # Concatenate verbatim + translation. Translation joins only the
        # phrases whose source language differs from the cut's primary
        # language; the verbatim text preserves every phrase regardless of
        # language. Read both ``translation`` (new) and ``translation_zh``
        # (legacy) for backward-compat on older project.json data.
        verbatim = " ".join(p.text for p in clip_phrases).strip()
        translated_parts = [
            (p.translation or p.translation_zh)
            for p in clip_phrases
            if (p.translation or p.translation_zh)
        ]
        joined_translation = " ".join(t for t in translated_parts if t).strip() or None
        # If a *mix* of primary-lang and non-primary phrases got concatenated,
        # fall back to joining verbatim for the primary-lang ones so the
        # translation row reads coherently rather than dropping chunks.
        if translated_parts and len(translated_parts) < len(clip_phrases):
            joined_translation = " ".join(
                ((p.translation or p.translation_zh) or p.text) for p in clip_phrases
            ).strip()

        # Choose the most-actionable cleanup_directive from the constituent
        # phrases. "delete" wins (it's the strongest signal); then any
        # non-keep_full directive; otherwise None.
        directive = None
        for p in clip_phrases:
            if p.cleanup_directive == "delete":
                directive = "delete"
                break
            if p.cleanup_directive and p.cleanup_directive != "keep_full":
                directive = p.cleanup_directive
        out.append(VlogRange(
            source=clip.id,
            start=round(start, 3),
            end=round(end, 3),
            role=str(r.get("role", "A_camera")).strip() or "A_camera",
            quote_verbatim=verbatim,
            quote_translation=joined_translation,
            speaker=clip_phrases[0].speaker,
            audio_event=clip_phrases[0].audio_event,
            gem_score=max((p.gem_score or 3) for p in clip_phrases),
            reason=str(r.get("reason", "")).strip(),
            cleanup_directive=directive,
            visual_note=_optional_str(r.get("visual_note")),
            is_killer_line=bool(r.get("is_killer_line", False)),
        ))
    return out


def _word_snap_start(clip: VlogClip, phrase: VlogPhrase) -> float:
    """G7 去口水 + G2 词边界吸附:跳过句首水词(嗯/那个/um…),吸到首个实词
    并前留呼吸 padding。无词级时间戳时退化为 phrase.start(原行为)。
    """
    _ = clip  # reserved for future per-clip word lookup
    return disfluency.snap_start(phrase.words, float(phrase.start))


def _word_snap_end(clip: VlogClip, phrase: VlogPhrase) -> float:
    """G7 去口水 + G2:跳过句尾水词(对吧/你知道/uh…),吸到末个实词并后留余韵。"""
    _ = clip
    return disfluency.snap_end(phrase.words, float(phrase.end))


def _parse_overlays(data: Any) -> list[VlogOverlay]:
    if not isinstance(data, dict):
        return []
    raw = as_obj(data).get("overlays")
    if not isinstance(raw, list):
        return []
    out: list[VlogOverlay] = []
    for o in as_list(raw):
        if not isinstance(o, dict):
            continue
        o = as_obj(o)
        text = str(o.get("text", "")).strip()
        if not text:
            continue
        out.append(VlogOverlay(
            text=text,
            style=str(o.get("style", "subtitle")).strip(),
            start_in_scene_s=_safe_float(o.get("start_in_scene_s"), 0.0),
            duration_s=_safe_float(o.get("duration_s"), 2.0),
            anchor=_optional_str(o.get("anchor")),
        ))
    return out


def _parse_music(data: Any) -> VlogMusicCue | None:
    if not isinstance(data, dict):
        return None
    cue = as_obj(data).get("music_cue")
    if not isinstance(cue, dict):
        return None
    raw = as_obj(cue)
    action = str(raw.get("action", "")).strip()
    if action not in ("start", "continue", "fade_out", "silence"):
        return None
    return VlogMusicCue(
        action=action,
        mood=str(raw.get("mood", "")).strip(),
        start_in_scene_s=_safe_float(raw.get("start_in_scene_s"), 0.0),
        fade_in_s=_optional_float(raw.get("fade_in_s")),
        fade_out_s=_optional_float(raw.get("fade_out_s")),
    )


def _parse_corrections(data: Any) -> list[VlogFactualCorrection]:
    if not isinstance(data, dict):
        return []
    raw = as_obj(data).get("factual_corrections")
    if not isinstance(raw, list):
        return []
    out: list[VlogFactualCorrection] = []
    for c in as_list(raw):
        if not isinstance(c, dict):
            continue
        c = as_obj(c)
        issue = str(c.get("issue", "")).strip()
        corr = str(c.get("correction", "")).strip()
        if not issue or not corr:
            continue
        out.append(VlogFactualCorrection(
            claim_at_s=_safe_float(c.get("claim_at_s"), 0.0),
            issue=issue,
            correction=corr,
            suggest_overlay=bool(c.get("suggest_overlay", True)),
        ))
    return out


def _safe_float(v: object, default: float) -> float:
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return float(v)
    if isinstance(v, str):
        try:
            return float(v)
        except ValueError:
            return default
    return default


def _optional_float(v: object) -> float | None:
    if v is None:
        return None
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return float(v)
    if isinstance(v, str):
        try:
            return float(v)
        except ValueError:
            return None
    return None


def _optional_str(v: object) -> str | None:
    if isinstance(v, str) and v.strip():
        return v.strip()
    return None


def _render_user_prompt(
    *,
    scene: VlogScene,
    goal: VlogGoal,
    pool_lines: list[str],
    techniques: list[VlogSelectedTechnique] | None = None,
    template: VlogTemplate | None = None,
    is_chronological: bool = True,
    audit_feedback: VlogAuditRevision | None = None,
) -> str:
    goal_line = scene.scene_goal or scene.notes or "(unspecified)"
    tags_line = ", ".join(scene.scene_tags) if scene.scene_tags else "(none)"
    head: list[str] = []
    # V3.5 · retry-with-feedback block goes ABOVE rhythm rules so the LLM
    # sees the auditor's previous complaints before any new directive.
    # Imported here to keep the formatting shared with narrative_agent —
    # if the rubric block grows new fields, both surfaces update together.
    if audit_feedback is not None:
        from vlog.narrative_agent import (
            _format_audit_feedback_block,  # pyright: ignore[reportPrivateUsage]
        )
        head.extend(_format_audit_feedback_block(audit_feedback))
        head.append("")
    # V3 — template's rhythm + chronological lock-in. EDL agent enforces
    # the avg_cut_duration / cut_density / subtitle_density as hard
    # targets per scene.
    if template is not None:
        slot_duration = max(0.001, scene.output_range_s[1] - scene.output_range_s[0])
        target_cut_count = int(round(slot_duration * template.cut_density_per_min / 60.0))
        head.append("═══ TEMPLATE RHYTHM RULES ═══")
        head.append(
            f"Template: {template.label_zh} ({template.id})"
        )
        head.append(
            f"Required cut rhythm for this scene: ~{target_cut_count} ranges total "
            f"(scene = {slot_duration:.1f}s × {template.cut_density_per_min} cuts/min target)"
        )
        head.append(
            f"Per-range duration band: {template.avg_cut_duration_sec[0]:.1f}s "
            f"to {template.avg_cut_duration_sec[1]:.1f}s — keep your range[].end - "
            f"range[].start INSIDE this band."
        )
        head.append(
            f"BGM beat-lock target: {template.music_beat_lock_ratio:.0%} of ranges "
            f"should sit on a musical beat anchor (downbeat preferred)."
        )
        head.append(
            f"Subtitle density: {template.subtitle_density} — "
            + {
                "sparse": "≤1 subtitle line per 8-10s, one short sentence per beat",
                "normal": "1 subtitle line per range, full sentence",
                "burst": "every 1-2s a punchy caption with keyword highlights",
            }.get(template.subtitle_density, "1 line per range")
        )
        head.append(f"Narration mode: {template.narration_mode}")
        if template.forbidden_techniques:
            head.append(
                "FORBIDDEN techniques (do NOT enact even if instructed elsewhere): "
                + ", ".join(template.forbidden_techniques)
            )
        if is_chronological:
            head.append(
                "CHRONOLOGICAL MODE — each source clip MAY APPEAR AT MOST ONCE "
                "across the whole cut (and at most ONCE in this scene's ranges). "
                "Do NOT use the same clip_id + overlapping time window twice."
            )
        if template.edl_prompt_addendum:
            head.append("")
            head.append("Template EDL philosophy:")
            head.append(template.edl_prompt_addendum)
        head.append("═══ END TEMPLATE RHYTHM RULES ═══")
        head.append("")
    head.extend([
        f"Scene: {scene.id} — {scene.label_zh} ({scene.type})",
        f"Slot on output timeline: [{scene.output_range_s[0]:.2f}, {scene.output_range_s[1]:.2f}] (= {scene.output_range_s[1] - scene.output_range_s[0]:.2f}s)",
        f"Pace: {scene.pace}",
        f"SCENE GOAL (deliver this): {goal_line}",
        f"Scene tags: {tags_line}",
        f"Theme: {goal.theme or '(unspecified)'}    Tone: {goal.tone or '(unspecified)'}",
        f"Primary language: {goal.primary_language}",
    ])
    if goal.cast:
        head.append("Cast (use these names in narration_suggestion):")
        for c in goal.cast:
            head.append(f"  • {c.get('role', '?')} = {c.get('name', '?')}")
    if techniques:
        head.append("")
        head.append("APPLICABLE EDITING TECHNIQUES for this scene (apply where they fit; record which you actually applied in applied_technique_ids):")
        for sel in techniques:
            tech = get_technique(sel.technique_id)
            if tech is None:
                continue
            head.append(
                f"  • [{tech.id}] {tech.label_zh} ({tech.label_en}): {tech.prompt_snippet}"
            )
            head.append(f"      how: {tech.how_to_execute}")
            if sel.rationale_zh:
                head.append(f"      rationale: {sel.rationale_zh}")
    head.append("")
    head.append("Candidate phrase pool (top-scored first):")
    return "\n".join(head + pool_lines)


# ── Used by VlogWord export (currently unused; keeps import surface stable) ──
__all__ = ["run_edl", "VlogWord"]
