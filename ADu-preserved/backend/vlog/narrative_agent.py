"""NarrativeAgent — pick the 5-act skeleton + scene list.

Reads all clips' scored phrases + project goal, then decides:
- How long each act gets (HOOK / SETUP / DISCOVERY / PAYOFF / REFLECTION)
- Which scenes belong in each act (with semantic labels)

This is a STRUCTURE-only step. It does NOT pick exact source ranges — that's
EDLAgent's job. The split exists so the LLM can reason about pacing without
also tracking word-level timestamps.
"""

from __future__ import annotations

import logging
from typing import Any, cast

from services.llm_service.llm_service import LLMService
from state.vlog_state import (
    VlogAuditRevision, VlogClip, VlogGoal, VlogScene, VlogSelectedTechnique,
    VlogSkeletonBlock, VlogTemplate,
)
from vlog._llm_utils import (
    VlogAgentError, as_float, as_list, as_obj, as_str, call_llm_with_retry,
)
from vlog.technique_library import get_technique

_logger = logging.getLogger(__name__)

_SYSTEM_PROMPT = """You are a senior VLOG director (think: documentary editor with 10 years cutting long-form family footage). Your job is to design the narrative skeleton for ONE episode — what story it tells, how the 5 acts are paced, what each scene is FOR.

You will receive:
  • Theme + target length range + platform + tone + cast (with relations)
  • A summary of each source clip with its top gems (phrases scored 4-5)
  • Optional: narrative_strategy hint from an earlier insight pass

Produce a 5-act skeleton (Casey Neistat: HOOK → SETUP → DISCOVERY → PAYOFF → REFLECTION) and a scene list inside each act. Every scene gets a poetic title, a one-sentence editor's GOAL, and 1-3 tags so a real editor can navigate.

OUTPUT — STRICT JSON object:
{
  "skeleton": [
    {
      "act": "HOOK"|"SETUP"|"DISCOVERY"|"PAYOFF"|"REFLECTION",
      "label_zh": str (concise act label in the cut's primary language, e.g. "钩子 · 出发去见亲家"),
      "output_range_s": [in:float, out:float],
      "scene_ids": [str, ...]   // ids that match the scenes[] entries below
    },
    ... (exactly 5 entries, in order)
  ],
  "scenes": [
    {
      "id": "s00" | "s01" | ...,
      "label_zh": str,                  // POETIC scene title in the primary language. Not generic. Examples — good: "冷开场 · 出发去见亲家" / "第一面 · 好漂亮 / 大高个" / "拿铁误会 · 第一杯咖啡"; bad: "Cold Open" / "Scene 1" / "Talking Head".
      "type": "talking_head"|"b_roll"|"comedy_beat"|"transition"|"emotional_peak"|"knowledge_insert"|"reaction"|"cold_open"|"outro",
      "output_range_s": [in:float, out:float],
      "pace": "fast"|"medium"|"slow"|"hold",
      "scene_goal": str,                // ONE sentence stating the editor's intent. Be concrete. Examples — good: "3秒内甩出本集核心钩子：今天是两边父母第一次面对面" / "把'亲家两边'的人在 45 秒里立起来 — 谁是谁，谁说什么" / "小笑点暖场 — '咖啡咖啡咖啡'+'拿铁拿铁拿铁'快切节奏点"; bad: "show the family" / "introduce characters".
      "scene_tags": [str, str, ...],    // 1-3 tags from this fixed vocabulary: "钩子" / "见面" / "温情" / "笑点" / "文化梗" / "反差" / "节奏点" / "情感峰" / "知识" / "转场" / "收尾" / "教育" / "B-roll" / "彩蛋". Pick the 1-3 that capture WHAT KIND of scene this is. A scene can be both 笑点 + 文化梗 if it's a cross-cultural joke.
      "intent": str                     // Legacy alias of scene_goal — fill both with the same text for backward compat.
    },
    ...
  ]
}

PACING RULES (Neistat 5-act):
  HOOK       ≤ 8% of total (3-15s for most VLOGs)
  SETUP      ~ 18%
  DISCOVERY  ~ 32%   (the biggest chunk)
  PAYOFF     ~ 30%
  REFLECTION ~ 12%   (incl. outro tail)

SCENE COUNT — adaptive to total length:
  ≤ 90s   : 4-6 scenes
  90-240s : 7-12 scenes
  240-480s: 12-18 scenes
  > 480s  : 18-26 scenes

SCENE TYPE GUIDE (categorical — pick ONE; orthogonal to scene_tags):
  cold_open       — first scene only, hooky opener (often a punchline pulled forward)
  talking_head    — direct-to-camera dialog / commentary
  b_roll          — silent or near-silent visual interlude
  comedy_beat     — punchline / running joke landing
  emotional_peak  — moment we built to (the "怕以后吃不到" type)
  knowledge_insert— educational digression that earns its time
  reaction        — silent or near-silent reaction shot
  transition      — connective tissue between two acts
  outro           — wrap, sign-off

TITLE & GOAL CRAFT — this is what separates a usable script from a generic outline:
  • Title: keep it ≤14 chars. Use a "·" if you want a beat: "拿铁误会 · 第一杯咖啡".
  • Goal: write what the SCENE has to deliver to the viewer. Don't describe the scene's content — describe its FUNCTION. "建立人物关系" is bad; "把'亲家两边'的人在 45 秒里立起来" is good (specifies WHAT + how long).
  • Tags: pick by what an editor scanning the timeline needs to remember. A 笑点 scene that's also a 文化梗 should get BOTH tags. Don't slap "节奏点" on every scene — reserve it for true rhythmic accelerations.

CONTIGUITY:
  scenes[i].output_range_s[1] == scenes[i+1].output_range_s[0]. Skeleton acts cover [0, total] with no gaps. Total length must fall within the user's target range.

Do not explain. Do not include any text outside the JSON object."""


# V3 · Chronological-mode hard override. Prepended to the system prompt when
# the project's narrative_mode == "chronological" (the default for family /
# travel / kid / daily vlogs). Replaces the 5-act dramatic restructuring
# with shoot-order fidelity. Without this override the agent will happily
# pull payoff moments forward, reuse the same clip in multiple acts, and
# invent dramatic arcs — exactly what users complain about on family
# footage. Sits ABOVE the original prompt so it's read first and supersedes
# conflicting guidance.
_CHRONOLOGICAL_OVERRIDE_PROMPT = """\
═══════════════════════════════════════════════════════════════════════
NARRATIVE MODE: CHRONOLOGICAL (CRITICAL — OVERRIDES THE 5-ACT GUIDANCE BELOW)
═══════════════════════════════════════════════════════════════════════

This vlog is being edited in CHRONOLOGICAL mode. The user wants their footage to feel like it actually happened, in the order it happened. Drama comes from the truth of the trip / day / event, not from rearrangement.

HARD RULES (these REPLACE the HOOK/SETUP/DISCOVERY/PAYOFF/REFLECTION structure described below — do NOT use those act labels):

1. SHOOT-ORDER ONLY (+ 一个冷开场 teaser 例外) — Order your scenes by the chronological time of their source clips (earliest source_mtime). Do NOT reorder the BODY for dramatic arc.
   **唯一例外 = 冷开场 teaser**:第一场(且仅第一场)允许是一个 3-6 秒的"预告快闪"——把全片**最强的 1-3 个"承诺型"钩子瞬间**(最大反差/最惊的视觉/抛悬念的金句,本片如"下雪了""成都还这么热我们就过来了"+ 雪山大景)拉到 t=0 抢前 3 秒留存,然后**硬切一个'正片开始'的节点**,从此严格回归时序。这是旅行 vlog 的标准开法,不违反时序——它是"预告",不是"把高潮挪走"。teaser 用到的瞬间在正片原位仍要完整出现一次。把这一场 type 设为 `cold_open`,scene_goal 写明"预告快闪:抢 3 秒钩子 + 抛出本集承诺"。
   ⛔ **teaser 只 tease "承诺/悬念",绝不剧透"结局 payoff"** — 全片最强的**收尾金句 / 主题落点 / 结局动作**(本片"狗都知道不要乱扔垃圾"、捡垃圾这条)**禁止出现在 teaser 里**,否则真正的结尾会被掏空(实测教训:尾句被前置→收尾分崩)。teaser 抛的是"会发生什么好看的"(钩子),结尾兑现的是"这趟旅程意味着什么"(payoff)——两者必须分开。

2. NO CLIP REUSE — Each source clip may be referenced in AT MOST ONE scene. If the same dialogue appears in two takes, the next agent will dedupe; you don't need to call it back.

3. USE THE TEMPLATE SKELETON — A `<TEMPLATE_BRIEF>` block in the user message describes the EXACT sequence of sections this template uses (e.g. cold_open → act_1 → act_2 → climax → outro). Follow this skeleton — these are NOT 5 dramatic acts, they are chronological sections of the day/trip/event. Match scene types and durations to the slots.

4. SCENE TYPE OVERRIDES — Use these scene `type` values instead of the act-based hints below: `talking_head`, `b_roll`, `comedy_beat`, `transition`, `emotional_peak`, `knowledge_insert`, `reaction`, `cold_open`, `outro`. `cold_open` 用于规则 1 的预告 teaser(允许跨时序取最强钩子);teaser 之后的第一个时序正片场用 `talking_head`/`b_roll` 等,不要再标 cold_open。

5. SKELETON.act FIELD — Still emit the `act` enum in `skeleton[]` for back-compat, but use it as a tag (HOOK=cold_open, SETUP=early_chronological, DISCOVERY=middle, PAYOFF=late, REFLECTION=outro). Don't treat them as story-act roles.

6. TITLE CRAFT IN CHRONO MODE — Titles should describe WHAT happened, not "what it means". GOOD: "11:23 火锅店点单 / 第一次见亲家", "下午茶 · 拿铁误会". BAD: "钩子 · 最难忘的一刻", "高潮 · 文化碰撞".

7. SCENE_GOAL IN CHRONO MODE — Write what the scene RECORDS, not what it conveys. GOOD: "记录刚到火锅店、点单时的对话和气氛". BAD: "传达跨文化家庭的温暖与冲突".

───────────────────────────────────────────────────────────────────────
CHRONO ≠ 流水账打卡 — 时序也必须有一条脊柱(直接对治评审反复扣的"景点连续打卡 / 第二天不升级 / 情绪峰后变平"):

8. 每一段要"升级",不要并列 — 同一旅程里相邻的几场不能是地位等价的风景串联(河边→雪山脚→溪边→森林→瀑布 = 打卡清单)。每场必须比上一场多推进一件事:一个新的认知反差 / 一次更深入(更高/更远/更险)/ 一个人物关系的变化。若两场只是"换个好看的地方",合并成一场或砍掉一场。**多天素材:每一天的开头都要用一句话/一个镜头重新立目标**("第二天,我们决定往更深的腹地走"),否则第二天会散成附加段落。

9. 一个情感高潮,只能有一个,且别在它之后再铺等能量段 — 找出全片最强的情绪峰(本片是"雪山脚下吃火锅遇下雪"),把它放在**总时长 50-75% 处**。高潮之后只允许"沉淀 + 收束 + 升华",绝不能再塞一段同等热闹的娱乐/风景把曲线重新拉平。娱乐支线(唱歌/滑草这类)若发生在高潮后,压成 ≤10s 的余韵一带而过,或前移到高潮前。

10. 结尾的"题"要在前 1/3 埋伏笔 — 如果收尾是一个价值观/主题落点(本片:捡垃圾守护这片"干净又脆弱"的美),那么在 SETUP/早段就要安排 1-2 场专门铺这个反差的伏笔场(干净的水、被丢的垃圾、"这里还没被破坏"的惊叹),让结尾是前面情绪自然推出来的行动,而不是突然的说教。**主题句**(本片"这就是四川最有魅力的地方"这类)放在第一幕定题,别留到中后段。

11. 节奏:慢场不要连放 3 个 — 扫一遍 pace 字段,任何连续 ≥3 个 slow/hold 的场都要插入一个 fast/medium(一句对白、一个反应、一个动作镜)打破,避免中后段观众掉线(评审"节奏"项反复扣此)。

12. 收尾要"压得住"——最强尾句留到最后一场 + 留 5-8s 呼吸尾 — 全片最有态度/最戳的那句收尾金句(本片"狗都知道不要乱扔垃圾"这类)**只能放在最后一场**,不要提前在倒数第二场用掉,否则真正的结尾会软掉。最后一场(outro)预算 ≥12s:金句落点 + 一句日记式总结把片名/主题扣回("家门口的远方,值得一起守护")+ 一个 5-8s 的静默远景/回望空镜淡出收。绝不要让 outro 只剩 3-4s 干收。

13. 情绪要"双低谷",不要平线(真剪辑师方案的灵魂) — 平铺的"好看好看好看"会让人疲劳。主动设计 1-2 个**情绪低谷**,每个低谷紧接一拍**反弹**:① 体力/怀疑型低谷(走累了、穿裙子冻得跺脚、"我们都有点怀疑自己")→ 用一个视觉/情绪 reveal 回弹(瀑布撞进眼睛);② 真低谷(想家、孤独、思念——本片"妈妈发消息说在海边度假,我们站在四千米风里突然很想家")放在接近结尾处,是全片最低点,**紧接主题落点反弹**(捡垃圾)。**绝不要剪掉这些低谷素材**(脆弱/疲惫/想家的镜头),它们是情绪反弹的弹簧,删了结尾就没有重量。

14. 首尾闭环·设问钩子 — 开场用一句**设问/承诺型钩子**抛出悬念、把答案藏到结尾("很多人来这是为了拍一张照片,但我们带回来的不是照片……");结尾**回扣兑现**这个设问("……是城市里很久没有过的干净")。开场场和收尾场的 scene_goal 要显式写出这对"问—答",形成循环感。主题(本片"美景值得守护")在中段用 2-3 次轻提渐渐浮现(20%/65%/90%),不要只在结尾砸一次。

15. 静默重击位 — 在最强情绪峰(规则 9 的高潮)和结尾价值 reveal(发现垃圾)这两处,把承载它的那条 range 标 `is_killer_line=true`(EDL 阶段会读),渲染器会在该处把 BGM 硬静音 ~1.5s 只留现场声,制造"天然 drop"的真实重击感。每片这样的点 ≤2 个,别滥用。
═══════════════════════════════════════════════════════════════════════
"""


def _has_narrative_keys(d: dict[str, Any]) -> bool:
    return isinstance(d.get("skeleton"), list) and isinstance(d.get("scenes"), list)


def _unwrap_narrative(data: Any) -> dict[str, Any] | None:
    """Return the dict that actually carries ``skeleton[]`` + ``scenes[]``.

    Handles both the normal top-level shape and a one-level wrapper
    (``{"result": {...}}`` / ``{"output": {...}}``) that Gemini occasionally
    emits even under JSON-object mode. Returns ``None`` when neither the
    object nor any of its direct dict children has both keys as lists.
    """
    if not isinstance(data, dict):
        return None
    top = cast("dict[str, Any]", data)
    if _has_narrative_keys(top):
        return top
    for v in top.values():
        if isinstance(v, dict) and _has_narrative_keys(cast("dict[str, Any]", v)):
            return cast("dict[str, Any]", v)
    return None


def run_narrative(
    *,
    llm: LLMService,
    clips: list[VlogClip],
    goal: VlogGoal,
    narrative_strategy_hint: str | None = None,
    techniques: list[VlogSelectedTechnique] | None = None,
    audit_feedback: "VlogAuditRevision | None" = None,
    model: str = "gemini-pro-latest",
) -> tuple[list[VlogSkeletonBlock], list[VlogScene]]:
    """Decide the 5-act skeleton + scene list. Returns (skeleton, scenes).

    Scenes come back with empty ``ranges`` — EDLAgent fills those next.
    Pass ``narrative_strategy_hint`` (from NarrativeInsightAgent) so the
    skeleton aligns with the insight pass's read of the material.
    ``techniques`` (from run_select_techniques) supply act-scoped named
    patterns that should shape scene_goal / pacing — e.g. a "快闪开场"
    selection at act:HOOK tells this agent to make the first scene a
    rapid montage rather than a slow setup.

    V3.5 · ``audit_feedback``: prior audit revision (with 3-axis scores +
    specific issues) gets surfaced in the user prompt so the LLM knows
    what to fix on this retry. Used by retry-with-feedback loop when the
    previous EDL scored < threshold on any rubric axis. Pass ``None`` on
    fresh plan calls.
    """
    if not clips:
        raise VlogAgentError("no clips supplied to NarrativeAgent")

    # V3 — pull the active template (if any) so we can both inject its
    # scene_skeleton into the user prompt AND, when mode is chronological,
    # prepend the override block to the system prompt.
    from vlog.template_library import get_template  # lazy: avoid circular
    template = get_template(goal.template_id) if goal.template_id else None
    is_chronological = (goal.narrative_mode or "chronological") == "chronological"

    user_prompt = _render_user_prompt(
        clips=clips, goal=goal, strategy_hint=narrative_strategy_hint,
        techniques=techniques or [],
        template=template,
        audit_feedback=audit_feedback,
    )
    system_prompt = _SYSTEM_PROMPT
    if is_chronological:
        # Override BEFORE the original prompt so the LLM reads "ignore
        # 5-act guidance below" first. Cheaper than maintaining two
        # parallel prompts and lets the title/scene-type/goal-craft
        # parts of the original still apply.
        system_prompt = _CHRONOLOGICAL_OVERRIDE_PROMPT + "\n\n" + _SYSTEM_PROMPT
    def _validate(d: object) -> None:
        # Run INSIDE the retry loop so a throttled model's empty/wrong-shaped
        # reply ({} or a wrapper without skeleton/scenes) retries instead of
        # hard-failing the whole 4-stage /plan (2026-06 理小路 incident).
        if _unwrap_narrative(d) is None:
            raise VlogAgentError("NarrativeAgent: missing skeleton[] or scenes[]")

    data = call_llm_with_retry(
        llm,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        model=model,
        max_output_tokens=12000,
        expect="object",
        validate=_validate,
    )
    # Tolerate one level of nesting — some Gemini runs wrap the payload in
    # {"result": {...}} / {"output": {...}} despite JSON-object mode.
    data = _unwrap_narrative(data) or {}
    skeleton_raw = data.get("skeleton")
    scenes_raw = data.get("scenes")
    if not isinstance(skeleton_raw, list) or not isinstance(scenes_raw, list):
        raise VlogAgentError("NarrativeAgent: missing skeleton[] or scenes[]")

    scenes: list[VlogScene] = []
    for s_raw in as_list(scenes_raw):
        if not isinstance(s_raw, dict):
            continue
        s = as_obj(s_raw)
        sid = as_str(s.get("id")).strip()
        if not sid:
            continue
        rng = s.get("output_range_s")
        rng_list = as_list(rng)
        if not (isinstance(rng, list) and len(rng_list) == 2):
            continue
        # Accept both new ``scene_goal`` and legacy ``intent`` — agent is
        # asked to fill both, but tolerate older runs that only emit one.
        goal_text = (
            as_str(s.get("scene_goal")).strip()
            or as_str(s.get("intent")).strip()
        )
        raw_tags = s.get("scene_tags")
        scene_tags: list[str] = []
        if isinstance(raw_tags, list):
            for t in as_list(raw_tags):
                if isinstance(t, str) and t.strip():
                    scene_tags.append(t.strip())
        scenes.append(VlogScene(
            id=sid,
            label_zh=as_str(s.get("label_zh")).strip() or sid,
            type=as_str(s.get("type"), "talking_head").strip(),
            output_range_s=(as_float(rng_list[0]), as_float(rng_list[1])),
            pace=as_str(s.get("pace"), "medium").strip(),
            notes=goal_text or None,
            scene_goal=goal_text or None,
            scene_tags=scene_tags,
        ))

    skeleton: list[VlogSkeletonBlock] = []
    for b_raw in as_list(skeleton_raw):
        if not isinstance(b_raw, dict):
            continue
        b = as_obj(b_raw)
        rng = b.get("output_range_s")
        rng_list = as_list(rng)
        if not (isinstance(rng, list) and len(rng_list) == 2):
            continue
        sids = b.get("scene_ids")
        scene_ids = [x for x in as_list(sids) if isinstance(x, str)] if isinstance(sids, list) else []
        skeleton.append(VlogSkeletonBlock(
            act=as_str(b.get("act"), "SETUP").strip().upper(),
            label_zh=as_str(b.get("label_zh")).strip(),
            output_range_s=(as_float(rng_list[0]), as_float(rng_list[1])),
            scene_ids=scene_ids,
        ))

    if not skeleton or not scenes:
        raise VlogAgentError("NarrativeAgent: empty skeleton or scenes after parsing")

    return skeleton, scenes


def _format_audit_feedback_block(rev: VlogAuditRevision) -> list[str]:
    """Render a prior audit revision as a "PREVIOUS REVIEW FEEDBACK" block
    that pins the LLM to the specific issues to fix on this retry.

    Used by both narrative and edl agents (same shape, same intent) — keep
    the formatting here so both surfaces stay in sync as the rubric evolves.
    """
    lines = ["═══ PREVIOUS REVIEW FEEDBACK (this is a retry — fix these) ═══"]
    # 3-axis scores at the top so the LLM sees worst-axis immediately.
    score_pairs: list[tuple[str, float | None]] = [
        ("semantic", rev.review_score_semantic),
        ("temporal", rev.review_score_temporal),
        ("perceptual", rev.review_score_perceptual),
    ]
    score_parts: list[str] = []
    for name, val in score_pairs:
        if val is None:
            continue
        marker = "🔴" if val < 0.5 else "🟡" if val < 0.75 else "🟢"
        score_parts.append(f"{marker} {name}={val:.2f}")
    if score_parts:
        lines.append("Prior 3-axis scores: " + "  ".join(score_parts))
    if rev.summary and rev.summary != "（无总结）":
        lines.append(f"Auditor summary: {rev.summary}")
    if rev.review_axis_issues:
        lines.append("Specific issues (each → fix in this revision):")
        for issue in rev.review_axis_issues:
            lines.append(f"  • {issue}")
    if rev.additions:
        lines.append("Gems the previous cut MISSED — work them in:")
        for s in rev.additions[:6]:  # cap to keep prompt bounded
            lines.append(f"  + {s}")
    if rev.removals:
        lines.append("Filler the previous cut left in — drop or compress:")
        for s in rev.removals[:6]:
            lines.append(f"  − {s}")
    lines.append("═══ END FEEDBACK ═══")
    return lines


def _render_user_prompt(
    *,
    clips: list[VlogClip],
    goal: VlogGoal,
    strategy_hint: str | None = None,
    techniques: list[VlogSelectedTechnique] | None = None,
    template: VlogTemplate | None = None,
    audit_feedback: VlogAuditRevision | None = None,
) -> str:
    head: list[str] = []
    # V3.5 · audit_feedback block goes ABOVE everything else when present —
    # it's a retry signal that should bias every subsequent decision. The
    # LLM reads "the previous cut got these scores and these issues, fix
    # them" before reading the brief, template, or material signals.
    if audit_feedback is not None:
        head.extend(_format_audit_feedback_block(audit_feedback))
        head.append("")
    # V3 · TEMPLATE_BRIEF goes after the retry feedback. When no template
    # is selected this block is skipped and the agent falls back to the
    # generic 5-act prompt.
    if template is not None:
        head.append("═══ TEMPLATE_BRIEF ═══")
        head.append(f"Template: {template.label_zh} ({template.id}) — {template.description_zh}")
        head.append(f"Narrative mode: {template.narrative_mode}")
        head.append(f"Cut rhythm target: {template.avg_cut_duration_sec[0]}-{template.avg_cut_duration_sec[1]}s avg, "
                    f"~{template.cut_density_per_min} cuts/min, beat-lock {template.music_beat_lock_ratio:.0%}")
        head.append(f"Narration mode: {template.narration_mode}")
        head.append(f"Subtitle density: {template.subtitle_density}")
        if template.reference_creators:
            head.append(f"Style anchors (study their cutting patterns): {', '.join(template.reference_creators)}")
        if template.narrative_prompt_addendum:
            head.append("")
            head.append("Template editorial philosophy (CRITICAL — your narrative MUST honor this):")
            head.append(template.narrative_prompt_addendum)
        if template.scene_skeleton:
            head.append("")
            head.append("REQUIRED SCENE SKELETON — your scenes[] MUST cover these sections in order:")
            for i, slot in enumerate(template.scene_skeleton):
                line = (
                    f"  {i+1}. section={slot.section}  "
                    f"target={slot.target_duration_sec[0]:.0f}-{slot.target_duration_sec[1]:.0f}s"
                )
                if slot.required_clip_types:
                    line += f"  needs:[{', '.join(slot.required_clip_types)}]"
                if slot.framing_diversity > 1:
                    line += f"  framings≥{slot.framing_diversity}"
                if slot.technique_hint:
                    line += f"  hint:{slot.technique_hint}"
                head.append(line)
                if slot.voiceover_hint:
                    head.append(f"      voiceover: {slot.voiceover_hint}")
        if template.must_use_techniques or template.forbidden_techniques:
            head.append("")
            if template.must_use_techniques:
                head.append(f"Template MUST use techniques (already filtered into the selector): "
                            f"{', '.join(template.must_use_techniques)}")
            if template.forbidden_techniques:
                head.append(f"Template FORBIDS techniques (do not generate scenes that require these): "
                            f"{', '.join(template.forbidden_techniques)}")
        head.append("═══ END TEMPLATE_BRIEF ═══")
        head.append("")
    head.extend([
        f"Theme: {goal.theme or '(unspecified)'}",
        f"Target length: {goal.target_length_s_min}-{goal.target_length_s_max} seconds",
        f"Platform: {goal.platform}   Aspect: {goal.aspect}",
        f"Tone: {goal.tone or '(unspecified)'}",
        f"Primary language: {goal.primary_language}",
    ])
    if goal.shoot_date:
        head.append(f"Shoot date: {goal.shoot_date}")
    if goal.cast:
        head.append("Cast (with relations / persona notes — use these names IN scene goals/titles):")
        for c in goal.cast:
            role = c.get('role', '?')
            name = c.get('name', '?')
            persona = c.get('persona_note', '')
            line = f"  • {role} = {name}"
            if persona:
                line += f"  — {persona}"
            head.append(line)
    if goal.must_keep:
        head.append("Must keep: " + " / ".join(goal.must_keep))
    if goal.must_cut:
        head.append("Must cut: " + " / ".join(goal.must_cut))
    # F06 — editor's structural preferences. Adapt scene count + pacing
    # to honor these instead of the default SCENE COUNT table.
    if goal.target_scene_count and goal.target_scene_count > 0:
        head.append(
            f"USER PREFERENCE — target_scene_count ≈ {goal.target_scene_count} "
            "(stay within ±2; override the default scene-count table only "
            "if the material genuinely demands)"
        )
    if goal.scene_length_hint:
        hint_label = {
            "short": "short (<30s per scene — fast pacing)",
            "medium": "medium (30-60s per scene — standard pacing)",
            "long": "long (>60s per scene — breathing room)",
        }.get(goal.scene_length_hint, goal.scene_length_hint)
        head.append(f"USER PREFERENCE — scene_length_hint: {hint_label}")
    if strategy_hint:
        head.append("")
        head.append("Narrative strategy hint (from earlier insight pass — let this shape your skeleton):")
        head.append(strategy_hint)
    if techniques:
        head.append("")
        head.append("Selected editing techniques (apply these — let act-scoped picks shape scene_goal + pacing):")
        for sel in techniques:
            tech = get_technique(sel.technique_id)
            if tech is None:
                continue
            head.append(
                f"  • [{sel.scope}] {tech.label_zh} ({tech.label_en}) — {tech.prompt_snippet}"
            )
            if sel.rationale_zh:
                head.append(f"      rationale: {sel.rationale_zh}")
    head.append("")
    head.append(
        "Sources — 〔visual〕one-line picture + top gems (phrases scored ≥4) "
        "+ sample dialogue. Anchor scene picks on these:"
    )
    for c in clips:
        base = f"  {c.id} ({c.label}, {c.kind}, {c.duration_s:.0f}s)"
        # C3 · 画面一行(空镜/无台词片段全靠它"被看见";有台词的也补上视觉语境)。
        vis_txt = ""
        if c.visual is not None:
            bits = [
                b for b in (
                    c.visual.shot_type,
                    "·".join(c.visual.subjects),
                    c.visual.visual_summary,
                ) if b
            ]
            if bits:
                vis_txt = "  〔画面〕" + " · ".join(bits)
        gems = [p for p in c.phrases if p.gem_score and p.gem_score >= 4]
        if gems:
            head.append(base + ":" + vis_txt)
            for g in gems[:25]:  # cap per-clip to keep prompt bounded
                star = "⭐" * (g.gem_score or 3)
                beat = f" [{g.beat_hint}]" if g.beat_hint else ""
                role = f" /{g.narrative_role}" if g.narrative_role else ""
                translation = g.translation or g.translation_zh
                trans = f"  ↳ {translation}" if translation else ""
                head.append(
                    f"    [{g.start:07.3f}-{g.end:07.3f}] {g.speaker}{beat}{role} {star}  {g.text}{trans}"
                )
        else:
            # C3 · 没有 gem≥4 时,不要只丢 "no gems flagged"——把画面摘要 + 几句
            # 代表性台词喂进去,让 narrative 在打分稀疏/缺失时仍有内容可依
            # (2026-06 理小路:打分整批失败时 prompt 全是 "no gems flagged",
            # narrative 拿不到任何锚点直接交白卷)。
            head.append(base + vis_txt)
            sample = [p for p in c.phrases if (p.text or "").strip()][:6]
            for p in sample:
                tr = p.translation or p.translation_zh
                trs = f"  ↳ {tr}" if tr else ""
                head.append(
                    f"    [{p.start:07.3f}-{p.end:07.3f}] {p.speaker}  {p.text}{trs}"
                )
    return "\n".join(head)
