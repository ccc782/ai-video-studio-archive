"""v2.1 §8 — ProductionRun cross-project state model.

跨工程产品架构层（Codex 提取自 bilibili/carocut 的 Multi-Agent 工作流
思想并入）。**不**引入 OpenCode SDK 运行时，只复制其"协议和分工"：把
"AI 视频制作"做成一套可追踪、可恢复、可增量修改的统一协议。

适用范围：所有 ProjectType（voiceover / screenplay / vlog / video-editing /
translation / commerce）。每个 project 可有多个 ProductionRun（full /
incremental / resume / review 模式各算一次 Run）。

存储约定（与 vlog_state / voiceover_state 一致）：
  <projects_root>/<project_id>/production_runs/<run_id>/run.json
  ↳ dataclass + asdict 持久化，单 Run 单 JSON。Handler 内存 dict +
    boot 时重建。

镜像：``frontend/types/project.ts`` 的 ProductionRun / ProductionStep /
ProductionArtifact / Amendment / RevisionRequest / UserDecision。**改字段
前后端必须同步**。

设计选择（关键不变量）：
  • Step 间用 ``dependsOn`` 显式声明依赖图，Amendment 重跑按图算受影响链
    （不是全量重做）。
  • Artifact 用 ``producer`` + ``provenance`` 自描述来源；下游靠 ``usedBy``
    反向追溯。
  • Revision 字段每次 commit operation +1，配合 Amendment.baseRevision 实
    现异步 AI 任务的 Revision Guard（不一致进 merge 而非覆盖用户改动）。
  • ``status: blocked`` 表示等用户决策（如选 visual_intent / 接受字幕），
    与 ``failed`` 区分。
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal

# ── Literal enums (mirror frontend) ───────────────────────────────────────

ProductionMode = Literal["full", "incremental", "resume", "review"]
ProductionStatus = Literal["pending", "running", "blocked", "failed", "done"]

ProductionArtifactType = Literal[
    "memo", "resources", "script", "storyboard", "timeline",
    "subtitle", "voice", "bgm", "sfx", "lottie-plan",
    "remotion-project", "preview", "render",
]
ProductionArtifactSource = Literal[
    "user", "ai", "generated", "retrieved", "rendered",
]
ProductionArtifactStatus = Literal[
    "draft", "approved", "superseded", "error",
]

AmendmentKind = Literal[
    "bgm.replace", "bgm.duck-adjust",
    "duration.shrink", "duration.extend",
    "shot.replace-visual", "shot.delete", "shot.regen",
    "subtitle.restyle", "subtitle.translate",
    "sfx.add", "sfx.remove",
    "tempo.change", "mood.change",
    "free-form",
]

ProjectTypeStr = Literal[
    "motion",
    "ai-project", "video-editing", "screenplay",
    "voiceover", "commerce", "translation", "vlog", "director-production",
]


# ── Dataclasses ──────────────────────────────────────────────────────────


@dataclass
class ProductionArtifact:
    """单个产物。memo / 脚本 / 资源表 / 时间线 / 预览 / 渲染等都是 artifact。"""
    id: str
    type: ProductionArtifactType
    title: str
    producer: str                       # 谁产出（handler.method / service name）
    source: ProductionArtifactSource
    status: ProductionArtifactStatus
    version: int
    path: str | None = None             # 本地路径
    url: str | None = None              # 远程 / file:// URL
    used_by: list[str] = field(default_factory=list[str])  # 下游 artifact ids
    provenance: dict[str, Any] = field(default_factory=dict[str, Any])  # 模型/参数/license/署名


@dataclass
class ProductionStep:
    """流水线一步。Amendment 重跑按 dependsOn / produces 算受影响链。"""
    id: str                             # 'step_1_material_analysis' 风格
    label: str
    status: ProductionStatus = "pending"
    depends_on: list[str] = field(default_factory=list[str])
    produces: list[ProductionArtifactType] = field(default_factory=list[ProductionArtifactType])
    started_at: float | None = None
    ended_at: float | None = None
    error_message: str | None = None


@dataclass
class UserDecision:
    """用户在 step 中的选择（visual_intent / 接受字幕 / 选 BGM 候选 等）。"""
    id: str
    step_id: str
    prompt: str                         # 用户能懂的问题
    choice: str                         # 用户选项
    decided_at: float


@dataclass
class AmendmentAction:
    """结构化的用户修改意图。kind 决定后续字段语义。"""
    kind: AmendmentKind
    params: dict[str, Any] = field(default_factory=dict[str, Any])  # 按 kind 变化


@dataclass
class Amendment:
    """增量修改记录。Orchestrator 按 affectedSteps 重跑相关 step。

    baseRevision：应用前校验 ProductionRun.revision；不一致 → merge / diff，
    不是直接覆盖。避免异步 AI 任务回写时盖掉用户刚剪的内容。
    """
    id: str
    intent: str                         # 用户原话："压短到 45 秒"
    action: AmendmentAction
    affected_steps: list[str]           # 必填 list；不给 default，建议显式传
    base_revision: int
    applied_at: float | None = None


@dataclass
class RevisionRequest:
    """版本级别的修订（不是 Amendment 的小改）。"""
    id: str
    from_version: int
    to_version: int
    reason: str
    requested_at: float


@dataclass
class ProductionRun:
    """一次完整 / 增量 / 恢复 / 审查 AI 制作运行。

    每个 Project 可有多个 Run（用 mode 区分）。中断后通过 currentStepId
    恢复，artifact / decision / amendment 全部跨会话持久化。
    """
    id: str
    project_id: str
    project_type: ProjectTypeStr
    mode: ProductionMode
    status: ProductionStatus
    created_at: float
    updated_at: float
    revision: int = 0
    current_step_id: str | None = None
    steps: list[ProductionStep] = field(default_factory=list[ProductionStep])
    artifacts: list[ProductionArtifact] = field(default_factory=list[ProductionArtifact])
    decisions: list[UserDecision] = field(default_factory=list[UserDecision])
    amendments: list[Amendment] = field(default_factory=list[Amendment])
    revisions: list[RevisionRequest] = field(default_factory=list[RevisionRequest])


# ── 工具函数 ──────────────────────────────────────────────────────────────


def compute_affected_steps(
    run: ProductionRun,
    action: AmendmentAction,
) -> list[str]:
    """根据 amendment.action 算出受影响的 step ids（依赖图前向遍历）。

    匹配规则：
      - 'bgm.*' → 影响 produces 含 'bgm' 的 step + 其下游
      - 'subtitle.*' → 影响 produces 含 'subtitle' 的 step + 其下游
      - 'shot.*' → 影响 produces 含 'storyboard' 的 step + 其下游
      - 'duration.*' → 影响 produces 含 'script' 的 step + 其下游
      - 'free-form' → 全量重做（保守兜底）

    返回 step.id 列表，按依赖顺序（DAG 拓扑）。
    """
    # 先锁定起点 step 类型
    starting_artifact_types: list[ProductionArtifactType]
    if action.kind.startswith("bgm."):
        starting_artifact_types = ["bgm"]
    elif action.kind.startswith("subtitle."):
        starting_artifact_types = ["subtitle"]
    elif action.kind.startswith("shot."):
        starting_artifact_types = ["storyboard"]
    elif action.kind.startswith("duration."):
        starting_artifact_types = ["script"]
    elif action.kind.startswith("sfx."):
        starting_artifact_types = ["sfx"]
    elif action.kind in ("tempo.change", "mood.change"):
        starting_artifact_types = ["bgm", "script"]
    else:
        # free-form：保守做全量
        return [s.id for s in run.steps]

    # 找到起点 step
    starting_step_ids = {
        s.id for s in run.steps
        if any(t in s.produces for t in starting_artifact_types)
    }

    # 前向 BFS：所有 dependsOn 包含起点的 step 也要重跑
    affected = set(starting_step_ids)
    changed = True
    while changed:
        changed = False
        for s in run.steps:
            if s.id in affected:
                continue
            if any(dep in affected for dep in s.depends_on):
                affected.add(s.id)
                changed = True

    # 按 step 在 run.steps 里的原顺序返回（保持执行顺序）
    return [s.id for s in run.steps if s.id in affected]


# ── Lifecycle API（v2.1 §8 P3）─────────────────────────────────────────────
# handler 不直接 mutate dataclass，走这组函数；后续要换持久化层只改这里。
# in-memory store；persist 由 caller 控制（每次 mutation 后 _persist_run）。


import time as _time
import uuid as _uuid


def register_run(
    *,
    project_id: str,
    project_type: ProjectTypeStr,
    mode: ProductionMode = "full",
) -> ProductionRun:
    """创建一个 ProductionRun。handler 在长流程入口调用一次。"""
    now = _time.time()
    return ProductionRun(
        id=f"run_{_uuid.uuid4().hex[:12]}",
        project_id=project_id,
        project_type=project_type,
        mode=mode,
        status="running",
        created_at=now,
        updated_at=now,
    )


def register_step(
    run: ProductionRun,
    *,
    step_id: str,
    label: str,
    depends_on: list[str] | None = None,
    produces: list[ProductionArtifactType] | None = None,
) -> ProductionStep:
    """在 run 上注册一个 step，状态 pending。已有同 id 不重复。"""
    existing = next((s for s in run.steps if s.id == step_id), None)
    if existing is not None:
        return existing
    step = ProductionStep(
        id=step_id,
        label=label,
        status="pending",
        depends_on=list(depends_on or []),
        produces=list(produces or []),
    )
    run.steps.append(step)
    run.updated_at = _time.time()
    return step


def update_step_status(
    run: ProductionRun,
    *,
    step_id: str,
    status: ProductionStatus,
    error_message: str | None = None,
) -> None:
    """转 step 状态。running→started_at，done/failed→ended_at。"""
    step = next((s for s in run.steps if s.id == step_id), None)
    if step is None:
        return
    now = _time.time()
    step.status = status
    if status == "running" and step.started_at is None:
        step.started_at = now
    elif status in ("done", "failed"):
        step.ended_at = now
    if error_message is not None:
        step.error_message = error_message
    run.current_step_id = step_id if status == "running" else run.current_step_id
    run.updated_at = now
    # 若所有 step 都 done，run 自动 done
    if status == "done" and all(s.status == "done" for s in run.steps):
        run.status = "done"
        run.revision += 1
    elif status == "failed":
        run.status = "failed"


def register_artifact(
    run: ProductionRun,
    *,
    artifact_type: ProductionArtifactType,
    title: str,
    producer: str,
    source: ProductionArtifactSource = "ai",
    path: str | None = None,
    url: str | None = None,
    provenance: dict[str, Any] | None = None,
    artifact_id: str | None = None,
) -> ProductionArtifact:
    """注册一个 artifact。version 自动按已有同 type+title 递增。"""
    same = [a for a in run.artifacts if a.type == artifact_type and a.title == title]
    artifact = ProductionArtifact(
        id=artifact_id or f"art_{_uuid.uuid4().hex[:12]}",
        type=artifact_type,
        title=title,
        producer=producer,
        source=source,
        status="draft",
        version=len(same) + 1,
        path=path,
        url=url,
        provenance=dict(provenance or {}),
    )
    # 把 superseded 状态打到旧版本
    for a in same:
        if a.status == "draft" or a.status == "approved":
            a.status = "superseded"
    run.artifacts.append(artifact)
    run.updated_at = _time.time()
    return artifact


def finish_run(run: ProductionRun, *, status: ProductionStatus = "done") -> None:
    """显式 close 一个 run（即便有 step 未 done — 用于 cancel / early-finish）。"""
    run.status = status
    run.updated_at = _time.time()
    if status == "done":
        run.revision += 1


_RUNS_MEM_CAP = 200


def prune_runs_in_memory(runs: dict[str, ProductionRun], *, cap: int = _RUNS_MEM_CAP) -> int:
    """内存驻留上限(2026-06 审计:dict 只增不减,长会话缓慢膨胀)。

    超过 ``cap`` 时按 updated_at 从老到新淘汰**终态**(done/failed) run;
    非终态(pending/running/blocked)永不淘汰 —— 正在跑的 run 路由还要按 id
    找它挂 artifact。被淘汰的 run 已 persist 到磁盘(persist_run),需要时
    load_runs_for_project 可恢复,无数据丢失。返回淘汰条数。"""
    overflow = len(runs) - cap
    if overflow <= 0:
        return 0
    terminal = sorted(
        (r for r in runs.values() if r.status in ("done", "failed")),
        key=lambda r: r.updated_at,
    )
    evicted = 0
    for run in terminal[:overflow]:
        del runs[run.id]
        evicted += 1
    return evicted


# ── 持久化 (v2.1 §8 P4)──────────────────────────────────────────────
# dataclass + asdict → JSON。<projects_root>/<project_id>/production_runs/<run_id>.json
# 每次 mutation 后 caller 显式调 persist_run；boot 时 load_runs_for_project
# 把全部恢复进 AppState.production_runs。
#
# 设计：用 asdict 全量序列化，不做增量 — run 单文件几 KB，重写很便宜。


import json as _json
from dataclasses import asdict as _asdict, fields as _fields
from pathlib import Path as _Path

from services.fs_utils import atomic_write_text as _atomic_write_text


def _run_dir(projects_root: _Path, project_id: str) -> _Path:
    return projects_root / project_id / "production_runs"


def persist_run(projects_root: _Path, run: ProductionRun) -> None:
    """写 run 到 <projects_root>/<project_id>/production_runs/<run_id>.json。

    幂等 — 同 run 多次调用最后一次胜。目录不存在自动创建。
    """
    d = _run_dir(projects_root, run.project_id)
    d.mkdir(parents=True, exist_ok=True)
    target = d / f"{run.id}.json"
    payload = _asdict(run)
    # uuid-suffixed tmp (not a fixed ".tmp"): persist_run is called for the SAME
    # run from plan() and the production_runs route with no shared lock, so a
    # fixed tmp would let two writers clobber it → torn file. Each owns its tmp.
    _atomic_write_text(target, _json.dumps(payload, ensure_ascii=False, indent=2))


def load_runs_for_project(projects_root: _Path, project_id: str, *, strict: bool = False) -> list[ProductionRun]:
    """读取 project 下所有 run.json，按 created_at 升序返回。

    无目录 / 空目录 → 空 list。默认单文件解析失败 skip 并 log；strict
    用于付费字幕恢复，遇到无法核对的记录时停止而不当作缓存未命中。
    """
    d = _run_dir(projects_root, project_id)
    if not d.exists():
        return []
    runs: list[ProductionRun] = []
    for f in sorted(d.glob("*.json")):
        # macOS can save file metadata in ._<name>.json alongside the actual record.
        if f.name.startswith("._"):
            continue
        try:
            if strict:
                import os
                import stat
                fd = os.open(f, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
                with os.fdopen(fd, "rb") as source:
                    before = os.fstat(source.fileno())
                    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or f.is_symlink() or before.st_size > 64 * 1024**2:
                        raise ValueError("production run is not a bounded regular file")
                    raw = source.read(before.st_size + 1)
                    after = os.fstat(source.fileno())
                    current = f.lstat()
                    if (len(raw) != before.st_size or before.st_size != after.st_size
                            or before.st_mtime_ns != after.st_mtime_ns
                            or before.st_ctime_ns != after.st_ctime_ns
                            or (before.st_dev, before.st_ino) != (current.st_dev, current.st_ino)
                            or not stat.S_ISREG(current.st_mode)):
                        raise ValueError("production run changed while reading")
                data = _json.loads(raw)
            else:
                data = _json.loads(f.read_text(encoding="utf-8"))
            run = _dict_to_run(data)
            if strict and (run.id != f.stem or run.project_id != project_id):
                raise ValueError("production run identity differs from its location")
            runs.append(run)
        except Exception as exc:  # noqa: BLE001
            if strict:
                raise ValueError("字幕制作记录缺失或损坏，未继续提交付费识别。") from exc
            import logging
            logging.getLogger(__name__).warning(
                "[production-run] failed to load %s: %s", f, exc
            )
    runs.sort(key=lambda r: r.created_at)
    return runs


def load_all_runs(projects_root: _Path) -> dict[str, ProductionRun]:
    """扫 <projects_root>/*/production_runs/*.json — 重启时一次性恢复。

    key = run.id。失败的 project / 文件 skip 不阻断启动。
    """
    out: dict[str, ProductionRun] = {}
    if not projects_root.exists():
        return out
    for project_dir in projects_root.iterdir():
        if not project_dir.is_dir():
            continue
        for run in load_runs_for_project(projects_root, project_dir.name):
            out[run.id] = run
    return out


def _dict_to_run(data: dict[str, Any]) -> ProductionRun:
    """asdict 输出 → ProductionRun。Nested dataclass 也要手动 dict→class。

    防御性：未知字段直接忽略（asdict 不会出未知字段，但若 schema 演进
    旧 JSON 多出字段时 silently drop 比 raise 友好）。
    """
    steps_data = data.get("steps", [])
    artifacts_data = data.get("artifacts", [])
    decisions_data = data.get("decisions", [])
    amendments_data = data.get("amendments", [])
    revisions_data = data.get("revisions", [])

    steps = [_dict_to_dc(ProductionStep, s) for s in steps_data]
    artifacts = [_dict_to_dc(ProductionArtifact, a) for a in artifacts_data]
    decisions = [_dict_to_dc(UserDecision, d) for d in decisions_data]
    amendments: list[Amendment] = []
    for am_data in amendments_data:
        action_data: dict[str, Any] = am_data.get("action", {})
        action = AmendmentAction(
            kind=action_data.get("kind", "free-form"),
            params=action_data.get("params", {}),
        )
        am_kwargs: dict[str, Any] = {
            k: v for k, v in am_data.items() if k in {f.name for f in _fields(Amendment)}
        }
        am_kwargs["action"] = action
        amendments.append(Amendment(**am_kwargs))
    revisions = [_dict_to_dc(RevisionRequest, r) for r in revisions_data]

    return ProductionRun(
        id=data["id"],
        project_id=data["project_id"],
        project_type=data["project_type"],
        mode=data.get("mode", "full"),
        status=data.get("status", "done"),
        created_at=data["created_at"],
        updated_at=data["updated_at"],
        revision=data.get("revision", 0),
        current_step_id=data.get("current_step_id"),
        steps=steps,
        artifacts=artifacts,
        decisions=decisions,
        amendments=amendments,
        revisions=revisions,
    )


def _dict_to_dc(cls: type, data: dict[str, Any]) -> Any:
    """简单 dataclass 反序列化 — drop 未知 key 防演进破裂。"""
    valid = {f.name for f in _fields(cls)}
    kwargs = {k: v for k, v in data.items() if k in valid}
    return cls(**kwargs)
