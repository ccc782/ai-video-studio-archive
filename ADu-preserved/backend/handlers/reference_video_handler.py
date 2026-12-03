"""Reference preparation uses ProductionRun for persistence, progress and artifacts."""
from __future__ import annotations

import copy
import math
import threading
import time
from dataclasses import asdict
from pathlib import Path
from typing import Literal

from services.app_paths import app_data_root, project_dir, projects_root
from services.event_hub import hub
from services.reference_video_service import (
    LocalReferenceVideoService, Mode, ReferenceCancelled, ReferenceVideoService, VERSION,
)
from services.task_runner.task_runner import TaskRunner
from state.production_run_state import (
    ProductionRun, ProjectTypeStr, finish_run, persist_run, register_artifact,
    register_run, register_step, update_step_status,
)
from state.work_event_state import create_work_event

TASK = "reference-video-task"
STEP = "reference-video.prepare"


class ReferenceVideoHandler:
    def __init__(self, runs: dict[str, ProductionRun], runner: TaskRunner,
                 service: ReferenceVideoService | None = None) -> None:
        self.runs, self.runner = runs, runner
        self.service = service or LocalReferenceVideoService()
        self.lock = threading.RLock()
        self.cancel_events: dict[str, threading.Event] = {}
        # A restarted process cannot resume a killed pip/inference process.
        for run in list(runs.values()):
            if self._task(run) is not None and run.status in ("running", "pending"):
                self._update(run.id, "处理已中断，请重试", None, failed=True)

    @staticmethod
    def _task(run: ProductionRun):
        return next((a for a in run.artifacts if a.id == TASK), None)

    def status(self) -> dict[str, object]:
        with self.lock:
            active = next((r.id for r in self.runs.values() if r.id in self.cancel_events), None)
        return {**self.service.status(), "active_run_id": active}

    def get(self, run_id: str) -> dict[str, object]:
        with self.lock:
            run = self.runs.get(run_id)
            if run is None or (task := self._task(run)) is None:
                raise ValueError("参考视频任务不存在")
            return copy.deepcopy({"run_id": run.id, "status": run.status, **task.provenance})

    def list(self, project_id: str, shot_id: str) -> list[dict[str, object]]:
        project_dir(project_id)
        with self.lock:
            matches = [r for r in self.runs.values() if r.project_id == project_id
                       and (task := self._task(r)) is not None and task.provenance.get("shot_id") == shot_id]
            return [self.get(r.id) for r in sorted(matches, key=lambda r: r.created_at, reverse=True)[:20]]

    def cancel(self, run_id: str) -> dict[str, object]:
        with self.lock:
            self.get(run_id)
            event = self.cancel_events.get(run_id)
            if event:
                event.set()
        return self.get(run_id)

    @staticmethod
    def _source(raw: str) -> Path:
        source = Path(raw).resolve(strict=True)
        roots = [projects_root().resolve(), (app_data_root() / "cache" / "popcut_reference").resolve()]
        if not any(source.is_relative_to(root) for root in roots) or not source.is_file():
            raise ValueError("请重新选择并导入参考视频")
        if source.suffix.lower() not in {".mp4", ".mov", ".mkv", ".webm", ".m4v", ".avi"}:
            raise ValueError("不支持的视频格式")
        return source

    def start(self, *, project_id: str, project_type: ProjectTypeStr, shot_id: str,
              request_id: str, operation: Literal["install", "convert"], mode: Mode = "depth",
              source_path: str = "", source_key: str = "", source_duration: float = 0,
              start: float = 0, duration: float = 15) -> dict[str, object]:
        target_dir = project_dir(project_id) / "reference-videos"
        if not target_dir.resolve().is_relative_to(projects_root().resolve()):
            raise ValueError("工程路径不在素材目录内")
        source: Path | None = None
        if operation == "convert":
            if not math.isfinite(start) or start < 0 or not math.isfinite(duration) or not 2 <= duration <= 15:
                raise ValueError("参考片段须为 2–15 秒，起点不能为负")
            source = self._source(source_path)
            if mode == "depth" and not self.service.status()["ready"]:
                raise ValueError("请先下载深度动作参考扩展")
        request = {"shot_id": shot_id, "request_id": request_id, "operation": operation,
                   "mode": mode, "source_path": str(source) if source else "",
                   "source_key": source_key, "source_duration": source_duration,
                   "start": start, "duration": duration, "version": VERSION}
        with self.lock:
            for old in self.runs.values():
                task = self._task(old)
                if old.project_id == project_id and task and task.provenance.get("request_id") == request_id:
                    if any(task.provenance.get(key) != value for key, value in request.items()):
                        raise ValueError("重复请求的参数已变化，请重试")
                    return self.get(old.id)
            if self.cancel_events:
                raise ValueError("另一项参考视频任务正在处理，请等待或取消后再试")
            run = register_run(project_id=project_id, project_type=project_type, mode="incremental")
            label = "下载深度动作参考扩展" if operation == "install" else "转换分镜参考视频"
            register_step(run, step_id=STEP, label=label, produces=["preview"])
            update_step_status(run, step_id=STEP, status="running")
            register_artifact(run, artifact_type="memo", title=label, producer="reference-video",
                              artifact_id=TASK, provenance={**request, "message": label, "progress": None,
                                                           "created_at": run.created_at})
            self.runs[run.id] = run
            cancel = threading.Event()
            self.cancel_events[run.id] = cancel
            persist_run(projects_root(), run)
        try:
            self.runner.run_background(lambda: self._work(run.id, source, target_dir, cancel),
                                       task_name=f"reference-video:{run.id}",
                                       on_error=lambda exc: self._update(run.id, str(exc), None, failed=True))
        except Exception:
            with self.lock:
                self.cancel_events.pop(run.id, None)
            self._update(run.id, "无法启动处理任务，请重试", None, failed=True)
        return self.get(run.id)

    def _update(self, run_id: str, message: str, progress: float | None, *, failed: bool = False,
                done: bool = False, output: Path | None = None, cancelled: bool = False) -> None:
        with self.lock:
            run = self.runs[run_id]
            task = self._task(run)
            assert task is not None
            task.provenance.update(message=message, progress=progress, cancelled=cancelled)
            run.updated_at = time.time()
            if output:
                task.provenance["output_path"] = str(output)
                register_artifact(run, artifact_type="preview", title="分镜动作参考", producer="reference-video",
                                  source="rendered", path=str(output), url=output.as_uri(),
                                  provenance={k: task.provenance[k] for k in ("shot_id", "source_path", "mode", "start", "duration", "version")})
            if failed or done:
                update_step_status(run, step_id=STEP, status="failed" if failed else "done",
                                   error_message=message if failed else None)
                finish_run(run, status="failed" if failed else "done")
            persist_run(projects_root(), run)
            event = create_work_event(run_id=run.id, project_id=run.project_id, project_type=run.project_type,
                                      step_id=STEP, status=run.status, kind="failure" if failed else "milestone" if done else "progress",
                                      revision=run.revision, message=message,
                                      progress=progress / 100 if progress is not None else None)
        hub.emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})

    def _work(self, run_id: str, source: Path | None, directory: Path, cancel: threading.Event) -> None:
        data = self.get(run_id)
        last: tuple[str, int | None] | None = None
        def progress(message: str, percent: float | None) -> None:
            nonlocal last
            value = (message, int(percent) if percent is not None else None)
            if value != last:
                self._update(run_id, *value)
                last = value
        try:
            if data["operation"] == "install":
                self.service.install(progress, cancel)
                if cancel.is_set():
                    raise ReferenceCancelled("已取消")
                self._update(run_id, "深度动作参考扩展已就绪", 100, done=True)
            else:
                assert source is not None
                before = source.stat()
                output = directory / f"{run_id}.mp4"
                self.service.convert(source, output, data["mode"], data["start"], data["duration"], progress, cancel)  # type: ignore[arg-type]
                after = source.stat()
                if cancel.is_set():
                    output.unlink(missing_ok=True)
                    raise ReferenceCancelled("已取消")
                if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
                    output.unlink(missing_ok=True)
                    raise ValueError("原视频已变化，请重新转换")
                self._update(run_id, "转换完成，请预览后应用到本镜", 100, done=True, output=output)
        except ReferenceCancelled:
            self._update(run_id, "已取消，可重新开始", None, failed=True, cancelled=True)
        except Exception as exc:
            self._update(run_id, str(exc), None, failed=True)
        finally:
            with self.lock:
                self.cancel_events.pop(run_id, None)
