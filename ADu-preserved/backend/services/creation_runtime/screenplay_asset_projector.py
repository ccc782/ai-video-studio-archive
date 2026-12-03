"""Project screenplay asset-image batches into ProductionRun and WorkEvents."""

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

_STEP_ID = "screenplay.asset-generation"
_BATCH_ARTIFACT_ID = "screenplay-asset-batch"

EventEmitter = Callable[[dict[str, object]], None]


class ScreenplayAssetProductionProjector:
    """Keep one durable ledger for a synchronous screenplay image batch.

    The image providers do not expose resumable job IDs. A process restart
    therefore converts pending/running entries into an explicit interrupted
    state instead of pretending that the vendor work is still progressing.
    """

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
        assets: list[dict[str, str]],
        source_action_id: str,
        model: str,
        estimated_credits: int | None = None,
    ) -> str:
        normalized: list[dict[str, str]] = []
        seen: set[str] = set()
        for item in assets:
            asset_id = str(item.get("id", "")).strip()
            if not asset_id or asset_id in seen:
                continue
            seen.add(asset_id)
            normalized.append({
                "id": asset_id,
                "name": str(item.get("name", "")).strip() or asset_id,
                "category": str(item.get("category", "")).strip(),
            })
        if not project_id:
            raise ValueError("project_id is required")
        if not source_action_id:
            raise ValueError("source_action_id is required")
        if not normalized:
            raise ValueError("at least one asset is required")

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
                label="生成角色场景资产",
                produces=["resources"],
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
                title="角色场景资产生成批次",
                producer="popcut.image-gen",
                source="ai",
                status="draft",
                version=1,
                provenance={
                    "source_action_id": source_action_id,
                    "model": model,
                    "estimated_credits": estimated_credits,
                    "assets": {
                        item["id"]: {
                            "asset_id": item["id"],
                            "name": item["name"],
                            "category": item["category"],
                            "status": "pending",
                        }
                        for item in normalized
                    },
                },
            ))
            self._runs[run.id] = run
            prune_runs_in_memory(self._runs)
            self._persist_and_emit(
                run,
                kind="milestone",
                message=f"已建立 {len(normalized)} 个角色场景资产的生成任务。",
                progress=0.0,
                facts=self._facts(run),
            )
            return run.id

    def record_started(
        self,
        run_id: str,
        *,
        asset_id: str,
        asset_name: str,
        asset_category: str,
        model: str,
    ) -> None:
        with self._lock:
            run, item = self._require_run_asset(run_id, asset_id)
            if str(item.get("status")) == "done":
                return
            before = self._signature(run)
            item.update({
                "name": asset_name or str(item.get("name", "")),
                "category": asset_category or str(item.get("category", "")),
                "model": model,
                "status": "running",
                "started_at": item.get("started_at") or time.time(),
                "error": "",
            })
            self._set_running(run)
            self._commit_if_changed(run, before)

    def record_succeeded(
        self,
        run_id: str,
        *,
        asset_id: str,
        asset_name: str,
        asset_category: str,
        model: str,
        path: str,
        url: str,
    ) -> None:
        with self._lock:
            run, item = self._require_run_asset(run_id, asset_id)
            before = self._signature(run)
            item.update({
                "name": asset_name or str(item.get("name", "")),
                "category": asset_category or str(item.get("category", "")),
                "model": model,
                "status": "done",
                "finished_at": time.time(),
                "path": path,
                "url": url,
                "error": "",
            })
            self._upsert_asset_artifact(run, item)
            self._derive_status(run)
            self._commit_if_changed(run, before)

    def record_failed(
        self,
        run_id: str,
        *,
        asset_id: str,
        asset_name: str,
        asset_category: str,
        model: str,
        error: str,
    ) -> None:
        with self._lock:
            run, item = self._require_run_asset(run_id, asset_id)
            before = self._signature(run)
            item.update({
                "name": asset_name or str(item.get("name", "")),
                "category": asset_category or str(item.get("category", "")),
                "model": model,
                "status": "error",
                "finished_at": time.time(),
                "error": error,
            })
            self._derive_status(run)
            self._commit_if_changed(run, before)

    def recover_interrupted_runs(self) -> int:
        """Turn unrecoverable synchronous calls into explicit retryable blocks."""
        recovered = 0
        with self._lock:
            for run in self._runs.values():
                if not self._is_asset_run(run) or run.status != "running":
                    continue
                assets = self._assets(self._metadata(run))
                interrupted = 0
                now = time.time()
                for item in assets.values():
                    if str(item.get("status", "pending")) not in ("pending", "running"):
                        continue
                    item.update({
                        "status": "interrupted",
                        "finished_at": now,
                        "error": "应用退出或后端重启，无法恢复这次同步图片请求",
                    })
                    interrupted += 1
                if not interrupted:
                    continue
                self._derive_status(run)
                run.revision += 1
                self._persist_and_emit(
                    run,
                    kind="blocked",
                    message=self._message(run),
                    progress=self._progress(run),
                    facts=self._facts(run),
                )
                recovered += 1
        return recovered

    def get(self, run_id: str) -> ProductionRun | None:
        with self._lock:
            return self._runs.get(run_id)

    def _run_for_action(self, project_id: str, source_action_id: str) -> ProductionRun | None:
        for run in self._runs.values():
            if run.project_id != project_id or not self._is_asset_run(run):
                continue
            if self._metadata(run).get("source_action_id") == source_action_id:
                return run
        return None

    def _require_run_asset(
        self,
        run_id: str,
        asset_id: str,
    ) -> tuple[ProductionRun, dict[str, Any]]:
        run = self._runs.get(run_id)
        if run is None or not self._is_asset_run(run):
            raise ValueError("asset production run not found")
        item = self._assets(self._metadata(run)).get(asset_id)
        if item is None:
            raise ValueError("asset is not part of the production run")
        return run, item

    @staticmethod
    def _is_asset_run(run: ProductionRun) -> bool:
        return any(step.id == _STEP_ID for step in run.steps)

    @staticmethod
    def _metadata(run: ProductionRun) -> dict[str, Any]:
        artifact = next(
            (item for item in run.artifacts if item.id == _BATCH_ARTIFACT_ID),
            None,
        )
        if artifact is None:
            raise ValueError("asset production metadata is missing")
        return artifact.provenance

    @staticmethod
    def _assets(metadata: dict[str, Any]) -> dict[str, dict[str, Any]]:
        raw = metadata.get("assets")
        if not isinstance(raw, dict):
            return {}
        result: dict[str, dict[str, Any]] = {}
        for key, value in cast(dict[object, object], raw).items():
            if not isinstance(value, dict):
                continue
            result[str(key)] = cast(dict[str, Any], value)
        return result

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
        assets = self._assets(self._metadata(run))
        statuses = [str(item.get("status", "pending")) for item in assets.values()]
        done = statuses.count("done")
        failed = sum(status in ("error", "interrupted") for status in statuses)
        terminal = done + failed
        step = next(item for item in run.steps if item.id == _STEP_ID)
        now = time.time()
        run.current_step_id = _STEP_ID
        if assets and terminal >= len(assets):
            step.ended_at = now
            if failed:
                step.status = "blocked"
                step.error_message = f"{failed} 个资产生成失败或中断，可重试"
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
    def _upsert_asset_artifact(run: ProductionRun, item: dict[str, Any]) -> None:
        asset_id = str(item.get("asset_id", ""))
        artifact_id = f"screenplay-asset-{asset_id}"
        artifact = next((entry for entry in run.artifacts if entry.id == artifact_id), None)
        if artifact is None:
            artifact = ProductionArtifact(
                id=artifact_id,
                type="resources",
                title=f"资产图 {str(item.get('name', asset_id))}",
                producer="popcut.image-gen",
                source="generated",
                status="draft",
                version=1,
            )
            run.artifacts.append(artifact)
        artifact.path = str(item.get("path", "") or "") or None
        artifact.url = str(item.get("url", "") or "") or None
        artifact.provenance = {
            "asset_id": asset_id,
            "asset_name": str(item.get("name", "")),
            "asset_category": str(item.get("category", "")),
            "model": str(item.get("model", "")),
        }

    def _counts(self, run: ProductionRun) -> tuple[int, int, int, int]:
        statuses = [
            str(item.get("status", "pending"))
            for item in self._assets(self._metadata(run)).values()
        ]
        expected = len(statuses)
        done = statuses.count("done")
        failed = sum(status in ("error", "interrupted") for status in statuses)
        running = sum(status in ("pending", "running") for status in statuses)
        return expected, done, failed, running

    def _progress(self, run: ProductionRun) -> float | None:
        expected, done, failed, _running = self._counts(run)
        return min(1.0, (done + failed) / expected) if expected else None

    def _facts(self, run: ProductionRun) -> dict[str, WorkEventScalar]:
        expected, done, failed, running = self._counts(run)
        return {
            "asset_count": expected,
            "done_count": done,
            "failed_count": failed,
            "running_count": running,
        }

    def _message(self, run: ProductionRun) -> str:
        expected, done, failed, running = self._counts(run)
        if run.status == "done":
            return f"{done}/{expected} 个角色场景资产已生成完成。"
        if run.status == "blocked":
            return f"{done}/{expected} 个完成，{failed} 个失败或中断，可重试。"
        return f"角色场景资产生成中：{done}/{expected} 完成，{running} 个处理中。"

    @staticmethod
    def _event_kind(run: ProductionRun) -> WorkEventKind:
        if run.status == "done":
            return "milestone"
        if run.status == "blocked":
            return "blocked"
        if run.status == "failed":
            return "failure"
        return "progress"

    def _commit_if_changed(self, run: ProductionRun, before: tuple[object, ...]) -> None:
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

    def _signature(self, run: ProductionRun) -> tuple[object, ...]:
        return (
            run.status,
            run.current_step_id,
            tuple((step.id, step.status, step.error_message) for step in run.steps),
            repr(self._metadata(run)),
            tuple(
                (artifact.id, artifact.path, artifact.url, repr(artifact.provenance))
                for artifact in run.artifacts
                if artifact.id != _BATCH_ARTIFACT_ID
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


__all__ = ["ScreenplayAssetProductionProjector"]
