"""Current end-user JWT for Gemini relay auth.

The Cloudflare Gemini relay (relay.openaicut.com) requires a valid
``user_access`` JWT issued by admin-panel for every request. The Worker
verifies the JWT, identifies the user, and injects the server-side
Gemini API key — clients never see the raw key.

Plumbing:
  Frontend AuthContext                                 (login / logout)
        │
        │ window.electronAPI.setUserToken(token | null)
        ▼
  Electron main (window.ts / IPC handler)
        │
        │ POST /auth/set-user-token  (HTTP, w/ ADUDIR_AUTH_TOKEN bearer)
        ▼
  Python backend (_routes/auth.py)
        │
        │ user_token.set(<jwt>)
        ▼
  this module — single global cell, read by every Gemini-bound caller

Concurrency: readers and account updates share a reentrant lock. The
template editor may pin the credential across a bounded local commit;
network and compiler work must always happen outside that guard.
"""

from __future__ import annotations

import threading
from contextlib import contextmanager

_lock = threading.RLock()
_token: str | None = None


class NotAuthenticatedError(RuntimeError):
    """Raised when a Gemini code path runs without a current user JWT.

    Routes catch this at the boundary and translate to HTTP 401, which
    the frontend's ``backendFetch`` interceptor turns into a login modal
    pop. Don't catch this in mid-stack handlers — let it propagate.
    """


def set(token: str | None) -> None:
    """Replace the current user JWT. ``None`` clears it (logout)."""
    global _token
    with _lock:
        _token = (token or None)


def get() -> str | None:
    """Returns the current JWT, or None if no user is logged in."""
    with _lock:
        return _token


class SessionChangedError(RuntimeError):
    """An operation must revalidate the currently signed-in account."""


@contextmanager
def unchanged(expected: str):
    """Pin the credential only across a bounded local commit, never network IO.

    Acquire the project lock first. Reentrancy permits existing commit hooks
    to read the current token without creating a reverse lock dependency.
    """
    with _lock:
        if not expected or _token != expected:
            raise SessionChangedError('账号会话已改变，请重新读取本次操作。')
        yield


def require() -> str:
    """Returns the current JWT or raises ``NotAuthenticatedError``.

    Use at every Gemini call site — fail fast with a clear message
    rather than letting the relay return 401 with a generic upstream
    error.
    """
    t = get()
    if not t:
        raise NotAuthenticatedError(
            "未登录 — 使用 AI 功能需要先登录账号"
        )
    return t
