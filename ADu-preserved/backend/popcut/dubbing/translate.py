"""Stage 2 — batch-translate dialogue lines into a target language.

Mirrors ``handlers/voiceover_translation._llm_translate_batch``: one LLM
call per language with a stable sequential id map (so the model isn't
biased by line ids), defensive JSON parsing, and per-line fallback to the
source text when a translation is missing. Adds short-drama specifics:
the character roster is passed so the model keeps each character's voice
consistent, and it's told to keep length close to the source for lip
friendliness (the synth stage still time-fits, but shorter helps).
"""

from __future__ import annotations

import json
import logging
from typing import Any, cast

from services.llm_service.llm_service import LLMService, LLMTruncatedError

from ._json import parse_json_object
from .types import DialogueLine, DubbingLang, SpeakerRef

logger = logging.getLogger(__name__)

# 每次 LLM 调用最多翻译/精简的行数。100+ 行整片一次调用必然超出
# max_output_tokens 被截断（俄/西译文更长），分批是截断的根治；
# fail_on_truncation 是兜底检测（见 _chat_texts）。
_BATCH_SIZE = 30

_LANG_NAMES: dict[DubbingLang, str] = {
    "zh": "Chinese (Simplified)",
    "en": "English",
    "ja": "Japanese",
    "ko": "Korean",
    "es": "Spanish",
    "ru": "Russian",
}

# Spoken characters-per-second by language — used to convert each line's time
# slot into a character budget so the model produces a length-matched (not just
# literal) translation. Kept in sync with the frontend SPOKEN_CPS estimate.
_SPOKEN_CPS: dict[str, float] = {
    "zh": 4.5, "ja": 6.5, "ko": 5.5, "en": 14.0, "es": 14.0, "ru": 13.0,
}


def _char_budget(target_lang: DubbingLang, start_ms: int, end_ms: int) -> int:
    """Max chars speakable within this line's time slot at a natural pace."""
    slot_sec = max(0.6, (end_ms - start_ms) / 1000.0)
    cps = _SPOKEN_CPS.get(target_lang, 6.0)
    # 8% headroom — the synth stage can still lightly time-fit; this just keeps
    # the model from emitting a translation that's obviously too long to speak.
    return max(6, int(slot_sec * cps * 1.08))


def _build_prompt(
    target_lang_name: str,
    roster: list[SpeakerRef],
    payload_json: str,
    glossary: dict[str, str] | None = None,
) -> tuple[str, str]:
    roster_desc = (
        "; ".join(f"{c.name}({c.gender or '?'})" for c in roster if c.name)
        or "(未提供角色清单)"
    )
    glossary_block = ""
    if glossary:
        pairs = "; ".join(f"{src}→{dst}" for src, dst in glossary.items() if src and dst)
        if pairs:
            glossary_block = (
                f"\n\nGLOSSARY — these source terms MUST be translated exactly as "
                f"specified, consistently everywhere they appear (names, titles, "
                f"special terms): {pairs}."
            )
    system = (
        f"You are a senior bilingual screenwriter dubbing a short-drama "
        f"(短剧) script into {target_lang_name}. Translate each line as "
        f"natural, spoken dialogue an audience in the target language would "
        f"hear from an actor — not literal prose. Keep each character's "
        f"voice and register consistent across lines. Keep proper names and "
        f"brand names recognizable.\n\n"
        f"DURATION FIT (important): each line was spoken in a fixed time slot in "
        f"the original. The input gives a `limits` map of id→max_chars. Your "
        f"translation for each line MUST be sayable within that slot — stay at or "
        f"under its max_chars. Achieve this with concise, idiomatic phrasing and by "
        f"trimming filler, NOT by relying on faster playback. A slightly looser but "
        f"length-matched line is better than a literal one that overruns. Never pad "
        f"a short line just to reach the budget.\n\n"
        f"Characters in this drama: {roster_desc}.{glossary_block}\n\n"
        f"You receive a JSON object with `texts` (id→source) and `limits` "
        f"(id→max_chars). Return a JSON object with a `texts` map of id→translated "
        f"text. Do not add or remove keys. No explanations."
    )
    user = (
        f"Translate every value in `texts` to {target_lang_name}, keeping each "
        f"line within its `limits` character budget. Preserve the JSON key "
        f"structure.\n\n" + payload_json
    )
    return system, user


def translate_lines(
    *,
    llm: LLMService,
    lines: list[DialogueLine],
    target_lang: DubbingLang,
    characters: list[SpeakerRef] | None = None,
    model: str = "gemini-flash-latest",
    glossary: dict[str, str] | None = None,
    source_lang: DubbingLang = "zh",
) -> int:
    """Fill ``line.translations[target_lang]`` for every line. Returns count.

    ``source_lang`` 是原片台词语言（绝大多数短剧是 zh，但允许非中文原片）。
    For the source language we just mirror source_text (no LLM). Missing
    translations fall back to the source text so downstream TTS never gets
    an empty string.
    """
    if not lines:
        return 0
    if target_lang == source_lang:
        # 目标 == 原片语言 → 校对模式，恒等映射，不调 LLM。
        for line in lines:
            line.translations[target_lang] = line.source_text
        return len(lines)

    parsed_texts: dict[str, Any] = {}
    indexed = list(enumerate(lines))
    for start in range(0, len(indexed), _BATCH_SIZE):
        batch = indexed[start:start + _BATCH_SIZE]
        id_map: dict[str, str] = {f"t{i}": ln.source_text for i, ln in batch}
        limits: dict[str, int] = {
            f"t{i}": _char_budget(target_lang, ln.start_ms, ln.end_ms)
            for i, ln in batch
        }
        payload = json.dumps({"texts": id_map, "limits": limits}, ensure_ascii=False, indent=2)
        system, user = _build_prompt(_LANG_NAMES[target_lang], characters or [], payload, glossary)
        parsed_texts.update(_chat_texts(
            llm=llm, system=system, user=user, model=model,
            what=f"翻译({target_lang})", n_items=len(batch),
        ))

    count = 0
    missing: list[str] = []
    for i, line in enumerate(lines):
        val = parsed_texts.get(f"t{i}")
        if isinstance(val, str) and val.strip():
            line.translations[target_lang] = val.strip()
            count += 1
        else:
            # 个别 key 被模型漏掉（罕见）→ 回落源文兜底；整批失败已在
            # _chat_texts raise，不会静默把全部行回落成源文再去合成扣费。
            missing.append(f"t{i}")
            line.translations[target_lang] = line.source_text
    if missing:
        logger.warning(
            "[dubbing/translate] %s: %d/%d 行模型漏译，已回落源文: %s",
            target_lang, len(missing), len(lines), missing[:10],
        )
    if lines and count == 0:
        raise RuntimeError(f"翻译失败：模型未返回任何 {target_lang} 译文，请重试。")
    return count


def _chat_texts(
    *,
    llm: LLMService,
    system: str,
    user: str,
    model: str,
    what: str,
    n_items: int,
) -> dict[str, Any]:
    """One LLM call → parsed ``texts`` map. **失败就 raise，不静默回落。**

    截断（finish_reason != STOP）由 ``fail_on_truncation`` 检测并重试一次；
    仍截断或 JSON 不可解析 → RuntimeError，由路由转成 500 让前端明确报错。
    以前的行为是静默回落源文 + 返回 200，用户随后会用外语音色合成中文台词
    并被真实扣费——绝不能恢复那个行为。
    """
    raw = ""
    for attempt in (1, 2):
        try:
            raw = llm.chat(
                messages=[{"role": "user", "content": user}],
                system_prompt=system,
                model=model,
                max_output_tokens=8000,
                fail_on_truncation=True,
            )
            break
        except LLMTruncatedError as exc:
            logger.warning(
                "[dubbing/translate] %s 第 %d 次被截断 (finish_reason=%s, %d 行)",
                what, attempt, exc.finish_reason, n_items,
            )
            if attempt == 2:
                raise RuntimeError(
                    f"{what}失败：模型输出被截断（{n_items} 行）。请减少台词行数或重试。"
                ) from exc
    parsed = _parse_texts_map(raw)
    if not parsed:
        logger.warning("[dubbing/translate] %s 返回不可解析: %r", what, raw[:200])
        raise RuntimeError(f"{what}失败：模型返回了无法解析的内容，请重试。")
    return parsed


def _parse_texts_map(raw: str) -> dict[str, Any]:
    """Tolerant ``{texts:{id:str}}`` extraction shared by translate/condense."""
    texts_raw = parse_json_object(raw).get("texts")
    return cast(dict[str, Any], texts_raw) if isinstance(texts_raw, dict) else {}


def condense_lines(
    *,
    llm: LLMService,
    lines: list[DialogueLine],
    target_lang: DubbingLang,
    characters: list[SpeakerRef] | None = None,
    model: str = "gemini-flash-latest",
    source_lang: DubbingLang = "zh",
) -> int:
    """Rewrite each line's existing ``target_lang`` translation to be shorter.

    Same language, same meaning/tone, fewer characters — so the dubbed line
    fits its time slot without speeding up speech. Lines already within budget
    or without a translation are skipped. Returns the number rewritten.
    目标 == 原片语言（校对模式）不精简——那是原片本来的台词，时长天然吻合。
    """
    if not lines or target_lang == source_lang:
        return 0
    lang_name = _LANG_NAMES.get(target_lang, target_lang)
    items: dict[str, str] = {}
    limits: dict[str, int] = {}
    idx: dict[str, DialogueLine] = {}
    for i, ln in enumerate(lines):
        cur = (ln.translations.get(target_lang) or "").strip()
        if not cur:
            continue
        budget = _char_budget(target_lang, ln.start_ms, ln.end_ms)
        # Only bother the LLM with lines that actually overrun their slot.
        if len(cur) <= budget:
            continue
        key = f"t{i}"
        items[key] = cur
        limits[key] = budget
        idx[key] = ln
    if not items:
        return 0
    roster = "; ".join(f"{c.name}({c.gender or '?'})" for c in (characters or []) if c.name) or "(未提供)"
    system = (
        f"You are tightening dubbing lines for a short-drama (短剧), all already "
        f"written in {lang_name}. Each line is too long to be spoken naturally "
        f"within its time slot. Rewrite each line in the SAME language ({lang_name}) "
        f"to be more concise: keep the meaning, speaker intent and emotional tone, "
        f"drop filler and redundancy, and stay at or under its `limits` max_chars. "
        f"Keep proper names. Do NOT translate to another language, do NOT add "
        f"commentary. Characters: {roster}.\n\n"
        f"Input has `texts` (id→current line) and `limits` (id→max_chars). Return "
        f"JSON {{\"texts\": {{id: shorter_line}}}} with the same keys. No explanations."
    )
    parsed: dict[str, Any] = {}
    keys = list(items.keys())
    for start in range(0, len(keys), _BATCH_SIZE):
        chunk = keys[start:start + _BATCH_SIZE]
        payload = json.dumps(
            {"texts": {k: items[k] for k in chunk}, "limits": {k: limits[k] for k in chunk}},
            ensure_ascii=False, indent=2,
        )
        user = (
            f"Shorten every value in `texts`, keeping each within its `limits` "
            f"budget and in {lang_name}.\n\n" + payload
        )
        parsed.update(_chat_texts(
            llm=llm, system=system, user=user, model=model,
            what=f"AI 精简({target_lang})", n_items=len(chunk),
        ))
    count = 0
    for key, ln in idx.items():
        val = parsed.get(key)
        if isinstance(val, str) and val.strip():
            ln.translations[target_lang] = val.strip()
            count += 1
    return count
