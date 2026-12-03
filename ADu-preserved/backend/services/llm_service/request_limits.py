"""Task-local limits for a caller that already owns the whole production budget.

Do not mutate shared provider instances: unrelated requests keep their own retry policy.
"""
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar

_single_attempt: ContextVar[bool] = ContextVar("llm_single_attempt", default=False)
_request_check: ContextVar[Callable[[], None] | None] = ContextVar("llm_request_check", default=None)


@contextmanager
def request_guard(check: Callable[[], None] | None) -> Iterator[None]:
    token = _request_check.set(check)
    try:
        yield
    finally:
        _request_check.reset(token)


def check_request_current() -> None:
    check = _request_check.get()
    if check is not None:
        check()


def request_timeout_ms() -> int | None:
    """Bound guarded HTTP operations without abandoning a live worker thread."""
    return 180_000 if _request_check.get() is not None else None


@contextmanager
def single_model_attempt() -> Iterator[None]:
    token = _single_attempt.set(True)
    try:
        yield
    finally:
        _single_attempt.reset(token)


def attempt_limit(default: int) -> int:
    return 1 if _single_attempt.get() else default


def provider_failover_allowed() -> bool:
    return not _single_attempt.get()
