"""Lossless, diagnostic-first SRT intake. Sentence timing is not word timing."""
from __future__ import annotations

import hashlib
import copy
import re
from typing import Any

MAX_SRT_BYTES = 4 * 1024 * 1024
_TIME = r"(?P<{p}h>\d{{2,}}):(?P<{p}m>[0-5]\d):(?P<{p}s>[0-5]\d)[,.](?P<{p}ms>\d{{3}})"
_RANGE = re.compile(r"^\s*" + _TIME.format(p="a") + r"\s*-->\s*" + _TIME.format(p="b") + r"\s*$")


def issues_after_cue_review(subtitle: dict[str, Any], validated_cues: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Resolve editable cue diagnostics only AFTER full text/time validation.

    Every imported cue must remain in order with its stable identity. Parser,
    encoding and source-association errors cannot be resolved through cue edits.
    """
    issues = copy.deepcopy(subtitle.get("issues", []))
    original_ids = [cue["id"] for cue in subtitle.get("cues", [])]
    if not original_ids or original_ids != [cue["id"] for cue in validated_cues]:
        return issues
    editable_errors = {"out_of_bounds", "invalid_range", "unordered_cue", "overlapping_cue", "empty_cue"}
    return [issue for issue in issues
            if issue.get("code") not in editable_errors or issue.get("cue_id") not in original_ids]


def import_srt(raw: bytes, *, source_asset_id: str,
               source_duration_ms: int | None = None) -> dict[str, Any]:
    """Return all recoverable cues and explicit errors; never shift/merge/drop text.

    Raw bytes must also be retained as an asset by the caller. Only UTF-8/BOM
    and BOM-marked UTF-16 are accepted: ambiguous legacy encodings need user
    conversion, not an invisible text rewrite. ``valid`` gates adoption.
    """
    result: dict[str, Any] = {
        "schema_version": 1, "source_asset_id": source_asset_id,
        "raw_sha256": hashlib.sha256(raw).hexdigest(), "encoding": None,
        "cues": [], "issues": [], "valid": False,
        "word_timing_source": "none", "text_source": "imported_srt",
        "timing_source": "imported_srt", "timebase": "source_media_ms",
    }
    def issue(code: str, message: str, line: int = 1,
              cue_id: str | None = None, severity: str = "error") -> None:
        result["issues"].append({"code": code, "message": message,
                                  "line": line, "cue_id": cue_id, "severity": severity})
    if not source_asset_id:
        issue("source_required", "Associate subtitles with a primary video before adoption.")
    if len(raw) > MAX_SRT_BYTES:
        issue("subtitle_too_large", "SRT exceeds the 4 MiB intake limit.")
        return result
    encoding = "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    try:
        text = raw.decode(encoding)
    except UnicodeError:
        issue("unsupported_encoding", "Save this subtitle as UTF-8 or BOM-marked UTF-16.")
        return result
    result["encoding"] = encoding
    if "\x00" in text:
        issue("invalid_encoding", "Unexpected NUL bytes; verify the subtitle encoding.")
        return result
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    blocks: list[tuple[int, list[str]]] = []
    block: list[str] = []
    start = 1
    for number, line in enumerate(lines, 1):
        if not line.strip():
            if block:
                blocks.append((start, block)); block = []
        else:
            if not block:
                start = number
            block.append(line)
    if block:
        blocks.append((start, block))
    if not blocks:
        issue("empty_subtitle", "The subtitle contains no cues.")
        return result
    seen_indexes: set[int] = set()
    previous_end = 0
    previous_start = -1
    for position, (line, block) in enumerate(blocks, 1):
        cue_id = f"srt-{position}"
        offset = 1 if block[0].strip().isdigit() else 0
        index = int(block[0].strip()) if offset else position
        if not offset:
            issue("missing_index", "Cue is missing a numeric SRT index.", line, cue_id)
        elif index in seen_indexes:
            issue("duplicate_index", "SRT index is repeated.", line, cue_id)
        seen_indexes.add(index)
        match = _RANGE.fullmatch(block[offset]) if len(block) > offset else None
        if not match:
            issue("invalid_timestamp", "Expected HH:MM:SS,mmm --> HH:MM:SS,mmm.", line + offset, cue_id)
            continue
        def millis(prefix: str) -> int:
            return (int(match[prefix + "h"]) * 3600 + int(match[prefix + "m"]) * 60
                    + int(match[prefix + "s"])) * 1000 + int(match[prefix + "ms"])
        start_ms, end_ms = millis("a"), millis("b")
        raw_text = "\n".join(block[offset + 1:])
        if not raw_text.strip():
            issue("empty_cue", "Cue contains no text.", line, cue_id)
        if end_ms <= start_ms:
            issue("invalid_range", "Cue end must be later than its start.", line + offset, cue_id)
        if start_ms < previous_start:
            issue("unordered_cue", "Cues must be in source-time order.", line + offset, cue_id)
        elif start_ms < previous_end:
            issue("overlapping_cue", "Cue overlaps the preceding cue; resolve before adoption.", line + offset, cue_id)
        if source_duration_ms is not None and end_ms > source_duration_ms:
            issue("out_of_bounds", "Cue extends beyond the associated primary video.", line + offset, cue_id)
        result["cues"].append({"id": cue_id, "index": index, "start_ms": start_ms,
                               "end_ms": end_ms, "text": raw_text, "raw_text": raw_text,
                               "line": line, "word_timestamps": []})
        previous_start, previous_end = start_ms, max(previous_end, end_ms)
    result["valid"] = bool(result["cues"]) and not any(x["severity"] == "error" for x in result["issues"])
    return result
