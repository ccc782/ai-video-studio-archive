"""Volcengine 大模型 TTS (``_bigtts``) voice catalog + matcher.

No cloning — every voice here is a paid Volcengine stock voice. The dubbing
pipeline picks the best-fitting one per character per language from this
catalog, driven by a voice profile (gender + age + style) inferred from the
character's dialogue (see profile.py).

⚠️ Seeding status: this catalog currently holds only the voices already
**confirmed working** in this repo (all adult). Child / youth / elder voices
and richer per-language coverage need their ``voice_type`` IDs pulled from
Volcengine's authoritative source — the ``ListBigModelTTSTimbres`` API
(docs 6561/1770994) or the 音色列表 console page. Adding one is a single
``CatalogVoice(...)`` line below; the matcher picks them up automatically.

Naming caveat: the legacy 豆包 ``BV###_streaming`` voices (which include
named child/elder voices like 奶气萌娃/智慧老者) live on a DIFFERENT cluster
than ``_bigtts`` and are NOT drop-in here — don't paste BV ids into this
table without also wiring their cluster in volcengine_tts_v1_service.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Literal

from .types import DubbingLang

# ── 试听 demo 的「版本戳」= 合成它的 TTS 模型 id ────────────────────────────
# 用途：音色 demo（内置打包的 / app-data 缓存的 / 服务器托管的）都按这个版本戳
# 失效。Google 更新了 Gemini 音色音质 ＝ 我们把模型名升级 ＝ 版本戳变 → 旧的内置/
# 缓存 demo 自动被视为过期、重新现合成（或从服务器拉新版），无需手动清缓存。
# 火山 seed-tts-1.0 音色稳定，版本基本不动；Gemini 跟随官方模型名。
VOLC_DEMO_VERSION = "volc-seed-tts-1.0"
GEMINI_DEMO_VERSION = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")


def demo_version(provider: str) -> str:
    """该来源音色 demo 的当前版本戳。"""
    return GEMINI_DEMO_VERSION if provider == "gemini" else VOLC_DEMO_VERSION


VoiceGender = Literal["male", "female"]
VoiceAge = Literal["child", "youth", "adult", "elder"]


@dataclass(frozen=True)
class CatalogVoice:
    voice_type: str
    label: str
    gender: VoiceGender
    age: VoiceAge
    # Style/scene descriptors used for soft matching: 'warm', 'news',
    # 'lively', 'gentle', 'deep', 'emotional', 'accent', 'conversation'...
    tags: tuple[str, ...] = ()
    # Languages this voice can speak acceptably.
    langs: tuple[DubbingLang, ...] = ()
    # 该音色来自哪个 TTS 服务（前端给用户标个小来源标记）。
    provider: Literal["volcengine", "gemini"] = "volcengine"


# ── Catalog ──────────────────────────────────────────────────────────────────
# Sourced from Volcengine 官方音色列表 (docs 6561/1257544, scraped 2026-06).
# ONLY 1.0-family voices (``mars`` / ``moon`` / ``wvae``) are included — the
# 2.0 voices (``uranus`` / ``jupiter``) require the V3 endpoint, but dubbing
# synth runs on V1 (volcano_bigtts cluster). tags use profile.py's style vocab.
#
# Language coverage: zh is rich (child→elder × M/F × styles); en adult M/F;
# ja/es via ``multi_`` voices. ⚠️ Korean & Russian have NO native bigtts voice
# in the official list — the ko/ru entries below are best-effort multilingual
# fallbacks carried over from the voiceover module; quality is not guaranteed.
VOICE_CATALOG: list[CatalogVoice] = [
    # ── 中文 · 男 ──────────────────────────────────────────────────────
    CatalogVoice("zh_male_naiqimengwa_mars_bigtts", "奶气萌娃 · 男童", "male", "child", ("cute", "lively"), ("zh",)),
    CatalogVoice("zh_male_tiancaitongsheng_mars_bigtts", "天才童声 · 男童", "male", "child", ("lively",), ("zh",)),
    CatalogVoice("zh_male_linjiananhai_moon_bigtts", "邻家男孩 · 少年", "male", "youth", ("warm",), ("zh",)),
    CatalogVoice("zh_male_yangguangqingnian_moon_bigtts", "阳光青年 · 男", "male", "youth", ("lively",), ("zh",)),
    CatalogVoice("zh_male_fanjuanqingnian_mars_bigtts", "反卷青年 · 男", "male", "youth", ("lively",), ("zh",)),
    CatalogVoice("zh_male_ruyaqingnian_mars_bigtts", "儒雅青年 · 书生", "male", "youth", ("scholar", "gentle"), ("zh",)),
    CatalogVoice("zh_male_ahu_conversation_wvae_bigtts", "阿虎 · 暖男", "male", "adult", ("warm",), ("zh",)),
    CatalogVoice("zh_male_wennuanahu_moon_bigtts", "温暖阿虎 · 男", "male", "adult", ("warm",), ("zh",)),
    CatalogVoice("zh_male_wenrouxiaoge_mars_bigtts", "温柔小哥 · 男", "male", "adult", ("gentle", "warm"), ("zh",)),
    CatalogVoice("zh_male_beijingxiaoye_moon_bigtts", "北京小爷 · 男", "male", "adult", ("news", "accent"), ("zh",)),
    CatalogVoice("zh_male_jieshuonansheng_mars_bigtts", "磁性解说 · 男", "male", "adult", ("news", "deep"), ("zh",)),
    CatalogVoice("zh_male_chunhui_mars_bigtts", "广告解说 · 男", "male", "adult", ("news", "lively"), ("zh",)),
    CatalogVoice("zh_male_aojiaobazong_moon_bigtts", "傲娇霸总 · 男", "male", "adult", ("overbearing", "deep"), ("zh",)),
    CatalogVoice("zh_male_shenyeboke_moon_bigtts", "深夜播客 · 男", "male", "adult", ("deep",), ("zh",)),
    CatalogVoice("zh_male_changtianyi_mars_bigtts", "悬疑解说 · 男", "male", "adult", ("suspense", "deep"), ("zh",)),
    CatalogVoice("zh_male_qingcang_mars_bigtts", "擎苍 · 古风男", "male", "adult", ("ancient", "deep"), ("zh",)),
    CatalogVoice("zh_male_baqiqingshu_mars_bigtts", "霸气青叔 · 男", "male", "elder", ("overbearing", "deep"), ("zh",)),
    CatalogVoice("zh_male_dongfanghaoran_moon_bigtts", "东方浩然 · 沉稳男", "male", "elder", ("deep",), ("zh",)),
    # ── 中文 · 女 ──────────────────────────────────────────────────────
    CatalogVoice("zh_female_yingtaowanzi_mars_bigtts", "樱桃丸子 · 女童", "female", "child", ("cute", "lively"), ("zh",)),
    CatalogVoice("zh_female_shaoergushi_mars_bigtts", "少儿故事 · 女童", "female", "child", ("gentle",), ("zh",)),
    CatalogVoice("zh_female_tianmeixiaoyuan_moon_bigtts", "甜美小源 · 少女", "female", "youth", ("sweet", "gentle"), ("zh",)),
    CatalogVoice("zh_female_kailangjiejie_moon_bigtts", "开朗姐姐 · 女", "female", "youth", ("lively",), ("zh",)),
    CatalogVoice("zh_female_gufengshaoyu_mars_bigtts", "古风少御 · 女", "female", "youth", ("ancient", "gentle"), ("zh",)),
    CatalogVoice("zh_female_yuanqinvyou_moon_bigtts", "撒娇学妹 · 女", "female", "youth", ("coquettish", "sweet"), ("zh",)),
    CatalogVoice("zh_female_shuangkuaisisi_moon_bigtts", "爽快思思 · 女", "female", "adult", ("lively", "warm"), ("zh",)),
    CatalogVoice("zh_female_wenroushunv_mars_bigtts", "温柔淑女 · 女", "female", "adult", ("gentle", "warm"), ("zh",)),
    CatalogVoice("zh_female_zhixingnvsheng_mars_bigtts", "知性女声 · 女", "female", "adult", ("news",), ("zh",)),
    CatalogVoice("zh_female_gaolengyujie_moon_bigtts", "高冷御姐 · 女", "female", "adult", ("aloof", "deep"), ("zh",)),
    CatalogVoice("zh_female_meilinvyou_moon_bigtts", "魅力女友 · 女", "female", "adult", ("coquettish", "gentle"), ("zh",)),
    CatalogVoice("zh_female_sajiaonvyou_moon_bigtts", "柔美女友 · 女", "female", "adult", ("gentle", "coquettish"), ("zh",)),
    CatalogVoice("zh_female_wanwanxiaohe_moon_bigtts", "湾湾小何 · 女", "female", "adult", ("gentle", "accent"), ("zh",)),
    CatalogVoice("zh_female_popo_mars_bigtts", "婆婆 · 老年女", "female", "elder", ("warm",), ("zh",)),
    # ── English ───────────────────────────────────────────────────────
    CatalogVoice("en_male_adam_mars_bigtts", "Adam · M", "male", "adult", ("warm",), ("en",)),
    CatalogVoice("en_male_jackson_mars_bigtts", "Jackson · M", "male", "adult", ("deep",), ("en",)),
    CatalogVoice("en_male_smith_mars_bigtts", "Smith · M", "male", "adult", ("news",), ("en",)),
    CatalogVoice("en_female_anna_mars_bigtts", "Anna · F", "female", "adult", ("warm",), ("en",)),
    CatalogVoice("en_female_amanda_mars_bigtts", "Amanda · F", "female", "adult", ("lively",), ("en",)),
    CatalogVoice("en_female_emily_mars_bigtts", "Emily · F", "female", "adult", ("gentle",), ("en",)),
    # ── 多语种 · 日语/西语（multi_ 1.0 voices）──────────────────────────
    CatalogVoice("multi_male_jingqiangkanye_moon_bigtts", "Javier/かずね · 男", "male", "adult", ("lively",), ("ja", "es")),
    CatalogVoice("multi_male_xudong_conversation_wvae_bigtts", "まさお/Daníel · 男", "male", "adult", ("warm",), ("ja", "es")),
    CatalogVoice("multi_male_wanqudashu_moon_bigtts", "Roberto/ひろし · 男", "male", "adult", ("deep",), ("ja", "es")),
    CatalogVoice("multi_female_sophie_conversation_wvae_bigtts", "さとみ/Sofía · 女", "female", "adult", ("warm",), ("ja", "es")),
    CatalogVoice("multi_female_maomao_conversation_wvae_bigtts", "つき/Diana · 女", "female", "youth", ("gentle",), ("ja", "es")),
    CatalogVoice("multi_female_shuangkuaisisi_moon_bigtts", "はるこ/Esmeralda · 女", "female", "adult", ("lively",), ("ja", "es")),
    CatalogVoice("multi_female_gaolengyujie_moon_bigtts", "あけみ · 女", "female", "adult", ("aloof", "deep"), ("ja",)),
    # ── 韩语 / 俄语：火山无原生音色 → 走 Gemini TTS（GeminiDubbingTtsService）。
    # voice_type 直接是 Gemini 预置 voiceName（多语种，文本是 ru/ko 就说 ru/ko）。
    # dubbing_synthesize 按 target_lang∈{ru,ko} 路由到 Gemini，故这里 voice_type 不加前缀。
    CatalogVoice("Kore", "Kore · 坚定女声", "female", "adult", ("bright",), ("ru", "ko"), "gemini"),
    CatalogVoice("Aoede", "Aoede · 轻柔女声", "female", "adult", ("gentle",), ("ru", "ko"), "gemini"),
    CatalogVoice("Leda", "Leda · 青春女声", "female", "youth", ("lively",), ("ru", "ko"), "gemini"),
    CatalogVoice("Callirrhoe", "Callirrhoe · 温和女声", "female", "adult", ("gentle",), ("ru", "ko"), "gemini"),
    CatalogVoice("Sulafat", "Sulafat · 温暖女声", "female", "adult", ("warm",), ("ru", "ko"), "gemini"),
    CatalogVoice("Despina", "Despina · 柔顺女声", "female", "youth", ("gentle",), ("ru", "ko"), "gemini"),
    CatalogVoice("Puck", "Puck · 活泼男声", "male", "adult", ("lively",), ("ru", "ko"), "gemini"),
    CatalogVoice("Charon", "Charon · 低沉男声", "male", "adult", ("deep",), ("ru", "ko"), "gemini"),
    CatalogVoice("Orus", "Orus · 沉稳男声", "male", "adult", ("deep",), ("ru", "ko"), "gemini"),
    CatalogVoice("Fenrir", "Fenrir · 张扬男声", "male", "youth", ("lively",), ("ru", "ko"), "gemini"),
    CatalogVoice("Iapetus", "Iapetus · 清亮男声", "male", "adult", ("bright",), ("ru", "ko"), "gemini"),
    CatalogVoice("Algieba", "Algieba · 醇厚男声", "male", "adult", ("warm",), ("ru", "ko"), "gemini"),
]


@dataclass
class VoiceProfile:
    """The vocal profile we want a voice to match for one character."""

    gender: VoiceGender | None = None  # None = unknown
    age: VoiceAge = "adult"
    style_tags: list[str] = field(default_factory=list[str])


# Age ordinal distance — picking an adjacent band beats a far one.
_AGE_ORDER: dict[VoiceAge, int] = {"child": 0, "youth": 1, "adult": 2, "elder": 3}

# Age-mismatch penalty grows ~quadratically so child↔adult is strongly avoided.
_AGE_PENALTY_PER_STEP = 3.0
_GENDER_MISMATCH_PENALTY = 8.0
# Each matching identity/style tag is worth ~1 age-step, so within the same
# age band a strong identity match (霸总/御姐/古风…) decisively wins.
_TAG_MATCH_BONUS = 2.5


def voices_for_lang(lang: DubbingLang) -> list[CatalogVoice]:
    native = [v for v in VOICE_CATALOG if lang in v.langs]
    if native:
        return native
    # 该语言无原生 bigtts 音色（ko/ru）→ 多语种音色 best-effort 回落（与前端一致）。
    return [v for v in VOICE_CATALOG if v.voice_type.startswith("multi_")]


def _score(voice: CatalogVoice, profile: VoiceProfile) -> float:
    """Lower is better. Gender mismatch is heavily penalized; age distance
    moderately; matching style tags pull the score down (better)."""
    score = 0.0
    if profile.gender is not None and voice.gender != profile.gender:
        score += _GENDER_MISMATCH_PENALTY
    age_steps = abs(_AGE_ORDER[voice.age] - _AGE_ORDER[profile.age])
    score += age_steps * _AGE_PENALTY_PER_STEP
    overlap = len(set(voice.tags) & set(profile.style_tags))
    score -= overlap * _TAG_MATCH_BONUS
    return score


def match_voice(profile: VoiceProfile, lang: DubbingLang) -> CatalogVoice | None:
    """Pick the best-fitting catalog voice for ``profile`` in ``lang``.

    Returns None only when the language has no catalog voice at all (caller
    then falls back to whatever stock default it has).
    """
    candidates = voices_for_lang(lang)
    if not candidates:
        return None
    return min(candidates, key=lambda v: _score(v, profile))


def gender_default(lang: DubbingLang, gender: VoiceGender) -> CatalogVoice | None:
    """The plain gender-only default for a language (no age/style signal)."""
    return match_voice(VoiceProfile(gender=gender, age="adult"), lang)


_PROVIDER_BY_TYPE: dict[str, str] = {v.voice_type: v.provider for v in VOICE_CATALOG}


def voice_demo_version(voice_type: str) -> str:
    """某音色 demo 的当前版本戳（按其来源 provider）。未知音色按火山兜底。"""
    return demo_version(_PROVIDER_BY_TYPE.get(voice_type, "volcengine"))
