"""阿杜接活入口 —— 外部助手(Claude Desktop / Claude Code / Codex / Cursor …)给阿杜派活。

外部助手在它自己那边思考、花它自己的额度；阿杜这边只开一扇窄门：

  · 外部助手持**接活令牌**(与 App 主令牌不同，见 app_factory 中间件)，只能访问
    ``/api/assistant-gateway/agent/*``；碰不到通用后端、计费或文件接口。
  · 每个新助手第一次连接，要用户在阿杜里点「允许」：本处把它记为待批，
    Electron 主进程用主令牌取走(manage/pending)、弹系统对话框显示助手名，
    用户决定后回写(manage/decide)，允许的持久化到
    ``<app data>/assistant-gateway/approvals.json``(0600)。
  · 允许后只能投递白名单内的操作(时间线读/改、模板读/提方案)，操作仍走
    project-bridge 信箱 → 渲染端 DirectorBridge → 时间线既有 dispatch 管道
    (撤销、白名单、版本校验、AI 操作演播全部生效)。来源由本处盖章写入
    ``plan.assistant``，不信任模型自报。
  · 渲染端对带 ``plan.assistant`` 的操作只在**当前打开的工程**执行，不导航。

客户端名称取自 MCP initialize 的 clientInfo，只用于显示与记住授权；令牌才是边界
(同一用户的本机进程本就能读取 App 私有目录，不在防护范围内)。
"""

from __future__ import annotations

import json
import hashlib
import os
import re
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, cast

from _routes._errors import HTTPError
from handlers.project_bridge_handler import ProjectBridgeHandler

from cli.assistant_contract import CONTRACT_VERSION  # 单一来源：contracts/adu-jobs(生成)
from runtime_identity import BACKEND_INSTANCE_ID

# 外部助手可投递的信箱操作。assistant.* 只由本处内部投递。
_AGENT_KINDS = frozenset({
    "timeline.describe", "timeline.lint", "timeline.source", "timeline.animation",
    "timeline.captions", "timeline.dispatch", "motion.template", "motion.template.adopt", "motion.look", "motion.demo.text",
    "timeline.roughcut", "timeline.roughcut.apply",
})
_LOOK_MAX = 4
# 与 frontend/lib/assistant-gateway/assistant-jobs.ts ASSISTANT_TEMPLATE_OPERATIONS 一致(渲染端再校验一次)。
# relink 会弹文件框、restoreSavedPlan 等其它写操作不开放。
_TEMPLATE_OPERATIONS = frozenset({"compose", "revise", "review", "read", "brief", "direct", "readDetails", "materials", "propose", "revisePlan", "confirmPlan",
                                  "confirmPreview", "retryProposal", "cancel"})
_ID = re.compile(r"[A-Za-z0-9_.:-]{1,120}")
# 粘贴派活：用户把「工单说明」贴给豆包等聊天助手，再把它回的「阿杜指令」贴回阿杜。没有 MCP 连接，
# 由 App 自己(主令牌 manage/paste/*)代为开单、逐步投递；用户亲手粘贴即同意，不弹允许框、不写 approvals.json。
# 外部助手不能冒充：hello 拒绝 paste- 连接号与 paste: 客户端名。粘贴只开放时间线读/改。
_PASTE_ASSISTANTS = {"doubao": "豆包", "kimi": "Kimi", "deepseek": "DeepSeek", "yuanbao": "元宝",
                     "qwen": "通义千问", "chatgpt": "ChatGPT", "other": "聊天助手"}
# timeline.captions：粘贴派活改字幕前，App 先读一次字幕拿最新版本字段(只读)
_PASTE_KINDS = frozenset({"timeline.dispatch", "timeline.lint", "timeline.describe", "timeline.captions"})
_PASTE_CONNECTION = re.compile(r"paste-[a-z]{2,20}")
_MAX_CONNECTIONS = 32
_MAX_JOBS = 200
_MAX_OWNED_OPS = 512
_CONNECTION_TTL_SECONDS = 6 * 60 * 60
_MAX_TEXT = 2000

# MCP clientInfo.name → 给用户看的名字。未知客户端显示其自报名称(截断)。
_CLIENT_LABELS = {
    "claude-ai": "Claude Desktop",
    "claude-desktop": "Claude Desktop",
    "claude-code": "Claude Code",
    "codex": "Codex",
    "codex-mcp-client": "Codex",
    "codex_cli_rs": "Codex",
    "cursor-vscode": "Cursor",
    "cursor": "Cursor",
    "workbuddy": "WorkBuddy",
    "codebuddy": "CodeBuddy",
    "adu-cli": "命令行助手",
    "gemini-cli": "Gemini CLI",
    # 豆包电脑版的 MCP 组件里见到的客户端名(实测后修正)；接入说明建议的来源标记 ADUDIR_MCP_CLIENT=doubao
    "doubao": "豆包",
    "doubao-mcp-client": "豆包",
    "dola-mcp-client": "豆包",
    "gemini-cli-mcp-client": "Gemini CLI",
}


def client_label(name: str) -> str:
    key = name.strip().lower()
    if key in _CLIENT_LABELS:
        return _CLIENT_LABELS[key]
    # 只报服务名或启动命令的客户端(没装来源标记时的 WorkBuddy / CodeBuddy 等)：不把「adu-director」当助手名。
    if key in ("adu-director", "unknown") or key.startswith("stdio:"):
        return "MCP 助手"
    clean = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return clean[:40] or "未知助手"


def _clean_text(value: object, limit: int = _MAX_TEXT) -> str:
    if not isinstance(value, str):
        return ""
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value).strip()[:limit]


@dataclass
class _Connection:
    connection_id: str
    client: str
    version: str
    label: str
    created_at: float
    last_seen: float
    activity: str = ""                # 最近一步在做什么(给「谁在派活」显示)
    last_activity: float = 0.0


@dataclass
class _Step:
    op_id: str
    action: str                       # 给用户看的动作：读工程 / 改时间线 / 出预览 / 看画面 …
    at: float
    status: str = "running"           # running | ok | error
    error: str = ""


@dataclass
class _Job:
    job_id: str
    connection_id: str
    client: str
    label: str
    title: str
    created_at: float
    status: str = "working"           # working | delivered | closed(用户关掉)；已搁置由时间推出
    ops: list[str] = field(default_factory=list)
    summary: str = ""
    needs: list[str] = field(default_factory=list)
    delivered_at: float = 0.0
    steps: list[_Step] = field(default_factory=list)
    last_activity: float = 0.0
    step_total: int = 0               # 一共提交过几步(steps 只留最近 _MAX_STEPS 步)


_SHELVE_AFTER_SECONDS = 10 * 60
# D2 改动排队：同一时间只有一张单能提交改动(时间线 dispatch、模板写操作、采纳成片)；读、看画面不排队。
_WRITE_TEMPLATE_OPERATIONS = frozenset({"compose", "revise", "review", "materials", "propose", "direct", "revisePlan", "confirmPlan", "confirmPreview",
                                        "retryProposal", "cancel"})
_QUEUE_TIMEOUT_SECONDS = 10 * 60
_JOBLESS_WRITE_IDLE_SECONDS = 60     # 没开工单的改动：这么久没再改就放锁


def is_write_op(kind: str, plan: dict[str, Any]) -> bool:
    if kind in ("timeline.dispatch", "motion.template.adopt", "timeline.roughcut.apply"):
        return True
    if kind == "motion.demo.text":
        return "text" in plan
    if kind == "motion.template":
        request = plan.get("request")
        if isinstance(request, dict) and request.get("operation") in {"compose", "revise", "review"} and isinstance(request.get("input"), dict) and request["input"].get("dry_run") is True:
            return False
        return isinstance(request, dict) and cast(dict[str, Any], request).get("operation") in _WRITE_TEMPLATE_OPERATIONS
    return False


@dataclass
class _Queued:
    op_id: str
    connection_id: str
    job_id: str
    label: str
    kind: str
    plan: dict[str, Any]
    note: str
    project: str
    at: float
_ACTIVE_WITHIN_SECONDS = 10 * 60
_MAX_STEPS = 60
_TEMPLATE_ACTIONS = {"compose": "模板专家编排", "revise": "模板专家修改", "review": "模板专家检查", "read": "读模板资料", "brief": "读分镜简报", "direct": "提交分镜方案", "readDetails": "读模板资料", "materials": "读模板资料", "propose": "提交方案",
                     "revisePlan": "改一镜", "confirmPlan": "出预览", "confirmPreview": "出成片", "retryProposal": "重新提交方案",
                     "cancel": "停止制作"}
_KIND_ACTIONS = {"timeline.describe": "读工程", "timeline.lint": "体检", "timeline.source": "读模板字段",
                 "timeline.animation": "读动画", "timeline.captions": "读字幕", "timeline.dispatch": "改时间线",
                 "motion.template.adopt": "成片加入时间线", "motion.look": "看画面", "motion.demo.text": "体验 Demo 文案"}


_CAPTION_OPS = frozenset({"setCaptionText", "setCaptionWordTime", "setCaptionStyle"})
_DISPATCH_ACTIONS = {"replaceClipMedia": "换素材", "moveTrack": "排轨道"}


def _dispatch_action(plan: dict[str, Any]) -> str:
    """改时间线这一步按操作名说：全是字幕操作=改字幕(与撤销标签「修改字幕文字/样式」对上)，换素材，排轨道；其它=改时间线。"""
    ops = plan.get("ops")
    names = {str(op.get("name")) for op in ops if isinstance(op, dict)} if isinstance(ops, list) else set()
    if names and names <= _CAPTION_OPS:
        return "改字幕"
    if len(names) == 1 and next(iter(names)) in _DISPATCH_ACTIONS:
        return _DISPATCH_ACTIONS[next(iter(names))]
    return "改时间线"


def step_action(kind: str, plan: dict[str, Any]) -> str:
    """一步操作给用户看的动作名；简报(assistantBrief)与模板读取都归成「读」。"""
    if kind == "timeline.describe" and plan.get("assistantBrief"):
        return "读工程简报"
    if kind == "timeline.dispatch":
        return _dispatch_action(plan)
    if kind == "motion.template":
        request = plan.get("request")
        operation = request.get("operation") if isinstance(request, dict) else None
        return _TEMPLATE_ACTIONS.get(str(operation), "模板操作")
    return _KIND_ACTIONS.get(kind, kind)


def _assistant_error(text: str, op: str | None = None) -> str:
    """给助手的报错：时间线注册表的英文说成中文、去掉执行器包的前缀；「诊断：」之后的修改依据保留(助手要照着改方案)。
    `op`：这条报错所属的操作名(dispatch 的 results[].name)，前缀已被去掉时用它补上。"""
    text = re.sub(r"^Error invoking remote method '[^']+':\s*(?:Error:\s*)?", "", text or "")
    text = re.sub(r"^(?:Error:\s*)+", "", text)
    text = re.sub(r"Unknown timeline op:?\s*([A-Za-z]+)?", lambda m: f"阿杜不会「{m.group(1)}」这个操作" if m.group(1) else "阿杜不会这个操作", text)
    # 渲染端交回时可能已去掉「Timeline op X: 」前缀(r58)：两种写法都翻
    text = re.sub(r'(?:Timeline op (\w+):\s*)?missing required param "?(\w+)"?',
                  lambda m: f"{m.group(1) or op or ''} 缺少参数 {m.group(2)}".lstrip(), text)
    # 原子批次的包装前缀(r56：卡上出现「批次未提交：moveTrack: Error: Timeline op moveTrack: …」)
    text = re.sub(r"^批次未提交：\w+:\s*(?:Error:\s*)*", "", text)
    text = re.sub(r"^Timeline op \w+:\s*", "", text)
    return text


def _human_error(text: str, op: str | None = None) -> str:
    """与渲染端 directorMessage 同一规则：去掉 IPC 前缀，「诊断：」之后的原始 stderr 不给人看；
    时间线注册表的英文报错换成人话(r54 B3：卡上出现「Error: Unknown timeline op」)。"""
    return re.split(r"\s*诊断：", _assistant_error(text, op))[0].strip()


def _op_name(result: dict) -> str | None:
    name = result.get("name")
    return name if isinstance(name, str) and re.fullmatch(r"\w{1,40}", name) else None


def _notify() -> None:
    """/ws/events 唤醒信号(不带内容)：渲染端收到后自己读 manage/overview。"""
    try:
        from services.event_hub import hub as event_hub
        event_hub.emit({"type": "assistant-jobs", "ts": time.time()})
    except Exception:  # noqa: BLE001 — 遥测失败不影响派活
        pass


class AssistantGatewayHandler:
    def __init__(self, bridge: ProjectBridgeHandler, *, state_dir: Path | None = None) -> None:
        self._bridge = bridge
        self._lock = threading.Lock()
        self._state_dir = state_dir
        self._connections: dict[str, _Connection] = {}
        self._jobs: dict[str, _Job] = {}
        self._owned_ops: dict[str, str] = {}      # op_id → connection_id
        self._denied: set[str] = set()            # 本次运行内拒绝过的客户端(不反复打扰)
        # D2 改动排队：拿着改动锁的单(工单号，没开工单时 conn:<连接号>)、排队中的改动、已转交信箱的排队号 → 信箱 op
        self._writer: str | None = None
        self._writer_label = ""
        self._writer_last = 0.0
        self._queue: list[_Queued] = []
        self._forwarded: dict[str, str] = {}
        self._expired: dict[str, str] = {}
        self._approved: dict[str, dict[str, Any]] = self._load_approvals()
        self._receipt_lock = threading.Lock()
        self._expert_receipts: dict[str, dict[str, str]] = self._load_expert_receipts()

    def _load_expert_receipts(self) -> dict[str, dict[str, str]]:
        path = self._state_dir / "expert-request-receipts.json" if self._state_dir else None
        if path is None or not path.exists():
            return {}
        if path.is_symlink() or path.stat().st_size > 2 * 1024 * 1024:
            raise ValueError("专家操作回执索引无法安全读取")
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, dict) or raw.get("v") != 1 or not isinstance(raw.get("receipts"), dict):
            raise ValueError("专家操作回执索引无效；保留原文件，未重置付费请求记录")
        receipts = raw["receipts"]
        if len(receipts) > 4096 or any(not isinstance(key, str) or len(key) > 241 or not isinstance(value, dict)
            or set(value) != {"op_id", "fingerprint", "backend"}
            or not all(isinstance(value[field], str) for field in ("op_id", "fingerprint", "backend"))
            or not re.fullmatch(r"op-[0-9a-f]{6,40}", value["op_id"])
            or not re.fullmatch(r"[0-9a-f]{64}", value["fingerprint"]) for key, value in receipts.items()):
            raise ValueError("专家操作回执记录无效")
        return receipts

    def _save_expert_receipts(self) -> None:
        if self._state_dir is None:
            return
        # Serialize only receipt writes; never hold the shared gateway lock for filesystem IO.
        with self._receipt_lock:
            with self._lock:
                data = json.dumps({"v": 1, "receipts": self._expert_receipts}, ensure_ascii=False)
            self._state_dir.mkdir(parents=True, exist_ok=True)
            target = self._state_dir / "expert-request-receipts.json"
            temp = target.with_name(f".{target.name}.{uuid.uuid4().hex}.tmp")
            try:
                with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as output:
                    output.write(data)
                os.replace(temp, target)
            finally:
                temp.unlink(missing_ok=True)

    # ── 授权持久化 ────────────────────────────────────────────────────────
    def _approvals_path(self) -> Path | None:
        return self._state_dir / "approvals.json" if self._state_dir is not None else None

    def _load_approvals(self) -> dict[str, dict[str, Any]]:
        path = self._approvals_path()
        if path is None:
            return {}
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        clients = raw.get("clients") if isinstance(raw, dict) else None
        if not isinstance(clients, dict):
            return {}
        return {str(name): cast(dict[str, Any], entry) for name, entry in clients.items()
                if isinstance(entry, dict) and isinstance(name, str) and 0 < len(name) <= 120}

    def _save_approvals_locked(self) -> None:
        path = self._approvals_path()
        if path is None:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_name(f".approvals-{uuid.uuid4().hex}.json")
        temporary.write_text(json.dumps({"v": 1, "clients": self._approved}, ensure_ascii=False, indent=2),
                             encoding="utf-8")
        os.chmod(temporary, 0o600)
        os.replace(temporary, path)

    # ── 连接与授权 ────────────────────────────────────────────────────────
    def _gc_locked(self) -> None:
        cutoff = time.time() - _CONNECTION_TTL_SECONDS
        for key in [k for k, c in self._connections.items() if c.last_seen < cutoff]:
            del self._connections[key]
        while len(self._jobs) > _MAX_JOBS:
            del self._jobs[next(iter(self._jobs))]
        while len(self._owned_ops) > _MAX_OWNED_OPS:
            del self._owned_ops[next(iter(self._owned_ops))]

    @staticmethod
    def _is_paste(conn: _Connection) -> bool:
        return conn.client.startswith("paste:") and conn.connection_id.startswith("paste-")

    def _state_locked(self, conn: _Connection) -> str:
        if conn.client in self._approved or self._is_paste(conn):
            return "approved"
        if conn.client in self._denied:
            return "denied"
        return "pending"

    def hello(self, *, connection_id: str, client: str, version: str = "") -> dict[str, Any]:
        if not _ID.fullmatch(connection_id):
            raise HTTPError(422, "connection_id 格式无效")
        name = _clean_text(client, 120) or "unknown"
        if connection_id.startswith("paste-") or name.lower().startswith("paste:"):
            raise HTTPError(422, "这个连接名保留给阿杜的粘贴派活，请换一个")
        with self._lock:
            self._gc_locked()
            conn = self._connections.get(connection_id)
            now = time.time()
            if conn is None:
                if len(self._connections) >= _MAX_CONNECTIONS:
                    raise HTTPError(429, "连接的助手过多，请关闭不用的助手后重试")
                conn = _Connection(connection_id=connection_id, client=name, version=_clean_text(version, 60),
                                   label=client_label(name), created_at=now, last_seen=now)
                self._connections[connection_id] = conn
            elif conn.client != name:
                raise HTTPError(409, "同一连接不能更换助手身份")
            conn.last_seen = now
            state = self._state_locked(conn)
            label = conn.label
        return self._hello_view(state, label)

    @staticmethod
    def _hello_view(state: str, label: str) -> dict[str, Any]:
        messages = {
            "approved": f"已连接阿杜，{label} 可以派活了。",
            "pending": f"请到阿杜桌面版点「允许」，让 {label} 给阿杜派活。允许后重试同一请求。",
            "denied": f"用户在阿杜里拒绝了 {label}。如需重新连接，请让用户在阿杜的 设置 → 助手接入 里点「撤销拒绝」(或重启阿杜)后重试。",
        }
        return {"status": state, "label": label, "contract": CONTRACT_VERSION, "message": messages[state]}

    def _require_approved(self, connection_id: str) -> _Connection:
        with self._lock:
            conn = self._connections.get(connection_id)
            if conn is None:
                raise HTTPError(409, "助手连接已过期，请重新连接(重新开始会话即可)")
            conn.last_seen = time.time()
            state = self._state_locked(conn)
            if state != "approved":
                raise HTTPError(403, self._hello_view(state, conn.label)["message"], extra={"approval": state})
            return conn

    # ── 工单 ──────────────────────────────────────────────────────────────
    def job_start(self, *, connection_id: str, title: str) -> dict[str, Any]:
        conn = self._require_approved(connection_id)
        text = _clean_text(title, 200)
        if not text:
            raise HTTPError(422, "工单需要一句话标题(要阿杜做什么)")
        now = time.time()
        job = _Job(job_id=f"job-{uuid.uuid4().hex[:10]}", connection_id=connection_id, client=conn.client,
                   label=conn.label, title=text, created_at=now, last_activity=now)
        with self._lock:
            self._jobs[job.job_id] = job
            conn.activity, conn.last_activity = f"接单：{text}", now
            self._gc_locked()
        _notify()
        return {"job_id": job.job_id, "title": text, "status": job.status}

    def _owned_job(self, connection_id: str, job_id: str) -> _Job:
        job = self._jobs.get(job_id)
        if job is None:   # 工单只在内存里：阿杜重启(或很早的单被清掉)后旧单作废
            raise HTTPError(404, "阿杜刚重启过，旧工单已作废：请重新开一张工单(adudir_job_start)再接着做")
        if job.connection_id != connection_id:
            raise HTTPError(404, "这张工单不属于当前助手")
        if job.status == "closed":
            raise HTTPError(409, "用户已在阿杜里停下/关掉这张工单；先问用户，需要继续再重新开一张")
        return job

    def job_report(self, *, connection_id: str, job_id: str, summary: str,
                   needs: list[str] | None = None) -> dict[str, Any]:
        conn = self._require_approved(connection_id)
        text = _clean_text(summary)
        if not text:
            raise HTTPError(422, "交差需要写明做了什么")
        wanted = [item for item in (_clean_text(n, 300) for n in (needs or [])[:8]) if item]
        with self._lock:
            job = self._owned_job(connection_id, job_id)
            job.status, job.summary, job.needs, job.delivered_at = "delivered", text, wanted, time.time()
            self._release_job_locked(job.job_id)
            job.last_activity = job.delivered_at
            conn.activity, conn.last_activity = f"交差：{job.title}", job.delivered_at
            receipt = self._job_view(job)
        _notify()
        try:
            self._bridge.submit(kind="assistant.report", project="",
                                plan={"assistant": self._stamp(conn, job), "report": {"summary": text, "needs": wanted,
                                      "opCount": len(receipt["ops"])}},
                                note=f"{conn.label} 交差：{job.title}")
        except HTTPError:
            pass  # 回执已记录；界面提示失败不影响助手侧
        return receipt

    @staticmethod
    def _job_status(job: _Job, now: float) -> str:
        if job.status == "working" and now - job.last_activity > _SHELVE_AFTER_SECONDS:
            return "shelved"
        return job.status

    @classmethod
    def _job_view(cls, job: _Job, now: float | None = None) -> dict[str, Any]:
        return {"job_id": job.job_id, "client": job.label, "title": job.title,
                "paste": job.connection_id.startswith("paste-"),
                "status": cls._job_status(job, now if now is not None else time.time()),
                "ops": list(job.ops), "summary": job.summary, "needs": list(job.needs),
                "created_at": job.created_at, "delivered_at": job.delivered_at, "last_activity": job.last_activity,
                "step_count": job.step_total, "steps": cls._step_groups(job.steps)[-20:]}

    @staticmethod
    def _step_groups(steps: list[_Step]) -> list[dict[str, Any]]:
        """连续相同(动作与结果都一样、都没出错)的步骤合成一条，带 count(r54：template_brief 10 秒连发 50 次「读模板资料」)。"""
        groups: list[dict[str, Any]] = []
        for st in steps:
            last = groups[-1] if groups else None
            if last and last["action"] == st.action and last["status"] == st.status and not st.error and "error" not in last:
                last.update(op_id=st.op_id, at=st.at, count=last["count"] + 1)
                continue
            groups.append({"op_id": st.op_id, "action": st.action, "at": st.at, "status": st.status, "count": 1,
                           **({"error": st.error} if st.error else {})})
        return groups

    def _stamp(self, conn: _Connection, job: _Job | None) -> dict[str, Any]:
        # 用户 11-11：用户允许时勾了「以后默认同意」，章上写明，阿杜就不再逐项确认它的大改动
        trusted = bool(self._approved.get(conn.client, {}).get("trusted"))
        return {"connectionId": conn.connection_id, "client": conn.client, "label": conn.label,
                **({"trusted": True} if trusted else {}),
                **({"jobId": job.job_id, "jobTitle": job.title} if job else {})}

    # ── 操作 ──────────────────────────────────────────────────────────────
    def submit(self, *, connection_id: str, kind: str, plan: dict[str, Any] | None, note: str = "",
               project: str = "", job_id: str = "", action: str = "") -> dict[str, Any]:
        conn = self._require_approved(connection_id)
        if kind not in _AGENT_KINDS:
            raise HTTPError(403, f"助手不能投递 {kind}；可用：{', '.join(sorted(_AGENT_KINDS))}")
        body: dict[str, Any] = dict(plan or {})
        body.pop("assistant", None)
        body.pop("agentOrigin", None)   # 外部助手没有托管来源签名；走保守的宿主编辑路径
        expert_identity: str | None = None
        expert_fingerprint = ""
        if kind in ("motion.template", "motion.template.adopt"):
            request = body.get("request") if kind == "motion.template" else {"operation": "read"}
            if not isinstance(request, dict) or cast(dict[str, Any], request).get("operation") not in _TEMPLATE_OPERATIONS:
                raise HTTPError(403, f"模板只开放 {', '.join(sorted(_TEMPLATE_OPERATIONS))}；relink 等操作请用户在阿杜里做。")
            session = body.get("sessionId")
            if session is not None and (not isinstance(session, str) or not _ID.fullmatch(session)):
                raise HTTPError(422, "sessionId 格式无效")
            if request.get("operation") in {"compose", "revise", "review"}:
                if project:
                    raise HTTPError(403, "专家操作只允许当前已授权工程，不能指定project")
                if set(body) - {"request", "sessionId"} or set(request) - {"operation", "requestId", "input"}:
                    raise HTTPError(422, "专家操作含未开放字段；聊天确认和预算不能替代界面确认")
                rid, params = request.get("requestId"), request.get("input")
                if not isinstance(rid, str) or not _ID.fullmatch(rid) or not isinstance(params, dict):
                    raise HTTPError(422, "专家操作需要稳定requestId和input对象")
                allowed = {"compose": {"goal", "quality", "opener", "dry_run"}, "revise": {"instruction", "target_beat_id", "locked_beat_ids", "dry_run", "operation", "scope", "clock_mode", "new_duration_ms", "move_to_index", "replace_with_asset", "replace_with_evidence_id", "visual"}, "review": {"round", "frame_refs", "user_note", "dry_run"}}[request["operation"]]
                if set(params) - allowed or len(json.dumps(params).encode()) > 16384:
                    raise HTTPError(422, "专家操作参数超出开放范围")
                expert_identity = f"{connection_id}/{rid}"
                expert_fingerprint = hashlib.sha256(json.dumps({"request": request, "sessionId": session}, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        if kind == "motion.demo.text":
            if body and (not project or set(body) != {"text", "revision"} or
                    not isinstance(body["text"], str) or not 1 <= len(body["text"]) <= 400 or
                    not isinstance(body["revision"], str) or not 1 <= len(body["revision"]) <= 150):
                raise HTTPError(422, "请提供当前演示工程 ID，修改文案时同时提供 text 和读取返回的 revision")
        if kind == "motion.look":
            times, previews = body.get("times") or [], body.get("previews") or []
            if (not isinstance(times, list) or not isinstance(previews, list)
                    or not all(isinstance(t, (int, float)) and not isinstance(t, bool) and 0 <= t <= 86400 for t in times)
                    or not all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < 64 for i in previews)):
                raise HTTPError(422, "look 需要 times=[节目秒…] 和/或 previews=[预览序号…]")
            if not 1 <= len(times) + len(previews) <= _LOOK_MAX:
                raise HTTPError(422, f"一次看 1–{_LOOK_MAX} 张画面")
            body = {"times": [float(t) for t in times], "previews": list(previews)}
        if project and not _ID.fullmatch(project):
            raise HTTPError(422, "project 只能是工程 ID；助手只能操作当前打开的工程")
        write = is_write_op(kind, body)
        if write:
            self._bridge.validate(kind, body)   # 参数不对当场 422，不进队列(转交时才发现就晚了)
        key = job_id or f"conn:{connection_id}"
        now = time.time()
        with self._lock:
            job = self._owned_job(connection_id, job_id) if job_id else None
            if expert_identity:
                receipt = self._expert_receipts.get(expert_identity)
                if receipt:
                    if receipt["fingerprint"] != expert_fingerprint:
                        raise HTTPError(409, "同一request_id不能提交不同的专家操作；请先查询原op_id")
                    return {"op_id": receipt["op_id"], "backend_instance_id": receipt["backend"], "replayed": True, "stale": receipt["backend"] != BACKEND_INSTANCE_ID}
                if len(self._expert_receipts) >= 4096:
                    raise HTTPError(429, "专家操作回执索引已满；未提交新付费操作")
            body["assistant"] = self._stamp(conn, job)
            action = _clean_text(action, 40) or step_action(kind, body)
            note_text = _clean_text(note, 300) or (job.title if job else "")
            self._pump_locked(now)
            # 别人拿着改动锁，或自己已有改动在排队(保持先后)：先留在入口里
            queued = write and (self._writer not in (None, key) or any(item.job_id == job_id and item.connection_id == connection_id for item in self._queue))
            if write and not queued:
                self._writer, self._writer_label, self._writer_last = key, conn.label, now
            if queued:
                op_id = f"op-{uuid.uuid4().hex[:12]}"
                self._queue.append(_Queued(op_id=op_id, connection_id=connection_id, job_id=job_id, label=conn.label,
                                           kind=kind, plan=body, note=note_text, project=project, at=now))
                self._record_step_locked(conn, job, op_id, kind, action, now, status="queued")
                ahead = self._writer_label
            else:
                submitted = self._bridge.submit(kind=kind, project=project, plan=body, note=note_text)
                self._record_step_locked(conn, job, submitted.op_id, kind, action, now)
            if expert_identity:
                self._expert_receipts[expert_identity] = {"op_id": op_id if queued else submitted.op_id, "fingerprint": expert_fingerprint, "backend": BACKEND_INSTANCE_ID}
            self._gc_locked()
        if expert_identity:
            self._save_expert_receipts()
        _notify()
        if queued:
            return {"op_id": op_id, "backend_instance_id": BACKEND_INSTANCE_ID,
                    "queued": {"ahead": ahead, "message": self._queue_message(ahead)}}
        return {"op_id": submitted.op_id, "backend_instance_id": submitted.backend_instance_id}

    def _record_step_locked(self, conn: _Connection, job: _Job | None, op_id: str, kind: str, action: str, now: float,
                            status: str = "running") -> None:
        self._owned_ops[op_id] = conn.connection_id
        conn.activity, conn.last_activity = action, now
        if job is not None:
            if kind == "timeline.dispatch":
                job.ops.append(op_id)
            job.steps.append(_Step(op_id=op_id, action=action, at=now, status=status))
            job.step_total += 1
            del job.steps[:-_MAX_STEPS]
            job.last_activity = now

    # ── D2 改动排队 ───────────────────────────────────────────────────────
    @staticmethod
    def _queue_message(ahead: str) -> str:
        return f"排队中：前面是 {ahead} 的单在改，这一步会在它交差或停下后自动执行；照常查询结果即可，不要重复提交。"

    def _writer_free_locked(self, now: float) -> bool:
        if self._writer is None:
            return True
        if self._writer.startswith("conn:"):
            return now - self._writer_last > _JOBLESS_WRITE_IDLE_SECONDS
        job = self._jobs.get(self._writer)
        return job is None or job.status in ("delivered", "closed") or self._job_status(job, now) == "shelved"

    def _pump_locked(self, now: float) -> bool:
        """放锁、过期、把下一张单的排队改动按先后交给信箱。返回是否有变化。

        锁的顺序：先 gateway(self._lock)、再 bridge 自己的锁(bridge.submit 只动内存信箱、无 IO)；
        bridge 绝不能反过来调用 gateway，否则会死锁。
        转交失败不往外抛(触发推进的可能是别的助手的 op_status 或工作台的 overview)：
        409(renderer 离线 / 多个) 与 429(信箱满)留在队头，下次推进重试(排队 10 分钟超时兜底)；
        其它错误记为「转交时失败」，这一步不执行，同一单的下一项照常转交。
        """
        changed = False
        for item in [item for item in self._queue if now - item.at > _QUEUE_TIMEOUT_SECONDS]:
            self._queue.remove(item)
            self._expired[item.op_id] = (f"排队超过 10 分钟没轮到(前面 {self._writer_label or '别的助手'} 的单还没交差)，这一步没有执行；"
                                         "这张单先搁置，等它交差后请重新提交。")
            self._mark_step_locked(item.op_id, "error", "排队超过 10 分钟，没有执行")
            changed = True
        if self._writer is not None and self._writer_free_locked(now):
            self._writer, self._writer_label = None, ""
            changed = True
        if self._writer is None and self._queue:
            head = self._queue[0]
            self._writer = head.job_id or f"conn:{head.connection_id}"
            self._writer_label, self._writer_last = head.label, now
            changed = True
        if self._writer is not None:   # 持锁那张单的排队项(含上次 409/429 没转交成的)
            key = self._writer
            for item in [item for item in self._queue if (item.job_id or f"conn:{item.connection_id}") == key]:
                try:
                    submitted = self._bridge.submit(kind=item.kind, project=item.project, plan=item.plan, note=item.note)
                except HTTPError as exc:
                    if exc.status_code in (409, 429):
                        break   # 留在队头，下次推进再转交
                    self._queue.remove(item)
                    reason = _human_error(str(exc.detail))
                    self._expired[item.op_id] = f"转交时失败：{reason}，这一步没有执行。"
                    self._mark_step_locked(item.op_id, "error", _clean_text(f"转交时失败：{reason}", 200))
                    continue
                self._queue.remove(item)
                self._forwarded[item.op_id] = submitted.op_id
                self._mark_step_locked(item.op_id, "running", "")
                changed = True
        while len(self._expired) > _MAX_OWNED_OPS:
            del self._expired[next(iter(self._expired))]
        return changed

    def _mark_step_locked(self, op_id: str, status: str, error: str) -> None:
        for job in self._jobs.values():
            for st in job.steps:
                if st.op_id == op_id:
                    st.status, st.error = status, error

    def _release_job_locked(self, job_id: str) -> None:
        """交差、停下、关单：放锁，并丢掉这张单还在排队的改动。"""
        if self._writer == job_id:
            self._writer, self._writer_label = None, ""
        for item in [item for item in self._queue if item.job_id == job_id]:
            self._queue.remove(item)
            self._expired[item.op_id] = "这张单已交差或被停下，排队中的这一步没有执行。"
            self._mark_step_locked(item.op_id, "error", "单已结束，没有执行")
        self._pump_locked(time.time())

    def op_status(self, *, connection_id: str, op_id: str) -> dict[str, Any]:
        self._require_approved(connection_id)
        with self._lock:
            owner = self._owned_ops.get(op_id)
            if owner != connection_id:
                raise HTTPError(404, "操作不存在或不属于当前助手")
            pumped = self._pump_locked(time.time())
            expired = self._expired.get(op_id)
            waiting = next((item for item in self._queue if item.op_id == op_id), None)
            ahead = self._writer_label
            real = self._forwarded.get(op_id, op_id)
        if pumped:
            _notify()
        if expired:
            return {"op_id": op_id, "status": "error", "data": None, "error": expired,
                    "backend_instance_id": BACKEND_INSTANCE_ID, "claimed_by": None}
        if waiting:
            return {"op_id": op_id, "status": "pending", "data": None, "error": "", "backend_instance_id": BACKEND_INSTANCE_ID,
                    "claimed_by": None, "queued": {"ahead": ahead, "message": self._queue_message(ahead)}}
        status = self._bridge.get_status(real)
        if status.status != "pending":
            changed = False
            outcome, why = self._step_outcome(status.status, status.data, status.error)
            with self._lock:
                for job in self._jobs.values():
                    for st in job.steps:
                        if st.op_id == op_id and st.status == "running":
                            st.status, st.error = outcome, why
                            job.last_activity, changed = time.time(), True
            if changed:
                _notify()
        reply = status.model_dump()
        # 给助手的结果也说中文(r57：卡上已是中文，MCP 回给助手的还是「Unknown timeline op: fooBar」)
        if reply.get("error"):
            reply["error"] = _assistant_error(str(reply["error"]))
        data = reply.get("data")
        if isinstance(data, dict) and isinstance(data.get("results"), list):
            data["results"] = [{**r, "error": _assistant_error(str(r["error"]), _op_name(r))} if isinstance(r, dict) and r.get("error") else r for r in data["results"]]
        return {**reply, "op_id": op_id}

    @staticmethod
    def _step_outcome(status: str, data: Any, error: str) -> tuple[str, str]:
        """一步的结果：ok / error，或 noop——执行了但一处也没改到(时间线操作 applied=0，例如锁定轨上的片段)。"""
        if status != "done":
            if "拒绝了这批大改动" in (error or ""):     # 给助手的原话不变；卡上写给人看
                return "error", "这是大改动，你选了不要"
            return "error", _clean_text(_human_error(error), 200)
        if isinstance(data, dict) and data.get("applied") == 0:
            results = data.get("results")
            reasons = [(str(r.get("error")), _op_name(r)) for r in results if isinstance(r, dict) and r.get("error")] if isinstance(results, list) else []
            said = data.get("noChange")   # 渲染端写好的原因(锁定轨等)
            return "noop", _clean_text(_human_error(*reasons[0]) if reasons else str(said or ""), 200)
        return "ok", ""

    # ── App 管理(主令牌) ─────────────────────────────────────────────────
    def _settle_running_locked(self) -> bool:
        """还在「进行中」的步骤去信箱里查一次结果并回填(助手不再查 op 状态时，卡上也不会一直停在「… 改时间线」；r56)。
        锁的顺序同 _pump_locked：先 gateway 再 bridge(get_status 只读内存信箱)。"""
        changed = False
        for job in self._jobs.values():
            for st in job.steps:
                if st.status != "running":
                    continue
                try:
                    status = self._bridge.get_status(self._forwarded.get(st.op_id, st.op_id))
                except HTTPError:
                    continue   # 信箱里已清理：留给助手查询时说明
                if status.status == "pending":
                    continue
                st.status, st.error = self._step_outcome(status.status, status.data, status.error)
                job.last_activity, changed = time.time(), True
        return changed

    def overview(self) -> dict[str, Any]:
        with self._lock:
            self._gc_locked()
            now = time.time()
            pumped = self._pump_locked(now)
            pumped = self._settle_running_locked() or pumped
            queued_jobs = {item.job_id for item in self._queue if item.job_id}
            writer_job = self._writer if self._writer and not self._writer.startswith("conn:") else None
            connections = [{"connection_id": c.connection_id, "client": c.client, "label": c.label,
                            "version": c.version, "last_seen": c.last_seen,
                            "active": now - c.last_seen <= _ACTIVE_WITHIN_SECONDS,
                            "activity": c.activity, "last_activity": c.last_activity,
                            "paste": self._is_paste(c),
                            "status": ("approved" if c.client in self._approved or self._is_paste(c) else
                                       "denied" if c.client in self._denied else "pending")}
                           for c in self._connections.values()]
            approved = [{"client": name, "label": str(entry.get("label") or client_label(name)),
                         "approved_at": entry.get("approved_at"), **({"trusted": True} if entry.get("trusted") else {})}
                        for name, entry in self._approved.items()]
            jobs = [{**self._job_view(job, now), **({"queued_behind": self._writer_label} if job.job_id in queued_jobs else {})}
                    for job in list(self._jobs.values())[-30:] if job.status != "closed"]
            writer = {"job_id": writer_job, "label": self._writer_label} if self._writer else None
        if pumped:
            _notify()
        return {"contract": CONTRACT_VERSION, "connections": connections, "approved": approved,
                "denied": sorted(self._denied), "jobs": jobs, "writer": writer}

    def pending_approvals(self) -> dict[str, Any]:
        """主进程轮询：等待用户决定的助手(按客户端去重，最近活跃的在前)。"""
        with self._lock:
            self._gc_locked()
            seen: dict[str, dict[str, Any]] = {}
            for conn in sorted(self._connections.values(), key=lambda c: -c.last_seen):
                if (conn.client in self._approved or conn.client in self._denied or conn.client in seen
                        or self._is_paste(conn)):
                    continue
                seen[conn.client] = {"client": conn.client, "label": conn.label, "version": conn.version,
                                     "first_seen": conn.created_at}
        return {"pending": list(seen.values())}

    def decide(self, client: str, approved: bool, *, trusted: bool = False) -> dict[str, Any]:
        """主进程弹窗后的用户决定。只接受当前确有连接在等的客户端，防止预先批准任意名字。
        trusted：用户勾了「以后默认同意这个助手的操作」(只随允许一起记下；移除授权时一起去掉)。"""
        with self._lock:
            waiting = any(c.client == client for c in self._connections.values())
            if not waiting:
                raise HTTPError(404, "没有这个助手在等待连接")
            if approved:
                label = next(c.label for c in self._connections.values() if c.client == client)
                self._approved[client] = {"label": label, "approved_at": time.time(), **({"trusted": True} if trusted else {})}
                self._denied.discard(client)
                self._save_approvals_locked()
            else:
                self._denied.add(client)
        return {"ok": True, "status": "approved" if approved else "denied"}

    def close_job(self, job_id: str) -> dict[str, Any]:
        """用户在工作台关掉一张工单：已交差/已搁置的收起；进行中的「停下这单」(正在执行的那一步照常完成，
        之后助手再用这张单会被告知已停下，需要时重新开一张)。"""
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                raise HTTPError(404, "工单不存在")
            job.status = "closed"
            self._release_job_locked(job_id)
        _notify()
        return {"ok": True}

    # ── 粘贴派活(主令牌，App 代为投递) ───────────────────────────────────
    def paste_job_start(self, *, assistant: str, title: str) -> dict[str, Any]:
        label = _PASTE_ASSISTANTS.get(assistant)
        if label is None:
            raise HTTPError(422, f"粘贴派活只认：{', '.join(_PASTE_ASSISTANTS)}")
        connection_id, now = f"paste-{assistant}", time.time()
        with self._lock:
            conn = self._connections.get(connection_id)
            if conn is None:   # 每个聊天助手一条，最多 7 条，不占外部助手的连接上限
                conn = _Connection(connection_id=connection_id, client=f"paste:{assistant}", version="粘贴",
                                   label=label, created_at=now, last_seen=now)
                self._connections[connection_id] = conn
            conn.last_seen = now
        job = self.job_start(connection_id=connection_id, title=title)
        return {**job, "connection_id": connection_id, "label": label}

    @staticmethod
    def _paste_connection(connection_id: str) -> str:
        if not _PASTE_CONNECTION.fullmatch(connection_id or ""):
            raise HTTPError(422, "不是粘贴派活的连接")
        return connection_id

    def paste_submit(self, *, connection_id: str, job_id: str, kind: str, plan: dict[str, Any] | None,
                     note: str = "", project: str = "", action: str = "") -> dict[str, Any]:
        self._paste_connection(connection_id)
        if kind not in _PASTE_KINDS:
            raise HTTPError(403, "粘贴的指令只能读/改时间线")
        if not job_id:
            raise HTTPError(422, "粘贴派活需要工单")
        return self.submit(connection_id=connection_id, kind=kind, plan=plan, note=note, project=project,
                           job_id=job_id, action=action)

    def paste_status(self, *, connection_id: str, op_id: str) -> dict[str, Any]:
        return self.op_status(connection_id=self._paste_connection(connection_id), op_id=op_id)

    def paste_report(self, *, connection_id: str, job_id: str, summary: str,
                     needs: list[str] | None = None) -> dict[str, Any]:
        return self.job_report(connection_id=self._paste_connection(connection_id), job_id=job_id,
                               summary=summary, needs=needs)

    def forget(self, client: str) -> dict[str, Any]:
        with self._lock:
            removed = self._approved.pop(client, None) is not None
            self._denied.discard(client)
            if removed:
                self._save_approvals_locked()
        return {"ok": True, "removed": removed}
