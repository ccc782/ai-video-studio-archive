"""Canonical VLOG craft-template library — V3.

Each entry is a complete "VLOG-type SOP" encoded as data: scene skeleton,
rhythm rules, narration mode, subtitle style, locked-in techniques, BGM
mood, color grading, reference creators, and LLM prompt injections.

When the user picks a template in the Analysis tab, the 4-agent pipeline
honors it: narrative_agent reads the scene_skeleton (no inventing a 5-act
arc), technique_selector picks only from the white-list, edl_agent gets
rhythm rules as hard constraints, audit_agent checks delivery promises.

Curation rules:
  * Templates are HIGH-LEVEL ("城市漫游周末" — a whole vlog type), techniques
    are LOW-LEVEL ("快闪开场" — one atomic move). One template references
    many techniques.
  * Every ``must_use_techniques`` / ``encouraged`` / ``forbidden`` id MUST
    exist in ``vlog/technique_library.py``. The audit at module-load time
    catches typos. Adding a new template that needs a new technique?
    Add the technique first.
  * ``narrative_prompt_addendum`` is where the editorial philosophy lives —
    write in the primary content language, in the second-person voice of
    a senior editor briefing the LLM. ≤ 250 words.

Frontend fetches via ``GET /api/vlog/template-library``.
"""

from __future__ import annotations

from state.vlog_state import VlogSceneSlot, VlogTemplate
from vlog.technique_library import get_technique


# ── Catalog ────────────────────────────────────────────────────────────────


_TEMPLATES: list[VlogTemplate] = [

    # ── 1. Family Reunion Travel ───────────────────────────────────────────
    VlogTemplate(
        id="family_reunion_travel",
        label_zh="🏞️ 家庭团聚旅行",
        label_en="Family reunion travel vlog",
        description_zh="多人物、跨语言、温情中带笑点；按行程时间顺序铺，不戏剧化重排",
        typical_duration=(300, 720),
        target_platforms=["bilibili", "xiaohongshu", "douyin"],
        required_material_signals={
            "has_multiple_people": True,
            "min_people_count": 3,
            "has_outdoor": True,
            "multi_language_speech": True,
            "has_kids_or_elderly": True,
        },
        scene_skeleton=[
            VlogSceneSlot(
                section="cold_open",
                target_duration_sec=(5.0, 10.0),
                required_clip_types=["family_hug", "wide_establishing"],
                framing_diversity=3,
                technique_hint="pulled_forward_quote",
                voiceover_hint="用最金的一句团聚对话开场（双语都保留）",
            ),
            VlogSceneSlot(
                section="act_1",
                target_duration_sec=(60.0, 120.0),
                required_clip_types=["arrival", "talking_head", "meal_prep"],
                framing_diversity=4,
                technique_hint="in_motion_intro",
                voiceover_hint="到达 / 第一面 / 安顿下来——按时间走，不要跳",
            ),
            VlogSceneSlot(
                section="act_2",
                target_duration_sec=(90.0, 180.0),
                required_clip_types=["outdoor_activity", "group_photo", "reaction"],
                framing_diversity=5,
                voiceover_hint="共度时光——多用反应镜，少用旁白",
            ),
            VlogSceneSlot(
                section="climax",
                target_duration_sec=(30.0, 60.0),
                required_clip_types=["emotional_moment", "hug", "toast"],
                framing_diversity=3,
                technique_hint="silent_beat_after_heavy_line",
                voiceover_hint="一个最重的情感落点——让画面承担，不让旁白承担",
            ),
            VlogSceneSlot(
                section="outro",
                target_duration_sec=(10.0, 20.0),
                required_clip_types=["goodbye", "sunset", "wave"],
                framing_diversity=2,
                technique_hint="title_card_outro",
                voiceover_hint="一句日记式总结 + 下次再见",
            ),
        ],
        narrative_mode="chronological",
        avg_cut_duration_sec=(2.0, 3.5),
        cut_density_per_min=20,
        music_beat_lock_ratio=0.4,
        narration_mode="diary_first_person",
        subtitle_style_id="warm_handwritten_bilingual",
        subtitle_density="normal",
        must_use_techniques=[
            "pulled_forward_quote",
            "translation_back_and_forth",
            "reaction_cut_rhythm",
        ],
        encouraged_techniques=[
            "j_cut_into_scene",
            "silent_beat_after_heavy_line",
            "slowdown_close_up",
            "payoff_landing",
            "bilingual_echo",
        ],
        forbidden_techniques=[
            "fast_flash_opener",
            "midpoint_comedy_revive",
        ],
        bgm_mood_tags=["warm", "acoustic", "piano", "family"],
        bgm_bpm_range=(60, 90),
        lut_id=None,
        color_grade_prompt=(
            "warm tungsten lift, slight green tint in midtones, preserve "
            "skin tone naturally, no teal-orange split"
        ),
        reference_creators=["李子柒(慢节奏)", "多妈daily", "Emma Chamberlain"],
        narrative_prompt_addendum=(
            "这是一个跨文化家庭团聚的 vlog。剪辑哲学："
            "① 严格按拍摄时间顺序铺，绝不重排片段，绝不重复使用同一个素材。"
            "② 双语原话保留，不要「修正」长辈或孩子的用词。"
            "③ 优先选与「团聚 / 重逢 / 文化差异 / 温情」相关的金句；长辈和孩子台词权重 +30%。"
            "④ 避免戏剧化金句、避免编导式旁白；留质朴的口语、让画面承担情绪。"
            "⑤ scene_goal 写「这一场在记录什么」，不要写「这一场在传达什么寓意」。"
        ),
        edl_prompt_addendum=(
            "平均 cut 时长 2-3.5s，每分钟约 20 次切换。BGM 卡点要求宽松(40%)，"
            "情绪重的句子后面留 0.5-1s 静默尾巴。优先 J-cut 把环境音延续到下一镜头。"
        ),
    ),

    # ── 2. Food 探店 ──────────────────────────────────────────────────────
    VlogTemplate(
        id="food_tanstore_oneday",
        label_zh="🍜 美食探店一日",
        label_en="Food tasting / restaurant review vlog",
        description_zh="快节奏、特写多、笑点驱动；成品先行，每道菜固定 8-12s 节奏",
        typical_duration=(60, 180),
        target_platforms=["douyin", "xiaohongshu"],
        required_material_signals={
            "has_food_closeup": True,
            "min_dish_count": 3,
            "has_restaurant_interior": True,
            "has_eating_reaction": True,
        },
        scene_skeleton=[
            VlogSceneSlot(
                section="cold_open",
                target_duration_sec=(2.0, 4.0),
                required_clip_types=["food_macro", "steam_or_oil", "biting"],
                framing_diversity=2,
                technique_hint="pulled_forward_quote",
                voiceover_hint="店名 + 一句钩子（'上海最难订的店' / 'XX 三杰'）",
            ),
            VlogSceneSlot(
                section="act_1",
                target_duration_sec=(10.0, 20.0),
                required_clip_types=["restaurant_exterior", "menu", "ordering"],
                framing_diversity=3,
                voiceover_hint="店门 + 点单——节奏要快，每镜头 ≤2s",
            ),
            VlogSceneSlot(
                section="act_2",
                target_duration_sec=(60.0, 120.0),
                required_clip_types=["dish_serving", "dish_closeup", "eating_face"],
                framing_diversity=4,
                technique_hint="detail_string",
                voiceover_hint="每道菜 8-12s：上菜→特写→入口→反应",
            ),
            VlogSceneSlot(
                section="outro",
                target_duration_sec=(5.0, 10.0),
                required_clip_types=["bill", "address"],
                framing_diversity=1,
                voiceover_hint="人均 + 推荐指数 + 地址定位",
            ),
        ],
        narrative_mode="chronological",
        avg_cut_duration_sec=(0.8, 1.5),
        cut_density_per_min=40,
        music_beat_lock_ratio=0.85,
        narration_mode="host_to_camera",
        subtitle_style_id="variety_big_caption_emoji",
        subtitle_density="burst",
        must_use_techniques=[
            "pulled_forward_quote",
            "detail_string",
            "punchline_compression",
        ],
        encouraged_techniques=[
            "reaction_cut_rhythm",
            "match_cut_on_action",
            "b_roll_under_vo",
        ],
        forbidden_techniques=[
            "silent_beat_after_heavy_line",
            "quiet_exit",
            "slowdown_close_up",
        ],
        bgm_mood_tags=["upbeat", "hip_hop", "electronic"],
        bgm_bpm_range=(110, 140),
        lut_id=None,
        color_grade_prompt=(
            "high saturation on food, warm highlights, punchy contrast, "
            "slightly oversaturated reds and yellows"
        ),
        reference_creators=["密子君", "Mark Wiens", "浪胃仙"],
        narrative_prompt_addendum=(
            "这是一个美食探店 vlog。剪辑哲学："
            "① 严格「成品先行」——cold open 一定是 2-4s 的菜品大特写。"
            "② 每道菜固定节奏：上菜 → 摆盘特写 → 入口 → 反应表情 → 一句评价，控制在 8-12s。"
            "③ 综艺式大字幕：关键词放大、emoji、价格惊喜瞬间硬卡字幕。"
            "④ BGM 强卡点(≥85%)，cut 必须落在鼓点上。"
            "⑤ outro 必须有人均价格 + 地址，方便观众跟拍。"
        ),
        edl_prompt_addendum=(
            "平均 cut 时长 0.8-1.5s，每分钟约 40 次切换。BGM 卡点强制(≥85%)，"
            "BPM 110-140 区间。字幕密度 burst — 每 1-2s 一条。"
        ),
    ),

    # ── 3. Kid Growth Diary ────────────────────────────────────────────────
    VlogTemplate(
        id="kid_growth_diary",
        label_zh="👶 孩子成长记录",
        label_en="Kid growth diary vlog",
        description_zh="家长视角记录孩子日常；保留童言原声、不煽情、让画面说话",
        typical_duration=(180, 480),
        target_platforms=["bilibili", "xiaohongshu"],
        required_material_signals={
            "kid_face_screen_ratio": 0.4,
            "has_kid_speech": True,
            "multi_day_or_milestone": True,
        },
        scene_skeleton=[
            VlogSceneSlot(
                section="cold_open",
                target_duration_sec=(3.0, 6.0),
                required_clip_types=["kid_smile_closeup", "kid_first_word"],
                framing_diversity=2,
                technique_hint="pulled_forward_quote",
                voiceover_hint="孩子说的最金的一句话前置（不要翻译、不要修正）",
            ),
            VlogSceneSlot(
                section="act_1",
                target_duration_sec=(60.0, 120.0),
                required_clip_types=["morning_routine", "playing", "parent_interaction"],
                framing_diversity=4,
                technique_hint="j_cut_into_scene",
                voiceover_hint="日常切片——多 B-roll 少旁白",
            ),
            VlogSceneSlot(
                section="act_2",
                target_duration_sec=(60.0, 180.0),
                required_clip_types=["activity", "learning_moment", "struggle_or_win"],
                framing_diversity=4,
                voiceover_hint="一个小小的成长瞬间——给画面留时间",
            ),
            VlogSceneSlot(
                section="outro",
                target_duration_sec=(10.0, 20.0),
                required_clip_types=["sleeping", "hug", "freeze_frame"],
                framing_diversity=2,
                technique_hint="title_card_outro",
                voiceover_hint="孩子年龄 + 日期 + 一句静的感想（不要「妈妈爱你」这种）",
            ),
        ],
        narrative_mode="chronological",
        avg_cut_duration_sec=(1.8, 3.0),
        cut_density_per_min=22,
        music_beat_lock_ratio=0.3,
        narration_mode="post_voiceover",
        subtitle_style_id="round_handwritten_pastel",
        subtitle_density="sparse",
        must_use_techniques=[
            "pulled_forward_quote",
            "j_cut_into_scene",
            "slowdown_close_up",
        ],
        encouraged_techniques=[
            "silent_beat_after_heavy_line",
            "micro_expression_hold",
            "title_card_outro",
            "payoff_landing",
        ],
        forbidden_techniques=[
            "fast_flash_opener",
            "midpoint_comedy_revive",
            "punchline_compression",
        ],
        bgm_mood_tags=["warm", "piano", "music_box", "gentle_acoustic"],
        bgm_bpm_range=(60, 85),
        lut_id=None,
        color_grade_prompt=(
            "soft warm look, lifted shadows, pastel saturation, "
            "natural skin tones, no heavy contrast"
        ),
        reference_creators=["多妈daily", "朱一旦", "The ACE Family"],
        narrative_prompt_addendum=(
            "这是一个家长记录孩子成长的 vlog。剪辑哲学："
            "① 保留孩子原声不翻译、不修正用词错误——童言童语就是萌点。"
            "② 优先选孩子的金句、家长的旁观式 voiceover；禁止煽情过度的句子。"
            "③ 让画面承担情绪，不让旁白承担情绪。"
            "④ outro 用 freeze frame + 孩子年龄/日期字幕，不要「妈妈永远爱你」这种煽情。"
            "⑤ scene_goal 写「这一场在记录什么生活片段」。"
        ),
        edl_prompt_addendum=(
            "平均 cut 时长 1.8-3s，节奏慢。BGM 卡点弱(30%)，让自然环境音占主导。"
            "孩子笑场 / 哭场使用慢放强调。outro 必须 freeze frame 收。"
        ),
    ),

    # ── 4. City Walk Weekend ───────────────────────────────────────────────
    VlogTemplate(
        id="city_walk_weekend",
        label_zh="🌆 城市漫游周末",
        label_en="City walk weekend vlog",
        description_zh="文艺空镜 + 第一视角行走；节奏中慢、字幕极少、胶片调色",
        typical_duration=(180, 360),
        target_platforms=["xiaohongshu", "bilibili"],
        required_material_signals={
            "has_outdoor_walking": True,
            "min_locations": 2,
            "preferred_time_of_day": ["afternoon", "sunset"],
            "has_pov_walking": True,
        },
        scene_skeleton=[
            VlogSceneSlot(
                section="cold_open",
                target_duration_sec=(5.0, 10.0),
                required_clip_types=["street_sign", "location_wide"],
                framing_diversity=2,
                technique_hint="in_motion_intro",
                voiceover_hint="一句点城市/区域名 + 周几（'周六、上海武康路'）",
            ),
            VlogSceneSlot(
                section="act_1",
                target_duration_sec=(40.0, 80.0),
                required_clip_types=["cafe_or_shop", "detail_object", "walking_pov"],
                framing_diversity=4,
                voiceover_hint="第一站——咖啡 / 二手店 / 街拍 / 三选一",
            ),
            VlogSceneSlot(
                section="act_2",
                target_duration_sec=(60.0, 120.0),
                required_clip_types=["new_location", "food_or_drink", "candid_moment"],
                framing_diversity=5,
                voiceover_hint="第二站到第三站的流转——多 B-roll 少口播",
            ),
            VlogSceneSlot(
                section="outro",
                target_duration_sec=(15.0, 30.0),
                required_clip_types=["sunset", "walking_away_back"],
                framing_diversity=2,
                technique_hint="quiet_exit",
                voiceover_hint="一句治愈感总结，留白",
            ),
        ],
        narrative_mode="chronological",
        avg_cut_duration_sec=(2.5, 4.0),
        cut_density_per_min=16,
        music_beat_lock_ratio=0.5,
        narration_mode="diary_first_person",
        subtitle_style_id="minimal_serif_centered",
        subtitle_density="sparse",
        must_use_techniques=[
            "in_motion_intro",
            "j_cut_into_scene",
            "detail_string",
        ],
        encouraged_techniques=[
            "b_roll_under_vo",
            "visual_callback_to_opener",
            "quiet_exit",
            "slowdown_close_up",
        ],
        forbidden_techniques=[
            "midpoint_comedy_revive",
            "punchline_compression",
            "fast_flash_opener",
        ],
        bgm_mood_tags=["lo_fi", "jazz", "ambient", "mellow"],
        bgm_bpm_range=(70, 95),
        lut_id=None,
        color_grade_prompt=(
            "film emulation: high lift, low contrast, slight green-orange "
            "split, faded highlights, grain 8%"
        ),
        reference_creators=["拉宏桑", "大头马", "Beny Lin"],
        narrative_prompt_addendum=(
            "这是一个城市漫游 / 周末记录 vlog。剪辑哲学："
            "① 节奏松弛——每个场景给 15-25s 沉浸感，不要赶。"
            "② 大量空镜 + 第一视角行走，环境音作底；旁白少而精，一句话点穴。"
            "③ 字幕极少：一段一句，居中衬线，6-10 字。"
            "④ outro 必须 sunset / 落日 / 街道远去背影 + 一句「治愈感」的话。"
            "⑤ 禁止戏剧化、禁止信息密集、禁止综艺式大字幕。"
        ),
        edl_prompt_addendum=(
            "平均 cut 时长 2.5-4s，节奏中慢。BGM 卡点 50%。"
            "胶片质感优先，每场之间用 J-cut 让环境音延续 0.5-1s。"
        ),
    ),

    # ── 5. Tutorial Step-by-Step ───────────────────────────────────────────
    VlogTemplate(
        id="tutorial_step_by_step",
        label_zh="📚 教程教学",
        label_en="Step-by-step tutorial vlog",
        description_zh="结果先行、步骤清晰、字幕重；面向「学完就能做」的实操型用户",
        typical_duration=(180, 480),
        target_platforms=["bilibili", "douyin", "xiaohongshu"],
        required_material_signals={
            "has_demo_screen_or_hands": True,
            "has_host_to_camera": True,
            "has_result_shot": True,
        },
        scene_skeleton=[
            VlogSceneSlot(
                section="cold_open",
                target_duration_sec=(3.0, 8.0),
                required_clip_types=["result_preview", "host_intro"],
                framing_diversity=2,
                technique_hint="pulled_forward_quote",
                voiceover_hint="X 步搞定 Y + 成品先展示——不要寒暄",
            ),
            VlogSceneSlot(
                section="act_1",
                target_duration_sec=(60.0, 150.0),
                required_clip_types=["step_1_demo", "host_explanation", "detail_macro"],
                framing_diversity=3,
                technique_hint="knowledge_insert",
                voiceover_hint="第 1 步——配大字步骤卡 + 关键操作慢放",
            ),
            VlogSceneSlot(
                section="act_2",
                target_duration_sec=(60.0, 150.0),
                required_clip_types=["step_2_demo", "step_3_demo", "common_mistake"],
                framing_diversity=4,
                voiceover_hint="后续步骤 + 一个常见坑——避坑提示要明显",
            ),
            VlogSceneSlot(
                section="outro",
                target_duration_sec=(10.0, 20.0),
                required_clip_types=["final_result", "host_outro"],
                framing_diversity=2,
                technique_hint="title_card_outro",
                voiceover_hint="再放成品 + 求三连 / 收藏",
            ),
        ],
        narrative_mode="story_arc",
        avg_cut_duration_sec=(1.5, 3.0),
        cut_density_per_min=24,
        music_beat_lock_ratio=0.3,
        narration_mode="host_to_camera",
        subtitle_style_id="step_card_bold",
        subtitle_density="normal",
        must_use_techniques=[
            "pulled_forward_quote",
            "title_card_outro",
            "knowledge_insert",
        ],
        encouraged_techniques=[
            "detail_string",
            "match_cut_on_action",
            "payoff_landing",
            "b_roll_under_vo",
        ],
        forbidden_techniques=[
            "translation_back_and_forth",
            "midpoint_comedy_revive",
            "silent_beat_after_heavy_line",
        ],
        bgm_mood_tags=["upbeat_instrumental", "focus", "modern_pop"],
        bgm_bpm_range=(95, 120),
        lut_id=None,
        color_grade_prompt=(
            "clean neutral grade, slight contrast boost, accurate skin tone, "
            "no creative grading"
        ),
        reference_creators=["Peter McKinnon(教程)", "何同学"],
        narrative_prompt_addendum=(
            "这是一个教程教学 vlog。剪辑哲学："
            "① 必须「结果先行」——cold open 一定是 3-8s 的成品展示 + 一句「X 步搞定 Y」。"
            "② 每个 step 必须有大字步骤卡硬切；host 口播每 step ≤30s。"
            "③ 避免冗余客套（「大家好我是 xxx」超过 3s 直接砍）。"
            "④ 关键操作慢放 + 文字标注；常见错误必须标黄/标红警示。"
            "⑤ outro 再放成品一次 + 求三连。"
        ),
        edl_prompt_addendum=(
            "平均 cut 时长 1.5-3s，每分钟约 24 切换。BGM 卡点弱(30%)——"
            "教程类节奏服从内容而非音乐。字幕密度 normal，大字步骤卡硬切。"
        ),
    ),
]


# ── Module-load audit ─────────────────────────────────────────────────────
# Templates reference VlogTechnique ids from technique_library.py — typos
# would silently degrade plan quality (technique_selector would skip the
# id). Catch them at import time.

def _audit_templates() -> None:
    for tpl in _TEMPLATES:
        for tid in (
            tpl.must_use_techniques
            + tpl.encouraged_techniques
            + tpl.forbidden_techniques
        ):
            if get_technique(tid) is None:
                raise ValueError(
                    f"template_library: template {tpl.id!r} references "
                    f"unknown technique id {tid!r} — fix or add it to "
                    f"technique_library.py"
                )


_audit_templates()


# ── Public API ────────────────────────────────────────────────────────────


def all_templates() -> list[VlogTemplate]:
    """Return a copy of the catalog. Callers must not mutate."""
    return list(_TEMPLATES)


def get_template(template_id: str) -> VlogTemplate | None:
    """Look up by id. Returns None when missing — callers should handle
    'no template selected' (fallback to generic 5-act pipeline)."""
    if not template_id:
        return None
    for t in _TEMPLATES:
        if t.id == template_id:
            return t
    return None


__all__ = [
    "all_templates",
    "get_template",
]
