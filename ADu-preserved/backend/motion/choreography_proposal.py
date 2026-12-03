"""Propose unverified cue frames by distributing only authored hold intervals.

This is draft authoring, not another animation clock or a speech aligner. The
frozen SDK remains the authority for timing and sound-tail validation.
"""
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
import math
from typing import Any


def _frame(at: float) -> int:
    # Match the registered 60fps SDK's half-up frame convention.
    return math.floor(at * 60 + .5)


@dataclass(frozen=True)
class DraftCueClock:
    source_frames: tuple[int, ...]
    protected: tuple[bool, ...]
    cue_nodes: tuple[tuple[str, int], ...]
    authored_frames: int
    minimum_frames: int
    maximum_frames: int

    @lru_cache(maxsize=2048)
    def cue_frames(self, frames: int) -> tuple[tuple[str, int], ...] | None:
        if not self.minimum_frames <= frames <= self.maximum_frames:
            return None
        widths = [b - a for a, b in zip(self.source_frames, self.source_frames[1:])]
        if any(width <= 0 for width, fixed in zip(widths, self.protected) if fixed):
            return None
        free = [index for index, fixed in enumerate(self.protected) if not fixed]
        budget = frames - sum(width for width, fixed in zip(widths, self.protected) if fixed)
        # Every distinct source knot needs at least one output frame. An
        # advertised minFrames alone cannot make overlapping actions feasible.
        if budget < len(free) or (not free and budget):
            return None
        if free:
            weights = [max(widths[index] - 1, 0) for index in free]
            if not any(weights):
                weights = [1] * len(free)
            denominator, remaining = sum(weights), budget - len(free)
            extra = [remaining * weight // denominator for weight in weights]
            remainder = remaining - sum(extra)
            order = sorted(range(len(free)), key=lambda i: (-(remaining * weights[i] % denominator), i))
            for i in order[:remainder]:
                extra[i] += 1
            for index, allocation in zip(free, extra):
                widths[index] = 1 + allocation
        placed = [0]
        for width in widths:
            placed.append(placed[-1] + width)
        cues = tuple((identity, placed[node]) for identity, node in self.cue_nodes)
        if placed[-1] != frames or any(not 0 <= at < frames for _, at in cues):
            return None
        return cues


def prepare_cue_clock(contract: dict[str, Any]) -> DraftCueClock:
    """Use the exact registered contract; do not modify it or relax its locks."""
    start, end = float(contract["source"]["start"]), float(contract["source"]["end"])
    cues = contract.get("cues", [])
    spans = [(float(window["start"]), float(window["end"])) for window in contract.get("motionWindows", [])]
    # Cue locks outside an action and entry/exit locks are also protected by the
    # SDK. Taking their union only determines where draft holds may be placed.
    actions = tuple(spans)
    for cue in cues:
        at = float(cue["at"])
        if any(a - 1e-8 <= at <= b + 1e-8 for a, b in actions):
            continue
        before = int(cue.get("lockBeforeFrames", 0))
        after = int(cue.get("lockAfterFrames", cue.get("lockFrames", 0)))
        if before or after:
            spans.append((at - before / 60, at + after / 60))
    if contract.get("entryLockFrames"):
        spans.append((start, start + contract["entryLockFrames"] / 60))
    if contract.get("exitLockFrames"):
        spans.append((end - contract["exitLockFrames"] / 60, end))
    points = sorted({round(at, 8) for at in (start, end, *(cue["at"] for cue in cues),
                                               *(at for span in spans for at in span))})
    origin = _frame(start)
    authored = _frame(end - start)
    source_frames = tuple(0 if index == 0 else authored if index == len(points) - 1 else _frame(at) - origin
                          for index, at in enumerate(points))
    protected = tuple(any(a - 1e-8 <= (left + right) / 2 <= b + 1e-8 for a, b in spans)
                      for left, right in zip(points, points[1:]))
    nodes = {at: index for index, at in enumerate(points)}
    return DraftCueClock(source_frames, protected,
        tuple((cue["id"], nodes[round(cue["at"], 8)]) for cue in cues),
        authored, int(contract.get("minFrames", authored)), authored + int(contract.get("maxHoldFrames", 0)))
