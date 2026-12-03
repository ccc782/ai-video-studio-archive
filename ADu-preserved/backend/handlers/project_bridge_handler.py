"""阿杜导演 live bridge —— 外部 agent ⇄ 运行中 app 的打磨信箱。

短剧工程数据 100% 活在 renderer(ProjectContext/localStorage),后端无状态。
所以 bridge 不"操纵"工程,只做两件事:

  1. **信箱中转**:agent 投递操作(dump=要工程快照 / plan=要应用改动清单),
     renderer 轮询取走、本地执行、回填结果;agent 再轮询拿结果。
  2. **无状态计算**:renderer 把当前 popcut + 改动清单发来,这里跑
     ``polish_plan.apply_plan``(校验→应用→lint)返回新 popcut——
     与文件路径 ``adudir project apply`` 共用同一引擎,语义零分叉。

纯内存(信箱语义,app 重启即清,无持久化需求);独立 Lock,不碰 AppState。
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass
from typing import Any, cast

from _routes._errors import HTTPError
from services.event_hub import hub as event_hub
from api_types import (
    BridgeApplyResponse,
    BridgeClaimIdentity,
    BridgeOpPayload,
    BridgeOpStatusResponse,
    BridgeOpSubmitResponse,
    BridgePendingResponse,
)
from runtime_identity import BACKEND_INSTANCE_ID
from popcut.polish_plan import PlanError, apply_plan
from popcut.seedance_lint import lint_popcut

_MAX_OPS = 64                 # 信箱深度上限(防 agent 失控刷队列)
_OP_TTL_SECONDS = 30 * 60     # 完成/超时操作的清理窗口
_RENDERER_TTL_SECONDS = 90.0  # 覆盖 WS 活跃时 30s 慢轮询，剔除已退出 renderer
_INSTANCE_ID_MAX_LENGTH = 128


@dataclass(frozen=True)
class _RendererIdentity:
    desktop_instance_id: str
    renderer_instance_id: str

    def label(self) -> str:
        return f"{self.desktop_instance_id}/{self.renderer_instance_id}"


@dataclass
class _Op:
    op_id: str
    kind: str                              # 'dump' | 'plan'
    project: str
    plan: dict[str, Any] | None
    note: str
    created_at: float
    status: str = "pending"                # pending | done | error
    data: dict[str, Any] | None = None
    error: str = ""
    claimed: bool = False                  # renderer 已取走(避免重复弹 toast)
    claimed_by: _RendererIdentity | None = None
    target: _RendererIdentity | None = None


class ProjectBridgeHandler:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ops: dict[str, _Op] = {}
        self._renderers: dict[_RendererIdentity, float] = {}

    # ── agent 侧 ──────────────────────────────────────────────────────────
    def submit(self, *, kind: str, project: str, plan: dict[str, Any] | None,
               note: str, target_desktop_instance_id: str = "",
               target_renderer_instance_id: str = "") -> BridgeOpSubmitResponse:
        self.validate(kind, plan)
        return self._enqueue(kind=kind, project=project, plan=plan, note=note,
                             target_desktop_instance_id=target_desktop_instance_id,
                             target_renderer_instance_id=target_renderer_instance_id)

    @staticmethod
    def validate(kind: str, plan: dict[str, Any] | None) -> None:
        """不依赖信箱状态的参数校验(422)。阿杜接活排队前先调它：参数不对当场拒绝，不进队列。"""
        if kind == "plan" and not plan:
            raise HTTPError(422, "kind=plan 必须带 plan(改动清单 version=1)")
        if kind in ("screenplay.video.describe-shot", "screenplay.video.generate-one"):
            shot_id = plan.get("shot_id") if plan else None
            if not isinstance(shot_id, str) or not shot_id.strip():
                raise HTTPError(422, f"kind={kind} 必须带 plan.shot_id")
            mode = plan.get("mode", "omni") if plan else "omni"
            if mode not in ("omni", "image", "firstlast"):
                raise HTTPError(422, "plan.mode 必须是 omni/image/firstlast")
        if kind == "timeline.dispatch" and not (plan and isinstance(plan.get("ops"), list) and plan["ops"]):
            raise HTTPError(422, 'kind=timeline.dispatch 必须带 plan={"ops": [{name, params}, …]}')
        if kind in ("timeline.source", "timeline.animation", "timeline.captions"):
            if not plan or not isinstance(plan.get("clipId"), str) or not plan["clipId"].strip():
                raise HTTPError(422, "原生读取需要 plan.clipId")
            offset, limit = plan.get("offset", 0), plan.get("limit", 40)
            maximum = 100 if kind == "timeline.source" else 40
            if type(offset) is not int or offset < 0 or type(limit) is not int or not 1 <= limit <= maximum:
                raise HTTPError(422, f"原生读取分页需要 offset≥0，limit 为 1–{maximum}")

    def _enqueue(self, *, kind: str, project: str, plan: dict[str, Any] | None, note: str,
                 target_desktop_instance_id: str, target_renderer_instance_id: str) -> BridgeOpSubmitResponse:
        target = self._parse_identity(
            target_desktop_instance_id,
            target_renderer_instance_id,
            field="target",
        )
        with self._lock:
            self._gc_locked()
            active = self._active_renderers_locked()
            if target is not None and target not in active:
                raise HTTPError(
                    409,
                    "目标 renderer 已离线或被替换；请重新读取当前桌面身份，"
                    "不要向旧实例重复提交。",
                    extra=self._stale_target_details_locked(
                        target,
                        claimed=False,
                        replacement=None,
                    ),
                )
            if target is None and len(active) > 1:
                raise HTTPError(
                    409,
                    "当前 backend 连接了多个 renderer，请显式指定目标。",
                    extra=self._ambiguous_details_locked(active),
                )
            pending = sum(1 for o in self._ops.values() if o.status == "pending")
            if pending >= _MAX_OPS:
                raise HTTPError(429, f"bridge 信箱已满({pending} 待处理)——app 没在跑/没轮询?")
            op_id = f"op-{uuid.uuid4().hex[:12]}"
            self._ops[op_id] = _Op(op_id=op_id, kind=kind, project=project,
                                   plan=plan, note=note, created_at=time.time(),
                                   target=target)
        # PERF-1 P2b:入队即向 /ws/events 推一条 bridge-ops **唤醒信号**(不带 op 内容 —— 前端收到
        # 走原有 GET /ops/pending 拉取 + 执行链路,HTTP 才是 op 真相源)。锁外调;emit 无客户端时
        # no-op、绝不抛(遥测不打断入队)。
        event_hub.emit({"type": "bridge-ops", "ts": time.time()})
        return BridgeOpSubmitResponse(
            op_id=op_id,
            backend_instance_id=BACKEND_INSTANCE_ID,
        )

    def get_status(self, op_id: str) -> BridgeOpStatusResponse:
        with self._lock:
            self._gc_locked()
            op = self._ops.get(op_id)
        if op is None:
            raise HTTPError(404, f"op {op_id} 不存在(可能已过期清理)")
        status = cast(Any, op.status)
        claimed_by = (
            BridgeClaimIdentity(
                desktop_instance_id=op.claimed_by.desktop_instance_id,
                renderer_instance_id=op.claimed_by.renderer_instance_id,
            )
            if op.claimed_by is not None else None
        )
        return BridgeOpStatusResponse(
            op_id=op.op_id,
            status=status,
            data=op.data,
            error=op.error,
            backend_instance_id=BACKEND_INSTANCE_ID,
            claimed_by=claimed_by,
        )

    def media_import_source(self, op_id: str, desktop_instance_id: str,
                            renderer_instance_id: str) -> dict[str, Any]:
        """Resolve the exact source of a live, claimed import for Electron."""
        identity = self._parse_identity(desktop_instance_id, renderer_instance_id,
                                        field="media import")
        if identity is None:
            raise HTTPError(422, "需要桌面身份")
        with self._lock:
            self._gc_locked()
            op = self._ops.get(op_id)
            if (op is None or op.status != "pending" or not op.claimed
                    or op.kind != "workspace.import_media" or op.claimed_by != identity):
                raise HTTPError(409, "素材导入操作已结束或不属于当前桌面")
            plan = op.plan or {}
            if plan.get("authorize_with_picker") or not plan.get("path"):
                raise HTTPError(409, "此操作需要用户选择文件")
            return {"project_id": op.project, "path": plan["path"],
                    "request_id": plan.get("request_id")}

    # ── renderer 侧 ───────────────────────────────────────────────────────
    def pending(self, *, desktop_instance_id: str = "",
                renderer_instance_id: str = "") -> BridgePendingResponse:
        claimant = self._parse_identity(
            desktop_instance_id,
            renderer_instance_id,
            field="claimant",
        )
        with self._lock:
            if claimant is not None:
                self._renderers[claimant] = time.time()
                self._retire_replaced_renderers_locked(claimant)
            self._gc_locked()
            active = self._active_renderers_locked()
            if claimant is None and active:
                raise HTTPError(
                    409,
                    "renderer_identity_required: 当前 backend 已登记具名 renderer；"
                    "旧版无身份轮询不能领取操作",
                )

            unclaimed = [
                op for op in self._ops.values()
                if op.status == "pending" and not op.claimed
            ]
            if len(active) > 1:
                ambiguous = [op for op in unclaimed if op.target is None]
                if ambiguous:
                    details = self._ambiguous_details_locked(active)
                    for op in ambiguous:
                        op.status = "error"
                        op.error = "当前 backend 连接了多个 renderer，请显式指定目标。"
                        op.data = cast(dict[str, Any], details)
                    unclaimed = [op for op in unclaimed if op.target is not None]

            ops = [
                op for op in unclaimed
                if op.target is None or op.target == claimant
            ]
            for o in ops:
                o.claimed = True
                o.claimed_by = claimant
            ops.sort(key=lambda o: o.created_at)
        return BridgePendingResponse(backend_instance_id=BACKEND_INSTANCE_ID, ops=[
            BridgeOpPayload(op_id=o.op_id, kind=cast(Any, o.kind), project=o.project,
                            plan=o.plan, note=o.note, created_at=o.created_at,
                            target_desktop_instance_id=(
                                o.target.desktop_instance_id if o.target else ""
                            ),
                            target_renderer_instance_id=(
                                o.target.renderer_instance_id if o.target else ""
                            ))
            for o in ops
        ])

    def post_result(self, op_id: str, *, status: str, data: dict[str, Any] | None,
                    error: str, desktop_instance_id: str = "",
                    renderer_instance_id: str = "") -> None:
        claimant = self._parse_identity(
            desktop_instance_id,
            renderer_instance_id,
            field="claimant",
        )
        with self._lock:
            op = self._ops.get(op_id)
            if op is None:
                raise HTTPError(404, f"op {op_id} 不存在")
            if op.status != "pending":
                raise HTTPError(409, f"op {op_id} 已是 {op.status},不能重复回填")
            if not op.claimed:
                raise HTTPError(409, f"op {op_id} 尚未被 renderer 领取")
            if op.claimed_by != claimant:
                expected = op.claimed_by.label() if op.claimed_by else "legacy"
                actual = claimant.label() if claimant else "legacy"
                raise HTTPError(
                    409,
                    f"renderer_claim_mismatch: op {op_id} 由 {expected} 领取，"
                    f"不能由 {actual} 回填",
                )
            op.status = "done" if status == "ok" else "error"
            if data is not None and op.kind in {"workspace.status", "workspace.open"}:
                data = {
                    **data,
                    "runtimeIdentity": {
                        "backendInstanceId": BACKEND_INSTANCE_ID,
                        "desktopInstanceId": (
                            claimant.desktop_instance_id if claimant else None
                        ),
                        "rendererInstanceId": (
                            claimant.renderer_instance_id if claimant else None
                        ),
                    },
                }
            op.data = data
            op.error = error

    # ── 无状态计算(与文件路径共用 polish_plan 引擎)────────────────────────
    @staticmethod
    def apply(popcut: dict[str, Any], plan: dict[str, Any]) -> BridgeApplyResponse:
        try:
            result = apply_plan(popcut, plan)
        except PlanError as exc:
            raise HTTPError(422, f"改动清单不合法: {exc}") from exc
        lint = result.lint
        assert lint is not None        # apply_plan(lint_after=True) 恒有
        # 把关只看"本次动过的镜/资产"的 error;存量工程的历史违规以 lint 报告形式
        # 透出但不阻断(否则带历史债的工程永远没法被增量打磨)。
        lint_dict = lint.to_dict()
        lint_dict["ok"] = not result.blocking_errors
        lint_dict["blocking"] = [i.to_dict() for i in result.blocking_errors]
        return BridgeApplyResponse(
            popcut=cast(dict[str, object], popcut),
            applied=cast(dict[str, object], dict(result.applied)),
            warnings=result.warnings,
            lint=cast(dict[str, object], lint_dict),
        )

    @staticmethod
    def lint(popcut: dict[str, Any]) -> dict[str, Any]:
        return lint_popcut(popcut).to_dict()

    # ── 内部 ─────────────────────────────────────────────────────────────
    def _gc_locked(self) -> None:
        now = time.time()
        cutoff = now - _OP_TTL_SECONDS
        stale = [k for k, o in self._ops.items() if o.created_at < cutoff]
        for k in stale:
            del self._ops[k]
        renderer_cutoff = now - _RENDERER_TTL_SECONDS
        expired_renderers = [
            identity for identity, seen_at in self._renderers.items()
            if seen_at < renderer_cutoff
        ]
        for identity in expired_renderers:
            del self._renderers[identity]
        # An unclaimed operation aimed at a renderer that has aged out can
        # never be picked up. Finish it explicitly instead of leaving callers
        # polling until the operation TTL. Claimed work is different: a long
        # renderer operation may legitimately exceed the heartbeat TTL and is
        # still allowed to post its result later.
        for identity in expired_renderers:
            self._terminalize_renderer_ops_locked(
                identity,
                replacement=None,
                include_claimed=False,
            )

    def _retire_replaced_renderers_locked(
        self,
        claimant: _RendererIdentity,
    ) -> None:
        """A desktop owns one main renderer; a new boot retires the old boot.

        A claimed mutation is never handed to the replacement because its
        outcome may be partial. It gets an explicit terminal error instead.
        """
        replaced = [
            identity for identity in self._renderers
            if identity.desktop_instance_id == claimant.desktop_instance_id
            and identity != claimant
        ]
        for identity in replaced:
            del self._renderers[identity]
        for identity in replaced:
            self._terminalize_renderer_ops_locked(
                identity,
                replacement=claimant,
                include_claimed=True,
            )

    def _terminalize_renderer_ops_locked(
        self,
        identity: _RendererIdentity,
        *,
        replacement: _RendererIdentity | None,
        include_claimed: bool,
    ) -> None:
        for op in self._ops.values():
            if op.status != "pending":
                continue
            belongs_to_renderer = op.target == identity or op.claimed_by == identity
            if not belongs_to_renderer or (op.claimed and not include_claimed):
                continue
            op.status = "error"
            op.error = (
                "目标 renderer 已被同一桌面的新 renderer 替换；"
                if replacement is not None
                else "目标 renderer 已离线；"
            ) + "原操作未自动重投。"
            op.data = cast(
                dict[str, Any],
                self._stale_target_details_locked(
                    identity,
                    claimed=op.claimed,
                    replacement=replacement,
                ),
            )

    def _active_renderers_locked(self) -> list[_RendererIdentity]:
        return sorted(
            self._renderers,
            key=lambda identity: (
                identity.desktop_instance_id,
                identity.renderer_instance_id,
            ),
        )

    @staticmethod
    def _parse_identity(desktop_instance_id: str, renderer_instance_id: str,
                        *, field: str) -> _RendererIdentity | None:
        desktop = desktop_instance_id.strip()
        renderer = renderer_instance_id.strip()
        if not desktop and not renderer:
            return None
        if not desktop or not renderer:
            raise HTTPError(
                422,
                f"{field} identity 需要同时提供 desktop_instance_id 和 "
                "renderer_instance_id",
            )
        for value in (desktop, renderer):
            if (len(value) > _INSTANCE_ID_MAX_LENGTH
                    or any(not (char.isalnum() or char in "_-") for char in value)):
                raise HTTPError(422, f"无效的 {field} instance id")
        return _RendererIdentity(desktop, renderer)

    def _ambiguous_details_locked(
        self,
        active: list[_RendererIdentity],
    ) -> dict[str, object]:
        return {
            "code": "ambiguous_renderer",
            "candidates": [
                {
                    "desktop_instance_id": identity.desktop_instance_id,
                    "renderer_instance_id": identity.renderer_instance_id,
                    "last_seen": self._renderers[identity],
                }
                for identity in active
            ],
        }

    def _stale_target_details_locked(
        self,
        target: _RendererIdentity,
        *,
        claimed: bool,
        replacement: _RendererIdentity | None,
    ) -> dict[str, object]:
        details: dict[str, object] = {
            "code": "stale_renderer_target",
            "target": {
                "desktop_instance_id": target.desktop_instance_id,
                "renderer_instance_id": target.renderer_instance_id,
            },
            "claimed": claimed,
            "outcome": "unknown" if claimed else "not_started",
            "retryable": not claimed,
            "candidates": self._ambiguous_details_locked(
                self._active_renderers_locked()
            )["candidates"],
        }
        if replacement is not None:
            details["replacement"] = {
                "desktop_instance_id": replacement.desktop_instance_id,
                "renderer_instance_id": replacement.renderer_instance_id,
            }
        return details


__all__ = ["ProjectBridgeHandler"]
