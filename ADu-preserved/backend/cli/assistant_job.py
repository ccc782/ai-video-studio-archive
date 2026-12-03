"""阿杜接活 · 命令行：``adu-motion job <动作> …``。

给能跑命令、不方便接 MCP 的助手(终端里的写代码助手、脚本)。与 MCP 走**同一套工具**：本模块在进程内
建好 build_assistant_mcp 的服务，再按动作调用对应工具，所以合同、校验、授权、工单盖章与 MCP 完全一致。

  · 身份：``--as <名字>`` 或环境变量 ADUDIR_MCP_CLIENT(只用于显示与记住授权)，默认「命令行助手」。
    连接号按名字固定(cli-<名字>)，所以每次命令是同一个连接，第一次要用户在阿杜里点「允许」。
  · 工单：start 后把工单号记在 <接活目录>/cli-state.json(0600)，之后的命令默认挂在这张单上，report 后清掉。
  · look：画面写成图片文件(默认临时目录下 adudir-look/)，打印路径；助手用自己的看图能力打开。

输出一律 JSON(stdout)；退出码 0 成功，1 调用失败(内容里有 error)，2 用法不对。
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from cli.assistant_mcp import CLIENT_HINT_ENV, GatewayClient, build_assistant_mcp, client_hint

# 动作 → (MCP 工具, 可直接写在动作后的那个文字参数)
VERBS: dict[str, tuple[str, str | None]] = {
    "brief": ("adudir_brief", None),
    "guide": ("adudir_guide", None),
    "start": ("adudir_job_start", "title"),
    "report": ("adudir_job_report", "summary"),
    "timeline": ("adudir_timeline", "action"),
    "rough-cut": ("adudir_rough_cut", "action"),
    "template": ("adudir_motion_template", "action"),
    "template-brief": ("adudir_template_brief", None),
    "template-guide": ("adudir_template_guide", None),
    "template-step": ("adudir_template_step", "action"),
    "template-adopt": ("adudir_template_adopt", None),
    "template-sync-captions": ("adudir_template_sync_captions", None),
    "look": ("adudir_look", None),
}

USAGE = """adu-motion job — 给阿杜派活(与 MCP 工具 adudir_* 同一套；合同全文：adu-motion jobs)

  adu-motion job brief                         工程简报：片段 ID/时间、字幕、体检、opsCatalog、模板会话
  adu-motion job start "<一句话要做什么>"        开工单(之后的命令都记在这张单上)
  adu-motion job timeline dispatch '{"ops":[{"name":"moveClip","params":{"clipId":"…","startTime":0}}]}'
  adu-motion job timeline describe|lint|source|animation|captions ['{…参数}']
  adu-motion job rough-cut read|preview|apply ['{"decision":{…},"rev":"…"}']  口播粗剪：读逐字稿，指出要删的话
  adu-motion job look '{"times":[2,8]}'        看画面：图片写到文件，打印路径(--out <目录>)
  adu-motion job template-brief                模板出片：一次拿全合同摘要、材料、字幕
  adu-motion job template propose '{"proposal":{…}}'
  adu-motion job template-step confirmPlan|revisePlan|confirmPreview ['{…}']
  adu-motion job template-adopt
  adu-motion job template-sync-captions ['{"apply":false}']  出方案后改过口播字幕：把方案字幕同步成现在的字
  adu-motion job report "<改了什么>" ['{"needs":["还要用户做的事"]}']
  adu-motion job guide                         合同全文(分页，按 next 续读)

  参数是一个 JSON 对象；写 - 从标准输入读。--as <名字> 说明你是谁(默认「命令行助手」)。
  第一次连接要用户在阿杜里点「允许」(命令会等最多 2 分钟)。只动用户当前打开的工程。
  输出 JSON；退出码 0 成功，1 失败(看 error)，2 用法不对。"""


class _Usage(Exception):
    pass


def _state_path(runtime: Path) -> Path:
    return runtime.parent / "cli-state.json"


def _load_state(path: Path, client: str) -> dict[str, str]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    entry = raw.get(client) if isinstance(raw, dict) else None
    if not isinstance(entry, dict):
        return {}
    return {k: v for k, v in entry.items() if k in ("job_id", "job_title") and isinstance(v, str) and len(v) <= 200}


def _save_state(path: Path, client: str, job_id: str, job_title: str) -> None:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        state: dict[str, Any] = raw if isinstance(raw, dict) else {}
    except (OSError, ValueError):
        state = {}
    if job_id:
        state[client] = {"job_id": job_id, "job_title": job_title}
    else:
        state.pop(client, None)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".cli-state-{os.getpid()}.json")
    temporary.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
    os.chmod(temporary, 0o600)
    os.replace(temporary, path)


def _snake(key: str) -> str:
    """EP41 F15(a4)：工具参数是下划线写法(clip_id)，op 的 params 是驼峰(clipId)；顶层参数两种写法都认。"""
    return re.sub(r"(?<=[a-z0-9])([A-Z])", lambda m: "_" + m.group(1).lower(), key)


def parse(argv: list[str]) -> tuple[str, dict[str, Any], str | None, Path | None]:
    """→ (动作, 工具参数, --as 名字, --out 目录)。"""
    args = list(argv)
    who: str | None = None
    out: Path | None = None
    rest: list[str] = []
    while args:
        item = args.pop(0)
        if item == "--as" and args:
            who = args.pop(0)
        elif item == "--out" and args:
            out = Path(args.pop(0)).expanduser()
        elif item in ("-h", "--help"):
            raise _Usage("")
        else:
            rest.append(item)
    if not rest or rest[0] not in VERBS:
        raise _Usage(f"不认识的动作：{rest[0]}" if rest else "")
    verb, rest = rest[0], rest[1:]
    _tool, text_key = VERBS[verb]
    params: dict[str, Any] = {}
    if text_key and rest and not rest[0].lstrip().startswith("{") and rest[0] != "-":
        params[text_key] = rest.pop(0)
    if rest:
        source = sys.stdin.read() if rest[0] == "-" else rest[0]
        try:
            value = json.loads(source)
        except ValueError as exc:
            raise _Usage(f"参数要是一个 JSON 对象：{exc}") from exc
        if not isinstance(value, dict):
            raise _Usage("参数要是一个 JSON 对象，例如 '{\"times\":[2,8]}'")
        params.update({_snake(k): v for k, v in value.items()})
        rest = rest[1:]
    if rest:
        raise _Usage(f"多余的参数：{' '.join(rest)}")
    if verb == "template":                            # 省略即当前工程与模板会话
        params.setdefault("project_id", "")
        params.setdefault("session_id", "")
    if text_key and text_key in ("title", "summary") and not params.get(text_key):
        raise _Usage(f"{verb} 需要一句话{('标题' if text_key == 'title' else '交差说明')}")
    return verb, params, who, out


def _content(result: Any) -> tuple[list[Any], Any]:
    """FastMCP.call_tool 的返回 → (内容块, 结构化结果)。"""
    if isinstance(result, tuple) and len(result) == 2:
        return list(result[0]), result[1]
    if isinstance(result, dict):
        return [], result
    return list(result), None


def _render(verb: str, result: Any, out: Path | None) -> Any:
    blocks, structured = _content(result)
    if verb != "look":
        if isinstance(structured, dict):
            return structured.get("result", structured) if set(structured) == {"result"} else structured
        texts = [getattr(b, "text", None) for b in blocks]
        joined = "".join(t for t in texts if isinstance(t, str))
        try:
            return json.loads(joined)
        except ValueError:
            return {"text": joined}
    folder = out or Path(tempfile.gettempdir()) / "adudir-look"
    folder.mkdir(parents=True, exist_ok=True)
    summary: dict[str, Any] = {}
    files: list[str] = []
    stamp = time.strftime("%Y%m%d-%H%M%S")
    for block in blocks:
        kind = getattr(block, "type", None)
        if kind == "text":
            try:
                summary = json.loads(block.text)
            except ValueError:
                summary = {"text": block.text}
        elif kind == "image":
            path = folder / f"look-{stamp}-{len(files) + 1}.jpg"
            path.write_bytes(base64.b64decode(block.data))
            files.append(str(path))
    return {**summary, "files": files} if files else summary


# 工具返回的提示里写的是 MCP 工具名；命令行里换成对应的命令，助手照着就能接着做。
_TOOL_TO_COMMAND = {tool: f"adu-motion job {verb}" for verb, (tool, _key) in VERBS.items()}


def _for_cli(body: Any) -> Any:
    text = json.dumps(body, ensure_ascii=False)
    for tool in sorted(_TOOL_TO_COMMAND, key=len, reverse=True):
        text = text.replace(tool, _TOOL_TO_COMMAND[tool])
    return json.loads(text)


def run_assistant_job(argv: list[str], runtime: Path, **gateway_options: Any) -> int:
    """gateway_options：测试注入 http_factory / approval_wait / sleep。"""
    import logging
    for noisy in ("httpx", "httpcore", "mcp"):      # 输出只给助手看 JSON，不刷连接日志
        logging.getLogger(noisy).setLevel(logging.WARNING)
    try:
        verb, params, who, out = parse(argv)
    except _Usage as usage:
        message = str(usage)
        print((f"{message}\n\n" if message else "") + USAGE, file=sys.stderr if message else sys.stdout)
        return 2 if message else 0
    name = client_hint(who) or client_hint(os.environ.get(CLIENT_HINT_ENV)) or "adu-cli"
    if who and not client_hint(who):
        print(json.dumps({"status": "error", "error": "--as 只能是 2–40 个小写字母、数字、- 或 _"}, ensure_ascii=False))
        return 2
    gateway = GatewayClient(runtime, client_info=lambda: (name, "cli"), **gateway_options)
    try:
        mcp = build_assistant_mcp(gateway)
    except ImportError:
        print(json.dumps({"status": "error", "error": "缺少 mcp SDK —— 运行：cd backend && uv sync --extra mcp"}, ensure_ascii=False))
        return 1
    gateway.client_info = lambda: (name, "cli")      # 命令行没有 MCP 会话：身份按 --as / 环境变量
    gateway.connection_id = f"cli-{name}"             # 每次命令同一个连接，授权与工单接得上
    state_file = _state_path(runtime)
    saved = _load_state(state_file, name)
    gateway.job_id, gateway.job_title = saved.get("job_id", ""), saved.get("job_title", "")
    tool = VERBS[verb][0]
    try:
        result = asyncio.run(mcp.call_tool(tool, params))
        body = _render(verb, result, out)
        failed = isinstance(body, dict) and body.get("status") == "error"
    except Exception as exc:  # noqa: BLE001 — 工具报错(含 _ToolError)原样给助手
        text = re.sub(r"^Error executing tool \w+:\s*", "", str(exc))
        try:
            body = json.loads(text)
        except ValueError:
            body = {"status": "error", "error": text}
        failed = True
    finally:
        gateway.close()
    if isinstance(body, dict) and ("旧工单已作废" in str(body.get("error", "")) or "工单不存在" in str(body.get("error", ""))):
        gateway.job_id = ""                           # 阿杜重启过：旧工单作废，下次重新 start
    _save_state(state_file, name, gateway.job_id, gateway.job_title)
    print(json.dumps(_for_cli(body), ensure_ascii=False, indent=2))
    return 1 if failed else 0
