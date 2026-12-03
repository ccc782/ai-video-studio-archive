"""Convert a VlogEDL into a human-readable markdown script.

Output shape is intentionally close to the reference HTML the user pointed
us at (薇拉爸妈4·乐山一日 — 剪辑脚本)::

  SCENE 02 教爸爸拜佛
  温情 笑点    1:30 – 2:20 · 50"
  # | 原素材 · 时码 | 内容 / 镜头 | 剪辑备注
  1 | 主 #36 00:02:11 | 薇拉解释... | (none)

  推荐旁白 ...
  音乐 Scene 1 延续 → 在爸爸合十处淡出
  花字 "爸爸 · 第一次拜佛 第 1 课"

Plus header (theme, target length, cast), skeleton ribbon, audit summary,
and alt-cuts appendix. Everything is just markdown — the frontend can
render with any markdown engine; on disk we keep it editable.
"""

from __future__ import annotations

from state.vlog_state import (
    VlogAltCut, VlogEDL, VlogGoal, VlogRange, VlogScene, VlogSourceSummary,
)
from vlog.technique_library import get_technique


def edl_to_markdown(edl: VlogEDL) -> str:
    """Render the EDL as a markdown script for human review.

    The output is human-editable but ALSO acts as a fallback export when the
    user wants to share the plan without using the timeline editor.
    """
    blocks: list[str] = []
    blocks.append(_render_header(edl.goal))
    blocks.append(_render_skeleton_ribbon(edl))
    if edl.techniques:
        blocks.append(_render_techniques(edl))
    if edl.insight is not None:
        blocks.append(_render_insight(edl))
    blocks.append("")
    for scene in edl.scenes:
        blocks.append(_render_scene(scene, edl.sources))
    if edl.cleanup_log or edl.character_arcs:
        blocks.append(_render_audit(edl))
    if edl.alt_cuts:
        blocks.append(_render_alt_cuts(edl.alt_cuts))
    return "\n\n".join(b for b in blocks if b.strip())


def _render_techniques(edl: VlogEDL) -> str:
    """Cut-wide editing patterns picked by TechniqueSelectorAgent. Each
    line: name (Chinese + English) + scope + rationale."""
    out = ["## 🎬 本片采用的剪辑手法"]
    for sel in edl.techniques:
        tech = get_technique(sel.technique_id)
        if tech is None:
            continue
        scope_label = sel.scope if sel.scope != "global" else "全片"
        out.append(
            f"- **{tech.label_zh}** _{tech.label_en}_ · `{scope_label}`"
        )
        if sel.rationale_zh:
            out.append(f"  - {sel.rationale_zh}")
        out.append(f"  - _执行_：{tech.how_to_execute}")
    return "\n".join(out)


def _render_insight(edl: VlogEDL) -> str:
    """Top-of-script content audit block — emotional core + narrative
    strategy + hidden punchlines + concrete cleanup counts. Mirrors the
    reference HTML's 📝 内容审计 block."""
    ins = edl.insight
    if ins is None:
        return ""
    out = ["## 📝 内容审计"]
    if ins.summary_zh:
        out.append(ins.summary_zh)
    if ins.narrative_strategy:
        out.append("")
        out.append(f"**叙事策略**：{ins.narrative_strategy}")
    if ins.emotional_core_top3:
        out.append("")
        out.append("### ⭐⭐⭐ 情感核心")
        for r in ins.emotional_core_top3:
            excerpt = (r.quote_excerpt or "").strip()
            reason = (r.reason_zh or "").strip()
            out.append(
                f"- _{r.clip_id}#{r.phrase_index}_ — "
                f"{('「' + excerpt + '」') if excerpt else ''}"
                f"{('  · ' + reason) if reason else ''}"
            )
    if ins.hidden_punchlines:
        out.append("")
        out.append("### 🎭 隐藏笑点")
        for r in ins.hidden_punchlines:
            excerpt = (r.quote_excerpt or "").strip()
            reason = (r.reason_zh or "").strip()
            out.append(
                f"- _{r.clip_id}#{r.phrase_index}_ — "
                f"{('「' + excerpt + '」') if excerpt else ''}"
                f"{('  · ' + reason) if reason else ''}"
            )
    if ins.cleanup_concrete:
        out.append("")
        out.append("### ✂️ 清理建议（具体计数）")
        for line in ins.cleanup_concrete:
            out.append(f"- {line}")
    return "\n".join(out)


def _render_header(goal: VlogGoal) -> str:
    out = [
        f"# {goal.theme or '未命名 VLOG'} — 剪辑脚本",
        "",
        f"- 目标时长 {_fmt_clock(goal.target_length_s_min)} – {_fmt_clock(goal.target_length_s_max)}",
        f"- 平台 {goal.platform} · 比例 {goal.aspect} · 基调 {goal.tone or '(未指定)'}",
    ]
    if goal.shoot_date:
        out.append(f"- 拍摄日 {goal.shoot_date}")
    if goal.cast:
        cast_line = "、".join(
            f"{c.get('name', '?')}（{c.get('role', '?')}）" for c in goal.cast
        )
        out.append(f"- 人物 {cast_line}")
    if goal.must_keep:
        out.append("- 必须保留：" + " / ".join(goal.must_keep))
    if goal.must_cut:
        out.append("- 必须删除：" + " / ".join(goal.must_cut))
    return "\n".join(out)


def _render_skeleton_ribbon(edl: VlogEDL) -> str:
    if not edl.skeleton:
        return ""
    lines = ["## 叙事骨架"]
    for blk in edl.skeleton:
        lines.append(
            f"- **{blk.act}** {blk.label_zh}  "
            f"`{_fmt_clock(blk.output_range_s[0])} – {_fmt_clock(blk.output_range_s[1])}`  "
            f"_{', '.join(blk.scene_ids) or '(无场景)'}_"
        )
    return "\n".join(lines)


def _render_scene(scene: VlogScene, sources: dict[str, VlogSourceSummary]) -> str:
    in_s, out_s = scene.output_range_s
    dur = max(0.0, out_s - in_s)
    tag_chips = (" " + " ".join(f"`{t}`" for t in scene.scene_tags)) if scene.scene_tags else ""
    title = f"## SCENE {scene.id.upper()} · {scene.label_zh}{tag_chips}"
    # Applied techniques as a discrete line below the title so the editor
    # sees "this is the 翻译来回 + 反应镜节奏 scene" at a glance.
    technique_line = ""
    if scene.applied_technique_ids:
        bits: list[str] = []
        for tid in scene.applied_technique_ids:
            t = get_technique(tid)
            if t is not None:
                bits.append(f"🎬 {t.label_zh}")
        if bits:
            technique_line = "\n_" + " · ".join(bits) + "_"
    head = (
        f"_{scene.type} · pace {scene.pace}_  "
        f"`{_fmt_clock(in_s)} – {_fmt_clock(out_s)}` · {_fmt_dur(dur)}"
    )
    goal_text = scene.scene_goal or scene.notes
    goal_line = f"\n> 🎯 **场景目标**：{goal_text}" if goal_text else ""
    rows = ["", "| # | 原素材 · 时码 | 内容 / 镜头 | 剪辑备注 |", "|---|---|---|---|"]
    for i, r in enumerate(scene.ranges, start=1):
        rows.append(_render_range_row(i, r, sources))
    if not scene.ranges:
        rows.append("| - | _no ranges_ | _scene 待编辑_ | - |")
    extras: list[str] = []
    narration = scene.narration_suggestion or scene.voiceover_line
    if narration:
        extras.append(f"**推荐旁白**：\n\n> {narration}")
    if scene.music_note or scene.music_cue:
        bits: list[str] = []
        if scene.music_note:
            bits.append(scene.music_note)
        if scene.music_cue:
            mc = scene.music_cue
            cue_bits: list[str] = []
            if mc.action:
                cue_bits.append(mc.action)
            if mc.mood:
                cue_bits.append(mc.mood)
            if mc.fade_in_s:
                cue_bits.append(f"fade-in {mc.fade_in_s:.1f}s")
            if mc.fade_out_s:
                cue_bits.append(f"fade-out {mc.fade_out_s:.1f}s")
            if cue_bits:
                bits.append("(" + " · ".join(cue_bits) + ")")
        extras.append("**🎵 音乐**：" + " ".join(bits))
    if scene.subtitle_design_note:
        extras.append(f"**🎬 花字 / 字幕**：{scene.subtitle_design_note}")
    if scene.overlays:
        ov_lines = [
            f"- ({_fmt_dur(o.duration_s)}, @{o.start_in_scene_s:.1f}s, {o.style}) 「{o.text}」"
            for o in scene.overlays
        ]
        extras.append("**花字 cue**\n" + "\n".join(ov_lines))
    if scene.color_grade:
        extras.append(f"**调色**：{scene.color_grade}")
    if scene.factual_corrections:
        for fc in scene.factual_corrections:
            extras.append(
                f"⚠ 事实订正 @{fc.claim_at_s:.1f}s: {fc.issue} → {fc.correction}"
                + ("（建议加订正小字）" if fc.suggest_overlay else "")
            )
    return "\n".join([title + technique_line, head + goal_line, *rows, "", *extras])


def _render_range_row(i: int, r: VlogRange, sources: dict[str, VlogSourceSummary]) -> str:
    src_obj = sources.get(r.source)
    src_label = src_obj.label if src_obj else r.source
    quote = (r.quote_verbatim or "").replace("|", "/")
    if len(quote) > 120:
        quote = quote[:117] + "..."
    # ⭐ stars for gem_score ≥4. Killer line gets ⭐⭐⭐ prefix + bold quote.
    star = "⭐" * max(0, (r.gem_score or 3) - 2)
    killer_prefix = "⭐⭐⭐ " if r.is_killer_line else ""
    quote_display = f"**{quote}**" if r.is_killer_line else quote
    # Translation under the verbatim line if non-primary speaker.
    translation = r.quote_translation or r.quote_translation_zh
    if translation and translation.strip() and translation.strip() != quote.strip():
        quote_display += f"<br/>_译：{translation.replace('|', '/')}_"
    # Visual note + reason in the right column, each on its own line.
    notes_bits: list[str] = []
    if r.visual_note:
        notes_bits.append(f"📍 {r.visual_note.replace('|', '/')}")
    if r.reason:
        notes_bits.append(r.reason.replace("|", "/"))
    if r.cleanup_directive and r.cleanup_directive != "keep_full":
        notes_bits.append(f"_directive: {r.cleanup_directive}_")
    notes = "<br/>".join(notes_bits)
    # Editor-display number — killer line marked.
    idx_display = f"{i} ⭐" if r.is_killer_line else str(i)
    return (
        f"| {idx_display} | {src_label} `{_fmt_seconds(r.start)}-{_fmt_seconds(r.end)}` | "
        f"{killer_prefix}{quote_display} {star} | {notes} |"
    )


def _render_audit(edl: VlogEDL) -> str:
    out = ["## 审计修订"]
    if edl.audit_revision_log:
        latest = edl.audit_revision_log[-1]
        out.append(f"_v{latest.version}_ · {latest.summary}")
    if edl.cleanup_log:
        out.append("\n### 调整建议")
        for c in edl.cleanup_log:
            out.append(f"- **{c.type}** ({c.anchor_source}@{c.anchor_time_s:.1f}s) {c.reason}")
    if edl.character_arcs:
        out.append("\n### 角色弧线")
        for a in edl.character_arcs:
            out.append(
                f"- **{a.person}** — {a.arc_zh}  "
                f"({', '.join(a.key_scene_ids) or '无关联场景'})"
            )
    return "\n".join(out)


def _render_alt_cuts(alt_cuts: list[VlogAltCut]) -> str:
    out = ["## Alt-Cut 候选"]
    for a in alt_cuts:
        out.append(
            f"### {a.label_zh} · {a.target_length_s}s `{a.target_platform} {a.target_aspect}`"
        )
        out.append(f"_workload: {a.workload_est}_")
        out.append(f"**Pitch**：{a.pitch}")
        if a.scenes:
            out.append("")
            out.append("| 场景 | 时段 | 引文 |")
            out.append("|---|---|---|")
            for s in a.scenes:
                ranges_quote = " / ".join(
                    (r.quote_verbatim or "")[:40] for r in s.ranges
                ) or "_未填_"
                out.append(
                    f"| {s.label_zh or s.id} | "
                    f"`{_fmt_clock(s.output_range_s[0])}-{_fmt_clock(s.output_range_s[1])}` | "
                    f"{ranges_quote} |"
                )
        out.append("")
    return "\n".join(out)


def _fmt_clock(seconds: float) -> str:
    s = max(0, int(round(seconds)))
    m, sec = divmod(s, 60)
    return f"{m}:{sec:02d}"


def _fmt_seconds(seconds: float) -> str:
    return f"{seconds:.2f}"


def _fmt_dur(seconds: float) -> str:
    if seconds >= 60:
        return _fmt_clock(seconds)
    return f"{seconds:.1f}\""
