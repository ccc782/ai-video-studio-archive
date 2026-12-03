"""When template statistics count: from their official launch on, never before.

2026-11-09 (the person, via c5): 「统计只针对正式上线后的，还没有正式上线」. Until the launch, the desktop
records no template statistics at all: no observation in a director project, no row in the ledger, no project
bound to this installation, no request to the platform. After it, only what was observed after it counts; whatever
was observed before (rows in an older ledger, observations left in a project) is never sent.

The launch is a release: it sets LAUNCHED_AT_MS here, with the platform's /templates endpoints deployed. A test
sets ADUDIR_TEMPLATE_STATS_LAUNCHED_AT_MS (milliseconds since the epoch; empty or 0: not launched).
"""
from __future__ import annotations

import os

# Not launched. Set to the launch moment (ms since the epoch) in the release that launches template statistics.
LAUNCHED_AT_MS: int | None = None

_ENV = 'ADUDIR_TEMPLATE_STATS_LAUNCHED_AT_MS'


def launched_at_ms() -> int | None:
    """The launch moment, or None while template statistics are not launched."""
    raw = os.environ.get(_ENV)
    if raw is not None:
        try:
            value = int(raw.strip() or '0')
        except ValueError:
            return None
        return value if value > 0 else None
    return LAUNCHED_AT_MS


def launched() -> bool:
    return launched_at_ms() is not None
