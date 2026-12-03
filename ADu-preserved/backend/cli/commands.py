"""高频路径友好子命令 —— `call` 的糖衣。

`call` 已能打任意端点；这里只为最常用的诊断/概览动作提供更短的入口。新增友好命令往
``FRIENDLY`` 加一条即可。长尾端点继续用 `call` + `endpoints`(见 __main__.py)。
"""

from __future__ import annotations

import json
import sys
from typing import TYPE_CHECKING, Any, cast

if TYPE_CHECKING:
    import httpx


def _get_json(client: "httpx.Client", path: str) -> tuple[int, Any]:
    try:
        r = client.get(path)
    except Exception as exc:  # noqa: BLE001
        return 0, f"{type(exc).__name__}: {exc}"
    body = r.json() if "application/json" in r.headers.get("content-type", "") else r.text
    return r.status_code, body


def cmd_status(client: "httpx.Client", *, compact: bool) -> int:
    """app 概览 —— health 端点(11-17 起没有 GPU 信息)。

    人/agent 排查"app 活着吗、云端能力是否就绪"的第一站。
    """
    health_sc, health = _get_json(client, "/health")

    overview: dict[str, Any] = {
        "alive": health_sc == 200,
        "health": health,
    }
    if compact:
        print(json.dumps(overview, ensure_ascii=False))
    else:
        alive = "✓ 存活" if health_sc == 200 else "✗ 不可达"
        print(f"  后端: {alive} (HTTP {health_sc})")
        if isinstance(health, dict):
            h = cast("dict[str, Any]", health)
            cloud = h.get("cloud_capabilities")
            cloud_status = cast("dict[str, Any]", cloud).get("status") if isinstance(cloud, dict) else None
            print(f"  云端能力: {cloud_status}")
    return 0 if health_sc == 200 else 1


# 友好命令注册表：name → (函数, 帮助)
FRIENDLY = {
    "status": (cmd_status, "app 概览(health)"),
}


def run_friendly(client: "httpx.Client", name: str, *, compact: bool) -> int:
    entry = FRIENDLY.get(name)
    if entry is None:
        print(f"未知命令: {name}。可选: {', '.join(FRIENDLY)}", file=sys.stderr)
        return 1
    fn, _help = entry
    return fn(client, compact=compact)
