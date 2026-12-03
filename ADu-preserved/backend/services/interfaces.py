"""Compatibility re-exports for service interfaces."""

from __future__ import annotations

from services.http_client.http_client import HTTPClient, HttpResponseLike, HttpTimeoutError
from services.services_utils import JSONScalar, JSONValue
from services.task_runner.task_runner import TaskRunner

__all__ = [
    "JSONScalar",
    "JSONValue",
    "HttpTimeoutError",
    "HttpResponseLike",
    "HTTPClient",
    "TaskRunner",
]
