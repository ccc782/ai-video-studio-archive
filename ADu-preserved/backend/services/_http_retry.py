"""Reusable transient-retry wrapper for ``requests`` calls.

Most service modules call ``requests.get/post`` directly (the shared
``HTTPClient`` Protocol is too narrow — no proxies / streaming / query
params — to migrate them onto). Many of those calls have no retry at all,
so a single transient network blip on an external API hard-fails a
user-visible action. This helper adds a small, uniform retry/backoff around
an existing ``requests`` call WITHOUT forcing a migration: the call site
keeps its own status-code handling, it just wraps the send in
``request_with_retry``.

Deliberately conservative defaults:
  • Retries connection/timeout exceptions and 5xx responses only.
  • Does NOT retry 429 by default — a free-tier rate limit (Pexels etc.)
    won't clear in seconds, so retrying just burns the remaining budget.
    Callers that DO want 429 retry can pass it in ``retry_statuses``.
  • Idempotent-GET / one-shot-POST oriented: callers decide what's safe.
"""

from __future__ import annotations

import logging
import time
from typing import Callable

import requests

_logger = logging.getLogger(__name__)

_DEFAULT_BACKOFF_S: tuple[float, ...] = (0.5, 2.0)
_DEFAULT_RETRY_STATUSES: tuple[int, ...] = (500, 502, 503, 504)


def request_with_retry(
    send: "Callable[[], requests.Response]",
    *,
    attempts: int = 3,
    backoff_s: "tuple[float, ...]" = _DEFAULT_BACKOFF_S,
    retry_statuses: "tuple[int, ...]" = _DEFAULT_RETRY_STATUSES,
    label: str = "http",
    sleep: "Callable[[float], None]" = time.sleep,
) -> "requests.Response":
    """Call ``send()`` up to ``attempts`` times, retrying on transient
    failures (connection/timeout exceptions + ``retry_statuses``) with
    ``backoff_s`` delays between tries.

    Returns the final ``Response`` (the caller does its own status-code
    handling). Re-raises the last connection/timeout exception if every
    attempt failed that way. A non-retryable status (e.g. 4xx) returns
    immediately on the first attempt — no retry, no delay.

    ``sleep`` is injectable so tests don't actually wait.
    """
    last_exc: Exception | None = None
    resp: "requests.Response | None" = None
    for i in range(attempts):
        is_last = i == attempts - 1
        try:
            resp = send()
        except (requests.Timeout, requests.ConnectionError) as exc:
            last_exc = exc
            if is_last:
                raise
            delay = backoff_s[min(i, len(backoff_s) - 1)]
            _logger.warning(
                "[%s] transient network error (attempt %d/%d, retry in %.1fs): %s",
                label, i + 1, attempts, delay, exc,
            )
            if delay > 0:
                sleep(delay)
            continue
        if resp.status_code in retry_statuses and not is_last:
            delay = backoff_s[min(i, len(backoff_s) - 1)]
            _logger.warning(
                "[%s] retryable status %d (attempt %d/%d, retry in %.1fs)",
                label, resp.status_code, i + 1, attempts, delay,
            )
            if delay > 0:
                sleep(delay)
            continue
        return resp
    # Loop only exits via return / raise above, except when the last attempt
    # returned a retryable status (is_last short-circuits the retry branch).
    assert resp is not None
    return resp
