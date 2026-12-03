"""Project SubtitleProject truth into the cross-module production ledger."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import asdict
from pathlib import Path

from services.event_hub import hub as event_hub
from state.production_run_state import (
    ProductionArtifact,
    ProductionArtifactType,
    ProductionRun,
    ProductionStatus,
    persist_run,
    prune_runs_in_memory,
    register_run,
    register_step,
)
from state.subtitle_state import SubtitleProject
from state.work_event_state import WorkEventKind, create_work_event

_SOURCE_STEP = "translation.source"
_TRANSCRIBE_STEP = "translation.transcribe"
_TRANSLATE_STEP = "translation.translate"
_STEP_IDS = (_SOURCE_STEP, _TRANSCRIBE_STEP, _TRANSLATE_STEP)

EventEmitter = Callable[[dict[str, object]], None]


class TranslationProductionProjector:
    """Maintain one resumable ProductionRun for an AI-native translation task.

    SubtitleProject remains authoritative. This projector only mirrors its
    state into the shared run ledger and emits transient WorkEvents after the
    durable run snapshot has been written.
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

    def ensure_run(
        self,
        project_id: str,
        *,
        existing_run_id: str | None = None,
    ) -> str:
        with self._lock:
            run = self._runs.get(existing_run_id or "")
            if run is None:
                candidates = [
                    item for item in self._runs.values()
                    if item.project_id == project_id
                    and item.project_type == "translation"
                    and self._is_translation_run(item)
                    and item.status in ("pending", "running", "blocked", "failed")
                ]
                run = max(candidates, key=lambda item: item.updated_at) if candidates else None
            if run is None:
                run = register_run(
                    project_id=project_id,
                    project_type="translation",
                    mode="full",
                )
                register_step(
                    run,
                    step_id=_SOURCE_STEP,
                    label="读取并登记源素材",
                    produces=["resources"],
                )
                register_step(
                    run,
                    step_id=_TRANSCRIBE_STEP,
                    label="识别原文字幕",
                    depends_on=[_SOURCE_STEP],
                    produces=["subtitle"],
                )
                register_step(
                    run,
                    step_id=_TRANSLATE_STEP,
                    label="翻译字幕",
                    depends_on=[_TRANSCRIBE_STEP],
                    produces=["subtitle"],
                )
                self._runs[run.id] = run
                prune_runs_in_memory(self._runs)
                self._persist_and_emit(
                    run,
                    kind="milestone",
                    message="翻译工程已建立，正在准备源素材。",
                )
            return run.id

    def record_launch_action(self, run_id: str, action_id: str) -> None:
        with self._lock:
            run = self._runs.get(run_id)
            if run is None:
                return
            before = self._signature(run)
            if action_id == "subtitle.source.import":
                self._set_step(run, _SOURCE_STEP, "done")
                run.current_step_id = _TRANSCRIBE_STEP
                run.status = "running"
            elif action_id == "subtitle.transcribe.start":
                self._set_step(run, _SOURCE_STEP, "done")
                self._set_step(run, _TRANSCRIBE_STEP, "running")
                run.current_step_id = _TRANSCRIBE_STEP
                run.status = "running"
            if self._signature(run) != before:
                run.revision += 1
                self._persist_and_emit(
                    run,
                    kind="progress",
                    message=self._message(run),
                )

    def sync_project(self, project: SubtitleProject) -> None:
        with self._lock:
            run = self._latest_run(project.project_id)
            if run is None:
                return
            before = self._signature(run)
            self._apply_project(run, project)
            self._upsert_artifacts(run, project)
            if self._signature(run) == before:
                return
            run.revision += 1
            kind = self._event_kind(run)
            self._persist_and_emit(
                run,
                kind=kind,
                message=self._message(run),
                progress=project.progress,
                facts={
                    "segments": len(project.segments),
                    "failed_ranges": len(project.transcribe_failures),
                    "detected_languages": ",".join(project.detected_languages),
                    "source_duration_ms": project.source_duration_ms,
                },
            )

    def get(self, run_id: str) -> ProductionRun | None:
        with self._lock:
            return self._runs.get(run_id)

    def _latest_run(self, project_id: str) -> ProductionRun | None:
        candidates = [
            item for item in self._runs.values()
            if item.project_id == project_id
            and item.project_type == "translation"
            and self._is_translation_run(item)
            and item.status in ("pending", "running", "blocked", "failed")
        ]
        return max(candidates, key=lambda item: item.updated_at) if candidates else None

    @staticmethod
    def _is_translation_run(run: ProductionRun) -> bool:
        return any(step.id in _STEP_IDS for step in run.steps)

    def _apply_project(self, run: ProductionRun, project: SubtitleProject) -> None:
        if project.source_path:
            self._set_step(run, _SOURCE_STEP, "done")
        if project.status == "transcribing":
            self._set_step(run, _TRANSCRIBE_STEP, "running")
            run.current_step_id = _TRANSCRIBE_STEP
            run.status = "running"
        elif project.status == "transcribed":
            if project.transcribe_failures:
                self._set_step(
                    run,
                    _TRANSCRIBE_STEP,
                    "blocked",
                    error_message=f"{len(project.transcribe_failures)} 个识别区间失败",
                )
                run.current_step_id = _TRANSCRIBE_STEP
            else:
                self._set_step(run, _TRANSCRIBE_STEP, "done")
                self._set_step(run, _TRANSLATE_STEP, "blocked")
                run.current_step_id = _TRANSLATE_STEP
            run.status = "blocked"
        elif project.status == "translating":
            self._set_step(run, _TRANSCRIBE_STEP, "done")
            self._set_step(run, _TRANSLATE_STEP, "running")
            run.current_step_id = _TRANSLATE_STEP
            run.status = "running"
        elif project.status == "ready":
            self._set_step(run, _TRANSCRIBE_STEP, "done")
            self._set_step(run, _TRANSLATE_STEP, "done")
            run.current_step_id = _TRANSLATE_STEP
            run.status = "done"
        elif project.status == "error":
            current = run.current_step_id or _TRANSCRIBE_STEP
            self._set_step(
                run,
                current,
                "failed",
                error_message=project.error_message or "字幕任务失败",
            )
            run.status = "failed"

    @staticmethod
    def _set_step(
        run: ProductionRun,
        step_id: str,
        status: ProductionStatus,
        *,
        error_message: str | None = None,
    ) -> None:
        step = next((item for item in run.steps if item.id == step_id), None)
        if step is None:
            return
        now = time.time()
        if step.status != status:
            step.status = status
            if status == "running" and step.started_at is None:
                step.started_at = now
            if status in ("done", "failed"):
                step.ended_at = now
        step.error_message = error_message
        run.updated_at = now

    @staticmethod
    def _upsert_artifacts(run: ProductionRun, project: SubtitleProject) -> None:
        if project.source_path:
            TranslationProductionProjector._upsert_artifact(
                run,
                artifact_id="translation-source",
                artifact_type="resources",
                title=project.source_filename or "源素材",
                path=project.source_path,
                producer="subtitle.import_source_path",
                provenance={
                    "duration_ms": project.source_duration_ms,
                    "source_kind": project.source_kind,
                },
            )
        if project.segments:
            translated_languages = sorted({
                language
                for segment in project.segments
                for language, text in segment.translations.items()
                if text.strip()
            })
            TranslationProductionProjector._upsert_artifact(
                run,
                artifact_id="translation-subtitles",
                artifact_type="subtitle",
                title="字幕工程",
                path=None,
                producer="subtitle.transcribe",
                provenance={
                    "segments": len(project.segments),
                    "detected_languages": list(project.detected_languages),
                    "translated_languages": translated_languages,
                    "project_version": project.version,
                },
            )

    @staticmethod
    def _upsert_artifact(
        run: ProductionRun,
        *,
        artifact_id: str,
        artifact_type: ProductionArtifactType,
        title: str,
        path: str | None,
        producer: str,
        provenance: dict[str, object],
    ) -> None:
        existing = next((item for item in run.artifacts if item.id == artifact_id), None)
        if existing is None:
            run.artifacts.append(ProductionArtifact(
                id=artifact_id,
                type=artifact_type,
                title=title,
                producer=producer,
                source="generated" if artifact_type == "subtitle" else "user",
                status="draft",
                version=1,
                path=path,
                provenance=dict(provenance),
            ))
            return
        existing.title = title
        existing.path = path
        existing.provenance = dict(provenance)

    @staticmethod
    def _signature(run: ProductionRun) -> tuple[object, ...]:
        return (
            run.status,
            run.current_step_id,
            tuple((step.id, step.status, step.error_message) for step in run.steps),
            tuple(
                (artifact.id, artifact.title, artifact.path, repr(artifact.provenance))
                for artifact in run.artifacts
            ),
        )

    @staticmethod
    def _event_kind(run: ProductionRun) -> WorkEventKind:
        if run.status == "failed":
            return "failure"
        if run.status == "blocked":
            return "blocked"
        if run.status == "done":
            return "milestone"
        return "progress"

    @staticmethod
    def _message(run: ProductionRun) -> str:
        step = next(
            (item for item in run.steps if item.id == run.current_step_id),
            None,
        )
        if run.status == "done":
            return "字幕识别与翻译已完成。"
        if run.status == "failed":
            return step.error_message if step and step.error_message else "字幕任务失败。"
        if run.status == "blocked":
            if step and step.id == _TRANSCRIBE_STEP:
                return step.error_message or "字幕识别需要处理失败区间。"
            return "原文字幕已完成，等待确认目标语言。"
        return step.label if step else "翻译工程正在推进。"

    def _persist_and_emit(
        self,
        run: ProductionRun,
        *,
        kind: WorkEventKind,
        message: str,
        progress: float | None = None,
        facts: dict[str, str | int | float | bool | None] | None = None,
    ) -> None:
        persist_run(self._projects_root, run)
        event = create_work_event(
            run_id=run.id,
            project_id=run.project_id,
            project_type="translation",
            step_id=run.current_step_id,
            status=run.status,
            kind=kind,
            revision=run.revision,
            message=message,
            progress=progress,
            facts=facts,
        )
        self._emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})


__all__ = ["TranslationProductionProjector"]
