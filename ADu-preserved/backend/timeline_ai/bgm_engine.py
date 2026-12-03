"""Phase 3 — 自动 BGM 推荐 + 智能 Duck。

两块功能合在这个模块里：
  1. recommend_bgm_for_subtitles  — 用 LLM 读字幕情绪 → 给 BGM 候选打分排序
  2. compute_duck_segments        — 根据字幕时间轴算 duck 切片

第二个完全离线（无 LLM 依赖），所以即使 LLM 没配置也能用「自带 BGM
+ 自动避让人声」这条链路。

设计说明：
  • Remotion 的 Audio volume 接受函数 (frame) => number，但当前时间线
    数据模型里 TimelineClip 只有标量 volume —— 与其改 Schema，我们把
    duck 包络落地为「同一条 BGM 切成若干段、每段不同 volume」放到同
    一个新音频轨上。这样 Remotion 预览/导出都不用改，逻辑全在前端
    构造 clip 列表时算清楚。
  • 平滑过渡：相邻段如果是「-15dB → -6dB」的跳变，用一个 200ms 的
    transition_in 让 Remotion 自动 fade，避免突变 pop。Phase 3 第一
    版先不做 fade（Remotion 的 transition_in 数据结构在 ClipTransition
    里），后续 polish 再补。
"""

from __future__ import annotations

import json
import logging
from dataclasses import asdict, dataclass, field
from typing import Any, cast

from pydantic import BaseModel

from services.llm_service.llm_service import LLMService


class _MoodSchema(BaseModel):  # pyright: ignore[reportUnusedClass]
    """Gemini structured-output schema 强制 LLM 返合法 JSON — 避免之前的
    markdown 包装 / 截断导致 mood 永远走 neutral 兜底。"""
    mood: str
    energy: str
    description: str
    suggested_tags: list[str]

_logger = logging.getLogger(__name__)


# 跟 services/bgm_library_service.MOOD_VOCAB 保持一致 — 推荐 ↔ 库标签同词汇表才能命中。
# 2026-05-21 audit 发现 cinematic 在 curated 库里 90 条，必须列入 vocab，否则
# 命中不到 → 推荐永远 0%。
_MOOD_VOCAB: frozenset[str] = frozenset({
    "uplifting", "inspiring", "chill", "warm", "tense", "suspense",
    "energetic", "fun", "calm", "thoughtful", "heroic", "dramatic",
    "intimate", "melancholy", "romantic", "epic", "mysterious", "playful",
    "cinematic",  # curated 库 90 条；电影感配乐通用 tag
})


# 同义展开 — 短剧字幕推出来的 mood 在 curated 库里出现频次悬殊（uplifting 仅
# 2 条）；推荐时把"稀有 mood"映射到"语义近似的高频 mood"，避免推荐空。
# 例：LLM 说 uplifting，库里几乎没有 → 也命中 inspiring/heroic/energetic 提升召回。
_MOOD_SYNONYMS: dict[str, tuple[str, ...]] = {
    "uplifting":  ("inspiring", "heroic", "energetic"),
    "inspiring":  ("uplifting", "heroic", "warm"),
    "suspense":   ("tense", "mysterious", "dramatic"),
    "romantic":   ("intimate", "warm"),
    "melancholy": ("thoughtful", "intimate"),
    "heroic":     ("epic", "dramatic", "energetic"),
    "playful":    ("fun", "energetic"),
    "fun":        ("playful", "energetic"),
    "epic":       ("cinematic", "heroic", "dramatic"),
    "dramatic":   ("cinematic", "tense"),
}


# 中文 → mood tag 关键词映射。覆盖短剧最常见情绪信号（爱/恨/死/争吵/温情等）。
# 每个 mood tag 配一组关键词，命中任一即贡献该 tag。这是 LLM 失败时的兜底。
_KEYWORD_TO_MOOD: dict[str, tuple[str, ...]] = {
    "melancholy": ("哭", "泪", "死", "去世", "失去", "离别", "再见", "孤独", "悲", "难过", "遗憾", "回忆"),
    "intimate":   ("妈", "爸", "爷爷", "奶奶", "外婆", "外公", "回家", "故乡", "童年", "亲", "拥抱", "陪"),
    "warm":       ("谢谢", "温暖", "暖", "笑", "爱你", "幸福", "甜", "拥抱", "在一起"),
    "romantic":   ("吻", "心动", "喜欢你", "爱上", "恋爱", "结婚", "求婚", "牵手"),
    "tense":      ("快跑", "危险", "小心", "他们来了", "藏起来", "怎么办", "完了", "敌人"),
    "suspense":   ("秘密", "谁", "真相", "原来", "线索", "证据", "调查", "怀疑"),
    "dramatic":   ("不可能", "震惊", "天哪", "决斗", "对峙", "审判", "宣判", "命运"),
    "heroic":     ("胜利", "战斗", "拯救", "英雄", "守护", "誓言", "出征", "凯旋"),
    "thoughtful": ("思考", "想想", "或许", "也许", "可能", "如果", "为什么", "意义"),
    "energetic":  ("加油", "冲", "走起", "我们能行", "燃", "嗨", "舞", "派对"),
    "playful":    ("哈哈", "嘻嘻", "好玩", "可爱", "调皮", "开玩笑", "捉迷藏"),
    "epic":       ("天下", "江山", "千军", "万马", "盛世", "霸主", "登基"),
    "mysterious": ("古老", "传说", "神秘", "魔法", "诡异", "灵异", "未解"),
    "uplifting":  ("希望", "梦想", "未来", "追求", "成功", "起点"),
    "cinematic":  ("电影", "史诗", "震撼", "宏大", "辉煌", "壮丽"),
    "calm":       ("安静", "宁静", "平静", "湖", "山", "晨", "夕阳", "微风"),
    "chill":      ("放松", "悠闲", "周末", "咖啡", "午后", "晒太阳"),
}


def _keyword_mood_tags(
    subtitle_texts: list[str],
    context: dict[str, str] | None,
) -> list[str]:
    """从字幕 + context 文本里扫关键词，返命中的 mood tag（按命中次数降序）。
    完全本地匹配，不调 LLM，是推荐路径的"安全网"。"""
    blob_parts: list[str] = list(subtitle_texts)
    if context:
        for v in context.values():
            if v:
                blob_parts.append(str(v))
    blob = " ".join(blob_parts).lower()
    if not blob.strip():
        return []
    hits: dict[str, int] = {}
    for mood_tag, keywords in _KEYWORD_TO_MOOD.items():
        count = sum(blob.count(kw) for kw in keywords)
        if count > 0:
            hits[mood_tag] = count
    if not hits:
        return []
    return sorted(hits.keys(), key=lambda t: -hits[t])


_TAGS_CSV_SYSTEM = (
    "你是配乐导演。给定字幕 + 剧本上下文，从下面词汇里选 3-5 个最贴合的 mood 标签，"
    "用逗号分隔输出，不要任何前缀/解释/引号/code fence。\n\n"
    "可选 mood 标签:\n"
    "  uplifting, inspiring, chill, warm, tense, suspense, energetic, fun, "
    "calm, thoughtful, heroic, dramatic, intimate, melancholy, romantic, "
    "epic, mysterious, playful\n\n"
    "示例输出: warm,intimate,thoughtful\n"
    "再次强调：只输出标签，不要其他任何字符。"
)


def _parse_csv_tags(raw: str) -> list[str]:
    """从 LLM 输出里抽 mood tag — 兼容 CSV / JSON object / 带前后缀的脏输出。

    策略：扫所有小写英文 token (a-z+)，按出现顺序保留 vocab 命中的。
    顺序很重要：决定了 ``primary_mood`` 选哪个。"""
    if not raw:
        return []
    import re
    tokens = re.findall(r"[a-zA-Z]+", raw)
    out: list[str] = []
    seen: set[str] = set()
    # 跳过明显的 JSON 字段名 — 防止 LLM 返 {"mood":"uplifting",...} 时把
    # mood/energy/description/suggested_tags 误当 mood 标签
    skip_keys: frozenset[str] = frozenset({
        "mood", "energy", "description", "suggested", "tags", "suggested_tags",
        "low", "medium", "high", "neutral", "json", "yes", "no",
    })
    for tok in tokens:
        lower = tok.lower()
        if lower in skip_keys:
            continue
        if lower in _MOOD_VOCAB and lower not in seen:
            seen.add(lower)
            out.append(lower)
    return out


# 简单 mood → energy 映射 — 用于 BGM 选择时的"高能/低能"加权
_HIGH_ENERGY_MOODS = frozenset({"energetic", "heroic", "epic", "dramatic", "playful", "fun", "uplifting"})
_LOW_ENERGY_MOODS = frozenset({"calm", "chill", "melancholy", "intimate", "thoughtful", "mysterious"})


def _infer_energy(mood: str, context: dict[str, str] | None) -> str:
    pacing = (context or {}).get("pacing", "").lower()
    if pacing in {"fast", "高", "快"}:
        return "high"
    if pacing in {"slow", "低", "慢"}:
        return "low"
    if mood in _HIGH_ENERGY_MOODS:
        return "high"
    if mood in _LOW_ENERGY_MOODS:
        return "low"
    return "medium"


# ── 音乐库 ────────────────────────────────────────────────────────────
#
# Phase 3 第一版先用「内置目录 + 用户自带音频」双路。内置目录的 mp3
# 文件后续由运营往 frontend/public/bgm/ 里上版（CC0 / 商用免费）。
# 这里的 url 字段约定 `bgm://<id>`，前端会替换成真实的 file/http URL。


@dataclass
class BgmCatalogEntry:
    """内置 BGM 库一条目。前端按这个 schema 渲染候选卡片。"""
    id: str
    title: str
    mood_tags: list[str]            # ['energetic', 'uplifting', ...] — LLM 用来匹配
    style: str                      # 'cinematic' / 'pop' / 'ambient' / ...
    bpm: int | None = None          # 节拍，可选
    duration_sec: float = 60.0      # 库里 BGM 默认 1 分钟，会循环到时间线总时长
    url: str = ""                   # 前端能直接 <Audio src=...> 的 URL
    license: str = "CC0"
    note: str = ""                  # 一句话描述风格（前端显示）


# ⚠ 第一版 Catalog 还是空的 —— 实际 mp3 由运营录入。前端在没有 catalog
# 时降级到「上传你自己的 mp3」流程，UI 不会卡死。把这里设成空 list 即可。
_BUILTIN_CATALOG: list[BgmCatalogEntry] = [
    # 占位 6 条，方便前端先看到 UI 架子。url=空表示文件未到位 → 前端禁用预听
    # 但仍可作为「占位推荐」让用户感知有什么风格的库即将到来。
    BgmCatalogEntry(
        id="cinematic_uplift_01",
        title="Sunrise Ascent",
        mood_tags=["uplifting", "epic", "hopeful"],
        style="cinematic",
        bpm=110, duration_sec=72,
        note="渐进式弦乐 + 鼓点，适合励志/产品宣发结尾",
    ),
    BgmCatalogEntry(
        id="lofi_chill_01",
        title="Late Night Café",
        mood_tags=["chill", "warm", "intimate"],
        style="lofi",
        bpm=82, duration_sec=120,
        note="温暖电钢 + 雨声，适合 vlog / 治愈系口播",
    ),
    BgmCatalogEntry(
        id="tension_build_01",
        title="Hold Your Breath",
        mood_tags=["tense", "suspense", "dramatic"],
        style="cinematic",
        bpm=95, duration_sec=90,
        note="低频鼓点 + 弦乐颤音，适合悬疑/反转",
    ),
    BgmCatalogEntry(
        id="pop_energetic_01",
        title="Neon Drive",
        mood_tags=["energetic", "fun", "youthful"],
        style="pop",
        bpm=128, duration_sec=60,
        note="合成器 + 鼓机，适合短剧/搞笑/快节奏",
    ),
    BgmCatalogEntry(
        id="ambient_soft_01",
        title="Glass Garden",
        mood_tags=["calm", "soft", "thoughtful"],
        style="ambient",
        bpm=None, duration_sec=180,
        note="纯氛围 pad，适合纪录/科普/思考型口播",
    ),
    BgmCatalogEntry(
        id="orchestral_inspire_01",
        title="Hero's Theme",
        mood_tags=["inspiring", "heroic", "epic"],
        style="orchestral",
        bpm=100, duration_sec=85,
        note="管弦齐奏，适合品牌/史诗叙事/高潮收尾",
    ),
]


def get_builtin_catalog() -> list[BgmCatalogEntry]:
    """返回内置 BGM 库副本（前端拉一次缓存即可）。"""
    return [BgmCatalogEntry(**asdict(e)) for e in _BUILTIN_CATALOG]


# ── 推荐 ──────────────────────────────────────────────────────────────


@dataclass
class BgmRecommendation:
    """单条推荐：包含 catalog 条目 + LLM 给的理由 + 匹配度。"""
    entry: BgmCatalogEntry
    score: float                    # 0..1，越高越匹配
    rationale: str                  # 给用户看的中文理由


@dataclass
class MoodAnalysis:
    """LLM 对字幕的情绪分析结果。"""
    mood: str                       # 主情绪标签，如 "uplifting"
    energy: str                     # "low" / "medium" / "high"
    description: str                # 一句话描述
    suggested_tags: list[str] = field(default_factory=lambda: cast("list[str]", []))


def recommend_bgm_for_subtitles(
    *,
    subtitle_texts: list[str],
    catalog: list[BgmCatalogEntry] | None = None,
    llm: LLMService | None = None,
    top_k: int = 4,
    context: dict[str, str] | None = None,
) -> tuple[MoodAnalysis, list[BgmRecommendation]]:
    """根据字幕文本(+ 可选剧本上下文)推荐 top_k 条 BGM。

    ``context`` 字段(全部可选,任意组合都行):
      • ``genre`` 例 "古装权谋" / "都市悬疑"
      • ``tone`` 例 "压抑克制,低饱和,大量近景与剪影"
      • ``pacing`` "fast" / "medium" / "slow"
      • ``visual_style`` 例 "手持镜头,大量过肩,低光暖调"

    短剧助手 V3 翻拍后产物 ``scriptReverse`` 直接对应这几个字段 — 比字幕
    本身更准的 music mood 信号(字幕只是台词,推不出风格基调)。无 context
    时跟旧行为完全一样(纯字幕推断)。

    没 LLM 时降级:返回空情绪分析 + 全 catalog 取前 top_k(不排序)。
    有 LLM 时:先让模型给情绪分析 + tag,再按 tag 重叠 score。
    """
    cat = catalog if catalog is not None else get_builtin_catalog()
    if not cat:
        return MoodAnalysis(mood="neutral", energy="medium", description=""), []

    # 没字幕没 context — 没信号可推断，退回内置库默认顺序。
    # 修复:strip 后判真实文本 —— 纯空白字幕(['  ','\n'])不再白跑 ~6s LLM。
    has_signal = any(t.strip() for t in subtitle_texts) or any(
        str(v).strip() for v in (context or {}).values()
    )
    if not has_signal:
        return (
            MoodAnalysis(mood="neutral", energy="medium", description="无字幕也无剧本上下文 — 按默认顺序"),
            [BgmRecommendation(entry=e, score=0.5, rationale="内置候选") for e in cat[:top_k]],
        )

    # 有信号 → 走关键词主路径（无 LLM 也能工作），LLM 可选增强
    mood = _analyze_subtitle_mood(llm, subtitle_texts, context=context)
    # tag 重叠打分：原始 tag 权重 1.0，同义展开 tag 权重 0.5（保留排序倾向但
    # 让稀有 mood 仍能召回到库内的近似条目）。
    primary_tags = {t.lower() for t in mood.suggested_tags}
    primary_tags.add(mood.mood.lower())
    synonym_tags: set[str] = set()
    for t in list(primary_tags):
        for syn in _MOOD_SYNONYMS.get(t, ()):
            if syn not in primary_tags:
                synonym_tags.add(syn)

    # (score, primary_hit 数, rec) —— primary_hit 数作 tie-break 次键。
    scored: list[tuple[float, int, BgmRecommendation]] = []
    for entry in cat:
        entry_tags = {t.lower() for t in entry.mood_tags}
        primary_hits = entry_tags & primary_tags
        synonym_hits = entry_tags & synonym_tags
        # primary 命中权重 0.3，synonym 命中权重 0.15（半价）
        raw_score = len(primary_hits) * 0.3 + len(synonym_hits) * 0.15
        # energy bonus
        if mood.energy in {"high", "low"} and entry.style != "ambient":
            raw_score += 0.2
        score = min(1.0, raw_score)
        if primary_hits:
            rationale = f"匹配 {', '.join(sorted(primary_hits))}"
        elif synonym_hits:
            rationale = f"近似 {', '.join(sorted(synonym_hits))}"
        else:
            rationale = f"备选 · {entry.style}"
        scored.append((score, len(primary_hits), BgmRecommendation(entry=entry, score=score, rationale=rationale)))

    # 修复:① 稳定 tie-break —— 主键 capped score(保留"够好即满分"语义),
    #   同分按 primary_hit 数(恰好命中主标签的优先)再按 title,消除随机次序;
    # ② 去重 —— 同名曲(库里 ~29 处重复曲名)一次推荐只保留最高分一条,
    #   避免用户看到多条一模一样的标题像 bug。
    scored.sort(key=lambda rs: (-rs[0], -rs[1], rs[2].entry.title))
    out: list[BgmRecommendation] = []
    seen_titles: set[str] = set()
    for _score, _ph, rec in scored:
        key = rec.entry.title.strip().lower()
        if key in seen_titles:
            continue
        seen_titles.add(key)
        out.append(rec)
        if len(out) >= top_k:
            break
    return mood, out


def _analyze_subtitle_mood(
    llm: LLMService | None,
    subtitle_texts: list[str],
    *,
    context: dict[str, str] | None = None,
) -> MoodAnalysis:
    """关键词主路径 + LLM 可选增强，返合并的 mood + tag 列表。

    设计原则：关键词扫一定能跑出结果（0 延迟、不会截断），LLM 失败 / None /
    返截断都不影响最终推荐质量；LLM 在场时能补充关键词字典没覆盖的语义。
    """
    # 拼上下文段（供 LLM 用，关键词路径自己读 context.values()）
    context_lines: list[str] = []
    if context:
        for key, label in (
            ("genre", "题材类型"),
            ("tone", "整片基调"),
            ("pacing", "节奏"),
            ("visual_style", "镜头美学"),
            ("storyboard", "当前分镜画面与声音设计"),
        ):
            val = (context.get(key) or "").strip()
            if val:
                context_lines.append(f"  - {label}: {val}")
    context_block = (
        "\n\n【全片剧本上下文】(权重比字幕更高,字幕只是台词,真正的风格基调在此)\n"
        + "\n".join(context_lines)
        if context_lines else ""
    )

    kw_tags = _keyword_mood_tags(subtitle_texts, context)

    llm_tags: list[str] = []
    if llm is not None:
        sample = "\n".join(subtitle_texts[:60])
        user_message = sample or "(无字幕,仅依据剧本上下文判断)"
        try:
            raw = llm.chat(
                messages=[{"role": "user", "content": user_message}],
                system_prompt=_TAGS_CSV_SYSTEM + context_block,
                model="gemini-flash-latest",
                max_output_tokens=200,
            )
            llm_tags = _parse_csv_tags(raw)
        except Exception as exc:
            _logger.warning("[bgm] mood LLM 失败 — 走纯关键词路径: %s", exc)

    # 合并：LLM 优先，关键词补充
    merged_tags: list[str] = []
    seen: set[str] = set()
    for t in [*llm_tags, *kw_tags]:
        tl = t.lower()
        if tl and tl in _MOOD_VOCAB and tl not in seen:
            seen.add(tl)
            merged_tags.append(tl)
    if not merged_tags:
        merged_tags = ["neutral"]
    primary_mood = merged_tags[0]
    energy = _infer_energy(primary_mood, context)
    desc_source = "LLM+关键词" if llm_tags else "关键词"
    return MoodAnalysis(
        mood=primary_mood,
        energy=energy,
        description=f"{desc_source}推断 · {', '.join(merged_tags[:4])}",
        suggested_tags=merged_tags,
    )


# ── Duck Envelope ─────────────────────────────────────────────────────


# 段间音量过渡斜坡时长(秒)。相邻 duck 段音量不同(speak↔silence)时,在后一段
# 起点给一个短渐变,消除音量台阶的"pop"。前端按此对 TimelineClip 做 volume ramp。
DUCK_FADE_SEC = 0.25


@dataclass
class DuckSegment:
    """duck 后切出来的一段 BGM 切片。前端按这个 schema 构造 TimelineClip。"""
    start_sec: float                 # 时间线绝对秒数
    duration_sec: float
    trim_start_sec: float            # 在 BGM 源文件里截取的起点
    volume: float                    # 0..1（0.18 = -15dB，0.5 = -6dB）
    fade_in_sec: float = 0.0         # 段起点音量渐变时长(仅与上一段音量不同处 >0)


def compute_duck_segments(
    *,
    subtitle_intervals: list[tuple[float, float]],  # [(start_sec, end_sec), ...] 已合并去重
    timeline_total_sec: float,
    bgm_duration_sec: float,
    speak_volume: float = 0.18,    # 人声段 BGM 音量（-15dB）
    silence_volume: float = 0.5,   # 静音段 BGM 音量（-6dB）
    pad_sec: float = 0.3,          # 字幕前后 padding，避免开头/结尾突变盖人声
) -> list[DuckSegment]:
    """根据字幕「人在说话的区间」生成 BGM 切片列表。

    算法：
      1. 把字幕时间轴合并成连续的「说话窗口」（带 pad）
      2. 把 [0, timeline_total_sec] 按这些窗口切成交替的 speak/silence 段
      3. 每段从 BGM 源文件里按需 trim（BGM 比时间线短的话循环 trim）
    """
    if timeline_total_sec <= 0 or bgm_duration_sec <= 0:
        return []

    # Step 1: 合并、加 pad
    if not subtitle_intervals:
        # 完全没字幕 → BGM 全程 silence_volume
        return _slice_bgm_one_volume(
            start=0,
            duration=timeline_total_sec,
            volume=silence_volume,
            bgm_duration=bgm_duration_sec,
        )

    intervals = sorted([
        (max(0.0, s - pad_sec), min(timeline_total_sec, e + pad_sec))
        for s, e in subtitle_intervals
        if e > s
    ])
    merged: list[tuple[float, float]] = []
    for s, e in intervals:
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))

    # Step 2: 交替段
    segments: list[tuple[float, float, float]] = []  # (start, end, volume)
    cursor = 0.0
    for s, e in merged:
        if s > cursor:
            segments.append((cursor, s, silence_volume))
        segments.append((max(s, cursor), min(e, timeline_total_sec), speak_volume))
        cursor = min(e, timeline_total_sec)
    if cursor < timeline_total_sec:
        segments.append((cursor, timeline_total_sec, silence_volume))

    # Step 3: 每段 → DuckSegment（处理 BGM 循环 trim）
    out: list[DuckSegment] = []
    for start, end, vol in segments:
        if end <= start:
            continue
        out.extend(_slice_bgm_one_volume(
            start=start,
            duration=end - start,
            volume=vol,
            bgm_duration=bgm_duration_sec,
        ))
    # Step 4: 段间音量斜坡 —— 相邻段音量不同处(speak↔silence 切换)给后一段一个
    # 短渐变,消除音量台阶的 pop。同音量的 BGM 循环 chunk 之间不加(音量没变)。
    # 斜坡不超过本段时长的一半,避免短段过渡过冲。
    for i in range(1, len(out)):
        if abs(out[i].volume - out[i - 1].volume) > 1e-6:
            out[i].fade_in_sec = min(DUCK_FADE_SEC, out[i].duration_sec / 2)
    return out


def _slice_bgm_one_volume(
    *,
    start: float,
    duration: float,
    volume: float,
    bgm_duration: float,
) -> list[DuckSegment]:
    """把 [start, start+duration] 这一段在 BGM 源文件里循环 trim 出来。

    BGM 文件比时间线短的话，循环到够；trim_start 始终在 [0, bgm_duration) 内。
    """
    out: list[DuckSegment] = []
    remaining = duration
    abs_pos = start
    # 第一段从 BGM 偏移 (start % bgm_duration) 处开始，做循环
    bgm_offset = start % bgm_duration
    while remaining > 1e-3:
        chunk = min(remaining, bgm_duration - bgm_offset)
        out.append(DuckSegment(
            start_sec=abs_pos,
            duration_sec=chunk,
            trim_start_sec=bgm_offset,
            volume=volume,
        ))
        abs_pos += chunk
        remaining -= chunk
        bgm_offset = 0.0
    return out


# ── 工具 ──────────────────────────────────────────────────────────────


def strip_fence(s: str) -> str:
    s = s.strip()
    if s.startswith("```"):
        s = s.split("\n", 1)[1] if "\n" in s else s[3:]
        if s.endswith("```"):
            s = s[:-3]
    return s.strip()


def _extract_json_object(raw: str) -> dict[str, Any] | None:  # pyright: ignore[reportUnusedFunction]
    """从 LLM raw 输出里抠出第一个完整 JSON object。

    Why: gemini-flash 经常返回 markdown 包装 / 前缀解释 / 截断结尾
    (`{"mood": "thoughtful", "energy": "medium", "description":` 这种)。
    严格 ``json.loads(strip_fence(raw))`` 全军覆没，导致 mood 永远 neutral。

    策略：
      1. 先剥 fence 试一发严格 parse — 命中就直接返
      2. 否则扫第一个 ``{`` 起的所有可能终止位置（按 ``}`` 数量从多到少），
         挨个 ``json.loads`` 试。容忍前后赘字 + 中段截断后的合法子串。
    """
    cleaned = strip_fence(raw)
    try:
        result = json.loads(cleaned)
    except (json.JSONDecodeError, TypeError):
        pass
    else:
        if isinstance(result, dict):
            return cast(dict[str, Any], result)

    # 找第一个 { 开头到 } 末尾的所有 candidate slice，从最长开始试
    start = cleaned.find("{")
    if start < 0:
        return None
    closes = [i for i, c in enumerate(cleaned) if c == "}" and i > start]
    for end in reversed(closes):
        try:
            result = json.loads(cleaned[start:end + 1])
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(result, dict):
            return cast(dict[str, Any], result)
    return None
