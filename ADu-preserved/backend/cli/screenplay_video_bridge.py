"""``adudir screenplay-video``：经 live bridge 描述/提交一个短剧镜头。

逐镜生产刻意不提供 batch：agent 必须 ``describe → generate-one --wait-complete``，
检查本镜成片后才提交下一镜。renderer 复用 ScreenplayVideoGen 的真实提示词、素材、
音色、计费和 ProjectContext 回写通路，CLI 不复制业务逻辑。
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from typing import TYPE_CHECKING, Any

from cli.timeline_bridge import bridge_roundtrip

if TYPE_CHECKING:
    import httpx


def _print(payload: dict[str, Any], *, compact: bool) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=None if compact else 2))


def _wait_video(client: "httpx.Client", job_id: str, timeout: float) -> dict[str, Any]:
    deadline = time.time() + timeout
    last: dict[str, Any] = {"status": "pending"}
    while time.time() < deadline:
        response = client.get(f"/api/popcut/video-gen/status/{job_id}")
        if response.status_code != 200:
            return {"status": "error", "error": f"状态查询失败({response.status_code})"}
        raw = response.json()
        last = raw if isinstance(raw, dict) else {"status": "error", "error": "状态响应不是对象"}
        status = str(last.get("status", ""))
        if status == "error":
            return last
        if status == "done":
            # 后端首次拿到云端 URL 后还会把文件下载到工程目录；继续轮询到本地 path，
            # 防止 CLI 抢先报成功而 renderer 尚未拿到可持久化文件。
            if last.get("path") or str(last.get("url", "")).startswith("file://"):
                return last
        time.sleep(5.0)
    return {**last, "status": "timeout", "error": f"等待视频完成超过 {timeout:.0f}s"}


def run_screenplay_video(client: "httpx.Client", args: argparse.Namespace) -> int:
    if not args.shot:
        print(f"{args.action} 需要 --shot", file=sys.stderr)
        return 2
    kind = f"screenplay.video.{args.action}"
    plan: dict[str, Any] = {
        "shot_id": args.shot,
        "mode": args.mode,
        "generate_audio": args.generate_audio,
    }
    appearance_overrides: dict[str, str] = {}
    for raw in args.appearance:
        character, separator, appearance = raw.partition("=")
        if not separator or not character.strip() or not appearance.strip():
            print(f"--appearance 格式必须是 角色=形象，收到: {raw}", file=sys.stderr)
            return 2
        appearance_overrides[character.strip()] = appearance.strip()
    if appearance_overrides:
        plan["appearance_overrides"] = appearance_overrides
    if args.action == "generate-one":
        plan["force"] = args.force
    result = bridge_roundtrip(
        client,
        kind,
        plan,
        note=args.note,
        poll_timeout=args.bridge_timeout,
        project=args.project,
    )
    if result.get("status") != "done":
        _print(result, compact=args.json)
        return 1
    if args.action == "generate-one" and args.wait_complete:
        data = result.get("data")
        job_id = data.get("job_id") if isinstance(data, dict) else None
        if not isinstance(job_id, str) or not job_id:
            print("generate-one 未返回 job_id", file=sys.stderr)
            return 1
        final = _wait_video(client, job_id, args.video_timeout)
        result["video"] = final
        _print(result, compact=args.json)
        return 0 if final.get("status") == "done" else 2
    _print(result, compact=args.json)
    return 0


__all__ = ["run_screenplay_video"]
