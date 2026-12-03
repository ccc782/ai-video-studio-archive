"""Durable ownership for conversational timeline subtitle generation.

The existing timeline subtitle endpoint continues to own ASR/translation and
the renderer continues to own the final timeline write.  This projector keeps
those two boundaries in one idempotent ProductionRun so a repeated conversation
action never launches the paid ASR call twice and a generated result can be
replayed after a renderer/network interruption.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import threading
import time
import uuid
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from copy import deepcopy
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Literal, cast

from services.event_hub import hub as event_hub
from state.production_run_state import (
    ProductionArtifact,
    ProductionRun,
    ProjectTypeStr,
    finish_run,
    persist_run,
    prune_runs_in_memory,
    register_run,
    register_step,
    load_runs_for_project,
)
from services.creation_runtime.subtitle_process_lock import SubtitleProcessBusy, subtitle_process_lock
from state.work_event_state import WorkEventKind, WorkEventScalar, create_work_event

_TASK_ARTIFACT_ID = "timeline-subtitle-task"
_OUTPUT_ARTIFACT_ID = "timeline-subtitle-draft"
_STEP_GENERATE = "timeline.subtitle.generate"
# A run whose result waits this long to be written into the timeline lost its writer (closed, restarted, or a writer that
# never reported, 2026-11-10 口播粗剪实测): it no longer blocks the project's next subtitle run. Writing takes seconds.
STALE_PROJECTION_SEC = 10 * 60
_STEP_APPLY = "timeline.subtitle.apply"
# Written by restart recovery. The same request replayed into the new backend (backendFetch re-sends it once the
# connection drops, T4 11-16) no longer matches its fingerprint: the account scope and service identities are per process.
INTERRUPTED_BY_RESTART = "应用退出或后端重启，字幕识别任务已中断"
_logger = logging.getLogger(__name__)

EventEmitter = Callable[[dict[str, object]], None]
SubtitleResultPayload = list[dict[str, object]]
ReceiptStage = Literal["clip", "asr", "translation"]


@dataclass(frozen=True)
class TimelineSubtitleStart:
    run_id: str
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


def timeline_subtitle_input_fingerprint(
    *,
    project_type: ProjectTypeStr,
    base_revision: str,
    provider: str,
    clips: Sequence[tuple[str, str, str | None]],
    target_languages: Sequence[str],
    execution_identity: dict[str, object] | None = None,
) -> str:
    """Bind the request to caller-verified bytes and processing policy.

    Legacy callers without execution_identity retain metadata-only tracking;
    the paid HTTP path always supplies the verified identity.
    """
    return _stable_hash({
        "project_type": project_type,
        "base_revision": base_revision,
        "provider": provider,
        "clips": list(clips),
        "target_languages": list(target_languages),
        "execution_identity": execution_identity,
    })


class TimelineSubtitleProductionProjector:
    """Track paid subtitle generation and the renderer's atomic projection."""

    def __init__(
        self,
        *,
        runs: dict[str, ProductionRun],
        projects_root: Path,
        event_emitter: EventEmitter | None = None,
    ) -> None:
        self._runs = runs
        self._projects_root = projects_root.resolve()
        self._emit = event_emitter or event_hub.emit
        self._lock = threading.RLock()
        self._disk_versions: dict[str, bytes] = {}
        self._transaction_project: str | None = None
        self._transaction_fd: int | None = None

    @contextmanager
    def _transaction(self, project_id: str, *, refresh: bool = False) -> Iterator[None]:
        """Reload under a short process lock; no model/network call is made here."""
        self._validate_project_id(project_id)
        with self._lock:
            if self._transaction_project is not None:
                if self._transaction_project != project_id:
                    raise ValueError("Nested subtitle transaction belongs to a different project")
                yield
                return
            with subtitle_process_lock(self._projects_root, project_id, "state", timeout=5) as fd:
                os.lseek(fd, 0, os.SEEK_SET)
                version = os.read(fd, 129)
                if version and not re.fullmatch(b"[a-f0-9]{32}", version):
                    raise ValueError("字幕制作记录同步状态无法核对。")
                self._transaction_project, self._transaction_fd = project_id, fd
                try:
                    if refresh or self._disk_versions.get(project_id) != version:
                        loaded = [run for run in load_runs_for_project(self._projects_root, project_id, strict=True)
                                  if self._is_subtitle_run(run)]
                        ids = {run.id for run in loaded}
                        if any(run.project_id == project_id and self._is_subtitle_run(run) and run.id not in ids
                               for run in self._runs.values()):
                            raise ValueError("字幕制作记录已移走，未继续提交付费识别。")
                        for run in loaded:
                            previous = self._runs.get(run.id)
                            if previous is not None:
                                # AppState and observers may hold the dataclass itself.
                                previous.__dict__.update(run.__dict__)
                            else:
                                self._runs[run.id] = run
                        self._disk_versions[project_id] = version
                    yield
                except BaseException:
                    self._disk_versions.pop(project_id, None)
                    raise
                finally:
                    self._transaction_project = None
                    self._transaction_fd = None
                    # Disk history is available for the whole transaction, so
                    # old paid receipts remain discoverable without retaining
                    # every completed run in AppState after the lookup.
                    prune_runs_in_memory(self._runs)

    @contextmanager
    def _run_transaction(self, run_id: str, *, refresh: bool = False) -> Iterator[None]:
        with self._lock:
            known = self._runs.get(run_id)
            if known is not None:
                project_id = known.project_id
            else:
                if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", run_id):
                    raise ValueError("timeline subtitle production run not found")
                matches = list(self._projects_root.glob(f"*/production_runs/{run_id}.json"))
                if len(matches) != 1:
                    raise ValueError("timeline subtitle production run not found")
                project_id = matches[0].parent.parent.name
                refresh = True
            with self._transaction(project_id, refresh=refresh):
                yield

    @contextmanager
    def generation_claim(self, project_id: str) -> Iterator[None]:
        """Exclusive execution ownership, separate from records so cancellation stays live."""
        with subtitle_process_lock(self._projects_root, project_id, "execution"):
            with self._transaction(project_id, refresh=True):
                self._recover_project(project_id)
            yield

    def _recover_project(self, project_id: str) -> int:
        recovered = 0
        for run in list(self._runs.values()):
            if run.project_id == project_id and self._is_subtitle_run(run) and run.status == "running":
                self.record_failed(run.id, error=INTERRUPTED_BY_RESTART)
                recovered += 1
        return recovered

    def start(
        self,
        project_id: str,
        *,
        project_type: ProjectTypeStr,
        source_action_id: str,
        base_revision: str,
        provider: str,
        clips: Sequence[tuple[str, str, str | None]],
        target_languages: Sequence[str],
        execution_identity: dict[str, object] | None = None,
        execution_id: str | None = None,
    ) -> TimelineSubtitleStart:
        self._validate_project_id(project_id)
        if not source_action_id:
            raise ValueError("source_action_id is required")
        if not base_revision:
            raise ValueError("base_revision is required")
        if provider not in ("gemini", "volcengine", "motiongit"):  # motiongit：C10 mg-asr
            raise ValueError("provider must be gemini, volcengine or motiongit")
        if not clips:
            raise ValueError("timeline has no subtitle-eligible media")
        normalized_languages = [item.strip() for item in target_languages if item.strip()]
        if not normalized_languages:
            raise ValueError("target_languages is required")
        fingerprint = timeline_subtitle_input_fingerprint(
            project_type=project_type,
            base_revision=base_revision,
            provider=provider,
            clips=clips,
            target_languages=normalized_languages,
            execution_identity=execution_identity,
        )
        execution_id = execution_id or f"legacy:{source_action_id}"

        with self._transaction(project_id, refresh=True):
            cancelled = self._run_for_execution(project_id, source_action_id, execution_id)
            if cancelled is not None and self._metadata(cancelled).get("cancel_requested"):
                return TimelineSubtitleStart(cancelled.id, self._int(self._metadata(cancelled).get("attempt"), 1),
                                             conflict_reason="subtitle_cancelled")
            existing = self._run_for_action(project_id, source_action_id)
            if existing is not None:
                metadata = self._metadata(existing)
                attempt = self._int(metadata.get("attempt"), 1)
                if metadata.get("cancel_requested") and (
                    metadata.get("execution_id") == execution_id or existing.status == "running"
                ):
                    return TimelineSubtitleStart(existing.id, attempt, conflict_reason="subtitle_cancelled")
                if metadata.get("input_fingerprint") != fingerprint:
                    interrupted = existing.status == "failed" and metadata.get("error") == INTERRUPTED_BY_RESTART
                    return TimelineSubtitleStart(
                        run_id=existing.id,
                        attempt=attempt,
                        conflict_reason=("subtitle_interrupted_by_restart" if interrupted
                                         else "input_fingerprint_mismatch"),
                    )
                if existing.status == "done" or (
                    existing.status == "blocked" and self._output(existing) is not None
                ):
                    return TimelineSubtitleStart(existing.id, attempt, replayed=True)
                if existing.status == "running":
                    return TimelineSubtitleStart(existing.id, attempt, already_running=True)
                self._reset_for_retry(existing, attempt=attempt + 1, execution_id=execution_id)
                self._persist_and_emit(existing)
                return TimelineSubtitleStart(existing.id, attempt + 1)

            active = self._active_run(project_id)
            if active is not None and active.status == "blocked" and time.time() - active.updated_at > STALE_PROJECTION_SEC:
                self._close_stale_projection(active)
                active = self._active_run(project_id)
            if active is not None:
                return TimelineSubtitleStart(
                    run_id=active.id,
                    attempt=self._int(self._metadata(active).get("attempt"), 1),
                    conflict_reason="another_timeline_subtitle_run_is_active",
                )

            run = register_run(
                project_id=project_id,
                project_type=project_type,
                mode="incremental",
            )
            register_step(
                run,
                step_id=_STEP_GENERATE,
                label="识别并生成字幕",
                produces=["subtitle"],
            )
            register_step(
                run,
                step_id=_STEP_APPLY,
                label="写入当前时间线",
                depends_on=[_STEP_GENERATE],
                produces=["timeline"],
            )
            now = time.time()
            generation_step = self._step(run, _STEP_GENERATE)
            generation_step.status = "running"
            generation_step.started_at = now
            run.current_step_id = _STEP_GENERATE
            run.revision += 1
            run.artifacts.append(ProductionArtifact(
                id=_TASK_ARTIFACT_ID,
                type="memo",
                title="时间线字幕生成任务",
                producer="timeline.generate-subtitles",
                source="user",
                status="draft",
                version=1,
                provenance={
                    "workflow": "timeline-subtitle-generation",
                    "source_action_id": source_action_id,
                    "input_fingerprint": fingerprint,
                    "base_revision": base_revision,
                    "provider": provider,
                    "execution_identity_digest": _stable_hash(execution_identity),
                    "execution_id": execution_id,
                    "cancel_requested": False,
                    "target_languages": normalized_languages,
                    "clip_count": len(clips),
                    "attempt": 1,
                    "attempt_id": uuid.uuid4().hex,
                    "generated_clip_count": 0,
                    "generated_subtitle_count": 0,
                    "error_count": 0,
                    "resulting_revision": "",
                },
            ))
            self._runs[run.id] = run
            prune_runs_in_memory(self._runs)
            self._persist_and_emit(run)
            return TimelineSubtitleStart(run.id, 1)

    def cancel_action(
        self, project_id: str, *, project_type: ProjectTypeStr, source_action_id: str,
        base_revision: str, execution_id: str,
    ) -> ProductionRun:
        """Cancel exactly one HTTP execution, including cancellation before start.

        A preflight tombstone uses the same ledger and survives a backend
        restart. A late cancel for an old execution cannot stop a newer retry.
        An active cloud call stays running until its executor drains/settles.
        """
        self._validate_project_id(project_id)
        if not source_action_id or not base_revision or not execution_id:
            raise ValueError("subtitle cancellation identity is required")
        with self._transaction(project_id, refresh=True):
            run = self._run_for_execution(project_id, source_action_id, execution_id)
            if run is not None:
                metadata = self._metadata(run)
                if run.project_type != project_type or metadata.get("base_revision") != base_revision:
                    raise ValueError("字幕取消请求与原任务不匹配")
                if run.status == "done" or metadata.get("cancel_requested"):
                    return run
                metadata["cancel_requested"] = True
                if run.status == "blocked":
                    return self.record_failed(run.id, error="字幕生成已取消，识别结果已保留，未继续写入。")
                run.updated_at = time.time()
                run.revision += 1
                self._persist_and_emit(run)
                return run
            run = register_run(project_id=project_id, project_type=project_type, mode="incremental")
            register_step(run, step_id=_STEP_GENERATE, label="识别并生成字幕", produces=["subtitle"])
            register_step(run, step_id=_STEP_APPLY, label="写入当前时间线", depends_on=[_STEP_GENERATE], produces=["timeline"])
            step = self._step(run, _STEP_GENERATE)
            step.status = "failed"
            step.ended_at = time.time()
            step.error_message = "字幕生成已取消，未启动识别。"
            run.current_step_id = _STEP_GENERATE
            run.artifacts.append(ProductionArtifact(
                id=_TASK_ARTIFACT_ID, type="memo", title="时间线字幕生成任务",
                producer="timeline.generate-subtitles", source="user", status="draft", version=1,
                provenance={
                    "workflow": "timeline-subtitle-generation", "source_action_id": source_action_id,
                    "base_revision": base_revision, "execution_id": execution_id,
                    "cancel_requested": True, "preflight_cancel": True, "attempt": 1,
                    "clip_count": 0, "target_languages": [], "provider": "",
                },
            ))
            finish_run(run, status="failed")
            self._runs[run.id] = run
            prune_runs_in_memory(self._runs)
            self._persist_and_emit(run)
            return run

    def assert_not_cancelled(self, project_id: str, source_action_id: str, execution_id: str) -> None:
        with self._transaction(project_id):
            run = self._run_for_execution(project_id, source_action_id, execution_id)
            if run is not None and self._metadata(run).get("cancel_requested"):
                raise ValueError("字幕任务已请求取消，未继续生成或写入。")

    def record_generated(
        self,
        run_id: str,
        *,
        clips: Sequence[dict[str, object]],
        errors: Sequence[str],
        subtitle_count: int,
        expected_attempt: int | None = None,
    ) -> ProductionRun:
        if subtitle_count < 0:
            raise ValueError("subtitle_count must be non-negative")
        safe_clips = cast(
            SubtitleResultPayload,
            json.loads(json.dumps(list(clips), ensure_ascii=False)),
        )
        safe_errors = [str(item) for item in errors]
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            self._assert_attempt(run, expected_attempt)
            if run.status == "blocked" and self._output(run) is not None:
                return run
            if run.status != "running":
                raise ValueError("timeline subtitle run is not generating")
            if self._metadata(run).get("cancel_requested"):
                raise ValueError("字幕任务已请求取消，未写入字幕草稿。")
            now = time.time()
            generation_step = self._step(run, _STEP_GENERATE)
            generation_step.status = "done"
            generation_step.ended_at = now
            generation_step.error_message = (
                f"部分片段失败：{len(safe_errors)}" if safe_errors else None
            )
            apply_step = self._step(run, _STEP_APPLY)
            apply_step.status = "running"
            apply_step.started_at = now
            task = self._task(run)
            task.provenance.update({
                "generated_clip_count": len(safe_clips),
                "generated_subtitle_count": subtitle_count,
                "error_count": len(safe_errors),
            })
            output = self._output(run)
            provenance: dict[str, Any] = {
                "clips": safe_clips,
                "errors": safe_errors,
                "result_sha256": _stable_hash({"clips": safe_clips, "errors": safe_errors}),
                "subtitle_count": subtitle_count,
                "attempt": self._int(task.provenance.get("attempt"), 1),
            }
            if output is None:
                run.artifacts.append(ProductionArtifact(
                    id=_OUTPUT_ARTIFACT_ID,
                    type="subtitle",
                    title="待写入的时间线字幕",
                    producer="timeline.generate-subtitles",
                    source="ai",
                    status="draft",
                    version=1,
                    provenance=provenance,
                ))
            else:
                output.provenance = provenance
                output.status = "draft"
                output.version += 1
            run.status = "blocked"
            run.current_step_id = _STEP_APPLY
            run.updated_at = now
            run.revision += 1
            self._persist_and_emit(run)
            return run

    def complete_projection(
        self,
        run_id: str,
        *,
        resulting_revision: str,
        subtitle_count: int,
        track_count: int,
        replaced_track_count: int,
    ) -> ProductionRun:
        if not resulting_revision:
            raise ValueError("resulting_revision is required")
        if min(subtitle_count, track_count, replaced_track_count) < 0:
            raise ValueError("projection counts must be non-negative")
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            if run.status == "done":
                return run
            if run.status != "blocked" or self._output(run) is None or self._metadata(run).get("cancel_requested"):
                raise ValueError("timeline subtitle result is not ready for projection")
            now = time.time()
            apply_step = self._step(run, _STEP_APPLY)
            apply_step.status = "done"
            apply_step.ended_at = now
            apply_step.error_message = None
            task = self._task(run)
            task.status = "approved"
            task.provenance.update({
                "resulting_revision": resulting_revision,
                "projected_subtitle_count": subtitle_count,
                "projected_track_count": track_count,
                "replaced_track_count": replaced_track_count,
            })
            output = self._output(run)
            if output is not None:
                output.status = "approved"
                output.provenance.update({
                    "resulting_revision": resulting_revision,
                    "projected_subtitle_count": subtitle_count,
                    "projected_track_count": track_count,
                    "replaced_track_count": replaced_track_count,
                })
            run.current_step_id = _STEP_APPLY
            finish_run(run, status="done")
            self._persist_and_emit(run)
            return run

    def _close_stale_projection(self, run: ProductionRun) -> None:
        """Inside the project's transaction: an abandoned result-to-timeline step is closed as failed. Its paid
        recognition stays in the ASR receipts, so the next run reuses it instead of charging again."""
        message = "上次识别结果等待写入超过 10 分钟，没有收到写入回报，已关闭；重新识别会复用已有识别结果。"
        now = time.time()
        step = self._step(run, run.current_step_id or _STEP_GENERATE)
        step.status = "failed"
        step.ended_at = now
        step.error_message = message
        run.status = "failed"
        run.updated_at = now
        run.revision += 1
        self._task(run).provenance["error"] = message
        self._persist_and_emit(run)

    def record_failed(
        self, run_id: str, *, error: str, expected_attempt: int | None = None,
    ) -> ProductionRun:
        message = error.strip() or "时间线字幕任务失败"
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            self._assert_attempt(run, expected_attempt)
            if run.status in ("done", "failed"):
                return run
            now = time.time()
            current = self._step(run, run.current_step_id or _STEP_GENERATE)
            current.status = "failed"
            current.ended_at = now
            current.error_message = message
            run.status = "failed"
            run.updated_at = now
            run.revision += 1
            self._task(run).provenance["error"] = message
            self._persist_and_emit(run)
            return run

    def assert_generating(self, run_id: str, attempt: int) -> None:
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            self._assert_attempt(run, attempt)
            if run.status != "running" or run.current_step_id != _STEP_GENERATE:
                raise ValueError("字幕任务已停止，请重新确认当前时间线。")
            if self._metadata(run).get("cancel_requested"):
                raise ValueError("字幕任务已请求取消，未继续生成或写入。")

    def cached_clip(
        self, project_id: str, input_key: str, *, stage: ReceiptStage = "clip",
    ) -> dict[str, object] | None:
        """Project-private completed results only; corrupt/in-flight receipts miss.

        Callers must authorize and hash current input bytes before this read.
        No path, credential, or caller-provided cache key bypasses that boundary.
        """
        with self._transaction(project_id, refresh=True):
            candidates = sorted(
                (run for run in list(self._runs.values()) if run.project_id == project_id),
                key=lambda run: run.updated_at, reverse=True,
            )
            for run in candidates:
                receipt = self._clip_receipt(run, input_key, stage)
                if (receipt is None or receipt.provenance.get("state") != "done"
                        or receipt.provenance.get("reusable") is not True):
                    continue
                data = receipt.provenance.get("result")
                if isinstance(data, dict) and receipt.provenance.get("result_sha256") == _stable_hash(cast(dict[str, object], data)):
                    return deepcopy(cast(dict[str, object], data))
            return None

    def begin_clip(
        self, run_id: str, attempt: int, input_key: str, *, stage: ReceiptStage = "clip",
    ) -> None:
        with self._run_transaction(run_id, refresh=True):
            self.assert_generating(run_id, attempt)
            run = self._require_run(run_id)
            receipt = self._clip_receipt(run, input_key, stage)
            if stage == "asr":
                # Changing translation settings cannot turn an unresolved ASR
                # call into permission for another charge, even on a new action.
                for previous in list(self._runs.values()):
                    if previous.project_id != run.project_id:
                        continue
                    pending = self._clip_receipt(previous, input_key, stage)
                    if pending is not None and pending.provenance.get("state") in ("running", "done"):
                        raise ValueError("上次该素材的原始转写结果无法确认，请核对识别任务后再继续。")
            if stage == "translation":
                # A completed language that failed integrity validation is not
                # silently regenerated just because another language was added.
                for previous in list(self._runs.values()):
                    if previous.project_id != run.project_id:
                        continue
                    completed = self._clip_receipt(previous, input_key, stage)
                    if completed is not None and completed.provenance.get("state") == "done":
                        raise ValueError("已有该语种的翻译记录无法确认，请核对字幕任务后再继续。")
            if receipt is not None and receipt.provenance.get("state") in ("running", "done"):
                # A lost result (including a damaged completed receipt) is not
                # permission to submit another paid call on automatic resume.
                raise ValueError("上次该片段的识别结果无法确认，请核对任务后重新发起字幕生成。")
            if receipt is None:
                receipt = ProductionArtifact(
                    id=f"timeline-subtitle-{stage}:{input_key}", type="subtitle",
                    title="原始转写恢复记录" if stage == "asr" else "单语种翻译恢复记录" if stage == "translation" else "字幕片段恢复记录",
                    producer="timeline.generate-subtitles",
                    source="ai", status="draft", version=1,
                    provenance={},
                )
                run.artifacts.append(receipt)
            receipt.provenance = {
                "profile": f"adudir.timeline-subtitle-{stage}/1", "input_key": input_key,
                "state": "running", "attempt": attempt,
            }
            run.updated_at = time.time()
            run.revision += 1
            self._persist_and_emit(run)

    def finish_clip(
        self, run_id: str, attempt: int, input_key: str,
        result: dict[str, object] | None,
        *, reusable: bool = True,
        allow_cancelled: bool = False,
        stage: ReceiptStage = "clip",
    ) -> None:
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            if allow_cancelled:
                self._assert_attempt(run, attempt)
                if run.status != "running" or run.current_step_id != _STEP_GENERATE:
                    raise ValueError("字幕任务已停止，未写入新的识别结果。")
            else:
                self.assert_generating(run_id, attempt)
            receipt = self._clip_receipt(run, input_key, stage)
            if receipt is None or receipt.provenance.get("attempt") != attempt:
                raise ValueError("字幕片段恢复记录已改变")
            # Persist a completed result immediately after the existing billed
            # executor returns. A restart never has to redo earlier clips.
            receipt.provenance.update({
                "state": "done" if result is not None else "failed",
                "result": deepcopy(result),
                "result_sha256": _stable_hash(result),
                "reusable": reusable,
            })
            run.updated_at = time.time()
            run.revision += 1
            self._persist_and_emit(run)

    @staticmethod
    def _clip_receipt(
        run: ProductionRun, input_key: str, stage: ReceiptStage = "clip",
    ) -> ProductionArtifact | None:
        return next((item for item in run.artifacts
                     if item.id == f"timeline-subtitle-{stage}:{input_key}"
                     and item.provenance.get("profile") == f"adudir.timeline-subtitle-{stage}/1"
                     and item.provenance.get("input_key") == input_key), None)

    def _assert_attempt(self, run: ProductionRun, expected: int | None) -> None:
        if expected is not None and self._int(self._metadata(run).get("attempt"), 1) != expected:
            raise ValueError("字幕任务已由较新的尝试接管")

    def result(self, run_id: str) -> tuple[SubtitleResultPayload, list[str]] | None:
        with self._run_transaction(run_id):
            run = self._require_run(run_id)
            output = self._output(run)
            if output is None:
                return None
            clips = output.provenance.get("clips")
            errors = output.provenance.get("errors")
            if not isinstance(clips, list) or not isinstance(errors, list):
                raise ValueError("timeline subtitle output is malformed")
            if output.provenance.get("result_sha256") != _stable_hash({
                "clips": cast(list[object], clips), "errors": cast(list[object], errors),
            }):
                raise ValueError("字幕恢复结果校验失败，请重新发起。")
            restored_clips: SubtitleResultPayload = []
            for item in cast(list[object], clips):
                if not isinstance(item, dict):
                    raise ValueError("timeline subtitle clip output is malformed")
                restored_clips.append(
                    deepcopy(cast(dict[str, object], item)),
                )
            return (
                restored_clips,
                [str(item) for item in cast(list[object], errors)],
            )

    def recover_interrupted_runs(self) -> int:
        """A live execution claim proves another process still owns this work."""
        with self._lock:
            projects = {run.project_id for run in self._runs.values() if self._is_subtitle_run(run)}
        recovered = 0
        for project_id in projects:
            try:
                with subtitle_process_lock(self._projects_root, project_id, "execution"):
                    with self._transaction(project_id, refresh=True):
                        recovered += self._recover_project(project_id)
            except SubtitleProcessBusy:
                continue
            except (ValueError, OSError) as exc:
                # A damaged project must block its next paid request, not the
                # entire desktop startup. generation_claim rechecks strictly.
                _logger.warning("Subtitle recovery deferred for project %s: %s", project_id, exc)
        return recovered

    def _reset_for_retry(self, run: ProductionRun, *, attempt: int, execution_id: str) -> None:
        now = time.time()
        task = self._task(run)
        task.status = "draft"
        task.version += 1
        task.provenance.update({
            "attempt": attempt,
            "attempt_id": uuid.uuid4().hex,
            "execution_id": execution_id,
            "cancel_requested": False,
            "generated_clip_count": 0,
            "generated_subtitle_count": 0,
            "error_count": 0,
            "resulting_revision": "",
            "error": "",
        })
        run.artifacts = [item for item in run.artifacts if item.id != _OUTPUT_ARTIFACT_ID]
        generation_step = self._step(run, _STEP_GENERATE)
        generation_step.status = "running"
        generation_step.started_at = now
        generation_step.ended_at = None
        generation_step.error_message = None
        apply_step = self._step(run, _STEP_APPLY)
        apply_step.status = "pending"
        apply_step.started_at = None
        apply_step.ended_at = None
        apply_step.error_message = None
        run.status = "running"
        run.current_step_id = _STEP_GENERATE
        run.updated_at = now
        run.revision += 1

    def _persist_and_emit(self, run: ProductionRun) -> None:
        if self._transaction_project != run.project_id or self._transaction_fd is None:
            raise ValueError("Subtitle records must be committed in their project transaction")
        # Invalidate readers BEFORE the atomic run write. If either process dies
        # between the two, a live reader must still reload the last durable run.
        token = uuid.uuid4().hex.encode("ascii")
        fd = self._transaction_fd
        os.lseek(fd, 0, os.SEEK_SET)
        if os.write(fd, token) != len(token):
            raise OSError("Could not invalidate subtitle record readers")
        os.ftruncate(fd, len(token)); os.fsync(fd)
        persist_run(self._projects_root, run)
        self._disk_versions[run.project_id] = token
        event = create_work_event(
            run_id=run.id,
            project_id=run.project_id,
            project_type=run.project_type,
            step_id=run.current_step_id,
            status=run.status,
            kind=self._event_kind(run),
            revision=run.revision,
            message=self._message(run),
            progress=self._progress(run),
            facts=self._facts(run),
        )
        try:
            self._emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})
        except Exception:  # noqa: BLE001 - event delivery cannot roll back truth
            pass

    def _message(self, run: ProductionRun) -> str:
        metadata = self._metadata(run)
        if run.status == "running" and metadata.get("cancel_requested"):
            return "正在取消字幕任务：等待已发送的识别请求结束并结算，后续片段不会继续。"
        if run.status == "failed" and metadata.get("cancel_requested"):
            return "字幕任务已取消；已完成结果保留，未继续写入时间线。"
        if run.status == "done":
            return f"字幕已写入时间线，共 {self._int(metadata.get('projected_subtitle_count'), 0)} 条。"
        if run.status == "blocked":
            return f"字幕识别完成，正在写入 {self._int(metadata.get('generated_subtitle_count'), 0)} 条字幕。"
        if run.status == "failed":
            return "时间线字幕生成未完成，当前时间线未被覆盖。"
        return f"正在识别 {self._int(metadata.get('clip_count'), 0)} 个媒体片段并生成字幕。"

    @staticmethod
    def _event_kind(run: ProductionRun) -> WorkEventKind:
        if run.status == "done":
            return "milestone"
        if run.status == "failed":
            return "failure"
        if run.status == "blocked":
            return "blocked"
        return "progress"

    @staticmethod
    def _progress(run: ProductionRun) -> float:
        if run.status == "done":
            return 1.0
        if run.status == "blocked":
            return 0.9
        return 0.0

    def _facts(self, run: ProductionRun) -> dict[str, WorkEventScalar]:
        metadata = self._metadata(run)
        target_languages = metadata.get("target_languages")
        language_items = (
            cast(list[object], target_languages)
            if isinstance(target_languages, list)
            else []
        )
        return {
            "attempt": self._int(metadata.get("attempt"), 1),
            "clip_count": self._int(metadata.get("clip_count"), 0),
            "generated_clip_count": self._int(metadata.get("generated_clip_count"), 0),
            "generated_subtitle_count": self._int(metadata.get("generated_subtitle_count"), 0),
            "error_count": self._int(metadata.get("error_count"), 0),
            "provider": str(metadata.get("provider", "")),
            "cancel_requested": metadata.get("cancel_requested") is True,
            "target_languages": ",".join(
                str(item) for item in language_items
            ),
        }

    def _active_run(self, project_id: str) -> ProductionRun | None:
        candidates = [
            run for run in list(self._runs.values())
            if run.project_id == project_id
            and self._is_subtitle_run(run)
            and run.status in ("running", "blocked")
        ]
        return max(candidates, key=lambda item: item.updated_at) if candidates else None

    def _run_for_action(self, project_id: str, source_action_id: str) -> ProductionRun | None:
        candidates = [
            run for run in list(self._runs.values())
            if run.project_id == project_id
            and self._is_subtitle_run(run)
            and self._metadata(run).get("source_action_id") == source_action_id
            and not self._metadata(run).get("preflight_cancel")
        ]
        return max(candidates, key=lambda item: item.updated_at) if candidates else None

    def _run_for_execution(self, project_id: str, source_action_id: str, execution_id: str) -> ProductionRun | None:
        candidates = [run for run in list(self._runs.values())
                      if run.project_id == project_id and self._is_subtitle_run(run)
                      and self._metadata(run).get("source_action_id") == source_action_id
                      and self._metadata(run).get("execution_id") == execution_id]
        return max(candidates, key=lambda item: item.updated_at) if candidates else None

    @staticmethod
    def _validate_project_id(project_id: str) -> None:
        if (not project_id or len(project_id) > 200 or project_id in (".", "..")
                or any(char in project_id for char in '/\\\x00:*?"<>|')
                or any(ord(char) < 32 for char in project_id)):
            raise ValueError("project_id must be a valid project directory name")

    def _require_run(self, run_id: str) -> ProductionRun:
        run = self._runs.get(run_id)
        if run is None or not self._is_subtitle_run(run):
            raise ValueError("timeline subtitle production run not found")
        return run

    @staticmethod
    def _is_subtitle_run(run: ProductionRun) -> bool:
        return any(item.id == _TASK_ARTIFACT_ID for item in run.artifacts)

    def _metadata(self, run: ProductionRun) -> dict[str, Any]:
        return self._task(run).provenance

    def _task(self, run: ProductionRun) -> ProductionArtifact:
        artifact = next((item for item in run.artifacts if item.id == _TASK_ARTIFACT_ID), None)
        if artifact is None:
            raise ValueError("timeline subtitle task artifact missing")
        return artifact

    @staticmethod
    def _output(run: ProductionRun) -> ProductionArtifact | None:
        return next((item for item in run.artifacts if item.id == _OUTPUT_ARTIFACT_ID), None)

    @staticmethod
    def _step(run: ProductionRun, step_id: str):
        step = next((item for item in run.steps if item.id == step_id), None)
        if step is None:
            raise ValueError(f"timeline subtitle step missing: {step_id}")
        return step

    @staticmethod
    def _int(value: object, default: int) -> int:
        if isinstance(value, bool):
            return default
        if isinstance(value, (int, float)):
            return int(value)
        return default


__all__ = [
    "TimelineSubtitleProductionProjector",
    "TimelineSubtitleStart",
    "timeline_subtitle_input_fingerprint",
]
