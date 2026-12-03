"""Dependency wiring helpers for AppState singleton.

2026-05-26: ``AppHandler`` 改成 TYPE_CHECKING 引用,不在运行时 import,
配合 state/__init__.py 的 lazy 导出彻底断开 state ↔ app_handler 的
循环依赖。之前任何裸 ``import app_handler`` 都会崩,因为
state/__init__.py → state/deps.py → app_handler (mid-init) → 自己。
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app_handler import AppHandler

_app_handler: "AppHandler | None" = None


def init_state_service(state_service: "AppHandler") -> None:
    global _app_handler
    _app_handler = state_service


def get_state_service() -> "AppHandler":
    assert _app_handler is not None, "AppHandler is not initialized"
    return _app_handler


def set_state_service_for_tests(state_service: "AppHandler") -> None:
    init_state_service(state_service)
