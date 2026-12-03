"""Shared network-error classification + retry backoff for the LLM services.

Gemini / ChatGPT / Claude each independently string-matched exceptions into
coarse categories (auth / rate_limit / timeout / …) and computed their own
retry delays. The three drifted: only Gemini classified HTTP 429 as
``rate_limit`` and backed off exponentially, so a ChatGPT/Claude failover
target hit the exact same quota window with no backoff and gave up on the
first 429. This module is the single source of truth so all three classify
identically and share the 429 → exponential-backoff behavior.

Two entry points, because the requests-based services (ChatGPT/Claude) learn
the rate-limit signal from an HTTP *status code* on a non-raising response,
while Gemini learns it from an exception *string*:

  • ``classify_network_error(exc)`` — coarse category from an exception's text
  • ``classify_status(status)``     — coarse category from an HTTP status code

Both feed the same category vocabulary, and ``rate_limit_backoff`` /
``network_backoff`` produce the delays (kept identical to Gemini's prior
inline formulas so its behavior is unchanged after the refactor).
"""

from __future__ import annotations

import random

# ── Category vocabulary ──────────────────────────────────────────────────────
# Coarse buckets shared by all three providers. Order of checks matters (see
# classify_network_error): auth first (relay 401 bodies can carry
# "connection"/"ssl" substrings via httpx wrapping), then rate_limit (a 429
# body can incidentally contain "connection"-ish words), then generic network.

# Won't recover in a few seconds — fail fast instead of burning retries.
FAIL_FAST_CATEGORIES: frozenset[str] = frozenset({"proxy", "dns", "auth"})
# Transient — worth retrying. rate_limit uses a harder (exponential) backoff.
RETRYABLE_CATEGORIES: frozenset[str] = frozenset(
    {"ssl", "connection", "timeout", "rate_limit"}
)

# ── Retry/backoff parameters (aligned across all three providers) ────────────
# Rate-limit (HTTP 429 / RESOURCE_EXHAUSTED) recovers on a per-minute quota
# window, not in 2s — back off much harder than transient net errors. Gemini
# may override the base via ``GEMINI_RATE_LIMIT_BASE_DELAY`` (see its module);
# ChatGPT/Claude use this shared default so a failover target backs off the
# same way the primary did.
DEFAULT_RATE_LIMIT_BASE_DELAY = 6.0
DEFAULT_NETWORK_RETRY_DELAY = 2.0


def classify_network_error(exc: BaseException) -> str | None:
    """Map an exception to a coarse category, or ``None`` when unrecognized.

    Superset of what the three services matched individually — a broader auth
    or rate-limit match across providers is harmless and keeps them consistent.
    """
    s = str(exc).lower()
    # Auth must come first — relay 401 strings can also contain "connection" /
    # "ssl" substrings via httpx error wrapping, and we don't want those to
    # mask the auth class. Frontend's backendFetch only triggers a silent
    # token refresh + retry when the message contains "需要登录", so callers
    # translate this class to that token.
    if (
        "401" in s
        or "invalid or expired user token" in s
        or "invalid x-api-key" in s
        or "permission_denied" in s
        or "permissiondenied" in s
        or "unauthenticated" in s
        or "authentication" in s
    ):
        return "auth"
    # Quota / rate-limit. Checked before the generic network buckets because a
    # 429 body can incidentally contain "connection"-ish words via wrapping.
    if (
        "429" in s
        or "resource_exhausted" in s
        or "resource exhausted" in s
        or "rate limit" in s
        or "ratelimit" in s
        or "too many requests" in s
        or "quota" in s
    ):
        return "rate_limit"
    if "unable to connect to proxy" in s or "proxyerror" in s or "socks" in s:
        return "proxy"
    if (
        "name or service not known" in s
        or "nodename nor servname" in s
        or "getaddrinfo failed" in s
    ):
        return "dns"
    if "timeout" in s or "timed out" in s:
        return "timeout"
    if "ssl" in s or "tls" in s or "certificate" in s:
        return "ssl"
    if "connection" in s or "eof" in s or "remote end closed" in s:
        return "connection"
    return None


def classify_status(status: int) -> str | None:
    """Map an HTTP status code to a coarse category, or ``None``.

    Used by the requests-based services (ChatGPT/Claude): a 429 comes back as
    a non-raising response, so the string-based classifier never sees it. 5xx
    is treated as a transient ``connection`` so it rides the retry path.
    """
    if status in (401, 403):
        return "auth"
    if status == 429:
        return "rate_limit"
    if status in (500, 502, 503, 504):
        return "connection"
    return None


def is_fail_fast(category: str | None) -> bool:
    return category in FAIL_FAST_CATEGORIES


def is_retryable(category: str | None) -> bool:
    return category in RETRYABLE_CATEGORIES


def rate_limit_backoff(attempt: int, base_delay: float) -> float:
    """Exponential backoff + jitter for 429 / quota exhaustion.

    ``attempt`` is 0-based. Waits ~base, ~base×2, ~base×4 … each plus 0–2s
    jitter so parallel render threads (batch visual regen fans out N shots at
    once) de-sync their retries instead of re-bursting in lockstep and
    re-tripping the quota. Matches Gemini's prior inline formula exactly.
    """
    return base_delay * (2 ** attempt) + random.uniform(0.0, 2.0)


def network_backoff(attempt: int, retry_delay: float) -> float:
    """Linear backoff for transient net errors. ``attempt`` is 0-based:
    delay grows retry_delay, 2×retry_delay, 3×retry_delay …"""
    return retry_delay * (attempt + 1)


__all__ = [
    "FAIL_FAST_CATEGORIES",
    "RETRYABLE_CATEGORIES",
    "DEFAULT_RATE_LIMIT_BASE_DELAY",
    "DEFAULT_NETWORK_RETRY_DELAY",
    "classify_network_error",
    "classify_status",
    "is_fail_fast",
    "is_retryable",
    "rate_limit_backoff",
    "network_backoff",
]
