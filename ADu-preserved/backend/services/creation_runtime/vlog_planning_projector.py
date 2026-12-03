"""Project conversational VLOG planning attempts into ProductionRun events."""

from __future__ import annotations

import hashlib
import json
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Literal

from services.event_hub import hub as event_hub
from state.production_run_state import (
    ProductionArtifact,
    ProductionRun,
    persist_run,
    prune_runs_in_memory,
    register_run,
    register_step,
)
from state.vlog_state import VlogProject
from state.work_event_state import WorkEventKind, WorkEventScalar, create_work_event

VlogPlanningOperation = Literal["plan"]

_TASK_ARTIFACT_ID = "vlog-planning-task"
_SCRIPT_ARTIFACT_ID = "vlog-planning-script"
_TIMELINE_ARTIFACT_ID = "vlog-planning-edl"

_STEP_INSIGHT = "vlog.plan.insight"
_STEP_TECHNIQUES = "vlog.plan.techniques"
_STEP_TIMELINE = "vlog.plan.timeline"
_STEP_CRITIC = "vlog.plan.critic"
_STEP_AUDIT = "vlog.plan.audit"
_STEP_ALT_CUTS = "vlog.plan.alt-cuts"
_STEP_IDS = (
    _STEP_INSIGHT,
    _STEP_TECHNIQUES,
    _STEP_TIMELINE,
    _STEP_CRITIC,
    _STEP_AUDIT,
    _STEP_ALT_CUTS,
)

EventEmitter = Callable[[dict[str, object]], None]
ProjectGetter = Callable[[str], VlogProject | None]


@dataclass(frozen=True)
class VlogPlanningStart:
    run_id: str
    attempt_id: str
    input_fingerprint: str
    base_project_signature: str
    attempt: int
    replayed: bool = False
    already_running: bool = False
    conflict_reason: str | None = None


def _stable_hash(value: object) -> str:
    encoded = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def vlog_planning_output_signature(project: VlogProject) -> str:
    """Fingerprint the committed editor-facing plan, not volatile progress."""
    return _stable_hash({
        "edl": asdict(project.edl) if project.edl is not None else None,
        "exported_markdown": project.exported_markdown,
    })


def vlog_planning_project_signature(project: VlogProject) -> str:
    """Fingerprint every fact reviewed by the confirmation card.

    Pipeline timestamps and attempt ownership are intentionally excluded so a
    failed attempt can retry against the same editorial facts. The existing
    EDL is included because replacing a plan is a materially different R2
    impact from creating the first one.
    """
    return _stable_hash({
        "project_id": project.project_id,
        "goal": asdict(project.goal),
        "clips": [asdict(clip) for clip in project.clips],
        "existing_output": vlog_planning_output_signature(project),
    })


def vlog_planning_input_fingerprint(
    *,
    operation: VlogPlanningOperation,
    llm_provider: str,
    model: str,
    full_chain: bool,
    base_revision: str | None,
    base_project_signature: str,
) -> str:
    return _stable_hash({
        "operation": operation,
        "llm_provider": llm_provider.strip(),
        "model": model.strip(),
        "full_chain": full_chain,
        "base_revision": base_revision,
    })


class VlogPlanningProductionProjector:
    """Durable projection of one backend-owned VLOG planning attempt."""

    def __init__(
        self,
        *,
        runs: dict[str, ProductionRun],
        projects_root: Path,
        event_emitter: EventEmitter | None = None,
    ) -> None:
        self._runs = runs
        self._projects_root = projects_root
        self._emit = event_emitter or event_hub.emit
        self._lock = threading.RLock()

    def start_plan(
        self,
        project_id: str,
        *,
        source_action_id: str,
        llm_provider: str,
        model: str,
        full_chain: bool,
        base_revision: str | None,
        base_project_signature: str,
        clip_count: int,
        existing_scene_count: int,
    ) -> VlogPlanningStart:
        if not project_id:
            raise ValueError("project_id is required")
        if not source_action_id:
            raise ValueError("source_action_id is required")
        if not base_project_signature:
            raise ValueError("base_project_signature is required")
        fingerprint = vlog_planning_input_fingerprint(
            operation="plan",
            llm_provider=llm_provider,
            model=model,
            full_chain=full_chain,
            base_revision=base_revision,
            base_project_signature=base_project_signature,
        )
        with self._lock:
            existing = self._run_for_action(project_id, source_action_id)
            if existing is not None:
                metadata = self._metadata(existing)
                attempt_id = str(metadata.get("attempt_id", "") or "")
                attempt = self._int(metadata.get("attempt"), 1)
                if metadata.get("input_fingerprint") != fingerprint:
                    return VlogPlanningStart(
                        existing.id,
                        attempt_id,
                        fingerprint,
                        base_project_signature,
                        attempt,
                        conflict_reason="input_fingerprint_mismatch",
                    )
                if existing.status == "done":
                    return VlogPlanningStart(
                        existing.id,
                        attempt_id,
                        fingerprint,
                        base_project_signature,
                        attempt,
                        replayed=True,
                    )
                if existing.status == "running":
                    return VlogPlanningStart(
                        existing.id,
                        attempt_id,
                        fingerprint,
                        base_project_signature,
                        attempt,
                        already_running=True,
                    )
                if metadata.get("base_project_signature") != base_project_signature:
                    return VlogPlanningStart(
                        existing.id,
                        attempt_id,
                        fingerprint,
                        base_project_signature,
                        attempt,
                        conflict_reason="project_changed",
                    )
                next_attempt = attempt + 1
                next_attempt_id = uuid.uuid4().hex
                self._reset_for_retry(
                    existing,
                    attempt=next_attempt,
                    attempt_id=next_attempt_id,
                )
                existing.revision += 1
                self._persist_and_emit(
                    existing,
                    kind="milestone",
                    message="已重新建立 VLOG 剪辑方案任务。",
                    progress=0.0,
                    facts=self._facts(existing),
                )
                return VlogPlanningStart(
                    existing.id,
                    next_attempt_id,
                    fingerprint,
                    base_project_signature,
                    next_attempt,
                )

            active = next((
                run for run in self._runs.values()
                if run.project_id == project_id
                and self._is_planning_run(run)
                and run.status == "running"
            ), None)
            if active is not None:
                metadata = self._metadata(active)
                return VlogPlanningStart(
                    active.id,
                    str(metadata.get("attempt_id", "") or ""),
                    fingerprint,
                    base_project_signature,
                    self._int(metadata.get("attempt"), 1),
                    conflict_reason="project_single_flight",
                )

            run = register_run(project_id=project_id, project_type="vlog", mode="full")
            register_step(
                run,
                step_id=_STEP_INSIGHT,
                label="提炼素材叙事洞察",
                produces=["memo"],
            )
            register_step(
                run,
                step_id=_STEP_TECHNIQUES,
                label="选择剪辑技法",
                depends_on=[_STEP_INSIGHT],
                produces=["memo"],
            )
            register_step(
                run,
                step_id=_STEP_TIMELINE,
                label="生成叙事蓝图与 EDL",
                depends_on=[_STEP_TECHNIQUES],
                produces=["script", "timeline"],
            )
            register_step(
                run,
                step_id=_STEP_CRITIC,
                label="导演复核",
                depends_on=[_STEP_TIMELINE],
                produces=["memo"],
            )
            register_step(
                run,
                step_id=_STEP_AUDIT,
                label="审计剪辑方案",
                depends_on=[_STEP_CRITIC],
                produces=["memo"],
            )
            register_step(
                run,
                step_id=_STEP_ALT_CUTS,
                label="生成备选剪法",
                depends_on=[_STEP_AUDIT],
                produces=["timeline"],
            )
            attempt_id = uuid.uuid4().hex
            now = time.time()
            run.steps[0].status = "running"
            run.steps[0].started_at = now
            run.current_step_id = _STEP_INSIGHT
            run.status = "running"
            run.updated_at = now
            run.revision += 1
            run.artifacts.append(ProductionArtifact(
                id=_TASK_ARTIFACT_ID,
                type="memo",
                title="VLOG 剪辑方案任务",
                producer="vlog.plan",
                source="ai",
                status="draft",
                version=1,
                provenance={
                    "source_action_id": source_action_id,
                    "operation": "plan",
                    "input_fingerprint": fingerprint,
                    "base_revision": base_revision,
                    "base_project_signature": base_project_signature,
                    "llm_provider": llm_provider.strip(),
                    "model": model.strip(),
                    "full_chain": full_chain,
                    "clip_count": clip_count,
                    "existing_scene_count": existing_scene_count,
                    "attempt": 1,
                    "attempt_id": attempt_id,
                    "attempt_status": "running",
                    "attempt_stage": "plan",
                    "completed_stages": [],
                    "progress_stage": "queued",
                    "progress_current": 0,
                    "progress_total": 0,
                    "output_signature": "",
                    "error": "",
                    "started_at": now,
                    "finished_at": None,
                },
            ))
            self._runs[run.id] = run
            prune_runs_in_memory(self._runs)
            self._persist_and_emit(
                run,
                kind="milestone",
                message=f"已开始为 {clip_count} 条素材生成 VLOG 剪辑方案。",
                progress=0.0,
                facts=self._facts(run),
            )
            return VlogPlanningStart(
                run.id,
                attempt_id,
                fingerprint,
                base_project_signature,
                1,
            )

    def sync_project(self, project: VlogProject) -> None:
        """Mirror one atomically persisted VLOG snapshot into its run."""
        run_id = project.planning_run_id
        attempt_id = project.planning_attempt_id
        if not run_id or not attempt_id:
            return
        with self._lock:
            run = self._runs.get(run_id)
            if run is None or not self._is_planning_run(run):
                return
            metadata = self._metadata(run)
            if metadata.get("attempt_id") != attempt_id:
                return
            before = self._signature(run)
            metadata.update({
                "attempt_status": project.planning_attempt_status or "running",
                "attempt_stage": project.planning_attempt_stage or "plan",
                "completed_stages": list(project.planning_attempt_completed_stages),
                "progress_stage": project.plan_progress_stage,
                "progress_current": project.plan_progress_current,
                "progress_total": project.plan_progress_total,
                "error": project.planning_attempt_error or project.pipeline_error or "",
            })
            status = project.planning_attempt_status
            if status == "succeeded":
                self._mark_succeeded(run, project)
            elif status == "failed":
                self._mark_terminal(
                    run,
                    run_status="failed",
                    error=project.planning_attempt_error or project.pipeline_error or "方案生成失败",
                )
            elif status in ("canceled", "superseded"):
                self._mark_terminal(
                    run,
                    run_status="blocked",
                    error="方案任务已取消，可按当前工程重新发起",
                )
            else:
                self._mark_running(run, project)
            if self._signature(run) == before:
                return
            run.revision += 1
            kind = self._event_kind(run)
            self._persist_and_emit(
                run,
                kind=kind,
                message=self._message(run),
                progress=self._progress(run),
                facts=self._facts(run),
            )

    def record_launch_failed(self, run_id: str, *, error: str) -> None:
        with self._lock:
            run = self._require_run(run_id)
            self._mark_terminal(run, run_status="failed", error=error)
            run.revision += 1
            self._persist_and_emit(
                run,
                kind="failure",
                message="VLOG 剪辑方案未能启动。",
                progress=self._progress(run),
                facts=self._facts(run),
            )

    def replay_is_current(self, run_id: str, project: VlogProject) -> bool:
        with self._lock:
            run = self._runs.get(run_id)
            if run is None or run.status != "done" or not self._is_planning_run(run):
                return False
            metadata = self._metadata(run)
            output_signature = str(metadata.get("output_signature", "") or "")
            return (
                project.planning_run_id == run.id
                and project.planning_attempt_status == "succeeded"
                and bool(output_signature)
                and output_signature == vlog_planning_output_signature(project)
            )

    def recover_interrupted_runs(self, project_getter: ProjectGetter) -> int:
        recovered = 0
        for run in list(self._runs.values()):
            if not self._is_planning_run(run) or run.status != "running":
                continue
            project = project_getter(run.project_id)
            if project is not None and project.planning_run_id == run.id:
                self.sync_project(project)
                if run.status != "running":
                    recovered += 1
                    continue
            with self._lock:
                metadata = self._metadata(run)
                metadata["attempt_status"] = "interrupted"
                self._mark_terminal(
                    run,
                    run_status="blocked",
                    error="应用退出或后端重启，VLOG 方案任务已中断",
                )
                run.revision += 1
                self._persist_and_emit(
                    run,
                    kind="blocked",
                    message="VLOG 方案任务因应用退出或后端重启而中断，可重新发起。",
                    progress=self._progress(run),
                    facts=self._facts(run),
                )
                recovered += 1
        return recovered

    def get(self, run_id: str) -> ProductionRun | None:
        with self._lock:
            return self._runs.get(run_id)

    def _mark_running(self, run: ProductionRun, project: VlogProject) -> None:
        metadata = self._metadata(run)
        completed = set(project.planning_attempt_completed_stages)
        active_id = self._step_for_stage(
            project.plan_progress_stage or project.planning_attempt_stage or "plan",
        )
        now = time.time()
        for step in run.steps:
            if self._step_completed(step.id, completed):
                step.status = "done"
                step.ended_at = step.ended_at or now
                step.error_message = None
            elif step.id == active_id:
                step.status = "running"
                step.started_at = step.started_at or now
                step.ended_at = None
                step.error_message = None
            elif step.status != "done":
                step.status = "pending"
                step.started_at = None
                step.ended_at = None
                step.error_message = None
        metadata["attempt_status"] = "running"
        run.status = "running"
        run.current_step_id = active_id
        run.updated_at = now

    def _mark_succeeded(self, run: ProductionRun, project: VlogProject) -> None:
        now = time.time()
        metadata = self._metadata(run)
        metadata.update({
            "attempt_status": "succeeded",
            "attempt_stage": "complete",
            "completed_stages": ["plan", "critic", "audit", "alt_cuts"],
            "output_signature": vlog_planning_output_signature(project),
            "scene_count": len(project.edl.scenes) if project.edl else 0,
            "alt_cut_count": len(project.edl.alt_cuts) if project.edl else 0,
            "error": "",
            "finished_at": project.planning_attempt_finished_at or now,
        })
        for step in run.steps:
            step.status = "done"
            step.started_at = step.started_at or now
            step.ended_at = step.ended_at or now
            step.error_message = None
        run.status = "done"
        run.current_step_id = _STEP_ALT_CUTS
        run.updated_at = now
        self._upsert_output_artifacts(run, project)

    def _mark_terminal(
        self,
        run: ProductionRun,
        *,
        run_status: Literal["failed", "blocked"],
        error: str,
    ) -> None:
        metadata = self._metadata(run)
        now = time.time()
        metadata.update({
            "attempt_status": "failed" if run_status == "failed" else "blocked",
            "error": error,
            "finished_at": now,
        })
        active = self._step(run)
        active.status = "failed" if run_status == "failed" else "blocked"
        active.ended_at = now
        active.error_message = error
        run.status = run_status
        run.updated_at = now

    def _reset_for_retry(
        self,
        run: ProductionRun,
        *,
        attempt: int,
        attempt_id: str,
    ) -> None:
        metadata = self._metadata(run)
        now = time.time()
        metadata.update({
            "attempt": attempt,
            "attempt_id": attempt_id,
            "attempt_status": "running",
            "attempt_stage": "plan",
            "completed_stages": [],
            "progress_stage": "queued",
            "progress_current": 0,
            "progress_total": 0,
            "output_signature": "",
            "error": "",
            "started_at": now,
            "finished_at": None,
        })
        run.artifacts = [
            artifact for artifact in run.artifacts
            if artifact.id not in (_SCRIPT_ARTIFACT_ID, _TIMELINE_ARTIFACT_ID)
        ]
        for index, step in enumerate(run.steps):
            step.status = "running" if index == 0 else "pending"
            step.started_at = now if index == 0 else None
            step.ended_at = None
            step.error_message = None
        run.status = "running"
        run.current_step_id = _STEP_INSIGHT
        run.updated_at = now

    def _upsert_output_artifacts(self, run: ProductionRun, project: VlogProject) -> None:
        metadata = self._metadata(run)
        scene_count = len(project.edl.scenes) if project.edl else 0
        alt_cut_count = len(project.edl.alt_cuts) if project.edl else 0
        script = next((item for item in run.artifacts if item.id == _SCRIPT_ARTIFACT_ID), None)
        if script is None:
            script = ProductionArtifact(
                id=_SCRIPT_ARTIFACT_ID,
                type="script",
                title="VLOG 剪辑脚本",
                producer="vlog.plan",
                source="ai",
                status="approved",
                version=1,
            )
            run.artifacts.append(script)
        script.provenance = {
            "scene_count": scene_count,
            "attempt": self._int(metadata.get("attempt"), 1),
            "output_signature": metadata.get("output_signature", ""),
        }
        timeline = next((item for item in run.artifacts if item.id == _TIMELINE_ARTIFACT_ID), None)
        if timeline is None:
            timeline = ProductionArtifact(
                id=_TIMELINE_ARTIFACT_ID,
                type="timeline",
                title="VLOG EDL 与备选剪法",
                producer="vlog.plan",
                source="ai",
                status="approved",
                version=1,
            )
            run.artifacts.append(timeline)
        timeline.provenance = {
            "scene_count": scene_count,
            "alt_cut_count": alt_cut_count,
            "attempt": self._int(metadata.get("attempt"), 1),
            "output_signature": metadata.get("output_signature", ""),
        }

    @staticmethod
    def _step_for_stage(stage: str) -> str:
        normalized = stage.replace("_", "-")
        if normalized in ("queued", "plan", "insight"):
            return _STEP_INSIGHT
        if normalized == "techniques":
            return _STEP_TECHNIQUES
        if normalized in ("skeleton", "scenes", "finalizing", "plan-revision"):
            return _STEP_TIMELINE
        if normalized == "critic":
            return _STEP_CRITIC
        if normalized in ("audit", "auditing"):
            return _STEP_AUDIT
        return _STEP_ALT_CUTS

    @staticmethod
    def _step_completed(step_id: str, completed: set[str]) -> bool:
        if step_id in (_STEP_INSIGHT, _STEP_TECHNIQUES, _STEP_TIMELINE):
            return "plan" in completed
        if step_id == _STEP_CRITIC:
            return "critic" in completed
        if step_id == _STEP_AUDIT:
            return "audit" in completed
        return "alt_cuts" in completed

    def _run_for_action(self, project_id: str, source_action_id: str) -> ProductionRun | None:
        return next((
            run for run in self._runs.values()
            if run.project_id == project_id
            and self._is_planning_run(run)
            and self._metadata(run).get("source_action_id") == source_action_id
        ), None)

    def _require_run(self, run_id: str) -> ProductionRun:
        run = self._runs.get(run_id)
        if run is None or not self._is_planning_run(run):
            raise ValueError("VLOG planning production run not found")
        return run

    @staticmethod
    def _is_planning_run(run: ProductionRun) -> bool:
        return any(step.id == _STEP_INSIGHT for step in run.steps)

    @staticmethod
    def _metadata(run: ProductionRun) -> dict[str, Any]:
        artifact = next((item for item in run.artifacts if item.id == _TASK_ARTIFACT_ID), None)
        if artifact is None:
            raise ValueError("VLOG planning metadata is missing")
        return artifact.provenance

    @staticmethod
    def _int(value: object, fallback: int = 0) -> int:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            return fallback
        return int(value)

    def _step(self, run: ProductionRun):
        step_id = run.current_step_id or _STEP_INSIGHT
        return next((step for step in run.steps if step.id == step_id), run.steps[0])

    def _progress(self, run: ProductionRun) -> float | None:
        if run.status == "done":
            return 1.0
        active_id = run.current_step_id or _STEP_INSIGHT
        try:
            index = _STEP_IDS.index(active_id)
        except ValueError:
            index = 0
        metadata = self._metadata(run)
        within = 0.0
        current = self._int(metadata.get("progress_current"))
        total = self._int(metadata.get("progress_total"))
        if active_id == _STEP_TIMELINE and total > 0:
            within = min(1.0, max(0.0, current / total))
        return min(0.99, (index + within) / len(_STEP_IDS))

    def _facts(self, run: ProductionRun) -> dict[str, WorkEventScalar]:
        metadata = self._metadata(run)
        return {
            "attempt": self._int(metadata.get("attempt"), 1),
            "attempt_id": str(metadata.get("attempt_id", "") or ""),
            "planning_status": str(metadata.get("attempt_status", "running")),
            "planning_stage": str(metadata.get("progress_stage") or metadata.get("attempt_stage") or "plan"),
            "clip_count": self._int(metadata.get("clip_count")),
            "scene_count": self._int(metadata.get("scene_count")),
            "alt_cut_count": self._int(metadata.get("alt_cut_count")),
            "model": str(metadata.get("model", "") or ""),
        }

    def _message(self, run: ProductionRun) -> str:
        if run.status == "done":
            facts = self._facts(run)
            return f"VLOG 剪辑方案已完成：{facts['scene_count']} 个场景、{facts['alt_cut_count']} 个备选剪法。"
        if run.status == "failed":
            return "VLOG 剪辑方案生成失败。"
        if run.status == "blocked":
            return "VLOG 剪辑方案任务已中断，可重新发起。"
        labels = {
            _STEP_INSIGHT: "正在提炼素材叙事洞察。",
            _STEP_TECHNIQUES: "正在选择适合这组素材的剪辑技法。",
            _STEP_TIMELINE: "正在生成叙事蓝图与逐场 EDL。",
            _STEP_CRITIC: "正在进行导演复核。",
            _STEP_AUDIT: "正在审计语义、时序和视听问题。",
            _STEP_ALT_CUTS: "正在生成平台化备选剪法。",
        }
        return labels.get(run.current_step_id or _STEP_INSIGHT, "VLOG 剪辑方案处理中。")

    @staticmethod
    def _event_kind(run: ProductionRun) -> WorkEventKind:
        if run.status == "done":
            return "milestone"
        if run.status == "failed":
            return "failure"
        if run.status == "blocked":
            return "blocked"
        return "progress"

    def _signature(self, run: ProductionRun) -> tuple[object, ...]:
        metadata = self._metadata(run)
        return (
            run.status,
            run.current_step_id,
            tuple((step.id, step.status, step.error_message) for step in run.steps),
            metadata.get("attempt_status"),
            metadata.get("attempt_stage"),
            tuple(metadata.get("completed_stages", [])),
            metadata.get("progress_stage"),
            metadata.get("progress_current"),
            metadata.get("progress_total"),
            metadata.get("output_signature"),
            metadata.get("error"),
        )

    def _persist_and_emit(
        self,
        run: ProductionRun,
        *,
        kind: WorkEventKind,
        message: str,
        progress: float | None,
        facts: dict[str, WorkEventScalar],
    ) -> None:
        persist_run(self._projects_root, run)
        event = create_work_event(
            run_id=run.id,
            project_id=run.project_id,
            project_type="vlog",
            step_id=run.current_step_id,
            status=run.status,
            kind=kind,
            revision=run.revision,
            message=message,
            progress=progress,
            facts=facts,
        )
        try:
            self._emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})
        except Exception:  # noqa: BLE001 - event delivery cannot roll back truth
            pass


__all__ = [
    "VlogPlanningProductionProjector",
    "VlogPlanningStart",
    "vlog_planning_input_fingerprint",
    "vlog_planning_output_signature",
    "vlog_planning_project_signature",
]
