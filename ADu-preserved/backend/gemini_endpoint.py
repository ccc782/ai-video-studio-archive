"""Centralized Gemini API endpoint configuration.

All Gemini-bound HTTP calls in the backend route through ``BASE_URL``
defined here, so a single env var (``GEMINI_BASE_URL``) can swap the
upstream — e.g. point at a self-hosted relay (``https://relay.adudir.com``)
or Cloudflare AI Gateway when end-users sit behind networks that block
``generativelanguage.googleapis.com`` (mainland China).

Two consumption patterns coexist in the codebase:

  1. Raw httpx callers (TTS, image gen, Veo video gen, prompt-optimize
     handlers). They build ``f"{BASE_URL}/v1beta/...:generateContent"``.
  2. ``google.genai`` SDK callers (LLM service, ASR service). The new
     SDK accepts a full base URL via
     ``Client(http_options=types.HttpOptions(base_url=BASE_URL))``.
     Use ``genai_http_options()`` to get a kwargs dict spreadable into
     ``Client(...)`` regardless of whether an override is in effect.

Override constraint: relays must expose the v1beta API at root path
(``https://relay.example.com/v1beta/...``). The previous
generation SDK's path-prefix limitation forced subdomain-style relays;
the new SDK accepts arbitrary base URLs but we keep the same
convention for consistency with the raw-httpx call sites.
"""

from __future__ import annotations

import os
from typing import Any
from urllib.parse import urlparse

_DEFAULT_BASE = "https://generativelanguage.googleapis.com"


def _resolve_base() -> str:
    raw = os.environ.get("GEMINI_BASE_URL", "").strip()
    if not raw:
        return _DEFAULT_BASE
    return raw.rstrip("/")


# Full base URL, e.g. ``https://generativelanguage.googleapis.com`` or
# ``https://relay.adudir.com``. Use for raw httpx calls.
BASE_URL: str = _resolve_base()

# Host-only form derived from BASE_URL — kept for raw httpx callers that
# build Host headers manually.
HOST: str = urlparse(BASE_URL).netloc or "generativelanguage.googleapis.com"

# True iff the user has overridden the upstream. Most call sites only
# need the URL/host; this flag lets the SDK callers skip injecting
# http_options when there's no override (preserve SDK defaults).
IS_OVERRIDDEN: bool = BASE_URL != _DEFAULT_BASE


def genai_http_options(
    *,
    headers: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Returns kwargs to spread into ``genai.Client(...)`` so SDK
    requests honor ``GEMINI_BASE_URL``. Empty dict when no override is
    active (preserve SDK defaults)."""
    if not IS_OVERRIDDEN and not headers:
        return {}
    # Import lazily so the helper doesn't drag in google.genai when
    # callers only need BASE_URL / HOST.
    from google.genai import types

    return {
        "http_options": types.HttpOptions(
            base_url=BASE_URL if IS_OVERRIDDEN else None,
            headers=headers,
        )
    }
