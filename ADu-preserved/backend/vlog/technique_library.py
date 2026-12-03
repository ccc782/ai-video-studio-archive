"""Canonical VLOG editing technique library.

These are the named patterns a senior editor reaches for when cutting a
family-travel / day-in-the-life vlog (Casey Neistat, Peter McKinnon, 影视
飓风, 拉宏桑 idiom). The bundled set is intentionally CURATED — not
exhaustive — so the LLM agent picks 4-7 from a coherent vocabulary instead
of inventing structure from scratch.

Adding a technique:
  • Pick the section (opener / body / emotional / closing / rhythm).
  • Make the label_zh sound like something an editor would say aloud
    ("快闪开场", not "Quick montage cold-open").
  • Write ``prompt_snippet`` in 2nd-person imperative ≤120 chars — it
    gets injected verbatim into NarrativeAgent / EDLAgent prompts.
  • Restrict ``compatible_scene_types`` so the selector can't attach
    a "笑点压腰" technique to an outro scene.

The frontend fetches this catalog via ``/api/vlog/technique-library``
so users can see what's available and pin / exclude techniques before
re-running plan generation.
"""

from __future__ import annotations

from state.vlog_state import VlogTechnique


# ── Catalog ───────────────────────────────────────────────────────────────


_TECHNIQUES: list[VlogTechnique] = [
    # ── Openers (first 5-15s) ──────────────────────────────────────────────
    VlogTechnique(
        id="fast_flash_opener",
        label_zh="快闪开场",
        label_en="Fast-flash opener",
        section="opener",
        when_to_use="本集素材里有 4 个以上高能量瞬间（笑/震惊/特写动作），且整体长度≥3min。",
        how_to_execute=(
            "把 4-8 个 0.5-1.5\" 的最佳瞬间剪成节奏紧凑的蒙太奇，配 BGM 推进， "
            "落在主标题硬切上，配 punch 音效。每个 beat 切在动作峰或语气重音上。"
        ),
        compatible_scene_types=["cold_open"],
        prompt_snippet=(
            "Pull 4-8 short 0.5-1.5\" beats forward into a beat-synced "
            "cold-open montage; end on a sound-effected title drop."
        ),
    ),
    VlogTechnique(
        id="pulled_forward_quote",
        label_zh="金句前置",
        label_en="Pulled-forward gold quote",
        section="opener",
        when_to_use="素材中段或末段有一句拍场最金的话（gem_score=5 + emotional_anchor），可拉到片头当钩子。",
        how_to_execute=(
            "选一句来自中后段、gem_score=5 的核心金句作为开场首句。 "
            "前面留 0.5-1\" 黑场或 B-roll 蓄势，金句出现时硬切，再过渡到 setup。"
        ),
        compatible_scene_types=["cold_open"],
        prompt_snippet=(
            "Open with the cut's gold quote (a gem_score=5 line from "
            "later in the shoot), hard-cut from a 0.5-1\" black/B-roll lead-in."
        ),
    ),
    VlogTechnique(
        id="in_motion_intro",
        label_zh="在路上开场",
        label_en="On-the-go intro",
        section="opener",
        when_to_use="素材里有车里/路上/走路时的对话和环境镜头，且适合做\"路上去做某事\"的叙事钩子。",
        how_to_execute=(
            "用车窗外/街景/步行 POV 起片，配主持人车内独白或自然对话， "
            "1-2 句话点出今天要去做什么/见谁。配呼吸感的环境音，BGM 在主标题处起。"
        ),
        compatible_scene_types=["cold_open", "talking_head"],
        prompt_snippet=(
            "Open on a moving POV (car window / walking) with host's "
            "first-thought voiceover or natural conversation establishing destination."
        ),
    ),
    VlogTechnique(
        id="pattern_interrupt_opener",
        label_zh="反差冲突开场",
        label_en="Pattern interrupt opener",
        section="opener",
        when_to_use="片中有一个出人意料的瞬间（反应、误会、文化冲突），适合先抛出后倒带解释。",
        how_to_execute=(
            "0-3\" 直接抛出冲突/反应瞬间（无 setup），3-5\" 切回正常 setup 镜头， "
            "字幕或旁白补一句\"让我们倒回去几个小时\"。"
        ),
        compatible_scene_types=["cold_open"],
        prompt_snippet=(
            "Open with the conflict / surprise moment cold (no setup), "
            "then jump back with a 'let's rewind' beat."
        ),
    ),
    VlogTechnique(
        id="reverse_hook",
        label_zh="倒序钩子",
        label_en="Reverse hook (start at the end)",
        section="opener",
        when_to_use="情感落点（payoff）非常强、但 buildup 较慢的片子；想先甩出结果再倒回去解释。",
        how_to_execute=(
            "前 3-5\" 直接展示片中最情绪化的瞬间（拥抱/泪/笑炸），停在微表情或冻帧上， "
            "字幕或旁白挑逗一句\"为什么会哭成这样？\"，然后硬切到\"12 小时前\" / \"早上\"。"
        ),
        compatible_scene_types=["cold_open", "emotional_peak"],
        prompt_snippet=(
            "Tease the climax for 4\" cold, freeze on the emotion, "
            "jump back to morning with a 'why did this happen?' line."
        ),
    ),

    # ── Body (middle 40-60%) ──────────────────────────────────────────────
    VlogTechnique(
        id="translation_back_and_forth",
        label_zh="翻译来回",
        label_en="Translation back-and-forth",
        section="body",
        when_to_use="多语种家庭/跨文化场景，原语 → 翻译 → 反应这个循环出现多次。",
        how_to_execute=(
            "保留\"原语 → 翻译 → 听者反应\"的完整三拍循环，但每个 beat 收紧到核心词。 "
            "对照字幕用上下双语，翻译方的脸部反应要给特写。控制在 3 个循环以内，重复 ≥4 次的压缩到 2 次。"
        ),
        compatible_scene_types=["talking_head", "comedy_beat", "knowledge_insert"],
        prompt_snippet=(
            "Edit the multilingual exchange as a tight 3-beat loop "
            "(source → translation → reaction face) with bilingual subtitles; "
            "cap at 3 loops, dedupe heavier repeats."
        ),
    ),
    VlogTechnique(
        id="reaction_cut_rhythm",
        label_zh="反应镜节奏",
        label_en="Reaction-cut rhythm",
        section="body",
        when_to_use="主讲人说话时有多人在场，且有听者的微表情/笑/震惊反应可用。",
        how_to_execute=(
            "讲话中段切到听者反应镜头 0.5-1.2\"，再切回讲话人的落点。 "
            "反应镜要在情绪峰或语气重音上切入，避免在句子开头。"
        ),
        compatible_scene_types=["talking_head", "comedy_beat", "emotional_peak", "reaction"],
        prompt_snippet=(
            "Insert 0.5-1.2\" listener-reaction cutaway on the speaker's "
            "stress beat, return to speaker for the punchline."
        ),
    ),
    VlogTechnique(
        id="b_roll_under_vo",
        label_zh="B-roll 旁白底",
        label_en="B-roll under VO",
        section="body",
        when_to_use="场景需要主持人解释/铺垫，但讲话画面单调时；或场景过长需要 visual variety。",
        how_to_execute=(
            "保留主持人对话音频，画面切到当时现场的细节/环境/物件特写 1-3 个 B-roll 镜头， "
            "每个 ≤2\"。VO 自然结束时回到主讲人。"
        ),
        compatible_scene_types=["talking_head", "knowledge_insert", "b_roll", "transition"],
        prompt_snippet=(
            "Hold the speaker's audio, cut visuals to 2-3 brief environmental "
            "B-roll details ≤2\" each, return on the line's resolution."
        ),
    ),
    VlogTechnique(
        id="detail_string",
        label_zh="特写串联",
        label_en="Detail-shot string",
        section="body",
        when_to_use="场景之间需要换情绪/换地点的过渡，或介绍一个场所/物件群。",
        how_to_execute=(
            "3-5 个 0.8-1.5\" 的近景/特写细节镜头连续切，节奏渐慢或渐快。 "
            "用细节而非全景建立\"这是个什么地方\"的感觉。"
        ),
        compatible_scene_types=["b_roll", "transition", "knowledge_insert"],
        prompt_snippet=(
            "Build a 3-5 shot close-up string (0.8-1.5\" each) with "
            "decelerating or accelerating pace to establish a new beat."
        ),
    ),
    VlogTechnique(
        id="punchline_compression",
        label_zh="笑点压腰",
        label_en="Punchline compression",
        section="body",
        when_to_use="一段对话最后一句是真正的笑点，前面是铺垫。",
        how_to_execute=(
            "用 trim_to_punchline directive — 把铺垫压缩到关键 1-2 词， "
            "笑点完整保留，落点后留 0.5-1\" 静默或反应特写，再切下场。"
        ),
        compatible_scene_types=["comedy_beat", "talking_head"],
        prompt_snippet=(
            "Trim setup to the last 1-2 words, preserve the punchline whole, "
            "hold 0.5-1\" of silence or a reaction face after the laugh."
        ),
    ),
    VlogTechnique(
        id="midpoint_comedy_revive",
        label_zh="腰部笑点回血",
        label_en="Midpoint comedy revive",
        section="body",
        when_to_use="片中段（40-60%）有观众注意力下降的风险；可强行植入一个 5-10\" 的笑点段落。",
        how_to_execute=(
            "在时间线 50% 附近塞一个 5-10\" 的纯笑点 beat（小孩反应/语言乌龙/老人神情）， "
            "即使叙事顺序需要轻微调整也值得。剪得紧、落点在笑声上，再切回主线。"
        ),
        compatible_scene_types=["comedy_beat"],
        prompt_snippet=(
            "Plant a 5-10\" pure-comedy beat at the timeline midpoint to "
            "revive attention; end on the laugh, then return to main arc."
        ),
    ),
    VlogTechnique(
        id="knowledge_insert",
        label_zh="知识插入",
        label_en="Knowledge insert",
        section="body",
        when_to_use="场景中出现文化/语言/历史的解释瞬间，且这个解释能延伸出趣味或意义。",
        how_to_execute=(
            "在原始对话流中插入 3-8\" 的解释镜头（B-roll + VO 或字幕硬卡）， "
            "解释完立刻回到原始对话流。不要 >10\"，否则破节奏。"
        ),
        compatible_scene_types=["knowledge_insert", "transition"],
        prompt_snippet=(
            "Insert a 3-8\" cultural/historical explanation (B-roll + VO "
            "or title card), snap back to the conversation flow."
        ),
    ),
    VlogTechnique(
        id="cross_scene_callback",
        label_zh="场景回扣",
        label_en="Cross-scene callback",
        section="body",
        when_to_use="片中有一句话/一个物件/一个动作在前后两场都出现，可建立回环感。",
        how_to_execute=(
            "在第二场首端切一个 0.5\" 第一场的 echo 帧（同台词/同动作/同物件）， "
            "或用字幕高亮重复出现的词。建立\"我们在讲同一件事\"的连续感。"
        ),
        compatible_scene_types=["talking_head", "comedy_beat", "emotional_peak"],
        prompt_snippet=(
            "Tie the scene to an earlier beat with a 0.5\" echo frame "
            "(same word / object / gesture) or a highlighted-word subtitle."
        ),
    ),

    # ── Emotional approach / peak ─────────────────────────────────────────
    VlogTechnique(
        id="silent_beat_after_heavy_line",
        label_zh="静默重击",
        label_en="Silent beat after heavy line",
        section="emotional",
        when_to_use="片中存在 emotional_anchor 角色（gem_score=5 的情感落点），让它落在静默里。",
        how_to_execute=(
            "重击金句说完后保留 1-2\" 完全静默 — 无 BGM、无台词、画面停在说话人或听者脸上。 "
            "之后才进下一拍。静默是这一拍的一部分，不要剪掉。"
        ),
        compatible_scene_types=["emotional_peak", "talking_head"],
        prompt_snippet=(
            "After the emotional_anchor line, hold 1-2\" of total silence "
            "(no BGM, no dialogue) on the speaker's or listener's face."
        ),
    ),
    VlogTechnique(
        id="bilingual_echo",
        label_zh="双语回响",
        label_en="Bilingual echo",
        section="emotional",
        when_to_use="跨语种家庭场景中，同一情感概念在两种语言里都被表达过。",
        how_to_execute=(
            "把同一情感意思的两语种说法剪成紧贴的两拍（A 语 → 立即 B 语），"
            "用双语字幕并置呈现。让\"翻译\"本身成为情感动作，而非桥梁。"
        ),
        compatible_scene_types=["emotional_peak", "knowledge_insert"],
        prompt_snippet=(
            "Stack two language renditions of the same emotional concept "
            "back-to-back with stacked bilingual subtitles."
        ),
    ),
    VlogTechnique(
        id="slowdown_close_up",
        label_zh="情绪入场",
        label_en="Slowdown into close-up",
        section="emotional",
        when_to_use="某个情绪转折前需要明显的节奏变化，从外部世界进入到个人世界。",
        how_to_execute=(
            "前一拍快切，本拍突然减速到 1-1.5x 的画面 hold；从中景/全景切到面部特写； "
            "BGM 降到底层；环境音放大。停留在表情上 1.5-2.5\"。"
        ),
        compatible_scene_types=["emotional_peak", "reaction"],
        prompt_snippet=(
            "Slow the cut rhythm, push from wide/medium to a tight face "
            "close-up, lower BGM to a bed, hold 1.5-2.5\" on the expression."
        ),
    ),
    VlogTechnique(
        id="micro_expression_hold",
        label_zh="微表情定格",
        label_en="Micro-expression hold",
        section="emotional",
        when_to_use="某人脸上有 0.3-0.8\" 的微妙表情变化（憋哭、忍笑、恍然大悟）。",
        how_to_execute=(
            "找到微表情发生的 0.3-0.8\" 窗口，慢放到 50%，在干净的近景上 hold 1.5-2\"， "
            "BGM 降到单乐器/单音色。不要加字幕，让脸说话。"
        ),
        compatible_scene_types=["emotional_peak", "reaction"],
        prompt_snippet=(
            "Slow the micro-expression to 50% speed, hold the close-up "
            "1.5-2\" with BGM dropped to a single instrument."
        ),
    ),

    # ── Closing / resolution ──────────────────────────────────────────────
    VlogTechnique(
        id="payoff_landing",
        label_zh="落点收束",
        label_en="Payoff landing",
        section="closing",
        when_to_use="片中存在一句\"全片为之搭建的句子\"（payoff_candidates 顶端）。",
        how_to_execute=(
            "落点句完整保留，前面留足够铺垫（前一场到本场的过渡要给空间）。 "
            "落点说完后切 1-2\" 听者面部反应或一个意味深长的 B-roll，再切到收尾。"
        ),
        compatible_scene_types=["emotional_peak", "outro"],
        prompt_snippet=(
            "Preserve the payoff line whole; follow with 1-2\" of reaction "
            "or evocative B-roll before the outro cut."
        ),
    ),
    VlogTechnique(
        id="visual_callback_to_opener",
        label_zh="首尾呼应",
        label_en="Visual callback to opener",
        section="closing",
        when_to_use="开场用了一个特定的视觉元素（地点/物件/动作），结尾可以呼应它。",
        how_to_execute=(
            "结尾段用一个与开场镜头同构图/同主体/同动作的 B-roll，配同样的 BGM phrase。 "
            "建立\"我们走完了一圈\"的圆环感。"
        ),
        compatible_scene_types=["outro", "transition"],
        prompt_snippet=(
            "End with a B-roll that visually rhymes with the opener "
            "(same framing / subject / action) under matching BGM phrase."
        ),
    ),
    VlogTechnique(
        id="quiet_exit",
        label_zh="安静收尾",
        label_en="Quiet exit",
        section="closing",
        when_to_use="情感落点在前一场已经完成，结尾应让情绪沉淀而非煽情。",
        how_to_execute=(
            "BGM 在落点后渐弱到零；3-5\" 无对话的 B-roll（一个动作慢慢完成、夕阳、远景）； "
            "无字幕硬切到主标题或下集预告。不要在收尾再加金句。"
        ),
        compatible_scene_types=["outro"],
        prompt_snippet=(
            "Fade BGM to zero after the payoff; hold 3-5\" of wordless "
            "B-roll; hard-cut to title card. No additional quote at the tail."
        ),
    ),

    # ── Rhythm / structural ───────────────────────────────────────────────
    VlogTechnique(
        id="match_cut_on_action",
        label_zh="动作匹配剪",
        label_en="Match cut on action",
        section="rhythm",
        when_to_use="两个场景间有相同动作（举杯、开门、看向远处），可以借用它做无缝转场。",
        how_to_execute=(
            "在动作的中点切 — 第一镜头是动作的前半段，第二镜头是另一场景里同一动作的后半段。 "
            "观众感觉两场是一个连贯动作。"
        ),
        compatible_scene_types=["transition"],
        prompt_snippet=(
            "Cut on a matching action mid-motion (drink raised, door "
            "opening, head turn) to bridge two scenes seamlessly."
        ),
    ),
    VlogTechnique(
        id="j_cut_into_scene",
        label_zh="J-cut 引入",
        label_en="J-cut scene entry",
        section="rhythm",
        when_to_use="想软化两场之间的硬切感，下一场有富有质感的环境音/笑声/语气词。",
        how_to_execute=(
            "下一场的音频（笑声/餐馆嘈杂/列车广播/对话开头一个词）提前 0.8-1.5\" 进入， "
            "前一场画面仍在；画面切到新场时落在新音频的自然 beat 上。"
        ),
        compatible_scene_types=["transition", "talking_head"],
        prompt_snippet=(
            "Bring the next scene's audio in 0.8-1.5\" early under "
            "outgoing visuals; cut picture on a natural beat of the new audio."
        ),
    ),
    VlogTechnique(
        id="l_cut_outro",
        label_zh="L-cut 拖尾",
        label_en="L-cut scene exit",
        section="rhythm",
        when_to_use="说话人最后一句值得停留思考，但画面需要往下走。",
        how_to_execute=(
            "画面已经切到下一场或 B-roll，前一场的音频继续延续 0.5-1\"，"
            "让那句话落在新画面上而不是停在说话人脸上。多用在反思/落点。"
        ),
        compatible_scene_types=["transition", "emotional_peak", "outro"],
        prompt_snippet=(
            "Cut picture to next scene / B-roll while the previous line's "
            "audio continues for 0.5-1\" to let the words land elsewhere."
        ),
    ),
    VlogTechnique(
        id="title_card_outro",
        label_zh="标题卡收尾",
        label_en="Title-card outro",
        section="closing",
        when_to_use="系列内容（如「薇拉爸妈」第 N 集），或下集有明确预告。",
        how_to_execute=(
            "最后一拍渐入到一张干净的标题卡（集数 + 标签语），停留 2\"； "
            "下方可挂一行下集预告。字体设计与片头标题保持一致。"
        ),
        compatible_scene_types=["outro"],
        prompt_snippet=(
            "Fade to a clean title card with episode label + tagline; "
            "hold 2\"; match the opener's title typography."
        ),
    ),
]


# ── Public accessors ──────────────────────────────────────────────────────


def all_techniques() -> list[VlogTechnique]:
    """Return a copy of the catalog. Callers must not mutate."""
    return list(_TECHNIQUES)


def get_technique(technique_id: str) -> VlogTechnique | None:
    """Look up by id (snake_case)."""
    for t in _TECHNIQUES:
        if t.id == technique_id:
            return t
    return None


def techniques_by_section() -> dict[str, list[VlogTechnique]]:
    """Group catalog by section for the UI carousel layout."""
    by_section: dict[str, list[VlogTechnique]] = {}
    for t in _TECHNIQUES:
        by_section.setdefault(t.section, []).append(t)
    return by_section


__all__ = [
    "all_techniques",
    "get_technique",
    "techniques_by_section",
]
