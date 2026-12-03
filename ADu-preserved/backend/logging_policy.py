"""Centralized logging policy for request and background exception paths."""

from __future__ import annotations

import logging
import re

from fastapi import Request

from _routes._errors import HTTPError

logger = logging.getLogger(__name__)


def log_http_error(request: Request, exc: HTTPError) -> None:
    """Log typed HTTP errors with policy-based traceback behavior."""
    if 500 <= exc.status_code <= 599:
        logger.error(
            "HTTP error on %s %s: [%s] %s",
            request.method,
            request.url.path,
            exc.status_code,
            exc.detail,
            exc_info=(type(exc), exc, exc.__traceback__),
        )
        return

    # Routine 4xx that the route opted into silencing — log at DEBUG so
    # production runs don't show noise from FE polling for deleted IDs.
    level = logging.DEBUG if exc.quiet else logging.WARNING
    logger.log(
        level,
        "HTTP error on %s %s: [%s] %s",
        request.method,
        request.url.path,
        exc.status_code,
        exc.detail,
    )


def log_unhandled_exception(request: Request, exc: Exception) -> None:
    """Log unhandled request exceptions with full traceback."""
    logger.error(
        "Unhandled error on %s %s",
        request.method,
        request.url.path,
        exc_info=(type(exc), exc, exc.__traceback__),
    )


def log_background_exception(task_name: str, exc: Exception) -> None:
    """Log unhandled background task exceptions with full traceback."""
    logger.error(
        "Unhandled background error in task '%s'",
        task_name,
        exc_info=(type(exc), exc, exc.__traceback__),
    )


_QUERY_SECRET = re.compile(r"([?&](?:token|access_token|auth|auth_token|key|api_key|sig|signature)=)[^&\s\"'#]+", re.IGNORECASE)


def redact_query_secrets(text: str) -> str:
    """Query-string secrets in a log line (a WebSocket's ?token=…) become ***; the rest of the line stays."""
    return _QUERY_SECRET.sub(r"\1***", text)


class QuerySecretFilter(logging.Filter):
    """Masks query-string secrets in every record a handler writes: uvicorn logs a WebSocket's path, with its
    ?token=, on accepting it (the session log kept the app's token in plain text; Codex run 11-02)."""

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        redacted = redact_query_secrets(message)
        if redacted != message:
            record.msg, record.args = redacted, ()
        return True

