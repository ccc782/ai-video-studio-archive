"""Stage 3a (smart) — infer each character's vocal profile from dialogue,
then auto-cast the best-fitting catalog voice per language.

Signals (per product decision): the character's **gender** + an LLM read of
their **dialogue** (tone/age/personality). No audio analysis.

Output of ``auto_cast`` is a casting map the route hands back to the FE,
which fills the per-character voice pickers — the user can still override.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from typing import Any, cast

from services.llm_service.llm_service import LLMService

from ._json import parse_json_object
from .types import DubbingLang
from .voice_catalog import VoiceAge, VoiceGender, VoiceProfile, match_voice

logger = logging.getLogger(__name__)

_VALID_AGES: set[str] = {"child", "youth", "adult", "elder"}
# Identity/style tags — kept in lock-step with the catalog's tags so the
# matcher can score overlap. Each carries a short Chinese gloss in the prompt
# so the LLM maps a character's persona to the right tag.
_STYLE_VOCAB: set[str] = {
    "warm", "gentle", "lively", "deep", "news", "accent",
    "sweet", "aloof", "overbearing", "scholar", "ancient",
    "coquettish", "suspense", "cute",
}
_STYLE_GLOSS = (
    "warm=温暖亲切, gentle=温柔, lively=活泼开朗, deep=低沉磁性, "
    "news=播音/解说腔, accent=方言/口音, sweet=甜美, aloof=高冷御姐, "
    "overbearing=霸总/霸气, scholar=儒雅书生, ancient=古风, "
    "coquettish=撒娇/魅惑, suspense=悬疑/阴郁, cute=萌/孩子气"
)


@dataclass
class CharacterDialogue:
    """One character + a sample of their lines for profiling."""

    id: str
    name: str
    gender: str = ""  # "male"|"female"|"neutral"|"" — seed; LLM may refine
    lines: list[str] = field(default_factory=list[str])


def _coerce_gender(raw: object, seed: str) -> VoiceGender | None:
    if isinstance(raw, str) and raw in ("male", "female"):
        return raw
    if seed in ("male", "female"):
        return seed
    return None


def find_duplicate_ids(characters: list[CharacterDialogue]) -> list[str]:
    """返回出现 ≥2 次的角色 id(保持首次出现顺序)。供路由层向用户告警。"""
    counts: dict[str, int] = {}
    order: list[str] = []
    for c in characters:
        if c.id not in counts:
            order.append(c.id)
        counts[c.id] = counts.get(c.id, 0) + 1
    return [cid for cid in order if counts[cid] > 1]


def _merge_duplicate_ids(characters: list[CharacterDialogue]) -> list[CharacterDialogue]:
    """同 id 的条目合并台词到首次出现项(不静默丢);有合并则 warning。"""
    merged: list[CharacterDialogue] = []
    by_id: dict[str, CharacterDialogue] = {}
    collided = False
    for c in characters:
        ex = by_id.get(c.id)
        if ex is None:
            nc = CharacterDialogue(id=c.id, name=c.name, gender=c.gender, lines=list(c.lines))
            by_id[c.id] = nc
            merged.append(nc)
        else:
            ex.lines.extend(c.lines)
            collided = True
    if collided:
        logger.warning(
            "infer_profiles: 检测到重复角色 id %s,已合并台词(请检查是否本应是不同角色)",
            find_duplicate_ids(characters),
        )
    return merged


def infer_profiles(
    *,
    llm: LLMService,
    characters: list[CharacterDialogue],
    model: str = "gemini-flash-latest",
) -> dict[str, VoiceProfile]:
    """Batch-infer a VoiceProfile per character via one LLM call.

    Robust to LLM failure: any character the model doesn't return (or returns
    junk for) falls back to its seed gender + adult, so casting still works.

    重复角色 id 不再静默丢:把同 id 的台词合并到首次出现的条目(并 warning),
    避免后者覆盖前者导致整条角色台词丢失(影响选角推断与下游配音覆盖)。
    """
    characters = _merge_duplicate_ids(characters)
    profiles: dict[str, VoiceProfile] = {
        c.id: VoiceProfile(gender=_coerce_gender(None, c.gender), age="adult")
        for c in characters
    }
    speaking = [c for c in characters if c.lines]
    if not speaking:
        return profiles

    items = [
        {
            "id": c.id,
            "name": c.name,
            "known_gender": c.gender or "unknown",
            "sample_lines": c.lines[:6],
        }
        for c in speaking
    ]
    system = (
        "你是一名短剧选角导演。给定每个角色的若干句台词 + 已知性别，"
        "推断最适合的配音声音画像（性别、年龄段、身份气质）。严格返回 JSON："
        '{"角色id": {"gender": "male|female", "age": "child|youth|adult|elder", '
        '"style": ["标签", ...]}}。\n'
        "age：child=儿童 / youth=少年青年 / adult=成年 / elder=老年。\n"
        f"style：从以下词表选 1-2 个最贴合该角色**身份气质**的（霸道总裁选 overbearing、"
        f"高冷女选 aloof、古装角色选 ancient、书生选 scholar、反派阴郁选 suspense、"
        f"娇媚选 coquettish、小孩选 cute…）：\n{_STYLE_GLOSS}\n"
        "已知性别可信时沿用，台词明显矛盾才改。不要解释，不要多余键。"
    )
    user = "角色与台词：\n" + json.dumps({"characters": items}, ensure_ascii=False, indent=2)
    try:
        raw = llm.chat(
            messages=[{"role": "user", "content": user}],
            system_prompt=system, model=model, max_output_tokens=4000,
        )
        parsed = parse_json_object(raw)
    except Exception as exc:  # noqa: BLE001 — never block casting
        logger.warning("[dubbing/profile] inference LLM failed: %s", exc)
        parsed = {}

    seed_gender = {c.id: c.gender for c in characters}
    for cid, val in parsed.items():
        if cid not in profiles or not isinstance(val, dict):
            continue
        v = cast(dict[str, Any], val)
        age_raw = v.get("age")
        age: VoiceAge = cast(VoiceAge, age_raw) if age_raw in _VALID_AGES else "adult"
        style_raw = v.get("style")
        style = (
            [s for s in cast(list[Any], style_raw) if isinstance(s, str) and s in _STYLE_VOCAB]
            if isinstance(style_raw, list) else []
        )
        profiles[cid] = VoiceProfile(
            gender=_coerce_gender(v.get("gender"), seed_gender.get(cid, "")),
            age=age,
            style_tags=style,
        )
    return profiles


def auto_cast(
    *,
    profiles: dict[str, VoiceProfile],
    target_langs: list[DubbingLang],
) -> dict[str, dict[str, str]]:
    """Map each character's profile to the best catalog voice per language.

    Returns ``{character_id: {lang: voice_type}}`` — only entries where a
    catalog voice was found.
    """
    out: dict[str, dict[str, str]] = {}
    for cid, profile in profiles.items():
        per_lang: dict[str, str] = {}
        for lang in target_langs:
            voice = match_voice(profile, lang)
            if voice is not None:
                per_lang[lang] = voice.voice_type
        if per_lang:
            out[cid] = per_lang
    return out
