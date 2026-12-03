"""Pydantic request/response models for adudir_server."""

from __future__ import annotations

from typing import Literal, TypeAlias
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

NonEmptyPrompt = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
JsonObject: TypeAlias = dict[str, object]


# ============================================================
# Response Models
# ============================================================


class CloudCapabilityError(BaseModel):
    code: str
    message: str


class CloudCapabilitiesHealth(BaseModel):
    status: str
    credential_source: str
    error: CloudCapabilityError | None = None


class HealthResponse(BaseModel):
    status: str
    backend_instance_id: str
    owner_desktop_instance_id: str | None = None
    cloud_capabilities: CloudCapabilitiesHealth


class OptimizePromptRequest(BaseModel):
    text: NonEmptyPrompt
    mode: Literal["polish"] = "polish"
    model: str = "gpt-5.6-sol"
    # Optional optimization direction. Empty → auto-polish (tighten,
    # cinematic, preserve meaning) driven by the ``context`` hint.
    instruction: str = ""
    # Optional free-form context about where the prompt is used, e.g.
    # "image generation" / "video generation" / "storyboard shot". Helps the
    # LLM tailor the optimization to the downstream task.
    context: str = ""


class OptimizePromptResponse(BaseModel):
    optimized: str


# ── 阿杜导演 live bridge(外部 agent ⇄ 运行中 app 的打磨信箱)────────────────────
# 任意 JSON 载荷(popcut 工程 / 改动清单)。后端不持久化短剧工程,只做信箱中转 +
# 无状态 lint/apply 计算;真正的提交由 renderer 写回 ProjectContext。
BridgeJson: TypeAlias = dict[str, object]

BridgeOpKind: TypeAlias = Literal[
    "dump", "plan", "workspace.open", "workspace.close", "workspace.status", "workspace.list", "workspace.import", "workspace.export",
    "workspace.create", "workspace.import_media", "workspace.trash",
    # 短剧逐镜生产：describe-shot 只读最终提交规格；generate-one 复用
    # ScreenplayVideoGen 的真实提交/轮询/工程回写通路，一次只准一镜。
    "screenplay.video.describe-shot", "screenplay.video.generate-one",
    # P3 — agent 直驱剪辑时间线(renderer 执行端 = FinishingStudio dispatchOp 管道):
    #   timeline.describe = 结构化摘要;timeline.lint = 体检;
    #   timeline.dispatch = 应用 op 批次(载荷复用 plan 字段:{"ops": [{name, params}, …]})
    "timeline.describe", "timeline.lint", "timeline.source", "timeline.animation", "timeline.captions", "timeline.dispatch", "motion.template",
    # adudir_rough_cut：read/preview 只读；apply 是一步可撤销的时间线修改(写操作)
    "timeline.roughcut", "timeline.roughcut.apply",
    # 阿杜接活：仅由 assistant_gateway 内部投递(交差回执)，外部助手不能直接投递。
    "assistant.report",
    # 阿杜接活：外部助手请阿杜把模板成片加入时间线(渲染端复用 adoptTemplateFilm；替换已有成片先确认)。
    "motion.template.adopt",
    # 阿杜接活：外部助手看画面(时间线截帧/模板预览帧，渲染端缩到 1024 内，不暴露路径)。
    "motion.look", "motion.demo.text",
]
BridgeOpStatus: TypeAlias = Literal["pending", "done", "error"]


# ── Agent 驾驶模式(CLI 接管期间界面上锁 + 实时进度可视化)──────────────────────
# CLI begin 开会话 → 界面进「Claude 正在操作」接管态(可见不可点)→ CLI 逐步
# progress 上报(心跳)→ end 交还控制权。心跳断了自动解锁,用户也可强制接管。


class AgentSessionEntry(BaseModel):
    t: float                                  # POSIX 秒
    message: str
    level: Literal["info", "ok", "fail"] = "info"


class AgentSessionBeginRequest(BaseModel):
    note: str = ""                            # 显示给用户的一句话(这次要干嘛)
    project: str = ""                         # 相关工程 id/名(空=全局)


class AgentSessionBeginResponse(BaseModel):
    session_id: str


class AgentSessionProgressRequest(BaseModel):
    session_id: str
    message: str = ""                         # 空 message = 纯心跳
    level: Literal["info", "ok", "fail"] = "info"


class AgentSessionEndRequest(BaseModel):
    session_id: str
    summary: str = ""                         # 交还时给用户看的总结


class AgentSessionCurrentResponse(BaseModel):
    active: bool
    session_id: str = ""
    note: str = ""
    project: str = ""
    started_at: float = 0.0
    entries: list[AgentSessionEntry] = []
    # 最近一次结束的会话(renderer 检测 active→false 边沿时取总结弹 toast)
    last_ended_summary: str = ""
    last_ended_at: float = 0.0


class BridgeOpSubmitRequest(BaseModel):
    """agent 投递一个操作；视频逐镜操作的 plan 至少带 shot_id。"""
    kind: BridgeOpKind
    project: str = ""               # 工程名或 id;空 = 当前打开的工程
    plan: BridgeJson | None = None  # kind=plan 时必填(polish_plan 契约 version=1)
    note: str = ""                  # 显示给用户的一句话(toast 文案)
    target_desktop_instance_id: str = ""
    target_renderer_instance_id: str = ""


class BridgeOpSubmitResponse(BaseModel):
    op_id: str
    backend_instance_id: str


class BridgeOpPayload(BaseModel):
    op_id: str
    kind: BridgeOpKind
    project: str = ""
    plan: BridgeJson | None = None
    note: str = ""
    created_at: float
    target_desktop_instance_id: str = ""
    target_renderer_instance_id: str = ""


class BridgePendingResponse(BaseModel):
    ops: list[BridgeOpPayload]
    backend_instance_id: str


class BridgeResultRequest(BaseModel):
    """renderer 回填操作结果(dump → data=popcut;plan → data=应用统计+lint)。"""
    status: Literal["ok", "error"]
    data: BridgeJson | None = None
    error: str = ""
    desktop_instance_id: str = ""
    renderer_instance_id: str = ""


class BridgeClaimIdentity(BaseModel):
    desktop_instance_id: str
    renderer_instance_id: str


class BridgeOpStatusResponse(BaseModel):
    op_id: str
    status: BridgeOpStatus
    data: BridgeJson | None = None
    error: str = ""
    backend_instance_id: str
    claimed_by: BridgeClaimIdentity | None = None


class BridgeApplyRequest(BaseModel):
    """renderer 请求无状态计算:popcut+plan → 校验/应用/lint 后的新 popcut。"""
    popcut: BridgeJson
    plan: BridgeJson


class BridgeApplyResponse(BaseModel):
    popcut: BridgeJson
    applied: BridgeJson
    warnings: list[str]
    lint: BridgeJson


class BridgeLintRequest(BaseModel):
    popcut: BridgeJson


class BridgeLintResponse(BaseModel):
    lint: BridgeJson


class StatusResponse(BaseModel):
    status: str


class ErrorResponse(BaseModel):
    error: str
    message: str | None = None


# ============================================================
# Request Models
# ============================================================


class ActiveTaskItem(BaseModel):
    """One in-flight async task for the global 「进行中」panel.

    Frontend joins ``project_id`` against its own ProjectContext to render
    project name + type. ``kind`` drives the localized task label.
    ``progress`` is 0-1 when known (null for external APIs that don't
    report it). ``eta_seconds`` is a heuristic estimate, not a promise.
    """
    task_id: str
    project_id: str
    kind: str                    # "screenplay_video" | (future) "image" | "tts" | ...
    shot_id: str = ""
    model: str = ""
    provider: str = ""
    duration_sec: int = 0
    progress: float | None = None
    started_at: float = 0.0
    eta_seconds: int = 0


def _default_active_tasks() -> list[ActiveTaskItem]:
    return []


class ActiveTasksResponse(BaseModel):
    tasks: list[ActiveTaskItem] = Field(default_factory=_default_active_tasks)


class RecentTaskItem(BaseModel):
    """S5 任务中心:一条已完结(done/error)的异步任务,近 24h 内。"""

    task_id: str
    project_id: str
    kind: str
    shot_id: str = ""
    model: str = ""
    status: str = "done"         # "done" | "error"
    error: str = ""
    finished_at: float = 0.0


def _default_recent_tasks() -> list[RecentTaskItem]:
    return []


class RecentTasksResponse(BaseModel):
    tasks: list[RecentTaskItem] = Field(default_factory=_default_recent_tasks)


