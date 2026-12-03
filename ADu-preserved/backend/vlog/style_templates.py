"""VLOG 模版风格体系 —— 把不同 VLOG 风格刻画成一组可被渲染器/编导 agent 消费的参数。

来源:`docs/VLOG_EDITING_KNOWLEDGE.md` + 研究 R5 的 9 张风格配方卡。每个模版定义节奏
(镜头时长档/L剪强度)、配乐(mood/BPM/ducking)、字幕花字样式、开/结尾范式、转场偏好。

用法:
    from vlog.style_templates import get_template, list_templates
    t = get_template("travel")        # → VlogStyleTemplate
    t.broll_cap_s, t.bgm_mood, t.title_color_ass, ...

"快闪卡点开场"(fastcut)是**正交模块**:任何模版都可叠加 `fastcut_opening=True`。
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class VlogStyleTemplate:
    """一套 VLOG 风格的可执行参数。颜色用 ASS 格式 &HAABBGGRR / &HBBGGRR。"""

    name: str
    label_zh: str
    # 适用 / 情绪
    suited_for: str
    # ── 节奏 ──
    broll_cap_s: float          # 无台词空镜最长展示
    photo_cap_s: float          # 照片最长展示
    max_photo_run: int          # 连续照片上限
    spill_max_s: float          # L 剪:对话原声盖到空镜的最大延展
    pace_note: str              # 节奏描述(给 agent/人看)
    # ── 配乐 ──
    bgm_mood: list[str]         # 选曲 mood 标签(喂 BGM picker)
    bgm_bpm: tuple[int, int]    # 期望 BPM 区间
    music_bed_lufs: int         # 空镜段音乐垫底响度
    duck_ratio: int             # 对话 ducking 强度
    # ── 字幕 / 花字 ──
    caption_style: str          # "clean"(小白字极简) | "splashy"(大花字)
    title_font: str             # 花字标题字体
    title_color_ass: str        # 花字标题主色(ASS &HBBGGRR)
    dialogue_size: int          # 对白字幕字号(1080×1920 基准)
    # ── 开 / 结尾 / 转场 ──
    opening: str                # 开场范式描述
    ending: str                 # 结尾范式描述
    transition: str             # "hard" | "crossfade" | "mixed"
    fastcut_opening: bool = False   # 是否默认叠加快闪卡点开场
    # ── 调色(未来接 LUT)──
    color_grade: str = "neutral"
    tags: list[str] = field(default_factory=list[str])
    # ── 🎬 剪辑大师编导哲学(2026-06:让编导判断按 VLOG 类型分化)──
    # 这些不是渲染参数,而是喂给编导蓝图 agent 的"这类片子该怎么想"的思路。
    # 不同 VLOG 类型 = 不同情绪处理哲学(治愈慢 vs 运动燃 是两套逻辑)。
    editorial_philosophy: str = ""   # 一句话:这类片的剪辑灵魂/最高准则
    emotional_arc: str = ""          # 情绪弧形状(散文,给 agent/人看)
    narration_density_default: str = "medium"  # sparse|medium|full — 这类片的旁白密度
    hook_style: str = ""             # 这类片的开场钩子该怎么开
    protect: str = ""                # 这类片必须保护、绝不能剪掉的东西
    # 机器可读弧形状(蓝图质量闸门用,blueprint_quality.emotion_arc_issues 校验):
    # rising_multi_peak(旅行:终峰在后段最高)| small_waves(日常/美食:小起伏)|
    # gentle_flat(治愈/citywalk:平缓无暴峰)| peak_stacking(运动:持续高能)|
    # single_late_peak(电影感:单一高潮 65-98%)| crescendo(总结:渐强终峰)
    arc_shape: str = "small_waves"


# 暖黄(energy)= &H0008D7FF;白 = &H00FFFFFF;暖橙 = &H000C7DFF;
# 莫兰迪浅 = &H00E8E0D8;青 = &H00F0E000;复古土黄 = &H0040A0D0
_TEMPLATES: dict[str, VlogStyleTemplate] = {
    "travel": VlogStyleTemplate(
        name="travel", label_zh="旅行 · 高光叙事", suited_for="出行/探险/自然地标,兴奋向往史诗感",
        broll_cap_s=5.0, photo_cap_s=3.5, max_photo_run=2, spill_max_s=2.5,
        pace_note="中快·动静交替:动态1-2.5s快切,风光大景4-6s",
        bgm_mood=["uplifting", "epic", "travel", "indie", "energetic"], bgm_bpm=(90, 120),
        music_bed_lufs=-22, duck_ratio=14,
        caption_style="clean", title_font="YouSheBiaoTiHei", title_color_ass="&H0008D7FF",
        dialogue_size=46,
        opening="3秒高光大景+目的地悬念文案", ending="总结文案+落日/远景升华", transition="hard",
        fastcut_opening=True, color_grade="teal_orange", tags=["旅行", "vlog"],
        editorial_philosophy="旅行片是'带观众亲历一段旅程的情绪变化',不是景点罗列。找到这趟旅行的一个'转变'(期待→震撼→留恋),让每个地点都服务这条线。",
        emotional_arc="渐强多峰:出发的期待→途中的发现→高潮的震撼(75-90%)→归途的留恋;终峰最高。",
        narration_density_default="medium",
        hook_style="第一秒甩最震撼的一帧或最有反差的原声('成都还在夏天,我撞进了雪里'),承诺一段值得看的旅程但不剧透高潮。",
        protect="震撼大景的呼吸时长、旅途中真实的情绪瞬间(惊叹/疲惫/感动),别为压时长切碎。",
        arc_shape="rising_multi_peak",
    ),
    "daily": VlogStyleTemplate(
        name="daily", label_zh="日常 · 流水账克星", suited_for="一日生活/居家/工作,亲切松弛真实",
        broll_cap_s=4.0, photo_cap_s=3.0, max_photo_run=2, spill_max_s=2.5,
        pace_note="中稳:镜头3-5s,情节-细节-感悟框架避流水账",
        bgm_mood=["calm", "warm", "lofi", "acoustic", "chill"], bgm_bpm=(70, 95),
        music_bed_lufs=-24, duck_ratio=14,
        caption_style="clean", title_font="思源黑体 CN", title_color_ass="&H00FFFFFF",
        dialogue_size=46,
        opening="人物动作起手(开门/起床)直接进主题", ending="一句感悟收尾", transition="mixed",
        color_grade="fresh", tags=["日常", "生活"],
        editorial_philosophy="日常片的魅力是'真实的松弛感和共鸣',不是记流水账。用'情节-细节-感悟'串一天,让观众觉得'这就是我的生活'。",
        emotional_arc="平缓有小起伏:一个小目标/小烦恼贯穿,几处会心一笑,结尾一句真实感悟落地。",
        narration_density_default="medium",
        hook_style="用一个具体动作或悬念起手(开门/一句自言自语),绝不'大家好今天'。",
        protect="真实的生活细节和不完美的瞬间(它们才是共鸣点),别修饰成广告。",
        arc_shape="small_waves",
    ),
    "healing": VlogStyleTemplate(
        name="healing", label_zh="治愈 · 慢生活", suited_for="独居/慢生活/咖啡/雨天,温馨疗愈安静",
        broll_cap_s=8.0, photo_cap_s=4.0, max_photo_run=2, spill_max_s=1.5,
        pace_note="慢·留白:长镜4-8s,几乎不踩点,环境音是主角",
        bgm_mood=["calm", "ambient", "piano", "intimate", "chill"], bgm_bpm=(60, 80),
        music_bed_lufs=-26, duck_ratio=10,
        caption_style="clean", title_font="思源黑体 CN", title_color_ass="&H00E8E0D8",
        dialogue_size=42,
        opening="生活细节空镜慢起(煮咖啡/拉窗帘)", ending="渐隐到环境声/夜景", transition="crossfade",
        color_grade="morandi", tags=["治愈", "慢生活"],
        editorial_philosophy="治愈片是'氛围和呼吸',不是讲故事。让画面和环境声自己说话,克制一切表演感——少即是多。",
        emotional_arc="几乎无峰、平缓沉浸:不制造张力,只营造一种持续的宁静与温度。",
        narration_density_default="sparse",
        hook_style="不做强钩子。用一个安静的生活细节慢慢起(煮咖啡/拉开窗帘),让观众自己沉下来。",
        protect="长镜的留白和环境声(风/雨/水声)——这是治愈的本体,绝不能为节奏切碎或盖音乐。",
        arc_shape="gentle_flat",
    ),
    "citywalk": VlogStyleTemplate(
        name="citywalk", label_zh="Citywalk · 城市漫步", suited_for="扫街/老城/咖啡馆,松弛烟火气",
        broll_cap_s=4.0, photo_cap_s=3.0, max_photo_run=2, spill_max_s=2.5,
        pace_note="中·随性:街拍2-3s+偶尔驻足长镜,每15-20s留2-3s空白",
        bgm_mood=["jazzy", "lofi", "chill", "warm"], bgm_bpm=(85, 110),
        music_bed_lufs=-23, duck_ratio=12,
        caption_style="clean", title_font="YouSheBiaoTiHei", title_color_ass="&H0040A0D0",
        dialogue_size=44,
        opening="地铁出站/转角'开盲盒'进城市", ending="黄昏街景+城市感悟", transition="hard",
        color_grade="retro_film", tags=["citywalk", "扫街"],
        editorial_philosophy="Citywalk 是'第一人称的观察和偶遇',松弛随性有烟火气——像陪朋友闲逛,不赶路。",
        emotional_arc="平缓漫游,几处小发现的微峰,无强高潮,结尾一点城市感悟。",
        narration_density_default="medium",
        hook_style="用'开盲盒'式的进入(地铁出站/转角遇见),制造'接下来会遇到什么'的轻悬念。",
        protect="驻足观察的慢镜和街头真实声音——这是烟火气的来源。",
        arc_shape="gentle_flat",
    ),
    "food": VlogStyleTemplate(
        name="food", label_zh="美食探店", suited_for="探店/烹饪/吃播,馋热闹亲切",
        broll_cap_s=3.0, photo_cap_s=2.5, max_photo_run=2, spill_max_s=2.0,
        pace_note="紧凑:夹菜/入口/特写高光1.5-3s快切,入口瞬间切原声ASMR",
        bgm_mood=["fun", "playful", "upbeat", "energetic"], bgm_bpm=(100, 120),
        music_bed_lufs=-22, duck_ratio=16,
        caption_style="splashy", title_font="YouSheBiaoTiHei", title_color_ass="&H0008D7FF",
        dialogue_size=48,
        opening="招牌菜大特写或'排队2小时'钩子", ending="总评/避雷提示", transition="hard",
        fastcut_opening=True, color_grade="warm", tags=["美食", "探店"],
        editorial_philosophy="美食片是'唤起食欲和临场感',原声 ASMR(滋滋声/咀嚼)是灵魂——让观众'看饿'。",
        emotional_arc="期待→揭晓(招牌菜特写)→入口高光→满足/避雷总评。",
        narration_density_default="medium",
        hook_style="第一秒上招牌菜最诱人的特写,或'排队2小时'的反差钩子。",
        protect="入口瞬间的原声 ASMR 和食物特写的呼吸——别盖音乐、别切太快。",
        arc_shape="small_waves",
    ),
    "hype": VlogStyleTemplate(
        name="hype", label_zh="运动 · 燃卡点", suited_for="健身/滑板/极限,燃爽肾上腺素",
        broll_cap_s=2.0, photo_cap_s=1.5, max_photo_run=1, spill_max_s=1.0,
        pace_note="快·全程踩点:镜头0.5-1.5s,卡点强度最高",
        bgm_mood=["energetic", "epic", "intense", "upbeat"], bgm_bpm=(120, 150),
        music_bed_lufs=-20, duck_ratio=18,
        caption_style="splashy", title_font="YouSheBiaoTiHei", title_color_ass="&H0008D7FF",
        dialogue_size=52,
        opening="鼓点drop上0.5s闪剪高燃混剪", ending="定格慢放+重拍收", transition="hard",
        fastcut_opening=True, color_grade="high_contrast", tags=["运动", "燃"],
        editorial_philosophy="运动片是'肾上腺素和能量',情绪靠动作和节奏堆、不靠讲述——让观众'热血'。",
        emotional_arc="持续高能、峰值叠加(peak-stacking),结尾定格/慢放收在最燃一刻。",
        narration_density_default="sparse",
        hook_style="鼓点 drop 上 0.5s 高燃动作闪剪,一上来就点燃。",
        protect="动作的爆发瞬间和卡点节奏,别插入拖节奏的慢镜或长旁白。",
        arc_shape="peak_stacking",
    ),
    "cinematic": VlogStyleTemplate(
        name="cinematic", label_zh="电影感叙事", suited_for="有主题的故事化记录/情绪片,克制高级有张力",
        broll_cap_s=6.0, photo_cap_s=4.0, max_photo_run=2, spill_max_s=2.5,
        pace_note="中慢·有呼吸:情绪点保留3-5s长镜,旋律转折处切镜",
        bgm_mood=["cinematic", "ambient", "epic", "thoughtful"], bgm_bpm=(70, 100),
        music_bed_lufs=-24, duck_ratio=12,
        caption_style="clean", title_font="Songti SC", title_color_ass="&H00FFFFFF",
        dialogue_size=44,
        opening="慢起氛围镜+一句旁白悬念", ending="点题旁白+升华空镜叠化收", transition="mixed",
        color_grade="cinematic_teal", tags=["电影感", "叙事"],
        editorial_philosophy="电影感片是'克制的情绪张力和一个故事',少即高级。旁白诗意稀疏,让画面和留白承载情绪。",
        emotional_arc="单一情绪高潮(放 ~85-90%),之前铺垫克制,高潮后留一段沉淀余韵。",
        narration_density_default="sparse",
        hook_style="慢起氛围镜 + 一句留悬念的旁白,不急着抓人,靠质感勾住。",
        protect="情绪点的长镜呼吸、高潮前的沉默,别用花字/快切破坏高级感。",
        arc_shape="single_late_peak",
    ),
    "recap": VlogStyleTemplate(
        name="recap", label_zh="成长 · 年终总结", suited_for="年度回顾/成长/毕业,回忆感动励志",
        broll_cap_s=4.0, photo_cap_s=2.5, max_photo_run=3, spill_max_s=2.0,
        pace_note="三段递进:回忆引入(慢)→深化(中)→高潮混剪(快卡点)",
        bgm_mood=["uplifting", "warm", "epic", "inspiring"], bgm_bpm=(70, 130),
        music_bed_lufs=-23, duck_ratio=14,
        caption_style="splashy", title_font="YouSheBiaoTiHei", title_color_ass="&H0008D7FF",
        dialogue_size=46,
        opening="具体触发点切入(听到一首歌/翻到一张照片)", ending="高光攒成燃系结尾+升华定格",
        transition="crossfade", fastcut_opening=False, color_grade="warm_nostalgic", tags=["年终", "成长"],
        editorial_philosophy="总结片是'情感的累积和升华',回忆感是灵魂。把散落的高光攒成一条成长/回忆线,结尾情绪爆发。",
        emotional_arc="三段递进 crescendo:回忆引入(慢/暖)→深化(中)→高潮混剪(快/燃)→升华定格;终峰最高。",
        narration_density_default="full",
        hook_style="用一个具体的记忆触发点切入(听到一首歌/翻到一张照片),带出'这一年'。",
        protect="有情感重量的真实瞬间和人物,别为炫技把它们淹没在快剪里。",
        arc_shape="crescendo",
    ),
}

DEFAULT_TEMPLATE = "travel"


def get_template(name: str | None) -> VlogStyleTemplate:
    """按名取模版;空/未知 → 默认(travel)。"""
    key = (name or "").strip().lower()
    return _TEMPLATES.get(key, _TEMPLATES[DEFAULT_TEMPLATE])


def list_templates() -> list[VlogStyleTemplate]:
    return list(_TEMPLATES.values())


def template_names() -> list[str]:
    return list(_TEMPLATES.keys())
