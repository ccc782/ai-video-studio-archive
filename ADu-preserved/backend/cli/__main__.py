"""``adudir`` CLI 入口 —— 薄客户端：解析参数 → 经 transport 打端点 → 渲染。

用法：
    # 列全部能力(自发现，不用背端点)
    python -m cli --embedded endpoints

    # 干活:连运行中的后端
    python -m cli --server http://127.0.0.1:8000 --token $TOK \
        call POST /api/timeline-ai/detect-bpm --data '{"audio_path":"/abs/song.mp3"}'

    # 无头验证:内嵌起 app(fake LLM)
    python -m cli --embedded --json call POST /api/popcut/chat --data '{"message":"加快节奏"}'

    # 验真模型行为:同一条命令换 --real-llm
    python -m cli --embedded --real-llm call POST /api/popcut/chat --data '{"message":"加快节奏"}'

exit code(对齐 docs/LLM_FEATURE_CLI_VERIFICATION.md §3.3)：
    0 成功(2xx/3xx) · 1 跑不通/没产物 · 2 端点返回 4xx/5xx

见 docs/ADUDIR_CLI_ARCHITECTURE.md。
"""

from __future__ import annotations

import argparse
import os
import json
import sys
from typing import TYPE_CHECKING, Any, cast

from cli.transport import transport

if TYPE_CHECKING:
    import httpx


def _print_response(r: "httpx.Response", *, compact: bool) -> int:
    """渲染响应 + 映射 exit code。"""
    ctype = r.headers.get("content-type", "")
    if "application/json" in ctype:
        body = r.json()
        print(json.dumps(body, ensure_ascii=False, indent=None if compact else 2))
    else:
        print(r.text)
    if not compact:
        print(f"\n[{r.request.method} {r.request.url.path} → {r.status_code}]", file=sys.stderr)
    return 0 if r.status_code < 400 else 2


def _cmd_endpoints(client: "httpx.Client", *, compact: bool) -> int:
    """自发现全部端点。

    出于 IP 防护,后端关闭了 ``/openapi.json``(防一键 dump API 表面)。embedded
    模式直接枚举进程内的 FastAPI ``app.routes`` —— 信息一致、无需 HTTP 端点。
    server 模式连的是远端运行中的后端、拿不到进程对象,openapi 又已关,故给出提示。
    """
    app = getattr(client, "app", None)
    if app is None:  # server 模式:无法在不开 openapi 的情况下自发现
        print(
            "endpoints 自发现仅在 --embedded 模式可用(后端已关闭 /openapi.json 以防 API 表面被 dump)。\n"
            "  • 本地自发现:adudir --embedded endpoints\n"
            "  • 直接调用已知端点:adudir --server <URL> call <METHOD> <PATH>",
            file=sys.stderr,
        )
        return 1

    # 进程内枚举:把每条 APIRoute 折叠成 path → 方法集合,形状与原 openapi 输出一致。
    from fastapi.routing import APIRoute  # noqa: PLC0415

    paths: dict[str, set[str]] = {}
    for route in app.routes:
        if isinstance(route, APIRoute):
            methods = {m for m in route.methods if m not in ("HEAD", "OPTIONS")}
            paths.setdefault(route.path, set()).update(methods)
    if compact:
        print(json.dumps({p: sorted(m) for p, m in sorted(paths.items())}, ensure_ascii=False))
    else:
        for path in sorted(paths):
            methods = ",".join(sorted(paths[path]))
            print(f"  {methods:<20} {path}")
        print(f"\n共 {len(paths)} 个端点", file=sys.stderr)
    return 0


def _cmd_call(client: "httpx.Client", args: argparse.Namespace) -> int:
    """打任意端点。"""
    body = None
    if args.data:
        try:
            body = json.loads(args.data)
        except json.JSONDecodeError as exc:
            print(f"--data 不是合法 JSON: {exc}", file=sys.stderr)
            return 1
    # multipart 上传(--file / --form):上传照片、参考音频等 Form+File 端点用。
    files_arg = cast("list[str] | None", getattr(args, "file", None))
    form_arg = cast("list[str] | None", getattr(args, "form", None))
    opened: list[Any] = []
    try:
        if files_arg or form_arg:
            from pathlib import Path as _Path  # noqa: PLC0415
            files: dict[str, Any] = {}
            for spec in (files_arg or []):
                field, _, path = spec.partition("=")
                if not path:
                    print(f"--file 格式应为 FIELD=PATH,得到: {spec!r}", file=sys.stderr); return 1
                fh = open(path, "rb")  # noqa: SIM115 — finally 里关
                opened.append(fh)
                files[field] = (_Path(path).name, fh)
            data: dict[str, str] = {}
            for spec in (form_arg or []):
                k, _, v = spec.partition("=")
                data[k] = v
            r = client.request(args.method.upper(), args.path, files=files, data=data)
        else:
            r = client.request(args.method.upper(), args.path, json=body)
    except Exception as exc:  # noqa: BLE001 — CLI 边界，连不上/超时都算跑不通
        print(f"请求失败: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    finally:
        for fh in opened:
            try: fh.close()
            except Exception: pass  # noqa: E722
    rc = _print_response(r, compact=args.json)
    # --wait:发起成功后轮询状态端点到完成/错误/超时
    if args.wait and rc == 0:
        from cli.wait import wait_until

        ok, last = wait_until(
            client, args.wait, field=args.wait_field,
            timeout_s=args.wait_timeout, quiet=args.json,
        )
        if args.json:
            print(json.dumps({"wait": args.wait, "ok": ok, "final_state": last}, ensure_ascii=False))
        else:
            print(f"[wait {'✓' if ok else '✗'}] {args.wait} → {last}", file=sys.stderr)
        return 0 if ok else 2
    return rc


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="adudir", description="阿杜导演 CLI — GUI 之外的第二个前端")
    ap.add_argument("--server", help="后端 base URL(默认 http://127.0.0.1:8000)")
    ap.add_argument("--embedded", action="store_true", help="内嵌起一个 app，用完即拆(测试/CI)")
    ap.add_argument("--token", default=os.environ.get("ADUDIR_AUTH_TOKEN"), help="--server 模式的 Bearer token(线上 ADUDIR_AUTH_TOKEN)")
    ap.add_argument("--real-llm", action="store_true", help="仅 --embedded:把 LLM 换真")
    ap.add_argument("--data-root", help="仅 --embedded:持久工作区目录(多次调用共享工程落盘,"
                                        "agent 跨调用接续创建/修改/渲染同一批工程)")
    ap.add_argument("--json", action="store_true", help="机读输出(单行 JSON，给 agent/脚本)")
    ap.add_argument("--timeout", type=float, default=300.0, help="请求超时秒数(默认 300)")

    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("endpoints", help="列出全部端点(读 /openapi.json)")

    p_call = sub.add_parser("call", help="打任意端点")
    p_call.add_argument("method", help="HTTP 方法(GET/POST/...)")
    p_call.add_argument("path", help="端点路径，如 /api/popcut/chat")
    p_call.add_argument("--data", help="JSON 请求体")
    p_call.add_argument("--file", action="append", metavar="FIELD=PATH",
                        help="multipart 文件上传(可多次),如 --file file=/tmp/a.png。上传照片/参考音频用")
    p_call.add_argument("--form", action="append", metavar="KEY=VALUE",
                        help="multipart 表单字段(可多次),配合 --file,如 --form project_id=p1 --form side=left")
    p_call.add_argument("--wait", metavar="STATUS_PATH",
                        help="发起后轮询此状态端点到完成，如 /api/subtitle/<id>/status")
    p_call.add_argument("--wait-field", default="status", help="状态字段(点路径)，默认 status")
    p_call.add_argument("--wait-timeout", type=float, default=600.0, help="轮询超时秒数(默认 600)")

    p_verify = sub.add_parser("verify", help="打端点 + 断言契约 + exit code")
    p_verify.add_argument("target", nargs="?", default="all", help="verifier 名 / all(默认)")
    p_verify.add_argument("--list", action="store_true", help="列出全部 verifier")

    # MCP server:把全 app 暴露给外部 agent(Claude Code/Cursor)。stdio 协议,
    # MCP: python -m cli --server URL mcp（ADUDIR_AUTH_TOKEN 环境变量提供令牌）
    from cli.mcp_server import build_tool_names

    p_mcp = sub.add_parser("mcp", help="起 stdio MCP server(外部 agent 驱动 ADuDir;需 uv pip install mcp)")
    p_mcp.add_argument("--tools", action="append", choices=build_tool_names(), metavar="TOOL",
                       help="仅暴露指定工具，可重复；省略时保留完整工具目录")

    # 阿杜接活:外部助手(Claude Desktop/Claude Code/Codex/Cursor)经接活入口给阿杜派活。
    # 不用 --server/令牌参数:每次调用读取 App 写在私有目录的 runtime.json。
    p_amcp = sub.add_parser("assistant-mcp", help="起阿杜接活 stdio MCP(外部助手派活;读取 App 私有 runtime.json)")
    p_amcp.add_argument("--runtime", default=None, help="runtime.json 路径(默认 App 数据目录 assistant-gateway/runtime.json)")
    # 启动脚本把多余参数原样转来：`adudir-mcp job brief` = 命令行派活(adu-motion job …)，不起 MCP。
    p_amcp.add_argument("rest", nargs=argparse.REMAINDER, help=argparse.SUPPRESS)

    sub.add_parser("status", help="app 概览(health)")

    # .adudir 分镜工具族(统一入口,转发到 scripts/*)。这些不走 cli transport,
    # 自带 LLM 通路(build_llm / --backend)。详见各脚本 --help。
    p_sb = sub.add_parser("storyboard", help=".adudir 分镜工具:polish(补beat)/generate(整本重生成)/deepen(保留原镜深化)/score(5维50分评分)/autopolish(评分驱动闭环打磨)")
    p_sb.add_argument("tool", choices=["polish", "generate", "deepen", "score", "autopolish"])
    p_sb.add_argument("rest", nargs=argparse.REMAINDER, help="转发给对应脚本的参数(IN.adudir --plot … --apply --out …)")

    # project 动词族:外部 agent 深度打磨 .adudir(dump/lint/apply/diff/voices),
    # 与 live bridge(/api/project-bridge)共用 polish_plan + seedance_lint 引擎。
    from cli.project import add_project_parser

    add_project_parser(sub)

    # P3 — timeline 动词族:agent 直驱剪辑时间线(经 /api/project-bridge 信箱,
    # 需 app 运行且打开成片工坊;执行端 = FinishingStudio dispatchOp 管道,
    # 白名单/undo/revision 与用户手动操作完全一致,用户可 Cmd+Z 撤销)。
    p_tl = sub.add_parser("timeline", help="agent 原生剪辑:describe(摘要)/lint(体检)/source(源字段)/animation(元素动画)/captions(逐词字幕)/dispatch(应用批次)")
    p_tl.add_argument("action", choices=["describe", "lint", "source", "animation", "captions", "dispatch"])
    p_tl.add_argument("--clip-id", default="", help="source/animation: 页面片段 ID；captions: 音视频片段 ID")
    p_tl.add_argument("--offset", type=int, default=0, help="source/animation/captions: 分页起点")
    p_tl.add_argument("--limit", type=int, default=40, help="source: 1–100；animation/captions: 1–40")
    p_tl.add_argument("--project", default="", help="目标工程 id 或名称；默认使用当前工程")
    p_tl.add_argument("--ops", help="dispatch:ops JSON 文件路径([{name, params}, …])")
    p_tl.add_argument("--note", default="", help="显示在 app toast 里的一句话")
    p_tl.add_argument("--poll-timeout", type=float, default=30.0,
                      help="等待 renderer 执行回填的超时秒数(默认 30;renderer 轮询间隔 2.5s)")

    # 短剧逐镜生产：有意不做 batch；每镜等待完成并由导演验收后再发下一镜。
    p_sv = sub.add_parser("screenplay-video", help="短剧分镜视频:描述/逐镜生成")
    p_sv.add_argument("action", choices=["describe-shot", "generate-one"])
    p_sv.add_argument("--project", required=True, help="目标工程 id 或名称")
    p_sv.add_argument("--shot", help="ShotCard id")
    p_sv.add_argument("--mode", choices=["omni", "image", "firstlast"], default="omni")
    p_sv.add_argument("--generate-audio", action=argparse.BooleanOptionalAction, default=True,
                      help="显式开启/关闭 Seedance 原声(默认开启)")
    p_sv.add_argument("--force", action="store_true", help="已有成片时允许重生成")
    p_sv.add_argument("--appearance", action="append", default=[], metavar="角色=形象",
                      help="覆盖角色形象；形象用 base/主形象 或 appearance id/名称，可重复")
    p_sv.add_argument("--wait-complete", action="store_true", help="提交后等待云端完成且下载到本地")
    p_sv.add_argument("--bridge-timeout", type=float, default=45.0, help="等待 renderer 接单秒数")
    p_sv.add_argument("--video-timeout", type=float, default=1800.0, help="等待视频完成秒数")
    p_sv.add_argument("--note", default="", help="显示在 app toast 里的一句话")

    # session:Agent 驾驶模式生命周期(begin 接管界面 / note 上报 / end 交还)。
    from cli.agent_session import add_session_parser

    add_session_parser(sub)

    # 翻译助手(字幕本地化)端到端:(上传?)→转录→翻译→导出 + 进度数据分析 + 批量。
    # 对标 produce/storyboard,补齐翻译助手的 CLI 宏动词;descriptor 出控制台 §5 契约。
    p_sub_t = sub.add_parser("subtitle", help="翻译助手:run(端到端)/status(进度数据分析)/batch(批量)/descriptor(控制台契约)")
    p_sub_t.add_argument("sub_action", choices=["run", "status", "batch", "descriptor"])
    p_sub_t.add_argument("--project", help="工程 id(run/status)")
    p_sub_t.add_argument("--projects", help="批量:逗号分隔工程 id")
    p_sub_t.add_argument("--source", help="run:源文件路径(省略=用工程已有源)")
    p_sub_t.add_argument("--target", default="", help="目标语言(en/ja/…;省略=用检测主语言)")
    p_sub_t.add_argument("--format", default="srt", help="导出格式 srt/vtt/txt/json")
    p_sub_t.add_argument("--wait-timeout", type=float, default=1800.0, help="异步轮询超时秒(默认 1800)")

    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    # project 动词族:离线文件操作,不走 transport。
    if args.cmd == "project":
        return int(args.project_func(args))
    # storyboard 工具族:转发到对应脚本(不走 cli transport)。
    if args.cmd == "storyboard":
        import subprocess
        mod = {"polish": "scripts.polish_adudir", "generate": "scripts.generate_screenplay",
               "deepen": "scripts.deepen_adudir", "score": "scripts.popcut_score",
               "autopolish": "scripts.popcut_autopolish"}[args.tool]
        return subprocess.call([sys.executable, "-m", mod, *args.rest])
    if args.server and args.embedded:
        print("--server 与 --embedded 互斥", file=sys.stderr)
        return 1
    # verify --list 是静态的，不必起 transport
    if args.cmd == "verify" and args.list:
        from cli.verify import list_verifiers

        return list_verifiers(compact=args.json)
    # subtitle descriptor 是纯 ModuleDescriptor 数据,不必起 transport
    if args.cmd == "subtitle" and args.sub_action == "descriptor":
        from scripts.subtitle_produce import main as _sub_main

        return _sub_main(["descriptor"] + (["--json"] if args.json else []))
    # assistant-mcp 自己按 runtime.json 连接 App,不起 transport(也不持主令牌)
    if args.cmd == "assistant-mcp":
        from cli.assistant_mcp import run_assistant_mcp

        if args.rest and args.rest[0] == "job":
            from pathlib import Path

            from cli.assistant_job import run_assistant_job
            from cli.assistant_mcp import RUNTIME_ENV, default_runtime_path

            runtime = Path(args.runtime or os.environ.get(RUNTIME_ENV) or default_runtime_path()).expanduser()
            return run_assistant_job(args.rest[1:], runtime)
        if args.rest:
            print(f"assistant-mcp 不认识参数：{' '.join(args.rest)}", file=sys.stderr)
            return 2
        return run_assistant_mcp(args.runtime)
    # verify 在 fake 模式下给对话类端点装固定回复桩，使"通路验证"能跑通
    stub_reply = '{"ok": true}' if (args.cmd == "verify" and args.embedded and not args.real_llm) else None
    with transport(
        server=args.server,
        embedded=args.embedded,
        real_llm=args.real_llm,
        stub_llm_reply=stub_reply,
        token=args.token,
        timeout=args.timeout,
        data_root=args.data_root,
    ) as client:
        if args.cmd == "endpoints":
            return _cmd_endpoints(client, compact=args.json)
        if args.cmd == "call":
            return _cmd_call(client, args)
        if args.cmd == "verify":
            from cli.verify import run_verify

            return run_verify(client, args.target, real_llm=args.real_llm, compact=args.json)
        if args.cmd == "status":
            from cli.commands import run_friendly

            return run_friendly(client, "status", compact=args.json)
        if args.cmd == "timeline":
            from cli.timeline_bridge import run_timeline

            return run_timeline(client, args)
        if args.cmd == "screenplay-video":
            from cli.screenplay_video_bridge import run_screenplay_video

            return run_screenplay_video(client, args)
        if args.cmd == "mcp":
            from cli.mcp_server import run_mcp_server

            return run_mcp_server(client, tools=args.tools)
        if args.cmd == "session":
            from cli.agent_session import run_session

            return run_session(client, args)
        if args.cmd == "subtitle":
            from scripts.subtitle_produce import main as _sub_main

            fwd: list[str] = [args.sub_action]
            for flag, val in (("--project", args.project), ("--projects", args.projects),
                              ("--source", args.source), ("--target", args.target),
                              ("--format", args.format)):
                if val:
                    fwd += [flag, str(val)]
            fwd += ["--timeout", str(args.wait_timeout)]
            if args.json:
                fwd.append("--json")
            return _sub_main(fwd, client=client)
    return 1


if __name__ == "__main__":
    sys.exit(main())
