"""轮询异步 pipeline 到完成 —— 让 CLI 能"跟完"长任务而非只发起。

阿杜导演的生成/渲染/转录是异步的：发起端点立刻返回，真正进度在某个状态端点上轮询
(``/api/vlog/{id}/status`` 等)。这里提供一个**通用**
轮询器：盯一个状态端点的某个字段，直到它进入"完成态"或"错误态"。

设计参考 ``scripts/vlog_real_e2e._wait_idle``，抽成不绑定具体 handler 的 HTTP 版。

完成/运行/错误态的默认值覆盖了本仓库最常见的状态机(idle/ready/done/complete vs
running/pending/processing vs error/failed)，按端点不同可用 --wait-* 覆盖。
"""

from __future__ import annotations

import sys
import time
from typing import TYPE_CHECKING, Any, cast

if TYPE_CHECKING:
    import httpx

# 本仓库状态机的常见取值(小写匹配)
DONE_STATES = frozenset({"idle", "ready", "done", "complete", "completed", "success", "succeeded", "finished"})
ERROR_STATES = frozenset({"error", "failed", "failure", "cancelled", "canceled"})


def _dig(body: Any, field: str) -> Any:
    """取 body 里的状态字段，支持点路径(如 'data.status')。"""
    cur: Any = body
    for part in field.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cast("dict[str, Any]", cur).get(part)
    return cur


def wait_until(
    client: "httpx.Client",
    status_path: str,
    *,
    field: str = "status",
    done_states: frozenset[str] = DONE_STATES,
    error_states: frozenset[str] = ERROR_STATES,
    timeout_s: float = 600.0,
    interval_s: float = 2.0,
    quiet: bool = False,
) -> tuple[bool, str]:
    """轮询 ``status_path`` 直到 ``field`` 进入完成态/错误态/超时。

    Returns:
        (ok, last_state)：ok=True 表示进入完成态；False 表示错误/超时/拿不到状态。
    """
    deadline = time.monotonic() + timeout_s
    last: str | None = None
    while time.monotonic() < deadline:
        try:
            r = client.get(status_path)
        except Exception as exc:  # noqa: BLE001
            return False, f"poll-error: {type(exc).__name__}: {exc}"
        if r.status_code >= 400:
            return False, f"HTTP {r.status_code}"
        body: Any = r.json() if "application/json" in r.headers.get("content-type", "") else {}
        raw = _dig(body, field)
        state = str(raw).lower() if raw is not None else ""
        if state != last:
            if not quiet:
                print(f"  [wait] {field}={state or '(空)'}", file=sys.stderr)
            last = state
        if state in error_states:
            return False, state
        if state in done_states:
            return True, state
        time.sleep(interval_s)
    return False, f"timeout after {timeout_s:.0f}s (last={last})"
