"""阿杜接活 MCP —— 让 Claude Desktop / Claude Code / Codex / Cursor 等外部助手给阿杜派活。

和 cli/mcp_server.py 的区别：
  · 不持 App 主令牌。每次调用读取 App 写在私有目录的 runtime.json(本机地址 + 接活令牌)，
    App 重启换了端口和令牌也能接上；App 没开时工具直接说「阿杜没在运行」。
  · 只能走 /api/assistant-gateway/agent/*：首次连接要用户在阿杜里点允许，之后只能投递
    时间线读/改与模板读/提方案。来源(哪个助手、哪张工单)由后端盖章。
  · 时间线与模板工具直接复用 build_mcp 里的 adudir_timeline / adudir_motion_template，
    经 GatewayClient 把 project-bridge 调用翻译到接活入口 —— 与阿杜自带助手同一套说法。

注册(App 的「添加到 Claude / Codex」按钮会自动写入，用户也可手动)：
    <App 数据目录>/assistant-gateway/bin/adudir-mcp        # App 每次启动重写的启动脚本
    python -m cli assistant-mcp [--runtime <runtime.json>]  # 开发时直接跑
"""

from __future__ import annotations

import base64
import json
import os
import re
import sys
import time
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING, Any
from urllib.parse import urlsplit

from cli.assistant_contract import CONTRACT_TEXT
from cli.schema_digest import schema_digest

if TYPE_CHECKING:
    import httpx

RUNTIME_ENV = "ADUDIR_ASSISTANT_RUNTIME"
_MAX_RUNTIME_BYTES = 4096
_OP_PATH = re.compile(r"/api/project-bridge/ops/(op-[0-9a-f]{6,40})")
APPROVAL_WAIT_SECONDS = float(os.environ.get("ADUDIR_ASSISTANT_APPROVAL_WAIT", "120"))
# 一键接入写进 WorkBuddy / CodeBuddy 配置条目的来源标记(它们的 MCP 客户端只报服务名)。只用于显示与记住授权。
CLIENT_HINT_ENV = "ADUDIR_MCP_CLIENT"
_CLIENT_HINT = re.compile(r"[a-z0-9][a-z0-9_-]{1,39}")


def client_hint(value: str | None) -> str | None:
    hint = (value or "").strip().lower()
    return hint if _CLIENT_HINT.fullmatch(hint) and not hint.startswith("paste") else None


_NOT_RUNNING = "阿杜没在运行：请用户打开阿杜导演桌面版并打开要剪的工程，然后重试。"

INSTRUCTIONS = (
    "这是阿杜导演(ADuDir)的接活入口：你指挥卡通剪辑师阿杜，在用户当前打开的工程上剪辑，每一步实时演在时间线上、可撤销。"
    "流程：adudir_brief 拿工程简报(片段ID/时间/字幕/opsCatalog/模板会话) → adudir_job_start 开工单 → "
    "时间线用 adudir_timeline dispatch；模板先 adudir_motion_template read 看路线；有分镜路线用 brief 读简报、cues、rules 后 direct 提交，"
    "其它模板用 adudir_template_brief 拿合同摘要后 propose；方案通过后请用户在阿杜界面确认方案、预览与出片。后续工具仍按原有授权使用："
    "adudir_template_step confirmPlan 出预览 → adudir_look 看预览帧 → 满意再 confirmPreview 出片 → adudir_template_adopt 加入时间线 → "
    "adudir_look 看时间线画面、describe/lint 核对 → adudir_job_report 交差。"
    "出方案以后改过口播字幕(confirmPlan 报「口播字幕在出方案以后改过了」)：调 adudir_template_sync_captions 把方案字幕同步成现在的字再确认。"
    "只用简报里的 ID 和 opsCatalog 里的操作；超时先核对再说，不重复提交。看画面只用 adudir_look，不要去翻本机目录或文件找预览图。"
    "公开体验：请用户先在阿杜导演首页打开纸面透视、点阵手账或空间画廊的工程版演示。"
    "用 adudir_demo_text 读出演示文案，再传回 project_id、revision 和新文案，最后用 adudir_look(project_id=返回的 projectId, times=[返回的 previewSeconds]) 给用户看修改后的画面。"
    "第一次使用或不确定时先读 adudir_guide(完整合同与例子)。project_id/session_id 可省略，表示当前打开的工程与模板会话。"
)


def default_runtime_path() -> Path:
    from services.app_paths import app_data_root
    return app_data_root() / "assistant-gateway" / "runtime.json"


class _Reply:
    """httpx.Response 的最小同构(bridge_roundtrip 只用 status_code/json/text)。"""

    def __init__(self, status_code: int, body: dict[str, Any]) -> None:
        self.status_code = status_code
        self._body = body
        self.text = json.dumps(body, ensure_ascii=False)

    def json(self) -> dict[str, Any]:
        return self._body


def read_runtime(path: Path) -> tuple[str, str] | None:
    """读取 App 写的 runtime.json；只接受本机 http 地址与非空令牌。"""
    try:
        with path.open("rb") as stream:
            data = stream.read(_MAX_RUNTIME_BYTES + 1)
    except OSError:
        return None
    if len(data) > _MAX_RUNTIME_BYTES:
        return None
    try:
        raw = json.loads(data)
    except ValueError:
        return None
    if not isinstance(raw, dict):
        return None
    url, token = raw.get("url"), raw.get("token")
    if not isinstance(url, str) or not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{24,256}", token):
        return None
    parts = urlsplit(url)
    if parts.scheme != "http" or parts.hostname not in ("127.0.0.1", "localhost") or parts.port is None \
            or parts.path not in ("", "/") or parts.query or parts.username or parts.password:
        return None
    return f"http://127.0.0.1:{parts.port}", token


class GatewayClient:
    """把 build_mcp 工具发出的 project-bridge 调用翻译到接活入口。

    只认两个形状：POST /api/project-bridge/ops 与 GET /api/project-bridge/ops/{op_id}；
    其它路径一律 403(接活入口本身也只放行 /agent/*，这里先挡一层，错误信息更清楚)。
    """

    def __init__(self, runtime_path: Path, client_info: Callable[[], tuple[str, str]],
                 http_factory: Callable[..., "httpx.Client"] | None = None,
                 approval_wait: float = APPROVAL_WAIT_SECONDS, sleep: Callable[[float], None] = time.sleep,
                 clock: Callable[[], float] = time.monotonic) -> None:
        self.runtime_path = runtime_path
        # 第一次连接：在本次调用里等用户在阿杜的弹窗点「允许」(一次性的 exec 助手拿到 pending 就会结束本轮)。
        self.approval_wait = approval_wait
        self._sleep, self._clock = sleep, clock
        self.client_info = client_info
        self.connection_id = f"mcp-{uuid.uuid4().hex}"
        self.job_id = ""
        self.job_title = ""
        self._http_factory = http_factory
        self._http: "httpx.Client | None" = None
        self._runtime: tuple[str, str] | None = None
        self._approved_for: tuple[str, str] | None = None

    # ── 底层 ──────────────────────────────────────────────────────────────
    def _client(self) -> "httpx.Client | None":
        runtime = read_runtime(self.runtime_path)
        if runtime is None:
            self.close()
            return None
        if runtime != self._runtime or self._http is None:
            self.close()
            import httpx
            factory = self._http_factory or httpx.Client
            self._http = factory(base_url=runtime[0], headers={"Authorization": f"Bearer {runtime[1]}"},
                                 timeout=60.0, trust_env=False)
            self._runtime = runtime
        return self._http

    def close(self) -> None:
        if self._http is not None:
            try:
                self._http.close()
            except Exception:  # noqa: BLE001 — 关闭失败不影响下一次重建
                pass
        self._http, self._runtime, self._approved_for = None, None, None

    def _send(self, method: str, path: str, **kwargs: Any) -> _Reply:
        import httpx
        http = self._client()
        if http is None:
            return _Reply(503, {"error": _NOT_RUNNING, "reason": "app_not_running"})
        try:
            resp = http.request(method, path, **kwargs)
        except httpx.RequestError:
            self.close()
            return _Reply(503, {"error": _NOT_RUNNING, "reason": "app_not_running"})
        if resp.status_code == 401:
            # runtime.json 里的令牌已过期(App 崩溃后没来得及清理，或正在重启)：不暴露原始 401。
            self.close()
            return _Reply(503, {"error": "阿杜刚重启或没在运行：请用户打开阿杜导演桌面版，稍候重试。",
                                "reason": "stale_runtime"})
        try:
            body = resp.json()
        except ValueError:
            body = {"error": resp.text[:500]}
        return _Reply(resp.status_code, body if isinstance(body, dict) else {"data": body})

    # ── 连接 ──────────────────────────────────────────────────────────────
    def hello(self) -> _Reply:
        name, version = self.client_info()
        reply = self._send("POST", "/api/assistant-gateway/agent/hello",
                           json={"connection_id": self.connection_id, "client": name, "version": version})
        if reply.status_code == 200 and reply.json().get("status") == "approved":
            self._approved_for = self._runtime
        return reply

    def _ensure(self) -> _Reply | None:
        """未授权时返回要交给助手的回复；已授权返回 None。"""
        if self._approved_for is not None and self._approved_for == read_runtime(self.runtime_path):
            return None
        reply = self.hello()
        deadline = self._clock() + max(0.0, self.approval_wait)
        while reply.status_code == 200 and reply.json().get("status") == "pending" and self._clock() < deadline:
            self._sleep(min(2.0, max(0.0, deadline - self._clock())))
            reply = self.hello()
        if reply.status_code != 200:
            return reply
        body = reply.json()
        if body.get("status") != "approved":
            message = body.get("message", "等待用户在阿杜里允许连接")
            if body.get("status") == "pending" and self.approval_wait > 0:
                message = f"已等待 {int(self.approval_wait)} 秒，用户还没在阿杜里点「允许」。{message}"
            return _Reply(403, {"error": message, "approval": body.get("status")})
        return None

    def _retry_on_expired(self, call: Callable[[], _Reply]) -> _Reply:
        reply = call()
        if reply.status_code == 409 and "连接已过期" in str(reply.json().get("error", "")):
            # App/后端重启后连接表清空；授权已持久化，重新 hello 即可。
            self._approved_for = None
            blocked = self._ensure()
            if blocked is not None:
                return blocked
            reply = call()
        return reply

    # ── httpx 同构面(给 bridge_roundtrip 用) ─────────────────────────────
    def post(self, path: str, json: dict[str, Any] | None = None) -> _Reply:  # noqa: A002 — 与 httpx 同名参数
        if path != "/api/project-bridge/ops":
            return _Reply(403, {"error": "接活入口不开放此接口"})
        blocked = self._ensure()
        if blocked is not None:
            return blocked
        payload = json or {}
        if payload.get("target_desktop_instance_id") or payload.get("target_renderer_instance_id"):
            return _Reply(403, {"error": "接活入口只操作当前桌面窗口，不能指定其它 renderer"})
        body = {"connection_id": self.connection_id, "kind": payload.get("kind", ""),
                "plan": payload.get("plan"), "note": payload.get("note", ""),
                "project": payload.get("project", ""), "job_id": self.job_id}
        return self._retry_on_expired(lambda: self._send("POST", "/api/assistant-gateway/agent/ops", json=body))

    def get(self, path: str) -> _Reply:
        match = _OP_PATH.fullmatch(path)
        if not match:
            return _Reply(403, {"error": "接活入口不开放此接口"})
        return self._send("GET", f"/api/assistant-gateway/agent/ops/{match.group(1)}",
                          params={"connection_id": self.connection_id})

    def request(self, method: str, path: str, json: dict[str, Any] | None = None) -> _Reply:  # noqa: A002
        if method.upper() == "POST":
            return self.post(path, json=json)
        if method.upper() == "GET":
            return self.get(path)
        return _Reply(403, {"error": "接活入口不开放此接口"})

    # ── 工单 ──────────────────────────────────────────────────────────────
    def job_start(self, title: str) -> dict[str, Any]:
        blocked = self._ensure()
        if blocked is not None:
            return {"status": "error", **blocked.json()}
        reply = self._retry_on_expired(lambda: self._send(
            "POST", "/api/assistant-gateway/agent/jobs", json={"connection_id": self.connection_id, "title": title}))
        body = reply.json()
        if reply.status_code != 200:
            return {"status": "error", **body}
        self.job_id, self.job_title = str(body.get("job_id", "")), str(body.get("title", ""))
        return {"status": "ok", "job_id": self.job_id, "title": self.job_title,
                "note": "之后的时间线与模板操作都记在这张工单上，做完调用 adudir_job_report 交差。"}

    def job_report(self, summary: str, needs: list[str]) -> dict[str, Any]:
        if not self.job_id:
            return {"status": "error", "error": "还没有工单：先 adudir_job_start 再交差"}
        blocked = self._ensure()
        if blocked is not None:
            return {"status": "error", **blocked.json()}
        job_id = self.job_id
        reply = self._send("POST", f"/api/assistant-gateway/agent/jobs/{job_id}/report",
                           json={"connection_id": self.connection_id, "summary": summary, "needs": needs})
        body = reply.json()
        if reply.status_code != 200:
            return {"status": "error", **body}
        self.job_id, self.job_title = "", ""
        return {"status": "ok", "receipt": body}


class _ToolError(Exception):
    def __init__(self, result: dict[str, Any]) -> None:
        super().__init__(str(result.get("error") or "调用失败"))
        self.result = {k: v for k, v in result.items() if k in ("error", "op_id", "reason", "planDiagnostics", "stage")}


def _scalars(value: Any) -> Any:
    return {k: v for k, v in value.items() if isinstance(v, (str, int, float, bool)) or v is None} \
        if isinstance(value, dict) else value


def _compact_materials(materials: Any) -> Any:
    """材料：保留身份、类型、时长、完整字幕 cues(只留标量字段，去掉逐词数组)与时间线 occurrences。"""
    if not isinstance(materials, list):
        return materials
    out = []
    for item in materials:
        if not isinstance(item, dict):
            continue
        row = _scalars(item)
        if isinstance(item.get("cues"), list):
            row["cues"] = [_scalars(cue) for cue in item["cues"]]
        if isinstance(item.get("occurrences"), list):
            row["occurrences"] = [_scalars(o) for o in item["occurrences"]]
        out.append(row)
    return out


def _detail_values(details: Any) -> tuple[dict[str, Any], bool]:
    """方案细节(templatePlanDetails)摊平成 {JSON 指针: 值}；第二项=细节是否被截断。"""
    values: dict[str, Any] = {}
    if not isinstance(details, dict):
        return values, True

    def visit(node: Any) -> None:
        if not isinstance(node, dict):
            return
        if isinstance(node.get("children"), list):
            for child in node["children"]:
                visit(child)
        elif isinstance(node.get("path"), str) and not node.get("redacted"):
            values[node["path"]] = node.get("value")

    for shot in details.get("shots") or []:
        for node in (shot.get("nodes") or []) if isinstance(shot, dict) else []:
            visit(node)
    for node in details.get("globals") or []:
        visit(node)
    return values, bool(details.get("truncated"))


def plan_caption_sync(captions_path: str, values: dict[str, Any], current: list[dict[str, Any]]) -> dict[str, Any]:
    """方案里的字幕(captions_path 下的 s/e/text，秒)对照口播片段现在的字幕(源毫秒)。
    句数或时间变了 → needs_propose；只有文字变了 → revisePlan 的 edits(连同方案里别处原样抄了这句的地方)。"""
    native = captions_path == "/captions"
    start_key, end_key, text_key = ("t0", "t1", "zh") if native else ("s", "e", "text")
    if native:
        # The rendered native clip plays a window of one audio file at normal speed.
        voice = "/audio/voiceover"
        use_presenter = values.get(f"{voice}/mode") == "presenter"
        same_file = values.get("/presenter/mode") == "file" and values.get("/presenter/path") == values.get(f"{voice}/path")
        fallback = values.get("/presenter/offsetSeconds", 0) if use_presenter or same_file else 0
        offset = fallback if use_presenter else values.get(f"{voice}/offsetSeconds", fallback)
        duration = values.get("/durationSeconds")
        if not isinstance(offset, (int, float)) or not isinstance(duration, (int, float)) or duration <= 0:
            return {"status": "needs_propose", "error": "当前方案缺少完整原生音频窗口，请沿用 /captions 绑定重新提交原生方案。"}
        start_ms, end_ms = offset * 1000, (offset + duration) * 1000
        current = [{**cue, "startMs": cue["startMs"] - start_ms, "endMs": cue["endMs"] - start_ms}
                   for cue in current if cue["endMs"] > start_ms and cue["startMs"] < end_ms]
    pattern = re.compile(rf"^{re.escape(captions_path)}/(\d+)/({start_key}|{end_key}|{text_key})$")
    planned: dict[int, dict[str, Any]] = {}
    for path, value in values.items():
        match = pattern.match(path)
        if match:
            planned.setdefault(int(match.group(1)), {})[match.group(2)] = value
    rows = [planned[k] for k in sorted(planned)]
    if not rows or sorted(planned) != list(range(len(rows))):
        return {"status": "error", "error": "方案细节里读不全字幕，请用 adudir_template_step(action=\"readDetails\") 核对"}
    if len(rows) != len(current):
        return {"status": "needs_propose", "error": f"需要重新 propose：方案里有 {len(rows)} 句字幕，口播现在有 {len(current)} 句(句数变了)。"
                "请按现在的字幕重新提交方案(adudir_motion_template propose)，或请用户撤销字幕修改。"}
    for index, (row, cue) in enumerate(zip(rows, current, strict=True)):
        try:
            same = abs(float(row[start_key]) * 1000 - float(cue["startMs"])) < 1 and abs(float(row[end_key]) * 1000 - float(cue["endMs"])) < 1
        except (KeyError, TypeError, ValueError):
            same = False
        if not same:
            return {"status": "needs_propose", "error": f"需要重新 propose：第 {index + 1} 句字幕的时间变了。请按现在的字幕重新提交方案，或请用户撤销字幕修改。"}
    edits: list[dict[str, Any]] = []
    changed: list[dict[str, Any]] = []
    for index, (row, cue) in enumerate(zip(rows, current, strict=True)):
        before, after = str(row.get(text_key) or ""), str(cue.get("text") or "")
        if before == after:
            continue
        changed.append({"index": index, "before": before, "after": after})
        edits.append({"path": f"{captions_path}/{index}/{text_key}", "value": after})
    # 方案里别处抄了这句(对应口播 narrationMap/*/spokenText 往往是几句连在一起、标题等)：整串相等或包含这句的都换成新句，
    # 否则模板会因「重叠字幕要完整保留上下文」拒绝，或画面上还是旧字(r56)
    copies: dict[str, str] = {}
    for item in changed:
        before, after = item["before"], item["after"]
        if len(before) < 2:
            continue
        for path, value in values.items():
            if pattern.match(path) or not isinstance(value, str):
                continue
            current_value = copies.get(path, value)
            if current_value == before or (len(before) >= 4 and before in current_value):
                copies[path] = current_value.replace(before, after)
    edits.extend({"path": path, "value": value} for path, value in copies.items() if value != values[path])
    unique: dict[str, dict[str, Any]] = {edit["path"]: edit for edit in edits}
    return {"status": "in_sync" if not changed else "changed", "changed": changed, "edits": list(unique.values())}


def build_assistant_mcp(gateway: GatewayClient) -> Any:
    from cli.mcp_server import build_mcp
    from cli.timeline_bridge import bridge_roundtrip

    mcp = build_mcp(gateway, tools=["adudir_timeline", "adudir_rough_cut", "adudir_motion_template"],  # type: ignore[arg-type]
                    instructions=INSTRUCTIONS, renderer_targeting=False)

    def identify() -> tuple[str, str]:
        try:
            info = mcp.get_context().session.client_params.clientInfo
            name, version = str(info.name or "unknown"), str(info.version or "")
        except Exception:  # noqa: BLE001 — 拿不到 clientInfo 时按未知助手请求授权
            name, version = "unknown", ""
        return client_hint(os.environ.get(CLIENT_HINT_ENV)) or name, version

    gateway.client_info = identify

    @mcp.tool()
    def adudir_guide(offset: int = 0, limit: int = 12000) -> dict[str, Any]:
        """阿杜接活合同全文：工程结构、工作流程、规则和例子。第一次派活前读一遍；按 next 续读。"""
        start = max(0, offset)
        size = min(max(1, limit), 12000)
        page = CONTRACT_TEXT[start:start + size]
        end = start + len(page)
        return {"text": page, "offset": start, "next": end if end < len(CONTRACT_TEXT) else None,
                "total": len(CONTRACT_TEXT)}

    @mcp.tool()
    def adudir_brief(poll_timeout: float = 30.0) -> dict[str, Any]:
        """当前打开工程的简报：时间线结构(轨道/片段 ID/时间/字幕全文)、体检、可用操作目录 opsCatalog、
        当前模板会话(若有)和连接状态。每单开始先调它；dispatch 后坐标会变，改完再调或 describe。
        第一次调用时阿杜会请用户点「允许」，按返回提示让用户去点后重试。"""
        result = bridge_roundtrip(gateway, "timeline.describe", {"assistantBrief": True},  # type: ignore[arg-type]
                                  note="读取工程简报", poll_timeout=poll_timeout)
        if gateway.job_id:
            result = {**result, "job": {"job_id": gateway.job_id, "title": gateway.job_title}}
        return result

    @mcp.tool()
    def adudir_demo_text(project_id: str = "", text: str | None = None, revision: str = "",
                         poll_timeout: float = 30.0) -> dict[str, Any]:
        """公开体验：在桌面打开纸面透视、点阵手账或空间画廊的工程版演示。省略 text 读取当前样例文案；
        修改需要读取结果的 projectId、revision 和新文案。改完用 adudir_look 指定同一个 project_id 和 previewSeconds。"""
        if text is not None and (not project_id or not revision):
            return {"status": "error", "error": "修改前请先读取演示文案，取得 projectId 和 revision"}
        plan = {"text": text, "revision": revision} if text is not None else {}
        return bridge_roundtrip(gateway, "motion.demo.text", plan, project=project_id,  # type: ignore[arg-type]
                                note="修改演示文案" if text is not None else "读取演示文案", poll_timeout=poll_timeout)

    @mcp.tool()
    def adudir_template_step(action: str, expected_revision: int = -1,
                             edits: list[dict[str, Any]] | None = None, material_ids: list[str] | None = None,
                             session_id: str = "", poll_timeout: float = 120.0) -> dict[str, Any]:
        """模板出片的后续步骤(先用 adudir_motion_template read/propose 提交方案)：
        action=revisePlan(改一镜/改参数：edits=[{path,value}])| confirmPlan(确认方案，生成预览)|
        confirmPreview(认可预览，出成片)| retryProposal(按原方案重试)| materials(补读材料：material_ids)|
        cancel(取消当前制作)| readDetails(方案细节)。
        expected_revision 必须是最新 read 返回的 revision；冲突时服务报错原文返回，重新 read 再决定，不自动重试。
        session_id 省略=当前工程的模板会话。出片较慢，超时返回 op_id，之后 read 查看 stage，勿重复确认。"""
        request: dict[str, Any] = {"operation": action}
        if expected_revision >= 0:
            request["expectedRevision"] = expected_revision
        if action == "revisePlan":
            request["edits"] = edits or []
        if action == "materials":
            request["materialIds"] = material_ids or []
        plan: dict[str, Any] = {"request": request, **({"sessionId": session_id} if session_id else {})}
        return bridge_roundtrip(gateway, "motion.template", plan,  # type: ignore[arg-type]
                                note=f"模板：{action}", poll_timeout=poll_timeout)

    @mcp.tool()
    def adudir_template_sync_captions(apply: bool = True, session_id: str = "", poll_timeout: float = 120.0) -> dict[str, Any]:
        """出方案以后改过口播字幕(setCaptionText，或用户在字幕面板改)时，把方案里的字幕同步成现在的字。
        只有文字变了：自动 revisePlan /timeline/captions/k/text(方案里别处原样抄了这句的一起改)，之后照常 confirmPlan。
        句数或时间变了：返回 needs_propose，需要按现在的字幕重新 propose。
        字幕来自用户附的字幕文件时返回 attachment：setCaptionText 改不到它，直接 revisePlan 改方案字幕，或请用户换文件。
        apply=false 只返回要改的 edits 不提交。confirmPlan / confirmPreview 报「口播字幕在出方案以后改过了」时用它。"""
        extra = {"sessionId": session_id} if session_id else {}

        def call(request: dict[str, Any]) -> dict[str, Any]:
            result = bridge_roundtrip(gateway, "motion.template", {"request": request, **extra},  # type: ignore[arg-type]
                                      note="阿杜在核对方案字幕", poll_timeout=poll_timeout, poll_interval=0.2)
            if result.get("status") != "done":
                raise _ToolError(result)
            return result.get("data") or {}

        def paged(part: str) -> Any:
            """模板资料按 part 分页读全(助手视图里 details / 大方案只是 {included:false, readPart} 占位)。"""
            chunks: list[str] = []
            offset = 0
            for _ in range(200):
                page = call({"operation": "read", "part": part, "offset": offset, "limit": 12000}).get("page") or {}
                chunks.append(str(page.get("text") or ""))
                if page.get("next") is None:
                    break
                offset = int(page["next"])
            text = "".join(chunks)
            return json.loads(text) if text else None

        def unfolded(value: Any, part: str) -> Any:
            return paged(part) if isinstance(value, dict) and value.get("included") is False else value

        try:
            view = call({"operation": "read"})
            stage, revision = view.get("stage"), view.get("revision")
            if stage not in ("plan", "preview", "rendered", "error") or not view.get("details"):
                return {"status": "error", "error": f"现在没有可以同步字幕的方案(阶段：{stage})；先 propose"}
            plan = unfolded(view.get("plan"), "plan") or {}
            bindings = [b for b in (plan.get("bindings") or []) if isinstance(b, dict)]
            binding = next((b for b in bindings if str(b.get("parameterPath", "")).endswith("/captions")), None)
            if binding is None:
                return {"status": "in_sync", "changed": [], "note": "这份方案没有绑定字幕"}
            material = next((m for m in view.get("materials") or [] if isinstance(m, dict) and m.get("id") == binding.get("materialId")), None)
            # 快照的 captionSource 直接说方案字幕来自口播转写还是附件；旧版快照没有时按绑定的材料推断
            source = view.get("captionSource") if isinstance(view.get("captionSource"), dict) else None
            attachment = source.get("kind") == "attachment" if source else (not binding.get("clipId") or (material or {}).get("origin") != "timeline")
            if source and source.get("kind") == "transcript" and source.get("clipId"):
                binding = {**binding, "clipId": source["clipId"]}
            if binding["parameterPath"] == "/captions" and attachment:
                return {"status": "attachment", "note": "原生方案沿用已绑定的字幕文件。更换字幕文件后按原生方案重新提交。"}
            if attachment:
                name = (source or {}).get("name") or (material or {}).get("name") or "用户附的字幕文件"
                return {"status": "attachment",
                        "error": f"这份方案的字幕来自附件「{name}」，不是口播片段的转写：setCaptionText 改的是口播片段，改不到方案里的字幕。"
                                 "要改字，直接 adudir_template_step(action=\"revisePlan\", edits=[{path:\"/timeline/captions/k/text\", value}])；"
                                 "要整份换，请用户在阿杜里换字幕文件后重新 propose。"}
            values, truncated = _detail_values(unfolded(view.get("details"), "details"))
            if binding["parameterPath"] == "/captions" and truncated:
                return {"status": "needs_propose", "note": "当前方案细节未完整展开，请沿用 /captions 绑定重新提交原生方案。"}
            current: list[dict[str, Any]] = []
            offset: int | None = 0
            while offset is not None and len(current) < 4000:
                page = bridge_roundtrip(gateway, "timeline.captions", {"clipId": binding["clipId"], "offset": offset, "limit": 40},  # type: ignore[arg-type]
                                        note="阿杜在读口播字幕", poll_timeout=poll_timeout, poll_interval=0.2)
                if page.get("status") != "done":
                    raise _ToolError(page)
                data = page.get("data") or {}
                # 与出片前的检查(clipCaptions)同口径：去掉空句与时段无效的句，文字去首尾空白
                current.extend({"startMs": c["startMs"], "endMs": c["endMs"], "text": str(c.get("text") or "").strip()}
                               for c in data.get("cues") or []
                               if isinstance(c, dict) and str(c.get("text") or "").strip() and isinstance(c.get("startMs"), int)
                               and isinstance(c.get("endMs"), int) and c["endMs"] > c["startMs"])
                offset = data.get("nextOffset")
        except _ToolError as exc:
            return {"status": "error", **exc.result}
        sync = plan_caption_sync(str(binding["parameterPath"]), values, current)
        if sync["status"] == "error" and truncated:
            sync["error"] = "方案细节太大被截断，读不全字幕；请按 confirmPlan 报错里列的路径用 revisePlan 逐句改"
        if sync["status"] != "changed" or not apply:
            return {**sync, "revision": revision, **({"next": "adudir_template_sync_captions(apply=true) 提交这些修改"} if sync["status"] == "changed" else {})}
        try:
            revised = call({"operation": "revisePlan", "expectedRevision": revision, "edits": sync["edits"]})
        except _ToolError as exc:
            return {"status": "error", **exc.result, "edits": sync["edits"]}
        return {"status": "synced", "changed": sync["changed"], "edits": sync["edits"], "revision": revised.get("revision"), "stage": revised.get("stage"),
                "next": "方案字幕已是现在的字；用 adudir_template_step(action=\"confirmPlan\", expected_revision=上面的 revision) 出预览"}

    @mcp.tool()
    def adudir_template_adopt(session_id: str = "", poll_timeout: float = 120.0) -> dict[str, Any]:
        """把模板出好的成片加入时间线(与用户点「加入时间线」同一流程，一步可撤销)。
        时间线上已有成片时，阿杜会先请用户确认替换(空镜、照片、音乐和剪辑都保留)；用户拒绝则返回错误。
        之后 adudir_brief 核对新片段。"""
        plan: dict[str, Any] = {"sessionId": session_id} if session_id else {}
        return bridge_roundtrip(gateway, "motion.template.adopt", plan,  # type: ignore[arg-type]
                                note="成片加入时间线", poll_timeout=poll_timeout)

    # ── 模板资料：一次拿全(翻页在本进程里做，助手只收一份摘要) ─────────────
    cache: dict[tuple[str, str, str], Any] = {}

    def template_call(request: dict[str, Any], timeout: float = 120.0) -> dict[str, Any]:
        result = bridge_roundtrip(gateway, "motion.template", {"request": request},  # type: ignore[arg-type]
                                  note="阿杜在读模板资料", poll_timeout=timeout, poll_interval=0.2)
        if result.get("status") != "done":
            raise _ToolError(result)
        return result.get("data") or {}

    def read_part(part: str, workflow: str, revision: str) -> Any:
        key = (revision, workflow, part)
        if key in cache:
            return cache[key]
        chunks: list[str] = []
        offset = 0
        for _ in range(120):
            request: dict[str, Any] = {"operation": "read", "part": part, "offset": offset, "limit": 12000}
            if workflow:
                request["workflow"] = workflow
            page = template_call(request).get("page") or {}
            chunks.append(str(page.get("text") or ""))
            if page.get("next") is None:
                break
            offset = int(page["next"])
        text = "".join(chunks)
        try:
            value = json.loads(text) if text else None
        except ValueError:
            value = text
        if part in ("schema", "guide"):
            cache[key] = value
        return value

    def guide_text(view: dict[str, Any], workflow: str) -> str:
        contract = view.get("contract") or {}
        current = workflow if workflow and workflow != contract.get("workflow") else ""
        guide = read_part("guide", current, str(contract.get("revision")))
        return guide if isinstance(guide, str) else json.dumps(guide, ensure_ascii=False, indent=1)

    def narration_captions(materials: Any, binding_path: str | None) -> list[dict[str, Any]]:
        """时间线上的口播(音视频材料)自己的字幕：出方案时才现读，材料列表里看不到(cueCount 0)；这里读出句数和前几句。"""
        rows: list[dict[str, Any]] = []
        for material in materials if isinstance(materials, list) else []:
            if not isinstance(material, dict) or material.get("origin") != "timeline" or material.get("kind") not in ("audio", "video"):
                continue
            occurrence = next((o for o in material.get("occurrences") or [] if isinstance(o, dict) and o.get("clipId") and not o.get("role")), None)
            if occurrence is None or len(rows) >= 4:
                continue
            clip_id = str(occurrence["clipId"])
            read = bridge_roundtrip(gateway, "timeline.captions", {"clipId": clip_id, "offset": 0, "limit": 40},  # type: ignore[arg-type]
                                    note="阿杜在读口播字幕", poll_timeout=30, poll_interval=0.2)
            data = (read.get("data") or {}) if read.get("status") == "done" else {}
            cues = [c for c in data.get("cues") or [] if isinstance(c, dict) and str(c.get("text") or "").strip()]
            row: dict[str, Any] = {"materialId": material.get("id"), "clipId": clip_id, "name": material.get("name"), "kind": material.get("kind"),
                                   "cueCount": int(data.get("total") or len(cues)) if cues else 0,
                                   "firstCues": [{"startMs": c.get("startMs"), "endMs": c.get("endMs"), "text": c.get("text")} for c in cues[:3]],
                                   "read": f'adudir_timeline(action="captions", clip_id="{clip_id}") 分页读全文(源素材毫秒)'}
            if cues and binding_path:
                row["bind"] = {"parameterPath": binding_path, "materialId": material.get("id"), "clipId": clip_id, "role": "captions"}
            elif read.get("status") != "done":
                row["error"] = str(read.get("error") or "读不到这条口播的字幕")
            elif not cues:
                row["note"] = "这条口播还没有字幕：请用户在阿杜里识别字幕，或拖入同名的 .vtt / .srt"
            rows.append(row)
        return rows

    @mcp.tool()
    def adudir_template_brief(workflow: str = "") -> dict[str, Any]:
        """模板出片前调用一次(约半分钟)：一次拿全当前模板会话的阶段/版本/合同版本、全部材料与完整字幕 cues、
        组件目录、合同 schema 的字段摘要(schemaDigest，替代逐页读 schema)和制作指南第一大页(guide；剩余用
        adudir_template_guide 续读)。workflow 可选 contract.alternatives 里的替代合同(如 motion-kit)。
        有分镜路线时首选 adudir_motion_template(action="brief") 读简报和规则，再 direct；其它模板按摘要 propose。
        bindings、scenes、字幕数组和版本号可省略；细则用 read(part="rules")。"""
        try:
            view = template_call({"operation": "read", "includeContract": True})
            contract = view.get("contract") or {}
            chosen = workflow or str(contract.get("workflow") or "")
            alternatives = [a.get("workflow") for a in contract.get("alternatives") or [] if isinstance(a, dict)]
            if workflow and workflow != contract.get("workflow") and workflow not in alternatives:
                return {"status": "error", "error": f"没有 {workflow} 合同；可选：{[contract.get('workflow'), *alternatives]}"}
            revision = str(contract.get("revision"))
            schema = read_part("schema", "" if chosen == contract.get("workflow") else chosen, revision)
            materials = read_part("materials", "", str(view.get("revision")))
            components = read_part("components", "", str(view.get("revision")))
            guide = guide_text(view, chosen)
        except _ToolError as exc:
            return {"status": "error", **exc.result}
        production = view.get("production") or {}
        timeline_schema = (schema.get("properties") or {}).get("timeline") if isinstance(schema, dict) else None
        binding_path = production.get("captionBinding") if chosen != "motion-kit" else None
        if not binding_path and (chosen == "motion-kit" or isinstance(timeline_schema, dict) and "segments" in (timeline_schema.get("properties") or {})):
            binding_path = "/timeline/captions"
        narration = narration_captions(materials, binding_path)
        page = 60000
        return {
            "status": "ok",
            "stage": view.get("stage"), "busy": view.get("busy"), "revision": view.get("revision"),
            "contractRevision": contract.get("revision"), "workflow": chosen, "production": production,
            "alternatives": [contract.get("workflow"), *alternatives],
            "template": view.get("template"), "objective": view.get("objective"), "missing": view.get("missing"),
            "timeline": view.get("timeline"), "outputMode": view.get("outputMode"), "error": view.get("error"),
            "plan": view.get("plan"), "previews": view.get("previews"),
            "materials": _compact_materials(materials),
            "narrationCaptions": narration,
            "components": components,
            "schemaDigest": schema_digest(schema),
            "guide": guide[:page], "guideNext": page if len(guide) > page else None, "guideTotal": len(guide),
            "notes": [view.get("authoringNotice"), view.get("evidenceNotice"),
                      "read 的 workflow 用于选择合同。propose 只写所选 schema 声明的字段，核对 workflow、creationProfile 的 const 或 enum。",
                      *([f"口播自带字幕见 narrationCaptions.bind。把 role:captions 绑定到 {binding_path}，不需要字幕文件，阿杜按同源字幕补齐数组。"]
                        if binding_path and any(n.get("bind") for n in narration) else [])],
        }

    @mcp.tool()
    def adudir_template_guide(offset: int = 60000, workflow: str = "") -> dict[str, Any]:
        """续读制作指南(每页 6 万字)。offset 用上一页的 guideNext/next。"""
        try:
            view = template_call({"operation": "read", "includeContract": True})
            guide = guide_text(view, workflow)
        except _ToolError as exc:
            return {"status": "error", **exc.result}
        start = max(0, offset)
        end = min(len(guide), start + 60000)
        return {"status": "ok", "text": guide[start:end], "next": end if end < len(guide) else None, "total": len(guide)}

    @mcp.tool(structured_output=False)  # 返回图片内容块，不做结构化输出
    def adudir_look(times: list[float] | None = None, previews: list[int] | None = None,
                    poll_timeout: float = 120.0, project_id: str = "") -> list[Any]:
        """看画面(一次最多 4 张，宽不超过 1024)：times=节目时间(秒)，截当前时间线画面(Motion 工程)；
        previews=模板预览帧序号(从 0 起，见 adudir_template_brief 的 previews)。
        认可预览、出片前先看预览帧；改完时间线看关键时间点。不要去翻本机目录找图。"""
        from mcp.server.fastmcp import Image

        wanted_times = [float(t) for t in (times or [])]
        wanted_previews = [int(i) for i in (previews or [])]
        result = bridge_roundtrip(gateway, "motion.look", {"times": wanted_times, "previews": wanted_previews},  # type: ignore[arg-type]
                                  note="阿杜在截画面", poll_timeout=poll_timeout, project=project_id, poll_interval=0.3)
        if result.get("status") != "done":
            return [json.dumps({k: v for k, v in result.items() if k != "data"}, ensure_ascii=False)]
        frames = (result.get("data") or {}).get("images") or []
        out: list[Any] = [json.dumps({"status": "ok", "frames": [
            {k: v for k, v in frame.items() if k != "data"} for frame in frames if isinstance(frame, dict)]},
            ensure_ascii=False)]
        for frame in frames:
            if isinstance(frame, dict) and isinstance(frame.get("data"), str):
                out.append(Image(data=base64.b64decode(frame["data"]), format="jpeg"))
        return out

    @mcp.tool()
    def adudir_job_start(title: str) -> dict[str, Any]:
        """开一张工单：一句话写要阿杜做什么(如「剪掉开头停顿并加转场」)。用户在阿杜里看到是你派的活；
        之后的操作都记在这张工单上，直到 adudir_job_report。"""
        return gateway.job_start(title)

    @mcp.tool()
    def adudir_job_report(summary: str, needs: list[str] | None = None) -> dict[str, Any]:
        """交差：summary 写清改了什么(哪些片段/时间段)；needs 列出还需要用户做的事
        (如「在阿杜里确认方案并出片」)。阿杜会在工作台展示回执。"""
        return gateway.job_report(summary, needs or [])

    return mcp


def run_assistant_mcp(runtime: str | None = None) -> int:
    path = Path(runtime or os.environ.get(RUNTIME_ENV) or default_runtime_path()).expanduser()
    gateway = GatewayClient(path, client_info=lambda: ("unknown", ""))
    try:
        mcp = build_assistant_mcp(gateway)
    except ImportError:
        print("✗ 缺少 mcp SDK —— 运行:cd backend && uv sync --extra mcp", file=sys.stderr)
        return 1
    try:
        mcp.run(transport="stdio")
    finally:
        gateway.close()
    return 0
