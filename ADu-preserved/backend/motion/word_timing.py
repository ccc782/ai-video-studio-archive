"""Server-owned source words; no text-proportional timing or subtitle rewrites."""
from __future__ import annotations

import copy
import hashlib
import json
import unicodedata
from collections import Counter
from dataclasses import asdict
from typing import Any, cast

from state.motion_state import MotionProject


def _compact_text(text: str) -> str:
    return "".join(unicodedata.normalize("NFKC", text).casefold().replace("−", "-").split())


def _meaningful_character(text: str, index: int) -> bool:
    char = text[index]
    before_digit = index > 0 and text[index - 1].isdigit()
    after_digit = index + 1 < len(text) and text[index + 1].isdigit()
    numeric = (char in ".,:/+-" and before_digit and after_digit
               or char in "+-$€¥£%" and after_digit
               or char in "%$€¥£" and before_digit)
    return char.isalnum() or numeric


def normalized_text(text: str) -> str:
    text = _compact_text(text)
    # Speech punctuation/spacing can vary. Numeric signs, decimal separators,
    # currency and percentages carry meaning and must not disappear.
    return "".join(char for index, char in enumerate(text) if _meaningful_character(text, index))


def _number_continues(left: str, right: str) -> bool:
    marks = ".,:/+-$€¥£%"
    return (left.isdigit() and (right.isdigit() or right in marks)
            or left in marks and right.isdigit())


def boundary_candidates(project: MotionProject, words: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Unique whole-word ASR spans for explicit sentence-boundary review.

    No fuzzy text, split words, proportional timing or SRT clamping. Words
    retain their provider IDs and intervals; shifts beyond 2s need manual work.
    Numeric signs/units/separators remain meaningful across provider tokens.
    """
    if not project.source or not project.subtitle or not project.source.duration_ms:
        return {}
    parts = [_compact_text(word["text"]) for word in words]
    raw = "".join(parts)
    owner = [index for index, part in enumerate(parts) for _ in part]
    positions = [index for index in range(len(raw)) if _meaningful_character(raw, index)]
    text = "".join(raw[index] for index in positions)
    if text != normalized_text("".join(word["text"] for word in words)):
        return {}  # a Unicode composition crosses token edges; do not split it
    cue_texts = Counter(normalized_text(cue["text"]) for cue in project.subtitle["cues"])
    word_ranges: dict[int, list[int]] = {}
    for offset, position in enumerate(positions):
        word_ranges.setdefault(owner[position], []).append(offset)
    found: dict[str, dict[str, Any]] = {}
    for cue in project.subtitle["cues"]:
        expected = normalized_text(cue["text"])
        at = text.find(expected) if expected else -1
        if at < 0 or cue_texts[expected] != 1 or text.find(expected, at + 1) >= 0:
            continue  # repeated or changed text is not an automatic identity
        stop = at + len(expected)
        if (at > 0 and _number_continues(text[at - 1], text[at])
                or stop < len(text) and _number_continues(text[stop - 1], text[stop])):
            continue
        first, last = owner[positions[at]], owner[positions[stop - 1]]
        if word_ranges[first][0] != at or word_ranges[last][-1] != stop - 1:
            continue  # never split a provider word to fit subtitle text
        span = words[first:last + 1]
        if normalized_text("".join(word["text"] for word in span)) != expected:
            continue
        previous = -1
        identities: set[str] = set()
        for word in span:
            start, end, identity = word.get("start_ms"), word.get("end_ms"), word.get("id")
            if (word.get("timing_source") != "asr" or not isinstance(identity, str) or identity in identities
                    or type(start) is not int or type(end) is not int
                    or not previous <= start < end <= project.source.duration_ms):
                break
            identities.add(identity)
            previous = end
        else:
            start, end = span[0]["start_ms"], span[-1]["end_ms"]
            if start < 0 or abs(start - cue["start_ms"]) > 2000 or abs(end - cue["end_ms"]) > 2000:
                continue
            if start == cue["start_ms"] and end == cue["end_ms"]:
                continue
            found[cue["id"]] = {"start_ms": start, "end_ms": end,
                "word_timestamps": copy.deepcopy(span), "requires_explicit_boundary_review": True}
    return found


def transcription_cues(result: dict[str, Any], run_id: str, provider: str) -> list[dict[str, Any]]:
    segments_value = result.get("segments")
    if not isinstance(segments_value, list):
        raise ValueError("识别未返回合法台词段落")
    segments = cast(list[Any], segments_value)
    if not 0 < len(segments) <= 5000:
        raise ValueError("识别未返回合法台词段落")
    cues: list[dict[str, Any]] = []
    word_count = 0
    for index, segment_value in enumerate(segments, 1):
        if not isinstance(segment_value, dict):
            raise ValueError("识别段落格式无效")
        segment = cast(dict[str, Any], segment_value)
        start, end, text = segment.get("start_ms"), segment.get("end_ms"), segment.get("text")
        if type(start) is not int or type(end) is not int or not 0 <= start < end or not isinstance(text, str) or not text.strip():
            raise ValueError("识别段落缺少真实整数时间或正文，未估算补齐")
        words_value: Any = segment.get("words", [])
        if words_value is None:
            words_value = []
        if not isinstance(words_value, list):
            raise ValueError("识别词表结构无效")
        untyped_words = cast(list[Any], words_value)
        if len(untyped_words) > 10000 or any(not isinstance(w, dict) for w in untyped_words):
            raise ValueError("识别词表结构无效")
        raw_words = cast(list[dict[str, Any]], untyped_words)
        word_count += len(raw_words)
        if word_count > 100000:
            raise ValueError("识别词表过大")
        words: list[dict[str, Any]] = []
        previous = start
        valid = bool(raw_words)
        for word_index, word in enumerate(raw_words, 1):
            a, b, word_text = word.get("start_ms"), word.get("end_ms"), word.get("text")
            word_valid = (type(a) is int and type(b) is int and previous <= a < b <= end
                          and isinstance(word_text, str) and bool(word_text.strip()))
            valid = valid and word_valid
            if word_valid:
                previous = cast(int, b)
            words.append({"id": "mw_" + hashlib.sha256(f"{run_id}:{index}:{word_index}".encode()).hexdigest()[:24],
                          "text": word_text if isinstance(word_text, str) else "", "start_ms": a, "end_ms": b,
                          "provider": provider, "evidence_asset_id": "asr_"+run_id, "timing_source": "asr"})
        valid = valid and bool(normalized_text(text)) and normalized_text(text) == normalized_text("".join(w["text"] for w in words))
        if not valid:
            for word in words:
                word["timing_source"] = "needs_review"
        cues.append({"id": f"asr-{index}", "index": index, "start_ms": start, "end_ms": end,
                     "text": text, "word_timestamps": words})
    return cues


def alignment_fingerprint(project: MotionProject) -> str:
    """Template changes can coexist; changed subtitles/words cannot be overwritten."""
    payload = {"source": asdict(project.source) if project.source else None,
               "subtitle": project.subtitle}
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True,
                                    separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def alignment_candidate(project: MotionProject, recognized: list[dict[str, Any]]) -> dict[str, Any]:
    if not project.source or not project.subtitle:
        raise ValueError("请先关联原片并确认台词")
    words = [word for cue in recognized for word in cue["word_timestamps"]]
    boundaries = boundary_candidates(project, words)
    proposals: list[dict[str, Any]] = []
    for cue in project.subtitle["cues"]:
        overlaps = [word for word in words if type(word.get("start_ms")) is int and type(word.get("end_ms")) is int
                    and word["start_ms"] < cue["end_ms"] and word["end_ms"] > cue["start_ms"]]
        contained = [word for word in overlaps if cue["start_ms"] <= word["start_ms"] < word["end_ms"] <= cue["end_ms"]]
        text = "".join(word["text"] for word in contained)
        compatible = bool(contained) and len(contained) == len(overlaps) and all(word["timing_source"] == "asr" for word in contained)
        compatible = compatible and normalized_text(cue["text"]) == normalized_text(text)
        proposals.append({"cue_id": cue["id"], "current_text": cue["text"], "recognized_text": text,
                          "current_start_ms": cue["start_ms"], "current_end_ms": cue["end_ms"],
                          "boundary_candidate": boundaries.get(cue["id"]),
                          "compatible": compatible, "word_timestamps": copy.deepcopy(contained),
                          "reason": None if compatible else "识别正文、完整词时间或源句边界不一致；原文和时间未修改"})
    return {"source_asset_id": project.source.asset_id, "source_sha256": project.source.sha256,
            "subtitle_fingerprint": alignment_fingerprint(project), "proposals": proposals,
            "matched_cue_count": sum(p["compatible"] for p in proposals), "total_cue_count": len(proposals),
            "boundary_review_count": sum(p["boundary_candidate"] is not None for p in proposals),
            "method": "asr_exact_text_and_source_intervals", "requires_explicit_adoption": True}


def editable_cues(stored: list[dict[str, Any]], proposed: Any) -> list[dict[str, Any]]:
    """Only five text/time fields are editable; word evidence stays server-owned."""
    if not isinstance(proposed, list):
        raise ValueError("台词必须是数组")
    original = {cue["id"]: cue for cue in stored}
    editable = {"id", "index", "text", "start_ms", "end_ms"}
    result: list[dict[str, Any]] = []
    for cue_value in cast(list[Any], proposed):
        if not isinstance(cue_value, dict):
            raise ValueError("台词结构无效")
        cue = cast(dict[str, Any], cue_value)
        if not isinstance(cue.get("id"), str):
            raise ValueError("台词需要字符串 ID")
        previous: dict[str, Any] = original.get(cue.get("id"), {})
        for key in set(cue)-editable:
            if key not in previous or cue[key] != previous[key]:
                raise ValueError("逐词证据和来源不可在普通台词编辑中添加或修改")
        next_cue: dict[str, Any] = {**copy.deepcopy(previous), **{key: cue[key] for key in editable if key in cue}}
        if any(next_cue.get(key) != previous.get(key) for key in ("text", "start_ms", "end_ms")):
            for word in next_cue.get("word_timestamps", []):
                word["timing_source"] = "needs_review"
        result.append(next_cue)
    return result
