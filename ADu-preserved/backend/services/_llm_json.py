"""Shared LLM-JSON repair used by the Gemini ASR services.

Long ASR replies from Gemini occasionally contain structural-comma syntax
errors that make ``json.loads`` reject the whole transcript:

  • Double-or-more commas:  ``"text": "x",, "start_ms": 12``  → single comma
  • Trailing comma:         ``"foo": "bar",}`` / ``[1, 2, 3,]`` → drop comma

The fix is a string-aware char scan: it only touches commas OUTSIDE string
literals (commas inside ``"..."`` are valid content and must be preserved).
This exact scanner was duplicated char-for-char in both
``subtitle_service/gemini_multilang_asr_service`` and
``voiceover_asr_service/gemini_voiceover_asr_service``; it lives here once
so a fix or edge case is handled in a single place. (The two ASR services
themselves stay separate — different upload paths, schemas, and prompts —
only this fragile repair helper is shared.)
"""

from __future__ import annotations


def repair_common_json_errors(raw: str) -> str:
    """Return ``raw`` with structural double/trailing commas removed.

    Commas inside JSON string literals (and escape sequences like ``\\"``)
    are passed through untouched. Idempotent on already-valid JSON.
    """
    out: list[str] = []
    i = 0
    n = len(raw)
    in_string = False
    while i < n:
        c = raw[i]
        if in_string:
            out.append(c)
            if c == "\\" and i + 1 < n:
                # Pass escape sequence through verbatim — covers \" \\ \n etc.
                out.append(raw[i + 1])
                i += 2
                continue
            if c == '"':
                in_string = False
            i += 1
            continue
        # ── outside string ──
        if c == '"':
            in_string = True
            out.append(c)
            i += 1
            continue
        if c == ",":
            # Scan past whitespace to see what's next.
            j = i + 1
            while j < n and raw[j] in " \t\r\n":
                j += 1
            if j < n and raw[j] == ",":
                # Two-or-more consecutive commas → drop this one; the next
                # iteration re-evaluates, so runs (`,,,,`) collapse to `,`.
                i += 1
                continue
            if j < n and raw[j] in "]}":
                # Trailing comma before a closer → drop the comma.
                i += 1
                continue
            out.append(c)
            i += 1
            continue
        out.append(c)
        i += 1
    return "".join(out)
