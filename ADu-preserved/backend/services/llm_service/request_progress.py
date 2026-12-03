"""Thread/task-local request notices; never carry prompts, URLs or credentials."""
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
import logging

Reporter = Callable[[str, int, int], None]
_reporter: ContextVar[Reporter | None] = ContextVar("llm_request_reporter", default=None)


@contextmanager
def request_progress(reporter: Reporter) -> Iterator[None]:
    token = _reporter.set(reporter)
    try:
        yield
    finally:
        _reporter.reset(token)


def report_retry(category: str, next_attempt: int, maximum: int) -> None:
    reporter = _reporter.get()
    if reporter is not None:
        try:
            reporter(category, next_attempt, maximum)
        except Exception:
            logging.getLogger(__name__).warning("Request progress unavailable; request continues")
