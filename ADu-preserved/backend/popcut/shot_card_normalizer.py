"""Deterministic safety pass for LLM-generated screenplay shot cards.

The storyboard prompt asks for one speaker and at most 68 Chinese characters
per card, but real models occasionally keep a listener in ``characters``
without naming the speaker, retain ``角色名：`` prefixes, or miss the length
limit by a few characters.  These are production-contract issues, not creative
choices, so they are repaired before cards reach the frontend.
"""

from __future__ import annotations

import math
import re
from typing import Any, cast

MAX_DIALOGUE_CJK = 68
_CJK_RE = re.compile(r"[一-鿿]")
_CLAUSE_RE = re.compile(r".*?[，,；;。！？!?](?:[’”'\"」』])?|.+$", re.DOTALL)
_ACTION_SUFFIX_RE = r"(?:（[^）]*）|\([^)]*\)|说)?"
_OPEN_QUOTES = "'\"‘“「『"
_CLOSE_QUOTES = "'\"’”」』"


def _spoken_units(text: str) -> int:
    """Conservative TTS length: every visible character consumes time.

    Seedance's 15.2-second lip-sync limit is affected by punctuation pauses as
    well as Han characters.  Counting only CJK lets a nominally 68-character
    line cross the audio ceiling once commas and full stops are included.
    """
    return len(re.sub(r"\s+", "", text))


def _canonical_speaker(name: str, characters: list[str]) -> str:
    candidate = name.strip()
    if not candidate:
        return ""
    for character in characters:
        if candidate == character:
            return character
    for character in characters:
        if candidate in character or character in candidate:
            return character
    return ""


def _strip_wrapping_quotes(text: str) -> str:
    value = text.strip()
    while len(value) >= 2 and value[0] in _OPEN_QUOTES and value[-1] in _CLOSE_QUOTES:
        value = value[1:-1].strip()
    return value


def _labeled_utterances(dialogue: str, characters: list[str]) -> list[tuple[str, str]]:
    """Return canonical ``(speaker, text)`` chunks when labels are present."""
    aliases: dict[str, str] = {}
    for character in characters:
        aliases[character] = character
        short = re.split(r"[（(\s]", character, maxsplit=1)[0].strip()
        if short:
            aliases.setdefault(short, character)
    if not aliases:
        return []
    names = "|".join(re.escape(name) for name in sorted(aliases, key=len, reverse=True))
    label_re = re.compile(rf"(?P<name>{names})\s*{_ACTION_SUFFIX_RE}\s*[：:]")
    matches = list(label_re.finditer(dialogue))
    if not matches:
        return []
    out: list[tuple[str, str]] = []
    for index, match in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(dialogue)
        text = _strip_wrapping_quotes(dialogue[match.end():end].strip())
        if text:
            out.append((aliases[match.group("name")], text))
    return out


def _hard_split(text: str, limit: int) -> list[str]:
    out: list[str] = []
    current: list[str] = []
    units = 0
    for char in text:
        char_is_spoken = not char.isspace()
        if current and char_is_spoken and units >= limit:
            out.append("".join(current).strip())
            current = []
            units = 0
        current.append(char)
        if char_is_spoken:
            units += 1
    if current:
        out.append("".join(current).strip())
    return [part for part in out if part]


def _split_long_dialogue(text: str, limit: int = MAX_DIALOGUE_CJK) -> list[str]:
    if _spoken_units(text) <= limit:
        return [text]
    clauses = [part.strip() for part in _CLAUSE_RE.findall(text) if part.strip()]
    out: list[str] = []
    current = ""
    for clause in clauses:
        if _spoken_units(clause) > limit:
            if current:
                out.append(current)
                current = ""
            out.extend(_hard_split(clause, limit))
            continue
        merged = current + clause
        if current and _spoken_units(merged) > limit:
            out.append(current)
            current = clause
        else:
            current = merged
    if current:
        out.append(current)
    return out or [text]


def _infer_speaker(raw: dict[str, object], characters: list[str]) -> str:
    explicit = _canonical_speaker(str(raw.get("speaker") or ""), characters)
    if explicit:
        return explicit
    description = str(raw.get("description") or "")
    mentioned = [(description.find(f"@{name}"), name) for name in characters]
    visible = [(pos, name) for pos, name in mentioned if pos >= 0]
    if visible:
        return min(visible, key=lambda item: item[0])[1]
    return characters[0] if len(characters) == 1 else ""


def _duration_for_dialogue(text: str, original: object) -> int:
    try:
        base = int(float(str(original or 5)))
    except ValueError:
        base = 5
    units = _spoken_units(text)
    if units:
        base = max(base, math.ceil(units / 4.5) + 1)
    return max(5, min(15, base))


def normalize_generated_shot_cards(
    raw_cards: list[dict[str, object]],
) -> list[dict[str, object]]:
    """Repair speaker attribution/prefixes and overlong dialogue losslessly."""
    normalized: list[dict[str, object]] = []
    for raw in raw_cards:
        # Parser-level callers/tests may intentionally exercise a minimal JSON
        # object. Preserve that shape; production storyboard cards always carry
        # the required dialogue field and therefore enter the safety pass.
        if "dialogue" not in raw:
            normalized.append(dict(raw))
            continue
        raw_characters = raw.get("characters")
        characters = [str(value) for value in cast(list[Any], raw_characters)] \
            if isinstance(raw_characters, list) else []
        dialogue = str(raw.get("dialogue") or "").strip()
        labeled = _labeled_utterances(dialogue, characters) if dialogue else []
        utterances = labeled or [(_infer_speaker(raw, characters), _strip_wrapping_quotes(dialogue))]
        for utterance_index, (speaker, utterance) in enumerate(utterances):
            parts = _split_long_dialogue(utterance) if utterance else [""]
            for part_index, part in enumerate(parts):
                card = dict(raw)
                card["dialogue"] = part
                card["speaker"] = speaker if part else ""
                card["duration_sec"] = _duration_for_dialogue(part, raw.get("duration_sec"))
                if utterance_index > 0 or part_index > 0:
                    description = str(raw.get("description") or "").rstrip()
                    card["description"] = (
                        f"{description}（连续表演第 {utterance_index + part_index + 1} 镜："
                        "切换景别或人物反应，与上一镜形成可见变化。）"
                    )
                normalized.append(card)
    return normalized


__all__ = ["MAX_DIALOGUE_CJK", "normalize_generated_shot_cards"]
