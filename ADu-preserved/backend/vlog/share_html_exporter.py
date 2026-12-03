"""Render a VlogEDL into a standalone, self-contained HTML "剪辑脚本" page.

Design upgraded (2026-06-14) to the reference at
``adudir.com/cut/claude/cx01-yingxiu-guergou/script-claude.html``: warm-paper
layout with a sticky sidebar nav, narrative arc bar + timeline strip, rich
per-scene shot tables, music 5-dim table, b-roll library, 爆款选题 candidates,
结构化二剪 angles, 舍弃片段, 交付选项, and a content-audit block — all driven by
the EDL data, omitting sections that have no data.

Constraints vs the reference:
  · **No JavaScript.** The page is served from the adudir.com origin under a
    strict ``script-src``-free CSP, so we can't ship the reference's theme
    toggle / scroll-spy / checkboxes / EDL-copy. We replicate the LOOK and all
    CONTENT in pure CSS: auto light/dark via ``prefers-color-scheme``,
    anchor-link sidebar nav, CSS ``:hover`` tooltips on the timeline.
  · Everything is inline CSS + escaped text — safe to host publicly.
"""

from __future__ import annotations

import html
from state.vlog_state import (
    VlogClip, VlogEDL, VlogGoal, VlogPhraseRef, VlogRange, VlogScene,
    VlogSourceSummary,
)
from vlog.technique_library import get_technique

_Sources = dict[str, VlogSourceSummary]


def edl_to_share_html(
    edl: VlogEDL, *, clips: list[VlogClip] | None = None, generated_label: str = "",
) -> str:
    g = edl.goal
    theme = esc(g.theme or "未命名 VLOG")
    nav = _sidebar(edl, clips or [])
    body_sections: list[str] = [
        _header(edl, g),
        _arc_and_timeline(edl),
        _bao(edl),            # 🔥 爆款选题候选
        _intro(),             # 📌 这是什么 / 💡 为什么二剪
        _threads(edl),        # 结构化二剪 · N 种打开方式
        _insight(edl),        # 📝 内容审计
        _techniques(edl),     # 🎬 剪辑手法
        _scenes(edl),         # 分场脚本
        _music_table(edl),    # 🎵 配乐
        _broll(clips or []),  # 📷 空镜素材库
        _subtitle_spec(g),    # ✏️ 字幕规格
        _skip(edl),           # 舍弃片段
        _audit(edl),          # 审计 / 角色弧线
        _delivery(edl),       # 交付选项
    ]
    main = "\n".join(s for s in body_sections if s.strip())
    footer = (
        '<footer class="foot"><span class="brand">由 ADu Director 生成</span>'
        + (f' · {esc(generated_label)}' if generated_label else "")
        + " · 这是一个公开分享链接，任何拿到链接的人都能查看，注意隐私</footer>"
    )
    body = (
        '<div class="app">'
        f'<aside class="sidebar">{nav}</aside>'
        f'<main class="main">{main}{footer}</main>'
        "</div>"
    )
    return _SHELL.format(title=theme + " — 剪辑脚本", css=_CSS, body=body)


# ── escaping ─────────────────────────────────────────────────────────────────

def esc(s: object) -> str:
    return html.escape(str(s if s is not None else ""), quote=True)


# ── tag color families (mirror the reference's semantic palette) ──────────────

def _tag_class(tag: str) -> str:
    t = str(tag)
    if any(k in t for k in ("温情", "情感", "暖")):
        return "tag-warm"
    if any(k in t for k in ("笑", "反差", "梗")):
        return "tag-laugh"
    if any(k in t for k in ("钩子", "hook", "开场")):
        return "tag-hook"
    if any(k in t for k in ("静默", "收尾", "结尾", "outro")):
        return "tag-end"
    if any(k in t for k in ("知识", "文化", "见面", "节奏", "转场")):
        return "tag-scene"
    return "tag-quiet"


_ARC_CLASS = ["arc-c1", "arc-c2", "arc-c3", "arc-c4", "arc-c5"]


# ── sidebar nav ───────────────────────────────────────────────────────────────

def _sidebar(edl: VlogEDL, clips: list[VlogClip]) -> str:
    out = ['<div class="brand-row"><span class="brand">ADu Director</span><span class="brand-sub">剪辑脚本</span></div>']
    if edl.scenes:
        out.append('<div class="sidebar-title">场次</div><ul class="nav-list">')
        for i, s in enumerate(edl.scenes, 1):
            out.append(
                f'<li class="nav-item"><a href="#s-{esc(s.id)}">'
                f'<span class="nav-num">{i:02d}</span>{esc(s.label_zh or s.id)}</a></li>'
            )
        out.append("</ul>")
    # Section anchors — only list the ones we'll actually render.
    secs: list[tuple[str, str]] = []
    if edl.alt_cuts:
        secs.append(("sec-bao", "🔥 爆款选题"))
    if edl.insight and edl.insight.key_threads:
        secs.append(("sec-recut", "结构化二剪"))
    if edl.insight:
        secs.append(("sec-audit", "📝 内容审计"))
    if any(s.music_cue or s.music_note for s in edl.scenes):
        secs.append(("sec-music", "🎵 配乐"))
    if any(c.visual and (c.visual.visual_summary or c.visual.shot_type) for c in clips):
        secs.append(("sec-broll", "📷 空镜库"))
    secs.append(("sec-subtitle", "✏️ 字幕规格"))
    if (edl.insight and edl.insight.delete_candidates) or edl.cleanup_log:
        secs.append(("sec-skip", "舍弃片段"))
    secs.append(("sec-delivery", "交付选项"))
    if secs:
        out.append('<div class="sidebar-title">章节</div><ul class="nav-list">')
        for anchor, label in secs:
            out.append(f'<li class="nav-item"><a href="#{anchor}">{esc(label)}</a></li>')
        out.append("</ul>")
    return "".join(out)


# ── header + meta ─────────────────────────────────────────────────────────────

def _header(edl: VlogEDL, g: VlogGoal) -> str:
    meta: list[str] = [
        f'<span>🎯 <b>{_clock(g.target_length_s_min)}–{_clock(g.target_length_s_max)}</b></span>',
        f'<span>📱 <b>{esc(g.platform)}</b></span>',
        f'<span>🖼 <b>{esc(g.aspect)}</b></span>',
    ]
    if g.tone:
        meta.append(f'<span>🎨 <b>{esc(g.tone)}</b></span>')
    if g.shoot_date:
        meta.append(f'<span>📅 <b>{esc(g.shoot_date)}</b></span>')
    n_cuts = sum(len(s.ranges) for s in edl.scenes)
    meta.append(f'<span>✂️ <b>{len(edl.scenes)}</b> 场 · <b>{n_cuts}</b> 切</span>')
    if g.cast:
        cast = "、".join(f'{esc(c.get("name", "?"))}（{esc(c.get("role", "?"))}）' for c in g.cast)
        meta.append(f'<span>👥 {cast}</span>')
    return (
        '<header class="header">'
        '<div class="header-eyebrow">剪辑脚本 · EDITING SCRIPT</div>'
        f'<h1>{esc(g.theme or "未命名 VLOG")}</h1>'
        f'<div class="header-meta">{"".join(meta)}</div>'
        '</header>'
    )


# ── narrative arc bar + proportional timeline strip ──────────────────────────

def _arc_and_timeline(edl: VlogEDL) -> str:
    if not edl.skeleton:
        return ""
    total = max((b.output_range_s[1] for b in edl.skeleton), default=0.0) or 1.0
    cells: list[str] = []
    segs: list[str] = []
    for i, b in enumerate(edl.skeleton):
        cls = _ARC_CLASS[i % len(_ARC_CLASS)]
        a, z = b.output_range_s
        cells.append(
            f'<div class="arc-cell {cls}">'
            f'<div class="arc-stage">{esc(b.act)}</div>'
            f'<div class="arc-cn">{esc(b.label_zh)}</div>'
            f'<div class="arc-time">{_clock(a)}–{_clock(z)}</div>'
            f'<div class="arc-scenes">{esc(", ".join(b.scene_ids) or "—")}</div>'
            '</div>'
        )
        pct = max(0.0, (z - a)) / total * 100
        if pct >= 0.6:
            tip = f'{b.act} {b.label_zh}\\n{_clock(a)}–{_clock(z)}'
            segs.append(
                f'<a class="timeline-seg {cls}" href="#{("s-" + b.scene_ids[0]) if b.scene_ids else ""}" '
                f'style="width:{pct:.2f}%" data-tip="{esc(tip)}">{esc(b.act)}</a>'
            )
    return (
        '<section class="arc-section">'
        '<div class="arc-title">叙事弧 <b>5 幕</b><span class="arc-cite">Casey Neistat 结构</span></div>'
        f'<div class="arc-bar">{"".join(cells)}</div>'
        f'<div class="timeline">{"".join(segs)}</div>'
        '</section>'
    )


# ── 🔥 爆款选题候选 (from alt_cuts) ──────────────────────────────────────────

def _bao(edl: VlogEDL) -> str:
    if not edl.alt_cuts:
        return ""
    cards: list[str] = []
    for a in edl.alt_cuts:
        cards.append(
            '<div class="ref-card bao-card">'
            f'<h3>{esc(a.label_zh)}</h3>'
            f'<div class="bao-meta"><code>{esc(a.target_platform)} {esc(a.target_aspect)}</code> '
            f'<code>{a.target_length_s}s</code> <span class="muted">{esc(a.workload_est)}</span></div>'
            f'<p class="bao-pitch">{esc(a.pitch)}</p>'
            '</div>'
        )
    return (
        '<h2 class="section-h" id="sec-bao">🔥 爆款选题候选 · 同素材的多种打开方式</h2>'
        f'<div class="ref-grid">{"".join(cards)}</div>'
    )


# ── 📌 这是什么 / 💡 为什么二剪 (framing) ────────────────────────────────────

def _intro() -> str:
    return (
        '<div class="ref-grid">'
        '<div class="ref-card"><h3>📌 这是什么</h3><p class="muted">'
        '基于全部原始素材的逐场剪辑脚本：每一场的目标、用到的镜头与时码、'
        '逐句引文、画面提示与剪辑备注。可直接照着剪，也是和协作者对齐的依据。</p></div>'
        '<div class="ref-card"><h3>💡 怎么用</h3><p class="muted">'
        '左侧导航跳场；顶部叙事弧看整体节奏；金句⭐与「killer line」是每场的'
        '情绪着力点；下方「配乐 / 空镜 / 字幕 / 舍弃 / 交付」是配套参考。</p></div>'
        '</div>'
    )


# ── 结构化二剪 · N 种打开方式 (from insight.key_threads) ─────────────────────

def _threads(edl: VlogEDL) -> str:
    ins = edl.insight
    if ins is None or not ins.key_threads:
        return ""
    cards: list[str] = []
    for t in ins.key_threads:
        cards.append(
            '<div class="ref-card">'
            f'<h3>{esc(t.label_zh)}</h3>'
            f'<p class="muted">{esc(t.summary_zh)}</p>'
            '</div>'
        )
    return (
        f'<h2 class="section-h" id="sec-recut">结构化二剪 · {len(cards)} 种打开方式</h2>'
        f'<div class="ref-grid">{"".join(cards)}</div>'
    )


# ── 📝 内容审计 (insight) ─────────────────────────────────────────────────────

def _insight(edl: VlogEDL) -> str:
    ins = edl.insight
    if ins is None:
        return ""
    parts = ['<h2 class="section-h" id="sec-audit">📝 内容审计</h2><div class="ref-card audit-card">']
    if ins.summary_zh:
        parts.append(f'<p>{esc(ins.summary_zh)}</p>')
    if ins.narrative_strategy:
        parts.append(f'<p class="strategy"><b>叙事策略</b>　{esc(ins.narrative_strategy)}</p>')

    def reflist(title: str, refs: list[VlogPhraseRef]) -> str:
        if not refs:
            return ""
        lis: list[str] = []
        for r in refs:
            ex = (r.quote_excerpt or "").strip()
            rs = (r.reason_zh or "").strip()
            lis.append(
                f'<li><span class="ref-id">{esc(r.clip_id)}#{esc(r.phrase_index)}</span> '
                f'{("「" + esc(ex) + "」") if ex else ""}'
                f'{(" <span class=\"muted\">· " + esc(rs) + "</span>") if rs else ""}</li>'
            )
        return f'<div class="audit-sub"><h4>{title}</h4><ul>{"".join(lis)}</ul></div>'

    parts.append(reflist("⭐⭐⭐ 情感核心", ins.emotional_core_top3))
    parts.append(reflist("🎭 隐藏笑点", ins.hidden_punchlines))
    if ins.cleanup_concrete:
        items = "".join(f"<li>{esc(x)}</li>" for x in ins.cleanup_concrete)
        parts.append(f'<div class="audit-sub"><h4>✂️ 清理建议</h4><ul>{items}</ul></div>')
    parts.append("</div>")
    return "".join(parts)


# ── 🎬 剪辑手法 (techniques) ──────────────────────────────────────────────────

def _techniques(edl: VlogEDL) -> str:
    if not edl.techniques:
        return ""
    rows: list[str] = []
    for sel in edl.techniques:
        tech = get_technique(sel.technique_id)
        if tech is None:
            continue
        scope = esc(sel.scope if sel.scope != "global" else "全片")
        rationale = f'<div class="muted small">{esc(sel.rationale_zh)}</div>' if sel.rationale_zh else ""
        rows.append(
            '<div class="ref-card tech-card">'
            f'<h3>{esc(tech.label_zh)} <span class="muted small">{esc(tech.label_en)}</span> '
            f'<code>{scope}</code></h3>{rationale}'
            f'<p class="muted small">{esc(tech.how_to_execute)}</p></div>'
        )
    if not rows:
        return ""
    return f'<h2 class="section-h">🎬 本片剪辑手法</h2><div class="ref-grid">{"".join(rows)}</div>'


# ── scenes ────────────────────────────────────────────────────────────────────

def _scenes(edl: VlogEDL) -> str:
    return "".join(_scene(s, edl.sources) for s in edl.scenes)


def _scene(scene: VlogScene, sources: _Sources) -> str:
    in_s, out_s = scene.output_range_s
    dur = max(0.0, out_s - in_s)
    tags = "".join(f'<span class="tag {_tag_class(t)}">{esc(t)}</span>' for t in scene.scene_tags)
    tech_bits = [f"🎬 {esc(t.label_zh)}" for t in (get_technique(x) for x in scene.applied_technique_ids) if t]
    tech_line = f'<div class="scene-tech muted small">{" · ".join(tech_bits)}</div>' if tech_bits else ""
    goal_text = scene.scene_goal or scene.notes
    goal = f'<div class="scene-goal">🎯 {esc(goal_text)}</div>' if goal_text else ""

    rows: list[str] = []
    for i, r in enumerate(scene.ranges, 1):
        rows.append(_shot_row(i, r, sources))
    if not scene.ranges:
        rows.append('<tr><td class="shot-num">—</td><td class="shot-source muted">无</td>'
                    '<td class="shot-content muted">待编辑</td><td class="shot-notes"></td></tr>')

    # scene foot: narration + music
    foot_blocks: list[str] = []
    narration = scene.narration_suggestion or scene.voiceover_line
    if narration:
        foot_blocks.append(f'<div class="scene-foot-block"><strong>推荐旁白</strong><p>{esc(narration)}</p></div>')
    music_bits: list[str] = []
    if scene.music_note:
        music_bits.append(esc(scene.music_note))
    if scene.music_cue:
        mc = scene.music_cue
        cb = [esc(x) for x in (mc.action, mc.mood) if x]
        if cb:
            music_bits.append("(" + " · ".join(cb) + ")")
    if scene.subtitle_design_note:
        foot_blocks.append(f'<div class="scene-foot-block"><strong>🎬 花字 / 字幕</strong><p>{esc(scene.subtitle_design_note)}</p></div>')
    if music_bits:
        foot_blocks.append(f'<div class="scene-foot-block"><strong>🎵 音乐</strong><p>{" ".join(music_bits)}</p></div>')
    for fc in scene.factual_corrections:
        foot_blocks.append(
            f'<div class="scene-foot-block warn"><strong>⚠ 事实订正</strong>'
            f'<p>@{fc.claim_at_s:.1f}s {esc(fc.issue)} → {esc(fc.correction)}</p></div>'
        )
    foot = f'<div class="scene-foot">{"".join(foot_blocks)}</div>' if foot_blocks else ""

    return (
        f'<section class="scene" id="s-{esc(scene.id)}">'
        '<div class="scene-head">'
        '<div class="scene-title-row">'
        f'<span class="scene-num">SCENE {esc(scene.id.upper())}</span>'
        f'<span class="scene-title">{esc(scene.label_zh)}</span>'
        f'{tags}'
        f'<span class="scene-time">{_clock(in_s)}–{_clock(out_s)} · {_dur(dur)}</span>'
        '</div>'
        f'<div class="scene-meta muted small">{esc(scene.type)} · pace {esc(scene.pace)}</div>'
        f'{tech_line}{goal}'
        '</div>'
        '<table class="shots"><thead><tr>'
        '<th class="shot-num">#</th><th class="shot-source">原素材 · 时码</th>'
        '<th>内容 / 镜头</th><th class="shot-notes">剪辑备注</th>'
        f'</tr></thead><tbody>{"".join(rows)}</tbody></table>'
        f'{foot}'
        '</section>'
    )


def _shot_row(i: int, r: VlogRange, sources: _Sources) -> str:
    src_obj = sources.get(r.source)
    src_label = esc(getattr(src_obj, "label", r.source) if src_obj else r.source)
    quote = (r.quote_verbatim or "")
    if len(quote) > 240:
        quote = quote[:237] + "..."
    star = "⭐" * max(0, (r.gem_score or 3) - 2)
    killer_cls = " killer" if r.is_killer_line else ""
    speaker = f'<span class="spk">{esc(r.speaker)}</span> ' if r.speaker else ""
    content = ""
    if quote.strip():
        content += f'<span class="dialogue">{speaker}<span class="dialogue-quote{killer_cls}">{esc(quote)}{(" " + star) if star else ""}</span></span>'
    translation = r.quote_translation or r.quote_translation_zh
    if translation and translation.strip() and translation.strip() != quote.strip():
        content += f'<span class="visual-note">译：{esc(translation)}</span>'
    if r.visual_note:
        content += f'<span class="visual-note">{esc(r.visual_note)}</span>'
    if not content:
        content = '<span class="muted">（空镜 / 无台词）</span>'
    notes: list[str] = []
    if r.reason:
        notes.append(esc(r.reason))
    if r.cleanup_directive and r.cleanup_directive != "keep_full":
        notes.append(f'<i>{esc(r.cleanup_directive)}</i>')
    idx = f'{i} ⭐' if r.is_killer_line else str(i)
    return (
        f'<tr><td class="shot-num">{idx}</td>'
        f'<td class="shot-source"><span class="src-id">{src_label}</span><br>{_sec(r.start)}–{_sec(r.end)}</td>'
        f'<td class="shot-content">{content}</td>'
        f'<td class="shot-notes">{"<br>".join(notes)}</td></tr>'
    )


# ── 🎵 配乐 (per-scene music table) ──────────────────────────────────────────

def _music_table(edl: VlogEDL) -> str:
    rows: list[str] = []
    for s in edl.scenes:
        if not (s.music_cue or s.music_note):
            continue
        mc = s.music_cue
        action = esc(mc.action) if mc and mc.action else "—"
        mood = esc(mc.mood) if mc and mc.mood else esc(s.music_note or "—")
        fade = ""
        if mc:
            fb: list[str] = []
            if mc.fade_in_s:
                fb.append(f"in {mc.fade_in_s:.1f}s")
            if mc.fade_out_s:
                fb.append(f"out {mc.fade_out_s:.1f}s")
            fade = " · ".join(fb)
        rows.append(
            f'<tr><td class="scene-col">{esc(s.id.upper())}</td>'
            f'<td>{action}</td><td>{mood}</td>'
            f'<td class="energy-col">{esc(s.pace)}</td>'
            f'<td class="bpm-col">{fade or "—"}</td></tr>'
        )
    if not rows:
        return ""
    return (
        '<h2 class="section-h" id="sec-music">🎵 配乐 · 逐场音乐设计</h2>'
        '<div class="ref-card"><table class="music-table"><thead><tr>'
        '<th>场次</th><th>动作</th><th>情绪 / mood</th><th>节奏</th><th>淡入淡出</th>'
        f'</tr></thead><tbody>{"".join(rows)}</tbody></table></div>'
    )


# ── 📷 空镜素材库 (from clips with visual profiles) ──────────────────────────

def _broll(clips: list[VlogClip]) -> str:
    items: list[str] = []
    for c in clips:
        v = c.visual
        if v is None or not (v.visual_summary or v.shot_type):
            continue
        # Prefer silent / b-roll clips (no speech) — that's what a 空镜库 is.
        if c.phrases:
            continue
        flags = "".join(f'<span class="tag tag-end">{esc(f)}</span>' for f in (v.quality_flags or []))
        subjects = ("· " + esc("、".join(v.subjects))) if v.subjects else ""
        items.append(
            '<li><span class="src-id">' + esc(c.label or c.id) + '</span> '
            f'<b>{esc(v.shot_type)}</b> {esc(v.visual_summary)} '
            f'<span class="muted small">{subjects}</span> {flags}</li>'
        )
    if not items:
        return ""
    if len(items) > 60:
        extra = len(items) - 60
        items = items[:60]
        items.append(f'<li class="muted">…另有 {extra} 条空镜</li>')
    return (
        '<h2 class="section-h" id="sec-broll">📷 空镜素材库</h2>'
        f'<div class="skip-list"><ul>{"".join(items)}</ul></div>'
    )


# ── ✏️ 字幕规格 ──────────────────────────────────────────────────────────────

def _subtitle_spec(g: VlogGoal) -> str:
    portrait = g.aspect in ("9:16", "4:5")
    size = "≈ 剪映 11 号（1080 高下约 32px）"
    pos = "底部安全区：竖屏约 16%、横屏约 9%（屏幕下半部，单行不换行，左右留边）"
    return (
        '<h2 class="section-h" id="sec-subtitle">✏️ 字幕规格</h2>'
        '<div class="ref-card"><ul>'
        f'<li>画幅 <code>{esc(g.aspect)}</code>（{"竖屏" if portrait else "横屏"}）· 平台 <code>{esc(g.platform)}</code></li>'
        f'<li>字号 {esc(size)}；译文轨约 0.72×</li>'
        f'<li>位置 {esc(pos)}</li>'
        '<li>样式 透明底 + 四向描边 + PingFang 字体；金句可加重/放大强调</li>'
        '</ul></div>'
    )


# ── 舍弃片段 (delete candidates + cleanup removals) ──────────────────────────

def _skip(edl: VlogEDL) -> str:
    items: list[str] = []
    ins = edl.insight
    if ins is not None:
        for r in ins.delete_candidates:
            ex = (r.quote_excerpt or "").strip()
            rs = (r.reason_zh or "").strip()
            items.append(
                f'<li><code>{esc(r.clip_id)}#{esc(r.phrase_index)}</code> '
                f'{("「" + esc(ex) + "」") if ex else ""} '
                f'<span class="muted">{esc(rs)}</span></li>'
            )
    for c in edl.cleanup_log:
        if c.type in ("removed", "redistributed"):
            items.append(
                f'<li><code>{esc(c.anchor_source)}@{c.anchor_time_s:.1f}s</code> '
                f'<span class="muted">{esc(c.reason)}</span></li>'
            )
    if not items:
        return ""
    return (
        '<h2 class="section-h" id="sec-skip">舍弃片段（不入正片）</h2>'
        f'<div class="skip-list"><ul>{"".join(items)}</ul></div>'
    )


# ── 审计修订 / 角色弧线 ───────────────────────────────────────────────────────

def _audit(edl: VlogEDL) -> str:
    if not edl.character_arcs and not edl.audit_revision_log:
        return ""
    parts = ['<h2 class="section-h">审计修订 · 角色弧线</h2><div class="ref-grid">']
    if edl.audit_revision_log:
        latest = edl.audit_revision_log[-1]
        parts.append(
            f'<div class="ref-card"><h3>修订 v{latest.version}</h3>'
            f'<p class="muted">{esc(latest.summary)}</p></div>'
        )
    for a in edl.character_arcs:
        parts.append(
            f'<div class="ref-card"><h3>{esc(a.person)}</h3>'
            f'<p class="muted">{esc(a.arc_zh)}</p>'
            f'<p class="muted small">{esc(", ".join(a.key_scene_ids))}</p></div>'
        )
    parts.append("</div>")
    return "".join(parts)


# ── 交付选项 ─────────────────────────────────────────────────────────────────

def _delivery(edl: VlogEDL) -> str:
    alts = "".join(
        f'<li><code>{a.target_length_s}s</code> {esc(a.label_zh)} '
        f'<span class="muted">{esc(a.target_platform)} {esc(a.target_aspect)}</span></li>'
        for a in edl.alt_cuts
    ) or '<li class="muted">主版本（见上方分场脚本）</li>'
    return (
        '<h2 class="section-h" id="sec-delivery">交付选项</h2>'
        '<div class="ref-grid">'
        f'<div class="ref-card"><h3>版本</h3><ul>{alts}</ul></div>'
        '<div class="ref-card"><h3>导出</h3><ul>'
        '<li>在 app 内「进入剪辑」把方案投影到时间线，微调切点 / 配乐 / 出片</li>'
        '<li>或导出 Markdown / ASS 字幕给其它剪辑器</li>'
        '</ul></div>'
        '</div>'
    )


# ── formatters ───────────────────────────────────────────────────────────────

def _clock(seconds: float) -> str:
    s = max(0, int(round(seconds)))
    m, sec = divmod(s, 60)
    return f"{m}:{sec:02d}"


def _sec(seconds: float) -> str:
    return f"{seconds:.2f}"


def _dur(seconds: float) -> str:
    return _clock(seconds) if seconds >= 60 else f'{seconds:.1f}"'


# ── shell + css ──────────────────────────────────────────────────────────────

_SHELL = (
    "<!doctype html><html lang=\"zh\"><head><meta charset=\"utf-8\">"
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
    "<meta name=\"robots\" content=\"noindex, nofollow\">"
    "<title>{title}</title><style>{css}</style></head><body>{body}</body></html>"
)

_CSS = """
:root{
 --bg:#fafaf7;--elev:#fff;--subtle:#f3f2ed;--border:#e8e6df;--border2:#d4d1c7;
 --text:#1c1b18;--muted:#6b6a64;--subtleT:#94928a;--accent:#b8694b;--accent-soft:#f5e6dd;
 --radius:10px;--radius-sm:6px;--shadow:0 1px 2px rgba(0,0,0,.04);
 --tw:#c97a5b;--twb:#fbeae0;--tl:#d4a04a;--tlb:#fbf2dc;--ts:#5a8c7a;--tsb:#e3efe9;
 --tq:#6f7faa;--tqb:#e3e8f5;--th:#a05d8a;--thb:#f3e3ed;--te:#7a7468;--teb:#ece9e1;
}
@media (prefers-color-scheme: dark){:root{
 --bg:#15171a;--elev:#1d2024;--subtle:#22262b;--border:#2c3036;--border2:#3a3f47;
 --text:#e8e6df;--muted:#9b988e;--subtleT:#6c6a62;--accent:#d18b6e;--accent-soft:#3a2820;
 --shadow:0 1px 2px rgba(0,0,0,.3);
 --twb:#3a261d;--tlb:#3a2f1a;--tsb:#1f322a;--tqb:#20283d;--thb:#321f2c;--teb:#2a2820;
}}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;scroll-padding-top:20px}
body{font-family:"Noto Sans SC",-apple-system,"PingFang SC","Microsoft YaHei",system-ui,sans-serif;
 background:var(--bg);color:var(--text);line-height:1.65;font-size:14.5px;-webkit-font-smoothing:antialiased}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.85em;background:var(--subtle);
 padding:1px 6px;border-radius:3px;color:var(--accent)}
.muted{color:var(--muted)}.small{font-size:.85em}
.app{display:grid;grid-template-columns:230px 1fr;min-height:100vh}
.sidebar{position:sticky;top:0;height:100vh;overflow-y:auto;background:var(--elev);border-right:1px solid var(--border);padding:22px 16px}
.brand-row{margin-bottom:18px}
.brand{color:var(--accent);font-weight:700;font-size:15px}.brand-sub{display:block;font-size:11px;color:var(--subtleT)}
.sidebar-title{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--subtleT);margin:22px 0 10px 6px}
.nav-list{list-style:none}
.nav-item a{display:flex;align-items:baseline;gap:9px;padding:6px 10px;border-radius:var(--radius-sm);
 color:var(--muted);text-decoration:none;font-size:13px;border-left:2px solid transparent}
.nav-item a:hover{background:var(--subtle);color:var(--text);border-left-color:var(--accent)}
.nav-num{font-family:ui-monospace,monospace;font-size:11px;color:var(--subtleT);min-width:20px}
.main{padding:36px 48px 80px;max-width:1180px}
.header{margin-bottom:28px;padding-bottom:22px;border-bottom:1px solid var(--border)}
.header-eyebrow{font-size:12px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--accent);margin-bottom:8px}
h1{font-size:29px;font-weight:700;letter-spacing:-.01em;margin-bottom:12px;line-height:1.25}
.header-meta{display:flex;gap:20px;flex-wrap:wrap;font-size:13px;color:var(--muted)}
.header-meta b{color:var(--text);font-weight:600}
.section-h{font-size:14px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--subtleT);
 margin:44px 0 16px;padding-bottom:8px;border-bottom:1px solid var(--border)}
.ref-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-bottom:14px}
.ref-card{background:var(--elev);border:1px solid var(--border);border-radius:var(--radius);padding:16px 18px;box-shadow:var(--shadow)}
.ref-card h3{font-size:13px;font-weight:600;color:var(--accent);margin-bottom:8px;letter-spacing:.03em}
.ref-card h4{font-size:12px;font-weight:600;color:var(--subtleT);margin:10px 0 4px;text-transform:uppercase;letter-spacing:.05em}
.ref-card ul{list-style:none;font-size:13px}
.ref-card li{padding:5px 0;color:var(--muted);border-bottom:1px dashed var(--border)}
.ref-card li:last-child{border-bottom:none}
.bao-card .bao-meta{margin-bottom:8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.bao-pitch{color:var(--text);font-size:13px}
.audit-card p{margin-bottom:8px}.audit-card .strategy{padding:10px 12px;background:var(--subtle);border-radius:var(--radius-sm)}
.audit-sub .ref-id,.ref-id{font-family:ui-monospace,monospace;font-size:.8em;color:var(--tq)}
.tag{display:inline-flex;align-items:center;padding:3px 9px;border-radius:4px;font-size:11px;font-weight:500;letter-spacing:.02em}
.tag-warm{background:var(--twb);color:var(--tw)}.tag-laugh{background:var(--tlb);color:var(--tl)}
.tag-scene{background:var(--tsb);color:var(--ts)}.tag-quiet{background:var(--tqb);color:var(--tq)}
.tag-hook{background:var(--thb);color:var(--th)}.tag-end{background:var(--teb);color:var(--te)}
.arc-section{margin-top:6px;padding:16px 18px;background:var(--elev);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow)}
.arc-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.08em;color:var(--subtleT);display:flex;gap:8px;align-items:center;margin-bottom:12px}
.arc-title b{color:var(--accent)}.arc-cite{margin-left:auto;font-size:10.5px;text-transform:none;letter-spacing:0;font-weight:400}
.arc-bar{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
.arc-cell{padding:11px 10px;border-radius:6px;color:#fff}
.arc-cell .arc-stage{font-size:10px;font-weight:700;letter-spacing:.08em;opacity:.85;margin-bottom:3px}
.arc-cell .arc-cn{font-size:13px;font-weight:600;margin-bottom:5px}
.arc-cell .arc-time{font-family:ui-monospace,monospace;font-size:10.5px;opacity:.85}
.arc-cell .arc-scenes{font-size:10px;opacity:.8;margin-top:2px}
.arc-c1{background:#6f7faa}.arc-c2{background:#5a8c7a}.arc-c3{background:#b8694b}.arc-c4{background:#d4a04a}.arc-c5{background:#9b7a8c}
.timeline{display:flex;margin-top:14px;border-radius:var(--radius-sm);overflow:hidden;height:26px;border:1px solid var(--border)}
.timeline-seg{display:flex;align-items:center;justify-content:center;font-size:11px;color:rgba(255,255,255,.92);font-weight:500;text-decoration:none;overflow:hidden;white-space:nowrap;position:relative}
.timeline-seg:hover{opacity:.8}
.timeline-seg[data-tip]:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);
 background:var(--text);color:var(--bg);padding:8px 12px;border-radius:6px;font-size:12px;white-space:pre-line;min-width:180px;z-index:50;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.25);text-align:left}
.scene{margin-bottom:30px;background:var(--elev);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow);scroll-margin-top:18px}
.scene-head{padding:18px 22px;border-bottom:1px solid var(--border);background:linear-gradient(to bottom,var(--subtle),var(--elev))}
.scene-title-row{display:flex;align-items:baseline;gap:11px;flex-wrap:wrap;margin-bottom:4px}
.scene-num{font-family:ui-monospace,monospace;font-size:12px;color:var(--accent);font-weight:600;letter-spacing:.04em}
.scene-title{font-size:18px;font-weight:600}
.scene-time{font-family:ui-monospace,monospace;font-size:12px;color:var(--muted);margin-left:auto}
.scene-meta,.scene-tech{margin-top:4px}
.scene-goal{font-size:13px;color:var(--muted);margin-top:8px;padding-left:12px;border-left:3px solid var(--border2);font-style:italic}
.shots{width:100%;border-collapse:collapse;font-size:13.5px}
.shots thead{background:var(--subtle)}
.shots th{text-align:left;padding:9px 14px;font-weight:500;font-size:11px;color:var(--subtleT);text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid var(--border)}
.shots td{padding:13px 14px;vertical-align:top;border-bottom:1px solid var(--border)}
.shots tr:last-child td{border-bottom:none}.shots tr:hover td{background:var(--subtle)}
.shot-num{font-family:ui-monospace,monospace;font-size:12px;color:var(--subtleT);width:40px}
.shot-source{width:150px;font-family:ui-monospace,monospace;font-size:11.5px;color:var(--muted)}
.src-id{display:inline-block;padding:2px 6px;background:var(--subtle);border-radius:3px;color:var(--accent);font-weight:500}
.shot-content{line-height:1.6}.spk{color:var(--subtleT);font-size:.85em;font-family:ui-monospace,monospace}
.dialogue-quote{display:block;padding:6px 12px;margin-top:4px;border-left:2px solid var(--accent);background:var(--accent-soft);border-radius:0 4px 4px 0;font-size:13px}
.dialogue-quote.killer{font-weight:700;border-left-width:3px}
.visual-note{display:block;margin-top:6px;font-size:12.5px;color:var(--muted)}
.visual-note::before{content:"▸ ";color:var(--subtleT)}
.shot-notes{width:200px;font-size:12.5px;color:var(--muted)}
.scene-foot{padding:14px 22px;background:var(--subtle);border-top:1px solid var(--border);display:grid;grid-template-columns:1fr 1fr;gap:20px;font-size:12.5px}
.scene-foot-block strong{display:block;color:var(--subtleT);font-size:11px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}
.scene-foot-block p{color:var(--muted)}.scene-foot-block.warn p{color:#d8a657}
.music-table{width:100%;border-collapse:collapse;font-size:12.5px}
.music-table thead{background:var(--subtle)}
.music-table th{text-align:left;padding:8px 10px;font-weight:500;font-size:10.5px;color:var(--subtleT);text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);white-space:nowrap}
.music-table td{padding:8px 10px;vertical-align:top;border-bottom:1px solid var(--border)}
.music-table td.scene-col{font-weight:600;color:var(--accent);font-family:ui-monospace,monospace;font-size:11px;white-space:nowrap}
.music-table td.bpm-col,.music-table td.energy-col{font-family:ui-monospace,monospace;color:var(--muted);text-align:center}
.skip-list{background:var(--elev);border:1px solid var(--border);border-radius:var(--radius);padding:18px 22px;margin-bottom:14px}
.skip-list ul{list-style:none}
.skip-list li{padding:9px 0;border-bottom:1px dashed var(--border);font-size:13px;color:var(--muted);display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.skip-list li:last-child{border-bottom:none}
.tech-card code{margin-left:4px}
.foot{margin-top:36px;padding-top:18px;border-top:1px solid var(--border);color:var(--subtleT);font-size:12px;text-align:center}
.foot .brand{color:var(--accent);font-size:12px}
@media (max-width:860px){.app{grid-template-columns:1fr}.sidebar{position:static;height:auto;border-right:none;border-bottom:1px solid var(--border)}
 .main{padding:24px 18px 60px}.scene-foot{grid-template-columns:1fr}}
"""
