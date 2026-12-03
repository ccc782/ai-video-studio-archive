"""Stage 3a — resolve which Volcengine stock voice each character speaks.

No cloning (every voice is paid stock). Resolution for a (speaker, lang):

  1. explicit user casting (``AssetEntry.voiceCasting[lang]``) — manual pick
  2. the gender-matched catalog default for the language

The *smart* part — matching a character to the best-fitting voice by
gender + age + style inferred from their dialogue — happens in profile.py's
``auto_cast``, which writes its suggestions back as explicit casting entries.
So synth-time resolution here stays trivial and deterministic.
"""

from __future__ import annotations

from dataclasses import dataclass

from .types import DubbingLang, SpeakerRef
from .voice_catalog import gender_default


@dataclass
class VoiceChoice:
    """An explicit voice pick for one (character, language) — a stock voice."""

    speaker_id: str  # Volcengine voice_type
    speech_rate: float = 1.0


@dataclass
class ResolvedVoice:
    voice_type: str
    speech_rate: float = 1.0


# 旁白（无说话人，speaker_id=None）的音色在 casting 里用这个保留键存取，与前端
# ``NARRATION_ID`` 对齐。用户可在配音面板单独给「旁白」挑音色。
NARRATION_VOICE_KEY = "__narration__"

# 旁白默认音色：旁白要的是**标准、中性的成年解说嗓**（短剧旁白惯例：磁性男声 /
# 标准播报），不能像角色那样从目录首项兜底——目录首项是「奶气萌娃·男童」，会把
# 旁白配成童声。这里按语言钉死一个标准解说嗓；前端 ``NARRATION_DEFAULT_VOICE``
# 与此一一对齐，保证「自动」显示的音色 = 实际合成的音色。
NARRATION_DEFAULT_VOICE: dict[DubbingLang, str] = {
    "zh": "zh_male_jieshuonansheng_mars_bigtts",   # 磁性解说 · 男（纪录片旁白）
    "en": "en_male_smith_mars_bigtts",             # Smith · news
    "ja": "multi_male_wanqudashu_moon_bigtts",     # ひろし · 沉稳男
    "es": "multi_male_wanqudashu_moon_bigtts",     # Roberto · 沉稳男
    "ko": "Orus",                                  # Orus · 沉稳男声（Gemini）
    "ru": "Orus",
}


# Hard fallback when a language has no catalog voice for the gender at all.
# 兜底音色：zh/en/ja/es 走火山库存；ko/ru 火山无音色 → Gemini voiceName（Kore）。
_LAST_RESORT: dict[DubbingLang, str] = {
    "zh": "zh_female_shuangkuaisisi_moon_bigtts",
    "en": "en_female_anna_mars_bigtts",
    "ja": "multi_female_shuangkuaisisi_moon_bigtts",
    "es": "multi_female_shuangkuaisisi_moon_bigtts",
    "ko": "Kore",
    "ru": "Kore",
}


def resolve_voice(
    *,
    speaker: SpeakerRef | None,
    lang: DubbingLang,
    casting: dict[str, dict[str, VoiceChoice]] | None = None,
) -> ResolvedVoice:
    """Resolve the voice for one (speaker, language).

    ``casting`` is ``{speaker_id: {lang: VoiceChoice}}`` from the FE casting
    panel (includes AI auto-match suggestions the user accepted). 旁白
    （``speaker is None``）的音色存在保留键 ``NARRATION_VOICE_KEY`` 下。
    """
    # 旁白用保留键查 casting；有名角色用其 id。
    sid = speaker.id if speaker else NARRATION_VOICE_KEY
    gender = speaker.gender if speaker else ""

    # 1. Explicit user casting（角色或旁白都走这里）。
    if casting:
        choice = casting.get(sid, {}).get(lang)
        if choice and choice.speaker_id:
            return ResolvedVoice(voice_type=choice.speaker_id, speech_rate=choice.speech_rate)

    # 1b. 旁白（无说话人）且未显式选音色 → 用标准旁白解说嗓，**不走 gender_default**
    #     （后者会从目录首项兜底到童声）。
    if speaker is None:
        vt = NARRATION_DEFAULT_VOICE.get(lang)
        if vt:
            return ResolvedVoice(voice_type=vt)

    # 2. Gender-matched catalog default ("female" only when explicitly female;
    #    male/neutral/unknown → male default).
    g = "female" if gender == "female" else "male"
    voice = gender_default(lang, g)  # type: ignore[arg-type]
    if voice is not None:
        return ResolvedVoice(voice_type=voice.voice_type)
    return ResolvedVoice(voice_type=_LAST_RESORT[lang])
