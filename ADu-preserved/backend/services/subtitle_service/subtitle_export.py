"""SRT / VTT / TXT / JSON serialization for ``SubtitleSegment`` lists.

All serializers are pure functions — no I/O, no project state. Caller decides
the destination (write to disk, return as HTTP body, send to ffmpeg stdin).

Multi-language stacking: each serializer renders one line per language in
the order ``[target_lang, *additional_langs]``. SRT and VTT players treat
``\\n``-separated cue lines as stacked lines, so a 3-language export shows
three rows on screen. TXT puts one line per language plus a blank line
between segments to keep boundaries readable.

Per-line text resolution per ``lang``:
  • ``lang == SOURCE_LANG_SENTINEL`` ("__source__") → segment's own
    ``source_text``. This is the "副字幕 = 原始对话语言" mode where
    each segment's secondary line follows whatever language was actually
    spoken (Russian for ru segments, English for en segments, etc.).
  • ``lang == seg.source_lang`` → ``seg.source_text`` (verbatim ASR).
  • ``lang in seg.translations`` → the translated text.
  • Otherwise → fall back to ``seg.source_text`` (defensive — caller ran
    translate before export).

Identical-text de-dup: when two stack entries resolve to the same text
on a segment (e.g. target=zh-CN + additional=[__source__] on a Chinese-
source segment), the duplicate is dropped so the cue doesn't render two
identical lines. The dedup is per-segment, not global.
"""

from __future__ import annotations

from dataclasses import asdict
from html import escape
import json
from typing import Iterable

from state.subtitle_state import SubtitleSegment


# Sentinel for "use this segment's own source_lang text". NOT a real
# BCP-47 code — the surrounding underscores make it visually distinct
# in JSON payloads / log lines and unmistakable for an actual lang tag.
SOURCE_LANG_SENTINEL = "__source__"


def _text_for_lang(seg: SubtitleSegment, lang: str) -> str:
    """Resolve which text to render for ``lang`` in this segment.

    For a non-source target lang missing a translation, returns the source
    text prefixed with ``[未译]`` — a visible marker so the user notices
    the gap in the exported file (rather than silently shipping the source
    language where they expected a translation). The prefix also makes the
    string distinct from the sentinel-resolved source line, so the dedup
    in ``_stacked_body`` doesn't collapse the two.
    """
    if lang == SOURCE_LANG_SENTINEL:
        return seg.source_text
    if lang == seg.source_lang:
        # 同语言导出:若用户改过该行(edited 且该语言有译文),优先用用户的修正,
        # 否则回源文。修复:此前无条件返回 source_text,会丢掉用户在同语言工程里
        # 对 ASR 错字的更正(改写存进 translations[source_lang] 却被遮蔽)。
        if seg.edited:
            edited_same = seg.translations.get(lang, "").strip()
            if edited_same:
                return edited_same
        return seg.source_text
    translated = seg.translations.get(lang, "").strip()
    if translated:
        return translated
    return f"[未译] {seg.source_text}"


def _stacked_body(seg: SubtitleSegment, langs: list[str]) -> str:
    """Build the multi-line cue body for one segment given an ordered
    list of languages. Drops duplicate lines (same text resolved twice)
    so the cue doesn't render the same string twice when target lang
    happens to match the sentinel-resolved source_text."""
    lines: list[str] = []
    seen: set[str] = set()
    for lang in langs:
        text = _text_for_lang(seg, lang).strip()
        if text and text not in seen:
            lines.append(text)
            seen.add(text)
    return "\n".join(lines)


def _resolve_lang_stack(
    target_lang: str,
    additional_langs: list[str] | None,
) -> list[str]:
    """Build the de-duplicated render order. ``target_lang`` is always
    first; duplicates and empty entries in ``additional_langs`` are
    silently dropped so callers can pass loose UI state without checking."""
    seen: set[str] = {target_lang}
    stack = [target_lang]
    for lang in additional_langs or []:
        if not lang or lang in seen:
            continue
        seen.add(lang)
        stack.append(lang)
    return stack


def _ordered_segments(segments: Iterable[SubtitleSegment]) -> list[SubtitleSegment]:
    """Return cues in playback order even after a user retimes one segment."""
    return sorted(segments, key=lambda seg: (seg.start_ms, seg.end_ms, seg.id))


def serialize_srt(
    segments: Iterable[SubtitleSegment],
    *,
    target_lang: str,
    additional_langs: list[str] | None = None,
) -> str:
    """Standard SRT: ``index\\n00:00:00,000 --> 00:00:00,000\\ntext\\n\\n``."""
    langs = _resolve_lang_stack(target_lang, additional_langs)
    parts: list[str] = []
    for i, seg in enumerate(_ordered_segments(segments), start=1):
        body = _stacked_body(seg, langs)
        # clamp end ≥ start: an inverted cue ("00:05 --> 00:02") breaks SRT
        # players. Keep the cue (don't drop content) but never emit backwards.
        parts.append(
            f"{i}\n"
            f"{_ms_to_srt_ts(seg.start_ms)} --> {_ms_to_srt_ts(max(seg.start_ms, seg.end_ms))}\n"
            f"{body}\n"
        )
    return "\n".join(parts).strip() + "\n"


def serialize_vtt(
    segments: Iterable[SubtitleSegment],
    *,
    target_lang: str,
    additional_langs: list[str] | None = None,
) -> str:
    """WebVTT: ``WEBVTT\\n\\n`` header then cue blocks. Timecodes use ``.``
    decimal separator (vs SRT's ``,``)."""
    langs = _resolve_lang_stack(target_lang, additional_langs)
    cues: list[str] = []
    for i, seg in enumerate(_ordered_segments(segments), start=1):
        body = _stacked_body(seg, langs)
        # Cue payloads are plain transcript text, not WebVTT markup. Blank
        # lines terminate cues; escape arrows/entities/tags before serialization.
        body = escape("\n".join(line for line in body.splitlines() if line.strip()), quote=False)
        # clamp end ≥ start (see serialize_srt) — never emit a backwards cue.
        cues.append(
            f"{i}\n"
            f"{_ms_to_vtt_ts(seg.start_ms)} --> {_ms_to_vtt_ts(max(seg.start_ms, seg.end_ms))}\n"
            f"{body}\n"
        )
    return "WEBVTT\n\n" + "\n".join(cues).strip() + "\n"


def serialize_txt(
    segments: Iterable[SubtitleSegment],
    *,
    target_lang: str,
    additional_langs: list[str] | None = None,
) -> str:
    """Plain transcript — one line per language per segment, no timestamps.
    Single-language calls collapse to one line per segment (no blank lines).
    Multi-language adds a blank between segments so boundaries stay readable.
    """
    langs = _resolve_lang_stack(target_lang, additional_langs)
    lines: list[str] = []
    multi = len(langs) > 1
    for seg in _ordered_segments(segments):
        for lang in langs:
            text = _text_for_lang(seg, lang).strip()
            if text:
                lines.append(text)
        if multi:
            lines.append("")  # blank line between segments in multi-lang mode
    return "\n".join(lines).rstrip() + "\n"


def serialize_json(
    segments: Iterable[SubtitleSegment],
) -> str:
    """Full segment data as JSON — for downstream apps that want to do
    their own rendering. Includes every field so consumers can read
    ``words`` for karaoke etc."""
    return json.dumps(
        [asdict(s) for s in _ordered_segments(segments)],
        ensure_ascii=False,
        indent=2,
    )


# ── timecode helpers ─────────────────────────────────────────────────────


def _ms_to_srt_ts(ms: int) -> str:
    """SRT format: HH:MM:SS,mmm — comma decimal."""
    if ms < 0:
        ms = 0
    h = ms // 3_600_000
    m = (ms // 60_000) % 60
    s = (ms // 1000) % 60
    millis = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{millis:03d}"


def _ms_to_vtt_ts(ms: int) -> str:
    """WebVTT format: HH:MM:SS.mmm — period decimal."""
    if ms < 0:
        ms = 0
    h = ms // 3_600_000
    m = (ms // 60_000) % 60
    s = (ms // 1000) % 60
    millis = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d}.{millis:03d}"
