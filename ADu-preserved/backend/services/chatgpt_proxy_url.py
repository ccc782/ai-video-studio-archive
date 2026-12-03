"""Utilities for the ADuDir Codex ChatGPT proxy endpoint."""

from __future__ import annotations

from urllib.parse import urlsplit, urlunsplit


def normalize_chatgpt_proxy_base_url(raw_base_url: str) -> str:
    """Normalize the configured ChatGPT proxy base URL.

    The ADuDir Codex proxy moved from ``/v1`` to ``/api/v1`` in 2026-08.
    Keep old stored desktop/admin settings working, but only rewrite our own
    ``codex.adudir.com`` host so generic OpenAI-compatible endpoints such as
    ``https://api.x.ai/v1`` are left untouched.
    """
    base = (raw_base_url or "").strip().rstrip("/")
    if not base:
        return ""

    parsed = urlsplit(base)
    if (
        parsed.netloc.lower() == "codex.adudir.com"
        and parsed.path.rstrip("/") == "/v1"
    ):
        return urlunsplit((
            parsed.scheme,
            parsed.netloc,
            "/api/v1",
            parsed.query,
            parsed.fragment,
        )).rstrip("/")
    return base


__all__ = ["normalize_chatgpt_proxy_base_url"]
