"""TakeDetectionAgent — identify "same phrase, multiple takes" groups.

When the host repeats the same line 2-5 times during shooting (different
delivery, tone, energy), the ASR pipeline emits N near-identical phrases.
Without dedupe, all N show up in the EDLAgent's pool and the agent might
pick a sub-optimal take or include duplicates.

This module groups near-identical adjacent phrases by string similarity,
marks all-but-the-best take with ``cleanup_directive=dedupe_repeat`` so
downstream agents pick exactly one. Pure post-processing — runs after
ClipAnalysisAgent during the ``analyze`` pipeline stage.

Design:
  • Similarity = SequenceMatcher ratio (built-in, no extra deps).
  • Threshold 0.80 by default — empirically catches "obvious dupes" while
    sparing genuinely paraphrased re-statements (which deserve to be cut
    by the regular EDLAgent, not deduped here).
  • Adjacency = within 5 phrases AND within 60s of each other. Multi-take
    repeats happen in a short window; a phrase repeated 10 minutes later
    is a callback, not a dupe.
  • Best take = highest gem_score; ties broken by longest text.
"""

from __future__ import annotations

import logging
from difflib import SequenceMatcher

from state.vlog_state import VlogPhrase

_logger = logging.getLogger(__name__)


def run_take_detection(
    phrases: list[VlogPhrase],
    *,
    similarity_threshold: float = 0.80,
    max_index_gap: int = 5,
    max_seconds_gap: float = 60.0,
) -> list[VlogPhrase]:
    """Mark all-but-best phrases in a take group with ``cleanup_directive=
    dedupe_repeat``. Returns the same list of phrases (mutated in place).

    The function is safe to call on already-deduped phrase lists — it
    only adds the directive when not already set + when the group has
    multiple members.
    """
    n = len(phrases)
    if n < 2:
        return phrases

    visited: set[int] = set()
    for i in range(n):
        if i in visited:
            continue
        anchor = phrases[i]
        anchor_text = (anchor.text or "").strip()
        if len(anchor_text) < 4:
            continue  # too short — false positives explode
        group: list[int] = [i]
        for j in range(i + 1, min(i + 1 + max_index_gap, n)):
            cand = phrases[j]
            if cand.start - anchor.start > max_seconds_gap:
                break
            cand_text = (cand.text or "").strip()
            if not cand_text:
                continue
            ratio = SequenceMatcher(a=anchor_text, b=cand_text, autojunk=False).ratio()
            if ratio >= similarity_threshold:
                group.append(j)
        if len(group) < 2:
            continue
        # Pick best take: highest gem_score → longest text → first.
        best_idx = max(group, key=lambda k: (
            phrases[k].gem_score or 0, len(phrases[k].text or ""), -k,
        ))
        for k in group:
            visited.add(k)
            if k == best_idx:
                continue
            # Don't overwrite a user override; user is the source of truth.
            if phrases[k].user_override_cleanup:
                continue
            # Only set dedupe_repeat if the slot is open. ``delete`` / other
            # specific directives are LLM-meaningful and shouldn't be
            # overridden by this coarse heuristic.
            if not phrases[k].cleanup_directive:
                phrases[k].cleanup_directive = "dedupe_repeat"
        _logger.info(
            "[vlog] take-detection found group of %d at phrase %d (kept %d)",
            len(group), i, best_idx,
        )
    return phrases


__all__ = ["run_take_detection"]
