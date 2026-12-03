"""State package exports.

2026-05-26: ``AppHandler`` / ``build_initial_state`` 改成 lazy 导出
(__getattr__),解决 ``app_handler.py`` 顶层 ``from state.app_settings``
触发 state/__init__.py → ``from app_handler import AppHandler`` 的循环。
之前的 workaround 是入口脚本必须先 import state.app_settings,任何裸
``import app_handler`` 就崩。lazy 导出让两边解耦:state 包 init 不再
需要在导入时跑通 app_handler,使用方 ``from state import AppHandler``
时才真正 import。
"""

from typing import TYPE_CHECKING, Any

from runtime_config.runtime_config import RuntimeConfig
from state.deps import get_state_service, init_state_service, set_state_service_for_tests
from state.app_state_types import AppState

if TYPE_CHECKING:
    # Lazily provided at runtime via ``__getattr__`` below; declared here so
    # static checkers see them as valid ``__all__`` exports.
    from app_handler import AppHandler, build_initial_state

__all__ = [
    "AppState",
    "AppHandler",
    "RuntimeConfig",
    "build_initial_state",
    "get_state_service",
    "init_state_service",
    "set_state_service_for_tests",
]


def __getattr__(name: str) -> Any:
    # PEP 562 module __getattr__: 只在 `from state import X` 时被 Python
    # 调用,且仅当 X 不在模块字典里。app_handler 的两个名字按需懒加载。
    if name in ("AppHandler", "build_initial_state"):
        from app_handler import AppHandler, build_initial_state
        # 写回模块字典,后续 lookup 不再经过 __getattr__
        globals()["AppHandler"] = AppHandler
        globals()["build_initial_state"] = build_initial_state
        return AppHandler if name == "AppHandler" else build_initial_state
    raise AttributeError(f"module 'state' has no attribute {name!r}")
