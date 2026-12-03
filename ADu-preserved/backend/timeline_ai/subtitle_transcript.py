"""Bounded, lossless receipts for original ASR results, before translation."""
from __future__ import annotations

import json
from dataclasses import asdict
from typing import cast

from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrResult, VoiceoverAsrSegment, VoiceoverAsrWord,
)

_MAX_BYTES = 8 * 1024**2


def _object(value: object) -> dict[str, object]:
    if not isinstance(value, dict):
        raise ValueError("原始转写记录格式不完整")
    return cast(dict[str, object], value)


def _text(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("原始转写记录文本无效")
    return value


def _items(value: object) -> list[object]:
    if not isinstance(value, list):
        raise ValueError("原始转写记录条目无效")
    return cast(list[object], value)


def _timed(value: object) -> tuple[int, int, str, dict[str, object]]:
    item = _object(value)
    start, end = item.get("start_ms"), item.get("end_ms")
    if type(start) is not int or type(end) is not int or start < 0 or end < start:
        raise ValueError("原始转写记录时间无效")
    return start, end, _text(item.get("text")), item


def restore_transcript(payload: object) -> VoiceoverAsrResult:
    if len(json.dumps(payload, ensure_ascii=False).encode()) > _MAX_BYTES:
        raise ValueError("原始转写记录过大")
    data = _object(payload)
    segments: list[VoiceoverAsrSegment] = []
    for raw in _items(data.get("segments")):
        start, end, text, item = _timed(raw)
        words: list[VoiceoverAsrWord] = []
        for word in _items(item.get("words")):
            word_start, word_end, word_text, _ = _timed(word)
            words.append(VoiceoverAsrWord(word_text, word_start, word_end))
        segments.append(VoiceoverAsrSegment(start, end, text, words))
    return VoiceoverAsrResult(_text(data.get("language")), _text(data.get("full_text")), segments)


def transcript_payload(result: VoiceoverAsrResult) -> dict[str, object]:
    payload: dict[str, object] = asdict(result)
    restore_transcript(payload)
    return payload
