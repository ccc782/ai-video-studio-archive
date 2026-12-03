"""Project screenplay video jobs into ProductionRun and transient WorkEvents."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import asdict
from pathlib import Path
from typing import Any, cast

from services.event_hub import hub as event_hub
from state.production_run_state import (
    ProductionArtifact,
    ProductionRun,
    persist_run,
    prune_runs_in_memory,
    register_run,
    register_step,
)
from state.work_event_state import WorkEventKind, WorkEventScalar, create_work_event

_STEP_ID = "screenplay.video-generation"
_BATCH_ARTIFACT_ID = "screenplay-video-batch"

EventEmitter = Callable[[dict[str, object]], None]


class ScreenplayVideoProductionProjector:
    """Mirror authoritative Popcut video jobs into one resumable batch run."""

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

    def start_batch(
        self,
        project_id: str,
        *,
        shot_ids: list[str],
        source_action_id: str,
        model: str,
        resolution: str,
        estimated_credits: int | None = None,
    ) -> str:
        normalized_shot_ids = list(dict.fromkeys(item for item in shot_ids if item))
        if not project_id:
            raise ValueError("project_id is required")
        if not normalized_shot_ids:
            raise ValueError("at least one shot_id is required")
        with self._lock:
            existing = self._run_for_action(project_id, source_action_id)
            if existing is not None:
                return existing.id
            run = register_run(
                project_id=project_id,
                project_type="screenplay",
                mode="resume",
            )
            step = register_step(
                run,
                step_id=_STEP_ID,
                label="生成分镜视频",
                produces=["preview"],
            )
            now = time.time()
            step.status = "running"
            step.started_at = now
            run.current_step_id = _STEP_ID
            run.status = "running"
            run.updated_at = now
            run.revision += 1
            run.artifacts.append(ProductionArtifact(
                id=_BATCH_ARTIFACT_ID,
                type="resources",
                title="分镜视频生成批次",
                producer="popcut.video-gen",
                source="ai",
                status="draft",
                version=1,
                provenance={
                    "source_action_id": source_action_id,
                    "shot_ids": normalized_shot_ids,
                    "model": model,
                    "resolution": resolution,
                    "estimated_credits": estimated_credits,
                    "jobs": {},
                },
            ))
            self._runs[run.id] = run
            prune_runs_in_memory(self._runs)
            self._persist_and_emit(
                run,
                kind="milestone",
                message=f"已建立 {len(normalized_shot_ids)} 个分镜视频的生成任务。",
                progress=0.0,
                facts={
                    "shot_count": len(normalized_shot_ids),
                    "done_count": 0,
                    "failed_count": 0,
                },
            )
            return run.id

    def ensure_run(
        self,
        project_id: str,
        *,
        existing_run_id: str | None,
        shot_id: str,
        model: str,
        resolution: str,
    ) -> str:
        with self._lock:
            existing = self._runs.get(existing_run_id or "")
            if existing is not None and self._is_video_run(existing):
                return existing.id
        auto_action_id = f"auto:{project_id}:{shot_id}:{time.time_ns()}"
        return self.start_batch(
            project_id,
            shot_ids=[shot_id],
            source_action_id=auto_action_id,
            model=model,
            resolution=resolution,
        )

    def record_job_submitted(
        self,
        run_id: str,
        job_id: str,
        job: dict[str, object],
    ) -> None:
        with self._lock:
            run = self._runs.get(run_id)
            if run is None or not self._is_video_run(run):
                return
            before = self._signature(run)
            metadata = self._metadata(run)
            jobs = self._jobs(metadata)
            jobs[job_id] = {
                "shot_id": str(job.get("shot_id", "")),
                "status": str(job.get("status", "pending")),
                "model": str(job.get("model", "")),
                "duration_sec": self._number(job.get("duration_sec")),
                "submitted_at": self._number(job.get("submitted_at")),
            }
            metadata["jobs"] = jobs
            shot_id = str(job.get("shot_id", ""))
            shot_ids = self._string_list(metadata.get("shot_ids"))
            if shot_id and shot_id not in shot_ids:
                shot_ids.append(shot_id)
                metadata["shot_ids"] = shot_ids
            self._set_running(run)
            if self._signature(run) == before:
                return
            run.revision += 1
            self._persist_and_emit(
                run,
                kind="progress",
                message=self._message(run),
                progress=self._progress(run),
                facts=self._facts(run),
            )

    def record_submission_failed(
        self,
        run_id: str,
        *,
        shot_id: str,
        model: str,
        error: str,
    ) -> None:
        now = time.time()
        self.sync_job(
            run_id,
            f"submission-error:{shot_id}",
            {
                "shot_id": shot_id,
                "status": "error",
                "model": model,
                "submitted_at": now,
                "finished_at": now,
                "error": error,
            },
        )

    def sync_job(
        self,
        run_id: str,
        job_id: str,
        job: dict[str, object],
    ) -> None:
        with self._lock:
            run = self._runs.get(run_id)
            if run is None or not self._is_video_run(run):
                return
            before = self._signature(run)
            metadata = self._metadata(run)
            jobs = self._jobs(metadata)
            current = jobs.get(job_id, {})
            current.update({
                "shot_id": str(job.get("shot_id", current.get("shot_id", ""))),
                "status": str(job.get("status", current.get("status", "pending"))),
                "model": str(job.get("model", current.get("model", ""))),
                "duration_sec": self._number(job.get("duration_sec", current.get("duration_sec"))),
                "submitted_at": self._number(job.get("submitted_at", current.get("submitted_at"))),
                "finished_at": self._number(job.get("finished_at")),
                "path": str(job.get("path", "") or ""),
                "url": str(job.get("url", "") or ""),
                "error": str(job.get("error", "") or ""),
            })
            jobs[job_id] = current
            metadata["jobs"] = jobs
            self._upsert_video_artifact(run, job_id, current)
            self._derive_status(run)
            if self._signature(run) == before:
                return
            run.revision += 1
            self._persist_and_emit(
                run,
                kind=self._event_kind(run),
                message=self._message(run),
                progress=self._progress(run),
                facts=self._facts(run),
            )

    def get(self, run_id: str) -> ProductionRun | None:
        with self._lock:
            return self._runs.get(run_id)

    def _run_for_action(self, project_id: str, source_action_id: str) -> ProductionRun | None:
        for run in self._runs.values():
            if run.project_id != project_id or not self._is_video_run(run):
                continue
            if self._metadata(run).get("source_action_id") == source_action_id:
                return run
        return None

    @staticmethod
    def _is_video_run(run: ProductionRun) -> bool:
        return any(step.id == _STEP_ID for step in run.steps)

    @staticmethod
    def _metadata(run: ProductionRun) -> dict[str, Any]:
        artifact = next(
            (item for item in run.artifacts if item.id == _BATCH_ARTIFACT_ID),
            None,
        )
        if artifact is None:
            artifact = ProductionArtifact(
                id=_BATCH_ARTIFACT_ID,
                type="resources",
                title="分镜视频生成批次",
                producer="popcut.video-gen",
                source="ai",
                status="draft",
                version=1,
                provenance={"shot_ids": [], "jobs": {}},
            )
            run.artifacts.append(artifact)
        return artifact.provenance

    @staticmethod
    def _jobs(metadata: dict[str, Any]) -> dict[str, dict[str, Any]]:
        raw = metadata.get("jobs")
        if not isinstance(raw, dict):
            return {}
        result: dict[str, dict[str, Any]] = {}
        for key, value in cast(dict[object, object], raw).items():
            if not isinstance(value, dict):
                continue
            result[str(key)] = {
                str(inner_key): inner_value
                for inner_key, inner_value in cast(dict[object, object], value).items()
            }
        return result

    @staticmethod
    def _string_list(value: object) -> list[str]:
        return [str(item) for item in cast(list[object], value)] if isinstance(value, list) else []

    @staticmethod
    def _number(value: object) -> int | float | None:
        return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None

    @staticmethod
    def _set_running(run: ProductionRun) -> None:
        step = next(item for item in run.steps if item.id == _STEP_ID)
        now = time.time()
        step.status = "running"
        step.started_at = step.started_at or now
        step.ended_at = None
        step.error_message = None
        run.status = "running"
        run.current_step_id = _STEP_ID
        run.updated_at = now

    def _derive_status(self, run: ProductionRun) -> None:
        metadata = self._metadata(run)
        expected = self._string_list(metadata.get("shot_ids"))
        jobs = self._jobs(metadata)
        statuses = [str(item.get("status", "pending")) for item in jobs.values()]
        done = statuses.count("done")
        failed = statuses.count("error")
        terminal = done + failed
        step = next(item for item in run.steps if item.id == _STEP_ID)
        now = time.time()
        run.current_step_id = _STEP_ID
        if expected and terminal >= len(expected):
            step.ended_at = now
            if failed:
                step.status = "blocked"
                step.error_message = f"{failed} 个分镜视频生成失败，可重试"
                run.status = "blocked"
            else:
                step.status = "done"
                step.error_message = None
                run.status = "done"
        else:
            step.status = "running"
            step.started_at = step.started_at or now
            step.ended_at = None
            step.error_message = None
            run.status = "running"
        run.updated_at = now

    @staticmethod
    def _upsert_video_artifact(
        run: ProductionRun,
        job_id: str,
        job: dict[str, Any],
    ) -> None:
        if str(job.get("status")) != "done":
            return
        shot_id = str(job.get("shot_id", ""))
        artifact_id = f"screenplay-video-{shot_id or job_id}"
        artifact = next((item for item in run.artifacts if item.id == artifact_id), None)
        if artifact is None:
            artifact = ProductionArtifact(
                id=artifact_id,
                type="preview",
                title=f"分镜视频 {shot_id or job_id}",
                producer="popcut.video-gen",
                source="generated",
                status="draft",
                version=1,
            )
            run.artifacts.append(artifact)
        artifact.path = str(job.get("path", "") or "") or None
        artifact.url = str(job.get("url", "") or "") or None
        artifact.provenance = {
            "job_id": job_id,
            "shot_id": shot_id,
            "model": str(job.get("model", "")),
            "duration_sec": job.get("duration_sec"),
        }

    def _counts(self, run: ProductionRun) -> tuple[int, int, int, int]:
        metadata = self._metadata(run)
        expected = len(self._string_list(metadata.get("shot_ids")))
        statuses = [
            str(item.get("status", "pending"))
            for item in self._jobs(metadata).values()
        ]
        done = statuses.count("done")
        failed = statuses.count("error")
        running = sum(status in ("pending", "queued", "running") for status in statuses)
        return expected, done, failed, running

    def _progress(self, run: ProductionRun) -> float | None:
        expected, done, failed, _running = self._counts(run)
        return min(1.0, (done + failed) / expected) if expected else None

    def _facts(self, run: ProductionRun) -> dict[str, WorkEventScalar]:
        expected, done, failed, running = self._counts(run)
        return {
            "shot_count": expected,
            "done_count": done,
            "failed_count": failed,
            "running_count": running,
        }

    def _message(self, run: ProductionRun) -> str:
        expected, done, failed, running = self._counts(run)
        if run.status == "done":
            return f"{done}/{expected} 个分镜视频已生成完成。"
        if run.status == "blocked":
            return f"{done}/{expected} 个完成，{failed} 个失败，等待处理或重试。"
        return f"分镜视频生成中：{done}/{expected} 完成，{running} 个处理中。"

    @staticmethod
    def _event_kind(run: ProductionRun) -> WorkEventKind:
        if run.status == "done":
            return "milestone"
        if run.status == "blocked":
            return "blocked"
        if run.status == "failed":
            return "failure"
        return "progress"

    @staticmethod
    def _signature(run: ProductionRun) -> tuple[object, ...]:
        return (
            run.status,
            run.current_step_id,
            tuple((step.id, step.status, step.error_message) for step in run.steps),
            tuple(
                (artifact.id, artifact.path, artifact.url, repr(artifact.provenance))
                for artifact in run.artifacts
            ),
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
            project_type="screenplay",
            step_id=run.current_step_id,
            status=run.status,
            kind=kind,
            revision=run.revision,
            message=message,
            progress=progress,
            facts=facts,
        )
        self._emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})


__all__ = ["ScreenplayVideoProductionProjector"]
