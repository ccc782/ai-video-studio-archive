"""P3 — `adudir timeline`:agent 直驱剪辑时间线(经 project-bridge 信箱)。

流程:POST /api/project-bridge/ops 投递 → 轮询 GET /ops/{id} 到 done/error。
执行端是 FinishingStudio 注册的 dispatchOp 管道(白名单/undo/revision 全生效),
所以需要 app 正在运行且打开了成片工坊;离线只读分析请用
`node frontend/views/finishing/editor/timeline-ops-verify.mjs`(D5 拍板:离线不写)。
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from typing import TYPE_CHECKING, Any, cast

if TYPE_CHECKING:
    import httpx

_POLL_INTERVAL = 1.0


def _terminal_result(op_id: str, body: dict[str, Any]) -> dict[str, Any] | None:
    if body["status"] == "pending":
        return None
    if body["status"] == "error":
        error = body.get("error", "")
        result: dict[str, Any] = {"op_id": op_id, "status": "error", "error": error,
                                  "backend_instance_id": body.get("backend_instance_id"),
                                  "claimed_by": body.get("claimed_by")}
        details = body.get("data")
        if isinstance(details, dict):
            result.update(cast(dict[str, Any], details))
        if "[path_not_authorized]" in error or "Path not allowed" in error:
            result.update(
                reason="path_not_authorized",
                remediation=("请先在 App 中使用原生文件选择器选择该文件，再用相同 request_id 和最新 "
                             "assetsRevision 重试；不要扩大默认可读目录或移动文件绕过授权。"),
            )
        elif "[media_selection_cancelled]" in error:
            result["reason"] = "media_selection_cancelled"
        elif "[media_selection_mismatch]" in error:
            result["reason"] = "media_selection_mismatch"
        return result
    return {"op_id": op_id, "status": "done", "data": body.get("data"),
            "backend_instance_id": body.get("backend_instance_id"),
            "claimed_by": body.get("claimed_by")}


def _read_result(client: "httpx.Client", op_id: str, seen: dict[str, Any] | None = None) -> dict[str, Any] | None:
    st = client.get(f"/api/project-bridge/ops/{op_id}")
    if st.status_code != 200:
        return {"op_id": op_id, "status": "error", "error": f"查询 op 状态失败({st.status_code})"}
    body = st.json()
    if seen is not None and isinstance(body, dict):
        seen["queued"] = body.get("queued")   # 阿杜接活：改动排队中(gateway 给的说明)
    return _terminal_result(op_id, body)


def _fail(msg: str) -> int:
    print(f"✗ {msg}", file=sys.stderr)
    return 1


def bridge_submit(client: "httpx.Client", kind: str, plan: dict[str, Any], *, note: str = "") -> dict[str, Any]:
    """Submit once and return the mailbox id immediately; its existing status remains authoritative."""
    response = client.post("/api/project-bridge/ops", json={"kind": kind, "project": "", "plan": plan, "note": note})
    body = response.json()
    if response.status_code != 200:
        return {**body, "status": "error", "status_code": response.status_code}
    if body.get("stale"):
        return {**body, "status": "error", "error": "原操作所属的桌面服务已重启；请核对原工程和账单，不要重复提交这次付费请求。"}
    return {**body, "status": "pending", "next": "用同一工具 action=status 和原 op_id 查询，不要重新提交。"}


def bridge_status(client: "httpx.Client", op_id: str) -> dict[str, Any]:
    response = client.get(f"/api/project-bridge/ops/{op_id}")
    body = response.json()
    if response.status_code != 200:
        return {**body, "status": "error", "status_code": response.status_code}
    return _terminal_result(op_id, body) or {**body, "op_id": op_id, "status": "pending"}


def bridge_roundtrip(
    client: "httpx.Client",
    kind: str,
    plan: dict[str, Any] | None,
    note: str = "",
    poll_timeout: float = 30.0,
    project: str = "",
    target_desktop_instance_id: str = "",
    target_renderer_instance_id: str = "",
    poll_interval: float = _POLL_INTERVAL,
) -> dict[str, Any]:
    """信箱一来回:投递 → 轮询到 done/error/timeout。返回结构化结果(不打印不退码),
    供 CLI(run_timeline)与 MCP server 复用同一条通路。"""
    payload = {
        "kind": kind, "project": project, "plan": plan, "note": note,
    }
    if target_desktop_instance_id or target_renderer_instance_id:
        payload.update(
            target_desktop_instance_id=target_desktop_instance_id,
            target_renderer_instance_id=target_renderer_instance_id,
        )
    resp = client.post("/api/project-bridge/ops", json=payload)
    if resp.status_code != 200:
        try:
            body = resp.json()
        except ValueError:
            body = None
        if isinstance(body, dict):
            # Preserve structured routing details verbatim. In particular,
            # renderer UUID candidates must never be truncated out of a 409.
            return {**body, "status": "error", "status_code": resp.status_code}
        return {"status": "error", "status_code": resp.status_code,
                "error": f"投递失败: {resp.text[:300]}"}
    submitted = resp.json()
    op_id = submitted["op_id"]
    backend_instance_id = submitted.get("backend_instance_id")

    # 轮询回填(renderer 轮询间隔 2.5s,首次拿到通常 <5s)
    deadline = time.time() + poll_timeout
    seen: dict[str, Any] = {"queued": submitted.get("queued")}
    while (remaining := deadline - time.time()) > 0:
        time.sleep(min(max(0.05, poll_interval), remaining))
        if result := _read_result(client, op_id, seen):
            return result

    # Close the deadline race: the renderer may have posted a terminal result
    # just as the loop expired. This read never repeats or resubmits the action.
    if result := _read_result(client, op_id, seen):
        return result

    queued = seen.get("queued")
    if isinstance(queued, dict) and isinstance(queued.get("message"), str):
        # 阿杜接活 D2：别的助手正在改，这一步排着队，不是没送到
        return {"op_id": op_id, "status": "queued", "backend_instance_id": backend_instance_id,
                "queued": queued, "error": queued["message"]}
    return {
        "op_id": op_id, "status": "timeout",
        "backend_instance_id": backend_instance_id,
        "error": (f"等待 {poll_timeout:.0f}s 仍无终态；操作可能尚未被运行中的 App 处理。"
                  "请用该 op_id 查询状态，不要重复提交。"),
    }


def run_timeline(client: "httpx.Client", args: argparse.Namespace) -> int:
    plan: dict[str, Any] | None = None

    if args.action in ("source", "animation", "captions"):
        maximum = 100 if args.action == "source" else 40
        if not args.clip_id.strip() or args.offset < 0 or not 1 <= args.limit <= maximum:
            return _fail(f"{args.action} 需要 --clip-id，offset≥0，limit 为 1–{maximum}")
        plan = {"clipId": args.clip_id, "offset": args.offset, "limit": args.limit}

    if args.action == "dispatch":
        if not args.ops:
            return _fail("dispatch 需要 --ops <ops.json>([{name, params}, …])")
        try:
            with open(args.ops, encoding="utf-8") as f:
                ops = json.load(f)
        except (OSError, json.JSONDecodeError) as exc:
            return _fail(f"读 {args.ops} 失败: {exc}")
        if not isinstance(ops, list) or not ops:
            return _fail("--ops 文件必须是非空数组 [{name, params}, …]")
        plan = {"ops": ops}

    result = bridge_roundtrip(client, f"timeline.{args.action}", plan,
                              note=args.note, poll_timeout=args.poll_timeout,
                              project=args.project)
    if result["status"] == "timeout":
        return _fail(result["error"])
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["status"] == "done" else 1
