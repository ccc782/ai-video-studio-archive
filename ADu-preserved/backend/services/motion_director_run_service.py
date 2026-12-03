"""Durable receipts for the desktop template director, in existing ProductionRun.

These are observations, never permission to execute/adopt a template. Recovery
returns only a plan/media descriptions for revalidation by the current editor;
helper tokens, previews and partial render output are deliberately not stored.
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
import re
import threading
import time
from typing import Any, Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from services.app_paths import _validate_project_id
from services.motion_visual_review_service import VisualReviewRecord
from services.director_production.workspace import within
from state.production_run_state import (
    ProductionArtifact, ProductionRun, ProductionStep, load_runs_for_project, persist_run,
)

_SCHEMA = "motion-director-ledger/1"
_RECEIPT = "motion-director-receipt"
_TTL = 7 * 24 * 60 * 60
_LOCKS = tuple(threading.RLock() for _ in range(64))
_STEPS = Literal["read", "listen", "trim", "see", "compose", "check", "preview", "inspect", "render", "land", "music"]
_STATE = Literal["todo", "active", "done", "error"]
_SECRET_KEY = re.compile(r"(?:token|password|authorization|credential|secret|api[_-]?key|cookie|private[_-]?key)", re.I)
_SECRET_VALUE = re.compile(r"(?:Bearer\s+\S+|\bsk-[A-Za-z0-9_-]{16,}|-----BEGIN .*PRIVATE KEY-----|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.)")


class LedgerConflictError(ValueError):
    pass


class Payload(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class RunIdentity(Payload):
    project_id: str = Field(pattern=r"^[A-Za-z0-9_-]{4,128}$")
    operation_id: str = Field(pattern=r"^[A-Za-z0-9_-]{4,128}$")
    baseline_revision: str = Field(min_length=1, max_length=256)
    input_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    template_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    material_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")


class StepObservation(Payload):
    id: _STEPS
    state: _STATE
    started_at: float | None = Field(default=None, ge=0)
    ended_at: float | None = Field(default=None, ge=0)


class Measurement(Payload):
    step: _STEPS
    attempt: int = Field(ge=0, le=100)
    started_at: float = Field(ge=0)
    ended_at: float | None = Field(default=None, ge=0)
    state: _STATE
    failure_class: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9_-]{0,63}$")

    @model_validator(mode="after")
    def ordered(self) -> Measurement:
        if self.ended_at is not None and self.ended_at < self.started_at:
            raise ValueError("步骤结束不能早于开始")
        return self


def _check_safe(value: Any, depth: int = 0) -> None:
    if depth > 40:
        raise ValueError("恢复数据嵌套过深")
    if isinstance(value, dict):
        for key, item in value.items():
            if _SECRET_KEY.search(key):
                raise ValueError("执行记录不接受凭证字段")
            _check_safe(item, depth + 1)
    elif isinstance(value, list):
        for item in value:
            _check_safe(item, depth + 1)
    elif isinstance(value, str) and _SECRET_VALUE.search(value):
        raise ValueError("执行记录不接受凭证内容")


class MaterialCard(Payload):
    id: str = Field(pattern=r"^(?:tm|att)_[a-f0-9]{32,64}$")
    content: str = Field(max_length=4000)
    subject: str = Field(max_length=4000)
    text: str = Field(max_length=4000)
    fits: str = Field(max_length=4000)


class Checkpoint(Payload):
    visual_review: VisualReviewRecord | None = None
    plan: dict[str, Any] | None = None
    material_cards: list[MaterialCard] | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def bounded_and_safe(self) -> Checkpoint:
        data = self.model_dump(exclude_none=True)
        if len(json.dumps(data, ensure_ascii=False, allow_nan=False).encode()) > 512 * 1024:
            raise ValueError("恢复方案超过 512 KiB")
        _check_safe(data)
        return self


class ExecutionBudget(Payload):
    started_at: float = Field(ge=0)
    deadline_at: float = Field(ge=0)
    model_calls: int = Field(ge=0, le=4)
    plan_calls: int = Field(ge=0, le=3)
    template_calls: int = Field(ge=0, le=12)
    resends: int = Field(ge=0, le=3)

    @model_validator(mode="after")
    def bounded(self) -> ExecutionBudget:
        # 20 minutes by default; a template that lays out its own scenes widens it once to 60 (director-execution-budget.ts).
        if not 0 < self.deadline_at - self.started_at <= 3600.001 or self.plan_calls > self.model_calls:
            raise ValueError("制作预算无效")
        return self


class RecordRequest(RunIdentity):
    event_id: str = Field(pattern=r"^[A-Za-z0-9_-]{4,128}$")
    expected_revision: int = Field(ge=0)
    status: Literal["running", "review", "blocked", "error", "stopped", "done"]
    steps: list[StepObservation] = Field(max_length=11)
    measurements: list[Measurement] = Field(default_factory=list, max_length=1000)
    attempts: int = Field(ge=0, le=100)
    execution: ExecutionBudget | None = None
    model: str | None = Field(default=None, max_length=200)
    checkpoint: Checkpoint | None = None

    @field_validator("model")
    @classmethod
    def safe_model(cls, value: str | None) -> str | None:
        _check_safe(value)
        return value


class RecoveryRequest(Payload):
    project_id: str = Field(pattern=r"^[A-Za-z0-9_-]{4,128}$")
    baseline_revision: str = Field(min_length=1, max_length=256)
    input_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    template_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    material_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")


def _fingerprint(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()


class MotionDirectorRunService:
    def __init__(self, root: Path, runs: dict[str, ProductionRun], *, now: Callable[[], float] = time.time):
        self.root, self.runs, self.now = root, runs, now

    def _lock(self, project_id: str) -> threading.RLock:
        _validate_project_id(project_id)
        return _LOCKS[int(hashlib.sha256(project_id.encode()).hexdigest()[:8], 16) % len(_LOCKS)]

    def _load(self, project_id: str) -> list[ProductionRun]:
        # Match the desktop project API's trusted root + symlink boundary. An
        # ordinary editor need not initialise the separate Motion backend first.
        directory = within(self.root, f"{project_id}/production_runs")
        if directory.exists():
            for child in directory.glob("*.json"):
                within(self.root, f"{project_id}/production_runs/{child.name}")
        disk = load_runs_for_project(self.root, project_id)
        # Re-read persisted state: another service instance may have written it.
        for run in disk:
            self.runs[run.id] = run
        return [run for run in disk if self._receipt(run) is not None and run.project_id == project_id]

    def _find(self, project_id: str, run_id: str) -> ProductionRun | None:
        # The app owns one shared ProductionRun map; avoid scanning every past
        # run on each progress tick. The striped lock also covers new instances
        # of this adapter. A cold/restarted app can read existing receipts.
        cached = self.runs.get(run_id)
        if cached is not None and cached.project_id == project_id and self._receipt(cached) is not None:
            return cached
        return next((run for run in self._load(project_id) if run.id == run_id), None)

    @staticmethod
    def _receipt(run: ProductionRun) -> dict[str, Any] | None:
        artifact = next((a for a in run.artifacts if a.id == _RECEIPT), None)
        return artifact.provenance if artifact and artifact.provenance.get("schema") == _SCHEMA else None

    @staticmethod
    def _result(run: ProductionRun, replayed: bool = False) -> dict[str, Any]:
        return {"run_id": run.id, "revision": run.revision, "status": run.status, "replayed": replayed}

    def _persist(self, run: ProductionRun) -> None:
        within(self.root, f"{run.project_id}/production_runs/{run.id}.json")
        persist_run(self.root, run)
        self.runs[run.id] = run

    def start(self, identity: RunIdentity) -> dict[str, Any]:
        with self._lock(identity.project_id):
            values = identity.model_dump()
            _check_safe(values)
            run_id = "run_motion_" + _fingerprint([identity.project_id, identity.operation_id])[:32]
            existing = self._find(identity.project_id, run_id)
            if existing:
                receipt = self._receipt(existing)
                assert receipt is not None
                if receipt["identity"] != values:
                    raise LedgerConflictError("同一操作的工程基线或输入已改变，请开始新操作")
                if receipt["expires_at"] <= self.now():
                    raise LedgerConflictError("执行记录已过期，请开始新操作")
                return self._result(existing, True)
            now = self.now()
            run = ProductionRun(id=run_id, project_id=identity.project_id, project_type="motion", mode="full",
                status="running", created_at=now, updated_at=now)
            run.artifacts.append(ProductionArtifact(id=_RECEIPT, type="memo", title="模板导演执行记录",
                producer="motion-template-director", source="generated", status="draft", version=1,
                provenance={"schema": _SCHEMA, "identity": values, "expires_at": now + _TTL,
                    "events": {}, "measurements": [], "attempts": 0, "checkpoint": {}, "observed_status": "running"}))
            self._persist(run)
            return self._result(run)

    def record(self, run_id: str, request: RecordRequest) -> dict[str, Any]:
        with self._lock(request.project_id):
            existing = self._find(request.project_id, run_id)
            if existing is None:
                raise KeyError("当前工程中没有这条执行记录")
            run = copy.deepcopy(existing)
            receipt = self._receipt(run)
            assert receipt is not None
            identity = {name: getattr(request, name) for name in RunIdentity.model_fields}
            if receipt["identity"] != identity:
                raise LedgerConflictError("工程基线、模板或素材已经变化，拒绝旧结果")
            if receipt["expires_at"] <= self.now():
                raise LedgerConflictError("执行记录已过期，请重新核验输入")
            payload = request.model_dump(exclude={"expected_revision"})
            signature = _fingerprint(payload)
            events = receipt["events"]
            if request.event_id in events:
                if events[request.event_id] != signature:
                    raise LedgerConflictError("同一事件不能写入不同结果")
                return self._result(existing, True)
            if request.expected_revision != run.revision:
                raise LedgerConflictError("执行记录已更新，请重新读取后继续")
            if run.status in {"done", "failed"}:
                raise LedgerConflictError("本次执行已经结束，请开始新操作")
            if len(events) >= 512:
                raise LedgerConflictError("本次执行记录已达上限，请开始新操作")
            ids = [s.id for s in request.steps]
            if len(set(ids)) != len(ids):
                raise ValueError("步骤标识不能重复")
            previous_measurements = receipt["measurements"]
            measurements = [m.model_dump() for m in request.measurements]
            if len(measurements) < len(previous_measurements) or request.attempts < receipt["attempts"]:
                raise LedgerConflictError("不能删去已记录的尝试与耗时")
            for old, new in zip(previous_measurements, measurements):
                stable = ("step", "attempt", "started_at")
                if any(old[k] != new[k] for k in stable) or (old["ended_at"] is not None and old != new):
                    raise LedgerConflictError("不能覆盖已经完成的步骤测量")
            if receipt.get("execution") is not None:
                old = receipt["execution"]
                current = request.execution.model_dump() if request.execution is not None else {}
                # The clock never restarts; the total may only be widened (once the brief shows a story template).
                if old["started_at"] != current.get("started_at") or current.get("deadline_at", -1) < old["deadline_at"] or any(current.get(key, -1) < old[key] for key in ("model_calls", "plan_calls", "template_calls", "resends")):
                    raise LedgerConflictError("不能重置本次制作的调用次数或总时限")
            run.status = {"review": "blocked", "error": "failed", "stopped": "failed"}.get(request.status, request.status)  # type: ignore[assignment]
            states = {"todo": "pending", "active": "running", "done": "done", "error": "failed"}
            run.steps = [ProductionStep(id=s.id, label=s.id, status=states[s.state], started_at=s.started_at, ended_at=s.ended_at) for s in request.steps]  # type: ignore[arg-type]
            run.current_step_id = next((s.id for s in request.steps if s.state == "active"), None)
            receipt.update(measurements=measurements, attempts=request.attempts, observed_status=request.status)
            if request.execution is not None:
                receipt["execution"] = request.execution.model_dump()
            if request.model is not None:
                receipt["actual_model"] = request.model
            if request.checkpoint is not None:
                receipt["checkpoint"].update(request.checkpoint.model_dump(exclude_none=True))
            events[request.event_id] = signature
            run.revision += 1
            run.updated_at = self.now()
            self._persist(run)
            return self._result(run)

    def recover(self, request: RecoveryRequest) -> dict[str, Any]:
        with self._lock(request.project_id):
            current = request.model_dump()
            candidates = sorted(self._load(request.project_id), key=lambda r: r.updated_at, reverse=True)
            for run in candidates:
                receipt = self._receipt(run)
                assert receipt is not None
                if receipt["expires_at"] <= self.now() or any(receipt["identity"].get(k) != v for k, v in current.items()):
                    continue
                raw = receipt.get("checkpoint", {})
                if not raw:
                    continue
                # Revalidate disk data; restored/corrupt receipts are not trusted.
                checkpoint = Checkpoint.model_validate(raw).model_dump(exclude_none=True)
                return {"recovery": {"run_id": run.id, "revision": run.revision, "observed_status": receipt["observed_status"],
                    "checkpoint": checkpoint, "updated_at": run.updated_at, "expires_at": receipt["expires_at"],
                    "requires_revalidation": True, "can_resume_render": False,
                    "identity": current}}
            return {"recovery": None}
