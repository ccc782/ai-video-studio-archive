"""Phrase packer.

Takes a ``ScribeResult`` and emits the phrase list that goes into
``VlogClip.phrases`` plus a ``takes_packed.md`` snippet for the LLM brief.

The phrase view is the *primary reading surface* for downstream agents —
it carries word-snap precision (each phrase's start/end are real word
boundaries) at ~1/10 the tokens of raw word JSON.
"""

from __future__ import annotations

from services.elevenlabs_scribe_service import ScribePhrase, ScribeResult
from state.vlog_state import VlogPhrase, VlogWord


def pack_phrases_from_scribe(result: ScribeResult) -> list[VlogPhrase]:
    """Convert ScribeResult.phrases → VlogPhrase list for persistence.

    ``gem_score`` / ``beat_hint`` are left None — those are written by
    ``clip_analysis_agent`` in a later step. We keep this function pure
    so the same packer is reused at test time with FakeScribe results.

    V3.5 · ``words[]`` from each ScribePhrase get copied through so the
    word-level timestamps the source ASR returned (Gemini multilang
    ASR's MultilangAsrSegment.words or ElevenLabs Scribe's word
    timestamps) survive into the persisted VlogPhrase. Used by 综艺式
    字幕 generation downstream — without this they'd be silently dropped.
    """
    out: list[VlogPhrase] = []
    for p in result.phrases:
        # Per-phrase language wins over the result-level language so
        # mixed-language sources (Gemini multilang ASR) round-trip
        # correctly; single-language ASR (ElevenLabs) leaves p.language
        # None and we fall back to the result default.
        lang = p.language or result.language or None
        words = [
            VlogWord(
                start=w.start, end=w.end, text=w.text, speaker=w.speaker,
            )
            for w in (p.words or [])
        ]
        out.append(VlogPhrase(
            start=p.start,
            end=p.end,
            speaker=p.speaker,
            text=p.text,
            language=lang,
            gem_score=None,
            beat_hint=None,
            audio_event=p.audio_event,
            words=words,
        ))
    return out


def render_takes_packed_md(
    clip_id: str,
    clip_label: str,
    phrases: list[VlogPhrase] | list[ScribePhrase],
) -> str:
    """One source's section of the LLM-facing ``takes_packed.md``.

    Each line is ``[start-end] speaker text`` so the LLM can quote-and-cite
    directly. One line per phrase.

    Example output::

        ## C0103  (duration: 43.0s, 8 phrases)
          [002.520-005.360] S0 Ninety percent of what a web agent does is...
          [006.080-006.740] S0 We fixed this.
    """
    if not phrases:
        return f"## {clip_id} {clip_label}  (no transcript)\n"

    last_end = phrases[-1].end
    lines = [f"## {clip_id} {clip_label}  (duration: {last_end:.1f}s, {len(phrases)} phrases)"]
    for p in phrases:
        speaker = p.speaker or "S0"
        ev = ""
        # Phrase types differ at the audio_event accessor (both have it).
        audio_event = getattr(p, "audio_event", None)
        if audio_event:
            ev = f" ({audio_event})"
        gem = ""
        # VlogPhrase has gem_score; ScribePhrase doesn't.
        gem_score = getattr(p, "gem_score", None)
        if isinstance(gem_score, int) and gem_score >= 4:
            gem = " ⭐" * (gem_score - 3)
        lines.append(f"  [{p.start:07.3f}-{p.end:07.3f}] {speaker}{ev} {p.text}{gem}")
    return "\n".join(lines) + "\n"
