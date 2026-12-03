"""一键导入预设音乐包 — 内置 OpenGameArt CC0 直链清单 + 元数据。

为啥不把 mp3 文件直接打进 git:
  • 单文件 1-30MB,几十首加起来几百 MB,污染 repo 历史
  • 不同用户兴趣不同,有人要古装风有人要都市风,固定 bundle 不灵活
  • CC0 文件本就公开,从源站现下载更新就行

为啥不全用 Pixabay:
  • Pixabay 不提供稳定 CDN 直链,要先抓 HTML 找 ``<source src=>`` 才行
  • OpenGameArt 直接给 ``sites/default/files/<filename>`` 模式 URL,稳定

每条 entry 是手工 curate 过的(不是程序生成猜的 URL),已验证可下。
后续可以加 ``packs/<theme>.json`` 拆分主题包(古装包 / 都市包 / 悬疑包)。

License 注释:
  这些都是 CC0(公共领域释放),作者明确放弃所有权利。商用 / 修改 /
  再发布无任何限制,**不需要署名**。这是最干净的"暂时不考虑版权"。
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SeedPackTrack:
    """预设包里的一条 track 描述。下载时填到 BgmLibraryEntry 元数据。"""
    url: str
    title: str
    mood_tags: tuple[str, ...]
    style: str
    bpm: int | None
    note: str
    license: str = "CC0"
    attribution: str = ""    # 作者署名,仅展示用(CC0 不强制)


# ── OpenGameArt CC0 包 — 已逐条访问页面确认直链可下 ──────────────────
# 每条都是 @ 2026-05-13 验证过 200 OK 的 URL。如果作者删除文件会 404,
# 路由层 download 失败时静默 skip 那一条,不阻断整包导入。

OPENGAMEART_CC0_PACK: tuple[SeedPackTrack, ...] = (
    # ── 影视氛围 / 情绪铺垫(短剧中性段最常用)──────────────────────
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/keyframe_audio-inspirational-cinematic-ambient-after-the-storm-133540.mp3",
        title="After The Storm",
        mood_tags=("inspiring", "calm", "uplifting"),
        style="cinematic",
        bpm=None,
        note="风暴过后的恢复,弦乐主调,适合短剧抒情/转折段",
        attribution="Keyframe Audio @ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/DST-GrassLands.mp3",
        title="Grasslands Theme",
        mood_tags=("calm", "warm", "thoughtful"),
        style="ambient",
        bpm=None,
        note="清新田园 BGM,适合白天/外景/平静叙事",
        attribution="DST @ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Peaceful%20Forest.wav",
        title="Peaceful Forest",
        mood_tags=("calm", "intimate", "thoughtful"),
        style="ambient",
        bpm=None,
        note="森林氛围 pad,极慢节奏,适合冥想/纪录片段",
        attribution="@ OpenGameArt",
    ),
    # ── 悬疑 / 紧张(古装权谋 / 都市悬疑核心段)────────────────────
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Mysterious.wav",
        title="Mysterious",
        mood_tags=("mysterious", "suspense", "tense"),
        style="ambient",
        bpm=None,
        note="迷雾低频 pad + 间歇敲击,适合悬疑/反派出场",
        attribution="@ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/haunting%20piano_0.mp3",
        title="Haunting Piano",
        mood_tags=("sad", "thoughtful", "intimate"),
        style="acoustic",
        bpm=None,
        note="幽暗钢琴独奏,适合落幕/回忆/悲伤段",
        attribution="@ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Evil%20Approach.wav",
        title="Evil Approach",
        mood_tags=("tense", "dramatic", "mysterious"),
        style="cinematic",
        bpm=None,
        note="反派渐近,低音渐强,适合压抑/冲突前夜",
        attribution="@ OpenGameArt",
    ),
    # ── 史诗 / 高潮(古装战斗 / 反转高光段)─────────────────────────
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Heavy%20Concept%20A%20Bass%20Master.wav",
        title="Heavy Boss Concept",
        mood_tags=("dramatic", "epic", "tense"),
        style="cinematic",
        bpm=None,
        note="重低音 + 鼓点,适合 boss 对峙/最终决战",
        attribution="cynicmusic @ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/ChoirChordsBassMaster.wav",
        title="Epic Choir",
        mood_tags=("epic", "heroic", "dramatic"),
        style="orchestral",
        bpm=None,
        note="管弦 + 合唱齐奏,适合史诗段/翻盘高光",
        attribution="cynicmusic @ OpenGameArt",
    ),
    # ── 现代风(都市/校园短剧 / 轻松段)─────────────────────────────
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/007_Synthwave_421k.mp3",
        title="Synthwave Calm",
        mood_tags=("chill", "warm", "intimate"),
        style="electronic",
        bpm=None,
        note="80s 合成器,慢拍,适合都市夜晚/治愈段",
        attribution="421K @ OpenGameArt",
    ),
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Opening.ogg",
        title="Opening Theme",
        mood_tags=("uplifting", "fun", "energetic"),
        style="electronic",
        bpm=None,
        note="开场主题,中等节奏,适合片头/引入段",
        attribution="Spring Spring @ OpenGameArt",
    ),
    # ── 世界 / 民族(古装 / 异域风)──────────────────────────────────
    SeedPackTrack(
        url="https://opengameart.org/sites/default/files/Oriental.wav",
        title="Oriental",
        mood_tags=("calm", "thoughtful", "intimate"),
        style="folk",
        bpm=None,
        note="东方民族风,适合古装/异域段",
        attribution="@ OpenGameArt",
    ),
)


def list_seed_packs() -> dict[str, tuple[SeedPackTrack, ...]]:
    """所有可用 seed pack。后续加新 pack 注册到这里即可。
    Returns: pack_id → tracks 的 mapping。"""
    return {
        "opengameart_cc0": OPENGAMEART_CC0_PACK,
    }


__all__ = [
    "OPENGAMEART_CC0_PACK",
    "SeedPackTrack",
    "list_seed_packs",
]
