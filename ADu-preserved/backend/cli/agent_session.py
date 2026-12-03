"""Agent 驾驶模式的 CLI 侧 —— 会话生命周期。

    adudir --server … session begin --note "给你的工程做 5 处优化"
    adudir --server … session note "第 2 步"   # 逐步上报进度
    adudir --server … session end --summary "完成"

整个过程界面持续锁定、进度流持续滚动,结束才交还控制权。
心跳:后端 25s 无上报自动解锁(防 CLI 崩掉锁死界面)。
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Any, cast


def _post(client: Any, path: str, body: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    try:
        r = client.post(path, json=body)
        j: Any = r.json()
        return int(r.status_code), cast("dict[str, Any]", j) if isinstance(j, dict) else {}
    except Exception:  # noqa: BLE001 — 上报失败不影响主命令
        return 0, {}


def _current(client: Any) -> dict[str, Any]:
    try:
        j: Any = client.get("/api/agent-session/current").json()
        return cast("dict[str, Any]", j) if isinstance(j, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


# ── session 子命令(显式会话生命周期)──────────────────────────────────────────


def run_session(client: Any, args: argparse.Namespace) -> int:
    act = str(args.session_cmd)
    compact = bool(args.json)
    if act == "begin":
        sc, body = _post(client, "/api/agent-session/begin",
                         {"note": args.note or "Claude 正在操作阿杜导演",
                          "project": args.project or ""})
        if sc != 200:
            print(f"begin 失败 HTTP {sc}:{body.get('detail', '')}", file=sys.stderr)
            return 2 if sc else 1
        sid = str(body.get("session_id"))
        print(json.dumps({"session_id": sid}, ensure_ascii=False) if compact
              else f"✓ 会话已开启 {sid}(界面已进入接管态;记得 session end 交还)")
        return 0
    if act in ("end", "note"):
        cur = _current(client)
        if not cur.get("active"):
            print("没有活跃会话", file=sys.stderr)
            return 2
        sid = str(cur.get("session_id"))
        if act == "note":
            sc, _ = _post(client, "/api/agent-session/progress",
                          {"session_id": sid, "message": args.message or "",
                           "level": args.level})
        else:
            sc, _ = _post(client, "/api/agent-session/end",
                          {"session_id": sid, "summary": args.summary or "操作完成"})
        if sc != 200:
            print(f"{act} 失败 HTTP {sc}", file=sys.stderr)
            return 2 if sc else 1
        print(json.dumps({"ok": True}, ensure_ascii=False) if compact
              else ("✓ 已交还控制权" if act == "end" else "✓ 已上报"))
        return 0
    # status
    cur = _current(client)
    if compact:
        print(json.dumps(cur, ensure_ascii=False))
    elif cur.get("active"):
        n = len(cast("list[Any]", cur.get("entries") or []))
        print(f"活跃会话 {cur.get('session_id')}  note={cur.get('note')}  已上报 {n} 条")
    else:
        print("(无活跃会话)")
    return 0


def add_session_parser(sub: Any) -> None:
    p = sub.add_parser("session", help="Agent 驾驶模式:begin(接管界面)/note(上报)/end(交还)/status")
    ssub = p.add_subparsers(dest="session_cmd", required=True)
    b = ssub.add_parser("begin", help="开会话:界面进「Claude 正在操作」接管态")
    b.add_argument("--note", help="给用户看的一句话(这次要干嘛)")
    b.add_argument("--project", help="相关工程 id/名(可选)")
    n = ssub.add_parser("note", help="往进度流上报一句话(同时是心跳)")
    n.add_argument("message")
    n.add_argument("--level", default="info", choices=["info", "ok", "fail"])
    e = ssub.add_parser("end", help="交还控制权(界面解锁 + 弹总结)")
    e.add_argument("--summary", help="给用户看的总结")
    ssub.add_parser("status", help="查看当前会话状态")
