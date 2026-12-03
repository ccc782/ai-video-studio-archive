"""Independent Motion content owner, using shared task and production services.

Every long operation reads a detached snapshot and applies only against its
original content fingerprint. Imported executable assets are never run on open.
"""
from __future__ import annotations

import logging
import copy
import hashlib
import json
import mimetypes
import re
import secrets
import shutil
import threading
import time
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Any, Callable, cast

from services.fs_utils import atomic_write_text
from state.motion_state import MotionAsset, MotionProject, content_fingerprint, project_from_dict, validate_project_id
from state.production_run_state import ProductionRun, persist_run, register_artifact, register_run, register_step, update_step_status
from vendor_wording import plain_vendor_text
from motion.person_tracking import TRACKING_PLATFORM_MESSAGE, tracking_platform_unsupported

logger = logging.getLogger(__name__)


class MotionConflictError(ValueError):
    asset_id: str | None = None
    current_revision: int | None = None


class MotionHandler:
    def __init__(self, *, data_root: Path, task_runner: Any,
                 production_runs: dict[str, ProductionRun], template_service: Any,
                 allowed_import_roots: list[Path], video_probe: Any = None,
                 transcriber: Callable[..., dict[str, Any]] | None = None,
                 billing_client: Any = None, audio_extractor: Callable[..., Path] | None = None,
                 director_service: Any = None,
                 reference_service: Any = None,
                 speech_service: Any = None,
                 presenter_service: Any = None,
                 billing_account_factory: Callable[[], Any] | None = None,
                 conversation_recorder: Callable[[MotionProject, dict[str, Any]], None] | None = None) -> None:
        self._root = data_root.resolve()
        self._allowed_roots = [p.resolve() for p in allowed_import_roots]
        self._runner = task_runner
        self._runs = production_runs
        self._templates = template_service
        self._probe = video_probe
        self._transcriber = transcriber
        self._billing = billing_client
        self._audio_extractor = audio_extractor
        self._director = director_service
        from services.reference_read_service import ReferenceReadService
        self._references = reference_service or ReferenceReadService()
        self._speech = speech_service
        self._presenter = presenter_service
        self._billing_account_factory = billing_account_factory
        self._conversation_recorder = conversation_recorder
        self._lock = threading.RLock()
        self._projects: dict[str, MotionProject] = {}
        self._cancel: dict[str, threading.Event] = {}
        self._asset_imports: dict[str, int] = {}
        self._preview_tickets: dict[str, dict[str, Any]] = {}

    def _dir(self, project_id: str) -> Path:
        validate_project_id(project_id)
        destination = self._root / project_id / "motion"
        if not destination.resolve().is_relative_to(self._root):
            raise ValueError("Motion project path escapes its root")
        return destination

    def _require(self, project_id: str) -> MotionProject:
        if project_id not in self._projects:
            p = self._dir(project_id) / "project.json"
            if not p.is_file():
                raise KeyError(f"Motion project not found: {project_id}")
            if p.is_symlink() or p.stat().st_size > 64 * 1024 * 1024:
                raise ValueError("invalid Motion state file")
            project = project_from_dict(json.loads(p.read_text(encoding="utf-8")))
            if project.project_id != project_id:
                raise ValueError("Motion state identity mismatch")
            self._projects[project_id] = project
        return self._projects[project_id]

    def _save(self, p: MotionProject, *, content_changed: bool = True) -> None:
        if content_changed:
            p.revision += 1
            p.updated_at = time.time()
        target = self._dir(p.project_id) / "project.json"
        target.parent.mkdir(parents=True, exist_ok=True)
        atomic_write_text(target, json.dumps(asdict(p), ensure_ascii=False, indent=2, allow_nan=False))

    def _persist_run(self, run: ProductionRun) -> None:
        persist_run(self._root, run)
        try:
            from services.event_hub import hub
            from state.work_event_state import create_work_event
            event = create_work_event(run_id=run.id, project_id=run.project_id, project_type="motion",
                                      step_id=run.current_step_id, status=run.status, kind="milestone",
                                      revision=run.revision, message="Motion 任务状态已更新", progress=None,
                                      facts={"project_type": "motion"})
            hub.emit({"type": "work-event", "payload": asdict(event), "ts": event.occurred_at})
        except Exception:
            pass  # Events are telemetry; persistence is authoritative.

    @staticmethod
    def _check_revision(p: MotionProject, revision: int) -> None:
        if p.revision != revision:
            raise MotionConflictError(f"Motion content changed: expected revision {revision}, current {p.revision}")

    def get(self, project_id: str) -> MotionProject:
        with self._lock:
            return copy.deepcopy(self._require(project_id))

    def init_empty(self, project_id: str, *, title: str = "Motion", objective: str = "",
                   entry_mode: str = "recorded_video") -> MotionProject:
        with self._lock:
            self._dir(project_id)
            if entry_mode not in ("recorded_video", "script", "topic"):
                raise ValueError("invalid Motion entry mode")
            if (self._dir(project_id).parent / ".motion-copying").exists():
                raise MotionConflictError("Motion project copy is still being prepared")
            if project_id in self._projects or (self._dir(project_id) / "project.json").exists():
                return copy.deepcopy(self._require(project_id))
            # Never attach a second domain to a legacy project's identity.
            parent = self._dir(project_id).parent
            if parent.exists() and any((parent / module / "project.json").exists()
                                       for module in ("voiceover", "subtitle", "vlog", "director")):
                raise MotionConflictError("project id belongs to another project type")
            if any((parent / marker).exists() for marker in ("storyboard.json", "source/metadata.json", "project.json")):
                raise MotionConflictError("project id belongs to another project type")
            now = time.time()
            p = MotionProject(project_id, title=title[:200], objective=objective,
                              entry_mode=entry_mode, created_at=now, updated_at=now)  # type: ignore[arg-type]
            if entry_mode == "script" and objective.strip():
                from motion.script_preparation import prepare_script
                p.script_preparation = prepare_script(objective, confirmed=False, source="home")
            self._projects[project_id] = p
            self._save(p, content_changed=False)
            return copy.deepcopy(p)

    def save_script(self, project_id: str, base_revision: int, text: str, confirmed: bool) -> MotionProject:
        from motion.script_preparation import prepare_script
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            if p.executable_trust != "local" or p.entry_mode not in ("script", "topic"):
                raise ValueError("请在本机文案或选题工程中准备口播文案")
            previous: dict[str, Any] = p.script_preparation or {}
            # Confirming an adopted candidate preserves its recorded origin.
            same_text = text == previous.get("text")
            prepared = prepare_script(text, confirmed=confirmed,
                source=previous.get("source", "manual") if same_text else "manual",
                candidate_run_id=previous.get("candidate_run_id") if same_text else None)
            if prepared == previous:
                return p
            p.script_preparation = prepared
            if not same_text:
                p.speech_preparation = None
            # Recorded speech and timed subtitles are independent: editing a
            # future script must not rewrite words in an already recorded video.
            p.current_build_id = None
            self._save(p)
            self._projects[project_id] = p
            return copy.deepcopy(p)

    def speech_quote(self, project_id: str, base_revision: int, options: dict[str, Any]) -> dict[str, Any]:
        from handlers.motion_speech_jobs import quote
        return quote(self, project_id, base_revision, options)

    def speech_voices(self) -> list[dict[str, Any]]:
        return self._speech.voices() if self._speech else []

    def replace_speech_providers(self, **providers: Any) -> None:
        if self._speech:
            self._speech.replace_providers(**providers)

    def start_speech(self, project_id: str, base_revision: int, source_action_id: str,
                     options: dict[str, Any], approved_credits: int, approved_quote_sha256: str | None = None) -> dict[str, Any]:
        from handlers.motion_speech_jobs import start
        return start(self, project_id, base_revision, source_action_id, options, approved_credits, approved_quote_sha256)

    def adopt_speech(self, project_id: str, base_revision: int, run_id: str) -> MotionProject:
        from handlers.motion_speech_jobs import adopt
        return adopt(self, project_id, base_revision, run_id)

    def presenter_catalog(self) -> list[dict[str, Any]]:
        return self._presenter.catalog() if self._presenter else []

    def replace_presenter_providers(self, providers: list[Any]) -> None:
        if self._presenter:
            self._presenter.replace_providers(providers)

    def presenter_quote(self, project_id: str, base_revision: int, options: dict[str, Any]) -> dict[str, Any]:
        from handlers.motion_presenter_jobs import quote
        return quote(self, project_id, base_revision, options)

    def start_presenter(self, project_id: str, base_revision: int, source_action_id: str,
                        options: dict[str, Any], approved_credits: int) -> dict[str, Any]:
        from handlers.motion_presenter_jobs import start
        return start(self, project_id, base_revision, source_action_id, options, approved_credits)

    def adopt_presenter(self, project_id: str, base_revision: int, run_id: str) -> MotionProject:
        from handlers.motion_presenter_jobs import adopt
        return adopt(self, project_id, base_revision, run_id)

    def update(self, project_id: str, base_revision: int, patch: dict[str, Any]) -> MotionProject:
        # Validate before touching the live object, including NaN/Infinity.
        json.dumps(patch, allow_nan=False)
        allowed = {"title", "objective", "entry_mode", "template_selection", "film_plan",
                   "subtitle", "audio_settings", "edit_map"}
        if set(patch) - allowed:
            raise ValueError("unsupported or read-only Motion fields")
        # Loading fixed source catalogs is IO; do it before the shared state lock.
        proposed_selection = patch.get("template_selection")
        if isinstance(proposed_selection, dict) and proposed_selection:
            self._validate_selection(cast(dict[str, Any], proposed_selection))
        proposed_plan = patch.get("film_plan")
        if isinstance(proposed_plan, dict) and proposed_plan:
            from motion.contracts import get_template_catalog, plan_engine_profile
            plan = cast(dict[str, Any], proposed_plan)
            get_template_catalog(engine_version=plan_engine_profile(plan).version,
                                 layout=plan.get("layout", "landscape"))
            from motion.media_collections import collection_issues
            snapshot = self.get(project_id)
            self._check_revision(snapshot, base_revision)
            registered = {asset.asset_id: asdict(asset) for asset in snapshot.assets}
            if snapshot.source:
                registered[snapshot.source.asset_id] = asdict(snapshot.source)
            errors = collection_issues(plan, registered)
            from motion.fonts import font_issues
            errors.extend(font_issues(plan, registered))
            if errors:
                raise ValueError("; ".join(row["message"] for row in errors))
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            before_fingerprint = content_fingerprint(p)
            invalidate_content = False
            for key, value in patch.items():
                if key in ("objective", "entry_mode") and getattr(p, key) != value:
                    invalidate_content = True
                if key in ("title", "objective") and not isinstance(value, str):
                    raise ValueError(f"{key} must be text")
                if key == "entry_mode" and value not in ("recorded_video", "script", "topic"):
                    raise ValueError("invalid entry mode")
                if key in ("template_selection", "film_plan", "narration_master") and value is not None and not isinstance(value, dict):
                    raise ValueError(f"{key} must be an object")
                # (a film_plan that is not an object was refused just above)
                film = cast(dict[str, Any] | None, value) if key == "film_plan" else None
                if key == "film_plan" and p.film_plan and p.film_plan.get("edit_map_review_required"):
                    if film is not None and not film.get("edit_map_review_required"):
                        raise ValueError("精剪后的编排须通过显式复核操作，不能在普通保存中清除标记")
                if key == "film_plan":
                    from motion.sfx import overrides
                    old_sounds = overrides((p.film_plan or {}).get("audio_plan") or {})
                    new_sounds = overrides((film or {}).get("audio_plan") or {})
                    if new_sounds != old_sounds:
                        raise ValueError("请用单音效专用试听与采用操作修改模板声音")
                    if any(sound["group_instance_id"] not in {g.get("id") for g in (film or {}).get("groups", [])} for sound in old_sounds):
                        raise ValueError("先恢复对应单音效默认设置，再移除其分镜")
                if key == "film_plan" and film:
                    from motion.media_edit import validate_binding
                    for group in film.get("groups", []):
                        previous_group = next((g for g in (p.film_plan or {}).get("groups", []) if g.get("id") == group.get("id")), {})
                        for slot_id, previous_slot in previous_group.get("slots", {}).items():
                            if isinstance(previous_slot, dict) and previous_slot.get("original_audio_enabled") and slot_id not in group.get("slots", {}):
                                raise ValueError("请用展示位置的专用操作移除已采用原声的素材")
                        for slot_id, slot in group.get("slots", {}).items():
                            previous_slot = previous_group.get("slots", {}).get(slot_id, {})
                            if not isinstance(previous_slot, dict):
                                previous_slot = {}
                            if not isinstance(slot, dict) and previous_slot.get("original_audio_enabled"):
                                raise ValueError("请用展示位置的专用操作替换已采用原声的素材")
                            if isinstance(slot, dict) and ((slot.get("original_audio_enabled", False), slot.get("source_audio"))
                                    != (previous_slot.get("original_audio_enabled", False), previous_slot.get("source_audio"))
                                    or (slot.get("original_audio_enabled") and slot.get("asset_id") != previous_slot.get("asset_id"))):
                                raise ValueError("请用展示原声的专用试听与采用操作修改声音设置")
                            if isinstance(slot, dict) and (slot.get("media_edit") is not None or slot.get("original_audio_enabled") or slot.get("source_audio") is not None):
                                asset = next((a for a in p.assets if a.asset_id == slot.get("asset_id")), None)
                                if asset is None:
                                    raise ValueError("展示取用设置引用了未登记的素材")
                                from motion.selection import plan_group_contract
                                contract = plan_group_contract(cast(dict[str, Any], value), cast(dict[str, Any], group))
                                if not any(s["id"] == slot_id and s["type"] == "video" for s in contract.get("slots", [])):
                                    raise ValueError("展示取用设置不属于模板视频位置")
                                validate_binding(slot, asset_id=asset.asset_id, kind=asset.kind, duration_ms=asset.duration_ms)
                if key == "subtitle":
                    if not p.subtitle or not isinstance(value, dict) or set(value) - {"cues", "confirmed", "timebase"}:
                        raise ValueError("only imported subtitle cues, confirmed and timebase are editable")
                    if "cues" in value:
                        from motion.word_timing import editable_cues
                        value = {**value, "cues": editable_cues(p.subtitle["cues"], value["cues"])}
                    cues_changed = "cues" in value and value["cues"] != p.subtitle.get("cues")
                    subtitle = {**p.subtitle, **copy.deepcopy(value)}
                    if cues_changed:
                        subtitle["text_source"] = "manual"
                        if subtitle.get("word_timing_source") not in (None, "none"):
                            subtitle["word_timing_source"] = "needs_review"
                        invalidate_content = True
                    if "confirmed" in value and type(value["confirmed"]) is not bool:
                        raise ValueError("subtitle confirmed must be boolean")
                    if value.get("confirmed"):
                        if not p.source or subtitle.get("source_asset_id") != p.source.asset_id:
                            raise ValueError("字幕尚未关联当前主视频，请重新导入并核对时间基准")
                    self._validate_cues(subtitle.get("cues", []), p.source.duration_ms if p.source else None)
                    if subtitle.get("timebase") != "source":
                        raise ValueError("only explicitly source-relative subtitles are supported")
                    from motion.subtitles import issues_after_cue_review
                    remaining_issues = issues_after_cue_review(p.subtitle, subtitle["cues"])
                    if value.get("confirmed") and any(issue.get("severity") == "error" for issue in remaining_issues):
                        raise ValueError("原始 SRT 仍有解析或关联错误，请修复原文件后重新导入，不能忽略缺失内容")
                    if remaining_issues != subtitle.get("issues", []):
                        # Keep the original import evidence; only the validated working copy changes.
                        subtitle.setdefault("import_issues", copy.deepcopy(p.subtitle.get("issues", [])))
                        subtitle["issues"] = remaining_issues
                    subtitle["valid"] = not any(issue.get("severity") == "error" for issue in subtitle.get("issues", []))
                    value = subtitle
                if key == "edit_map":
                    from motion.editmap import canonical_edit_map, remap_plan_anchors
                    if not p.source or not p.source.duration_ms:
                        raise ValueError("Import a primary source with a known duration before selecting clips")
                    source_frames = (p.source.duration_ms * 60 + 500) // 1000
                    value = canonical_edit_map(value, source_frames)
                    previous = canonical_edit_map(p.edit_map, source_frames)
                    if value != previous:
                        if p.film_plan:
                            remap_plan_anchors(p.film_plan, previous, value)
                        invalidate_content = True
                if key == "audio_settings":
                    if not isinstance(value, dict):
                        raise ValueError("unsupported Motion audio setting")
                    from services.motion_template_service.mixer import effective_settings
                    value = effective_settings({**p.audio_settings, **value})
                    music_id = value.get("music_asset_id")
                    if music_id is not None and not any(a.asset_id == music_id and a.kind == "audio" for a in p.assets):
                        raise ValueError("背景音乐必须选择本工程已登记的音频素材")
                setattr(p, key, copy.deepcopy(value))
            if invalidate_content:
                self._invalidate_content_dependents(p)
            if content_fingerprint(p) == before_fingerprint:
                return copy.deepcopy(p)
            p.current_build_id = None
            self._projects[project_id] = p
            self._save(p)
            return copy.deepcopy(p)

    def review_edit_map(self, project_id: str, base_revision: int) -> MotionProject:
        """Acknowledge remapped content only when every group and anchor is valid."""
        from motion.contracts import validate_film_plan
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            if not p.film_plan or not p.film_plan.get("edit_map_review_required"):
                return p
            reviewed = {**p.film_plan, "edit_map_review_required": False}
            report = validate_film_plan(reviewed, p.narration_master)
            if not report["valid"]:
                raise ValueError("编排仍需复核：" + "; ".join(issue["message"] for issue in report["issues"]))
            p.film_plan = reviewed
            p.current_build_id = None
            self._projects[project_id] = p
            self._save(p)
            return copy.deepcopy(p)

    def propose_plan(self, project_id: str, base_revision: int, instructions: str = "") -> dict[str, Any]:
        from motion.planner import propose_film_plan
        from motion.selection import selection_profile
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        templates = self.runtime_for_engine(selection_profile(snapshot.template_selection).version)
        validator: Callable[[dict[str, Any]], dict[str, Any]] | None = getattr(templates, "validate_timing", None)
        result = propose_film_plan(asdict(snapshot), instructions,
                                   timing_validator=validator if callable(validator) else None)
        self._check_revision(self.get(project_id), base_revision)
        return result

    def _director_timing(self, snapshot: MotionProject, plan: dict[str, Any],
                         cancel: threading.Event | None = None) -> dict[str, Any]:
        """Check outside the project lock; unavailable clocks remain reviewable."""
        from motion.selection import selection_profile
        from services.motion_template_service import MotionTemplateService
        try:
            templates = self.runtime_for_engine(selection_profile(snapshot.template_selection).version)
            validate = getattr(templates, "validate_timing", None)
            if not callable(validate):
                raise ValueError("Timing service unavailable")
            report = (validate(plan, cancel_event=cancel) if isinstance(templates, MotionTemplateService)
                      else validate(plan))
            if not isinstance(report, dict):
                raise ValueError("Invalid timing receipt")
            checked = cast(dict[str, Any], report)
            if type(checked.get("valid")) is not bool:
                raise ValueError("Invalid timing receipt")
            return checked
        except Exception as exc:
            return {"valid": False, "issues": [{"code": getattr(exc, "code", "motion.timing-unavailable"),
                "message": "模板动作检查未完成，请检查运行环境后再采用候选。"}]}

    def open_preview(self, project_id: str, base_revision: int, run_id: str) -> dict[str, Any]:
        from motion.preview import preview_closure, preview_fonts, preview_css, preview_thumbnails, verified_preview_file
        p = self.get(project_id)
        self._check_revision(p, base_revision)
        build = next((b for b in p.builds if b["run_id"] == run_id), None)
        if (p.executable_trust != "local" or not build or build["status"] != "done"
                or build.get("stale") or p.current_build_id != run_id):
            raise ValueError("只能打开当前已制备的本机预览；旧版本可在历史中播放 MP4。")
        attempt = self._dir(project_id) / "builds" / run_id / "attempt-1"
        result: dict[str, Any] = build.get("result") or {}
        files = preview_closure(attempt, result)
        fonts = preview_fonts(attempt, result)
        for relative in files:
            if relative.endswith(".css"):
                preview_css(verified_preview_file(attempt / "project", files, relative).read_text(), fonts)
        total = result.get("total_frames")
        if type(total) is not int or total <= 0 or result.get("fps") != 60 or not result.get("mixed_audio_asset_id"):
            raise ValueError("预览必须包含完整的 60fps 时钟和最终混音。")
        plan: dict[str, Any] = p.film_plan or {}
        thumbnails = preview_thumbnails(plan, result, files)
        width, height = result.get("width", plan.get("width", 1920)), result.get("height", plan.get("height", 1080))
        if (type(width) is not int or type(height) is not int or (width, height) not in {(1920, 1080), (1080, 1920)}
                or (plan.get("width", width), plan.get("height", height)) != (width, height)):
            raise ValueError("预览尺寸与当前工程不一致，请重新制备。")
        with self._lock:
            current = self._require(project_id)
            self._check_revision(current, base_revision)
            if current.current_build_id != run_id:
                raise MotionConflictError("预览版本已变化")
            now = time.monotonic()
            self._preview_tickets = {key: value for key, value in self._preview_tickets.items() if value["expires"] > now}
            if len(self._preview_tickets) >= 64:
                self._preview_tickets.pop(next(iter(self._preview_tickets)))
            ticket = secrets.token_urlsafe(32)
            self._preview_tickets[ticket] = {"project_id": project_id, "run_id": run_id, "files": files,
                                             "fonts": fonts,
                                             "root": attempt / "project", "expires": now + 900,
                                             "fingerprint": content_fingerprint(current), "total_frames": total}
        return {"ticket": ticket, "build_id": run_id, "total_frames": total, "fps": 60, "width": width, "height": height,
                "mixed_audio_asset_id": result["mixed_audio_asset_id"], "expires_in_seconds": 900, "shot_thumbnails": thumbnails}

    def preview_authorized(self, ticket: str) -> bool:
        with self._lock:
            lease = self._preview_tickets.get(ticket)
            if not lease or lease["expires"] <= time.monotonic():
                return False
            try:
                p = self._require(lease["project_id"])
            except (KeyError, FileNotFoundError, ValueError):
                return False
            return p.executable_trust == "local" and p.current_build_id == lease["run_id"] and content_fingerprint(p) == lease["fingerprint"]

    def preview_resource(self, ticket: str, relative: str) -> tuple[Path, dict[str, Any]]:
        from motion.preview import verified_preview_file
        with self._lock:
            if not self.preview_authorized(ticket):
                raise ValueError("预览已过期或内容已更新，请重新打开。")
            lease = self._preview_tickets[ticket].copy()
        if relative in lease["fonts"]:
            from motion.build import file_sha256
            record = lease["fonts"][relative]
            path = Path(record["path"])
            if path.is_symlink() or not path.is_file() or path.stat().st_size != record["bytes"] or file_sha256(path) != record["sha256"]:
                raise ValueError("预览系统字体已改变。")
            return path, lease
        return verified_preview_file(lease["root"], lease["files"], relative), lease

    @staticmethod
    def _invalidate_content_dependents(p: MotionProject) -> None:
        p.narration_master = None
        p.current_build_id = None
        for group in (p.film_plan or {}).get("groups", []):
            if not isinstance(group, dict):
                continue
            for cue in group.get("cues", []):
                if isinstance(cue, dict) and cue.get("source") in ("manual_verified", "aligned"):
                    cue["previous_source"] = cue["source"]
                    cue["source"] = "needs_review"

    @staticmethod
    def _validate_selection(value: dict[str, Any]) -> None:
        from motion.selection import validate_selection
        validate_selection(value)

    def runtime_for_engine(self, engine_version: str | None = None) -> Any:
        from motion.runtime_identity import DEFAULT_ENGINE_VERSION, runtime_profile
        profile = runtime_profile(engine_version or DEFAULT_ENGINE_VERSION)
        factory = getattr(self._templates, "for_engine", None)
        if callable(factory):
            return factory(profile.version)
        # Only one engine is registered; a service without a factory serves it.
        return self._templates

    @staticmethod
    def _validate_cues(cues: list[dict[str, Any]], duration: int | None) -> None:
        if not isinstance(cues, list) or not cues:
            raise ValueError("subtitle cues cannot be empty")
        last_end = 0
        ids: set[str] = set()
        for cue in cues:
            start, end = cue.get("start_ms"), cue.get("end_ms")
            if type(start) is not int or type(end) is not int or start < last_end or end <= start:
                raise ValueError("subtitle time is invalid or overlapping")
            if duration is not None and end > duration:
                raise ValueError("subtitle exceeds source video duration")
            if not isinstance(cue.get("text"), str) or not cue["text"].strip():
                raise ValueError("subtitle text cannot be empty")
            if not isinstance(cue.get("id"), str) or cue["id"] in ids:
                raise ValueError("subtitle cue ids must be unique")
            ids.add(cue["id"])
            last_end = end

    def _stage_asset(self, project_id: str, source_path: str, *, attachment_id: str | None,
                     expected_kind: str | None = None, filename: str | None = None) -> MotionAsset:
        source = Path(source_path).expanduser()
        if source.is_symlink():
            raise ValueError("symbolic link imports are not supported")
        source = source.resolve(strict=True)
        if not any(source.is_relative_to(root) for root in self._allowed_roots + [self._dir(project_id)]):
            raise ValueError("media must be imported through the controlled attachment staging area")
        if not source.is_file() or source.stat().st_size <= 0:
            raise ValueError("media is missing or empty")
        suffix = source.suffix.lower()
        kind = "subtitle" if suffix == ".srt" else (mimetypes.guess_type(source.name)[0] or "").split("/")[0]
        from motion.fonts import FONT_EXTENSIONS, verify_font_container
        if suffix in FONT_EXTENSIONS:
            kind = "font"
            verify_font_container(source)
        if kind not in ("video", "audio", "image", "subtitle", "font") or (kind == "font" and suffix not in FONT_EXTENSIONS) or (expected_kind and expected_kind != kind):
            raise ValueError("unsupported media kind")
        h = hashlib.sha256()
        with source.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                h.update(chunk)
        digest = h.hexdigest()
        asset_id = "ma_" + digest[:24]
        directory = self._dir(project_id) / "assets"
        directory.mkdir(parents=True, exist_ok=True)
        target = directory / f"{asset_id}{suffix}"
        if not target.exists():
            temp = directory / f".{uuid.uuid4().hex}.tmp"
            try:
                shutil.copyfile(source, temp)
                with temp.open("rb") as copied:
                    if hashlib.file_digest(copied, "sha256").hexdigest() != digest:
                        raise MotionConflictError("source media changed during import")
                temp.replace(target)
            finally:
                temp.unlink(missing_ok=True)
        duration = None
        if kind == "video" and self._probe is not None:
            result = self._probe.probe(target)
            from motion.timebase import source_clock_duration_ms
            video_seconds = getattr(result, "video_duration_seconds", None)
            duration = (source_clock_duration_ms(video_seconds) if video_seconds is not None
                        else int(result.duration_ms))
        return MotionAsset(asset_id, str(target), Path(filename).name if filename else source.name, digest, target.stat().st_size,
                           kind, attachment_id, duration)

    def import_asset(self, project_id: str, base_revision: int, source_path: str, *,
                     attachment_id: str | None = None, role: str = "asset", filename: str | None = None) -> MotionProject:
        return self.import_asset_receipt(project_id, base_revision, source_path,
                                         attachment_id=attachment_id, role=role, filename=filename)[0]

    def import_asset_receipt(self, project_id: str, base_revision: int, source_path: str, *,
                             attachment_id: str | None = None, role: str = "asset", filename: str | None = None) -> tuple[MotionProject, str]:
        # Synchronous imports do not have a ProductionRun, but still own bytes
        # while hashing/copying/probing outside the shared state lock.
        with self._lock:
            self._check_revision(self._require(project_id), base_revision)
            self._asset_imports[project_id] = self._asset_imports.get(project_id, 0) + 1
        try:
            return self._import_asset_receipt(project_id, base_revision, source_path,
                                              attachment_id=attachment_id, role=role, filename=filename)
        finally:
            with self._lock:
                remaining = self._asset_imports[project_id] - 1
                if remaining:
                    self._asset_imports[project_id] = remaining
                else:
                    self._asset_imports.pop(project_id)

    def _import_asset_receipt(self, project_id: str, base_revision: int, source_path: str, *,
                              attachment_id: str | None = None, role: str = "asset", filename: str | None = None) -> tuple[MotionProject, str]:
        with self._lock:
            self._check_revision(self._require(project_id), base_revision)
        asset = self._stage_asset(project_id, source_path, attachment_id=attachment_id,
                                  expected_kind="video" if role == "source" else "subtitle" if role == "subtitle" else None, filename=filename)
        parsed = None
        if role == "subtitle":
            from motion.subtitles import import_srt
            before = self.get(project_id)
            if asset.size_bytes > 4 * 1024 * 1024:
                raise ValueError("SRT exceeds the 4MB limit")
            parsed = import_srt(Path(asset.path).read_bytes(), source_asset_id=before.source.asset_id if before.source else "unbound",
                                source_duration_ms=before.source.duration_ms if before.source else None)
        with self._lock:
            p = self._require(project_id)
            if p.revision != base_revision:
                if not any(a.asset_id == asset.asset_id for a in p.assets):
                    p.assets.append(asset)
                    self._save(p)
                conflict = MotionConflictError("Motion content changed during import; the file was kept in the asset library without replacing any binding")
                conflict.asset_id = asset.asset_id
                conflict.current_revision = p.revision
                raise conflict
            if not any(a.asset_id == asset.asset_id for a in p.assets):
                p.assets.append(asset)
            if role == "source":
                changed = p.source is None or p.source.asset_id != asset.asset_id
                p.source = asset
                if changed:
                    p.edit_map = []
                    self._invalidate_content_dependents(p)
                    if p.subtitle:
                        p.subtitle["confirmed"] = False
                        p.subtitle["valid"] = False
                        p.subtitle["issues"] = [{"code": "subtitle.source-changed", "message": "主视频已更换，请重新核对字幕关联", "severity": "error"}]
            elif role == "subtitle" and parsed is not None:
                cues = [{"id": str(cue.get("id", f"cue-{i+1}")), "index": cue.get("index", i+1),
                         "start_ms": cue.get("startMs", cue.get("start_ms")), "end_ms": cue.get("endMs", cue.get("end_ms")),
                         "text": cue.get("text", "")} for i, cue in enumerate(parsed.get("cues", []))]
                p.subtitle = {"asset_id": asset.asset_id, "path": asset.path,
                              "source_asset_id": p.source.asset_id if p.source else None,
                              "attachment_id": attachment_id,
                              "raw_sha256": parsed.get("raw_sha256", asset.sha256), "encoding": parsed.get("encoding"),
                              "cues": cues, "issues": parsed.get("issues", []), "valid": parsed.get("valid", False),
                              "text_source": "srt", "timing_source": "srt", "word_timing_source": "none",
                              "confirmed": False, "timebase": "source"}
                if not p.source:
                    p.subtitle["valid"] = False
                    p.subtitle["issues"].append({"code": "subtitle.source-unbound", "message": "请添加主视频后重新核对字幕关联", "severity": "error"})
                self._invalidate_content_dependents(p)
            self._save(p)
            return copy.deepcopy(p), asset.asset_id

    def set_binding(self, project_id: str, base_revision: int, group_instance_id: str,
                    slot_id: str, asset_id: str | None, expected_binding_revision: int | None = None,
                    restore_value: dict[str, Any] | None = None) -> MotionProject:
        from motion.selection import plan_group_contract
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        source_group = next((g for g in (snapshot.film_plan or {}).get("groups", [])
                             if g.get("id", g.get("instanceId")) == group_instance_id), None)
        if source_group is None:
            raise ValueError("Motion group no longer exists")
        definition = plan_group_contract(snapshot.film_plan or {}, source_group)
        known_slots = {s["id"]: s["type"] for s in definition.get("slots", []) if s["type"] in ("image", "video")}
        # Restoring a previously adopted binding still checks the immutable
        # source outside the shared lock, just like the dedicated adoption.
        if restore_value is not None and restore_value.get("original_audio_enabled"):
            snapshot = self.get(project_id)
            self._check_revision(snapshot, base_revision)
            if snapshot.executable_trust != "local" or not asset_id or restore_value.get("asset_id") != asset_id:
                raise ValueError("恢复展示原声需要当前可信工程的同一登记素材")
            if not self.display_video_info(project_id, asset_id)["has_audio"]:
                raise ValueError("恢复的展示视频没有原声音轨，不能采用")
        with self._lock:
            p = self._require(project_id)
            self._check_revision(p, base_revision)
            groups = (p.film_plan or {}).get("groups", [])
            group = next((g for g in groups if g.get("id", g.get("instanceId")) == group_instance_id), None)
            if group is None:
                raise ValueError("Motion group no longer exists")
            slots = group.get("slots", {})
            if not isinstance(slots, dict):
                raise ValueError("group slots must be a named object")
            if slot_id not in known_slots:
                raise ValueError("slot is not declared by this group")
            if asset_id is not None and not any(a.asset_id == asset_id and a.kind in ("video", "image") for a in p.assets):
                raise ValueError("binding requires a registered image or video asset")
            if asset_id is not None and not any(a.asset_id == asset_id and a.kind == known_slots[slot_id] for a in p.assets):
                raise ValueError("asset type does not match the template slot")
            existing = next((b for b in p.bindings if b["group_instance_id"] == group_instance_id and b["slot_id"] == slot_id), None)
            if expected_binding_revision is not None and (existing or {}).get("revision", 0) != expected_binding_revision:
                raise MotionConflictError("slot binding changed during media import")
            restored = None
            if restore_value is not None:
                from motion.media_edit import validate_binding
                asset = next((a for a in p.assets if a.asset_id == asset_id), None)
                if asset is None:
                    raise ValueError("恢复取用设置需要已登记素材")
                restored = validate_binding(restore_value, asset_id=asset.asset_id, kind=asset.kind, duration_ms=asset.duration_ms)
            if asset_id == (slots.get(slot_id) or {}).get("asset_id") and restore_value is None:
                return copy.deepcopy(p)
            if existing:
                p.bindings.remove(existing)
            if asset_id:
                p.bindings.append({"group_instance_id": group_instance_id, "slot_id": slot_id,
                                   "asset_id": asset_id, "revision": (existing or {}).get("revision", 0) + 1,
                                   "include_source_audio": bool(restored and restored.get("original_audio_enabled"))})
                group.setdefault("slots", {})[slot_id] = restored or {"asset_id": asset_id, "original_audio_enabled": False}
            else:
                group.setdefault("slots", {}).pop(slot_id, None)
            p.current_build_id = None
            self._save(p)
            return copy.deepcopy(p)

    def set_collection_binding(self, project_id: str, base_revision: int, group_instance_id: str,
                               slot_id: str, binding: dict[str, Any] | None,
                               expected_binding_revision: int | None = None) -> MotionProject:
        from motion.contracts import collection_contracts, plan_engine_profile
        from motion.media_collections import binding_asset_ids, validate_collection
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        plan = snapshot.film_plan or {}
        original = next((g for g in plan.get("groups", []) if g.get("id") == group_instance_id), None)
        if original is None:
            raise ValueError("分镜已不存在")
        contracts = collection_contracts(original["package_id"], original["package_version"], original["group_id"],
            engine_version=plan_engine_profile(plan).version, layout=plan.get("layout", "landscape"))
        if slot_id not in contracts:
            raise ValueError("此模板位置不接受素材集合")
        assets = {asset.asset_id: asdict(asset) for asset in snapshot.assets}
        if snapshot.source:
            assets[snapshot.source.asset_id] = asdict(snapshot.source)
        checked = validate_collection(binding, contracts[slot_id], assets) if binding is not None else None
        with self._lock:
            project = copy.deepcopy(self._require(project_id))
            self._check_revision(project, base_revision)
            group = next((g for g in (project.film_plan or {}).get("groups", []) if g.get("id") == group_instance_id), None)
            if group is None or group.get("locked"):
                raise MotionConflictError("分镜已变化或已锁定，请重新核对")
            if not isinstance(group.get("slots", {}), dict):
                raise ValueError("素材位置必须是具名对象")
            existing = next((b for b in project.bindings if b["group_instance_id"] == group_instance_id and b["slot_id"] == slot_id), None)
            if expected_binding_revision is not None and (existing or {}).get("revision", 0) != expected_binding_revision:
                raise MotionConflictError("素材位置已变化，请重新核对")
            if group.get("slots", {}).get(slot_id) == checked:
                return copy.deepcopy(project)
            if existing:
                project.bindings.remove(existing)
            if checked is None:
                group.setdefault("slots", {}).pop(slot_id, None)
            else:
                group.setdefault("slots", {})[slot_id] = checked
                project.bindings.append({"group_instance_id": group_instance_id, "slot_id": slot_id,
                    "kind": checked["kind"], "asset_ids": binding_asset_ids(checked),
                    "revision": (existing or {}).get("revision", 0) + 1, "include_source_audio": False})
            project.current_build_id = None
            self._save(project)
            self._projects[project_id] = project
            return copy.deepcopy(project)

    def set_font_bindings(self, project_id: str, base_revision: int,
                          bindings: dict[str, dict[str, Any] | None]) -> MotionProject:
        from motion.fonts import plan_font_requirements, validate_font_binding
        if not bindings or len(bindings) > 32:
            raise ValueError("请明确选择1–32个模板字体位置")
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        requirements = plan_font_requirements(snapshot.film_plan or {})
        if set(bindings) - set(requirements):
            raise ValueError("请先保存使用这些字体的模板编排，字体位置须来自该模板")
        assets = {asset.asset_id: asdict(asset) for asset in snapshot.assets}
        checked = {identity: validate_font_binding(value, requirements[identity], assets) if value is not None else None
                   for identity, value in bindings.items()}
        with self._lock:
            project = copy.deepcopy(self._require(project_id))
            self._check_revision(project, base_revision)
            assert project.film_plan is not None
            raw_values = project.film_plan.get("external_font_bindings", {})
            if not isinstance(raw_values, dict):
                raise ValueError("字体选择必须是具名对象")
            values = cast(dict[str, Any], raw_values)
            if all(values.get(identity) == value for identity, value in checked.items()):
                return copy.deepcopy(project)
            for identity, value in checked.items():
                if value is None:
                    values.pop(identity, None)
                else:
                    values[identity] = value
            if values:
                project.film_plan["external_font_bindings"] = values
            else:
                project.film_plan.pop("external_font_bindings", None)
            project.current_build_id = None
            self._save(project)
            self._projects[project_id] = project
            return copy.deepcopy(project)

    def sound_asset_info(self, project_id: str, asset_id: str) -> dict[str, Any]:
        snapshot = self.get(project_id)
        if snapshot.executable_trust != "local":
            raise ValueError("仅本机可信工程可试听并采用替换音效")
        asset = next((a for a in snapshot.assets if a.asset_id == asset_id and a.kind in ("audio", "video")), None)
        if asset is None:
            raise ValueError("请选择当前工程已登记的音频或视频")
        raw_path = Path(asset.path)
        if not raw_path.is_absolute():
            raw_path = self._dir(project_id) / raw_path
        if raw_path.is_symlink():
            raise ValueError("替换音效不能是链接文件")
        path = self.media_path(project_id, asset_id)
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != asset.sha256:
                raise MotionConflictError("替换素材内容已变化，请重新导入")
        info = self._templates.probe_audio(path)
        with self._lock:
            self._check_revision(self._require(project_id), snapshot.revision)
        return {**info, "asset_id": asset_id, "observed_revision": snapshot.revision}

    def sfx_review(self, project_id: str, base_revision: int) -> dict[str, Any]:
        from motion.sfx import overrides, sound_shape
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        if snapshot.executable_trust != "local":
            raise ValueError("请先为导入工程重新制备本机模板预览")
        shape = sound_shape(asdict(snapshot))
        build: dict[str, Any] | None = next((b for b in reversed(snapshot.builds) if b.get("status") == "done"
                      and (b.get("result") or {}).get("sfx_shape_sha256") == shape), None)
        adopted = overrides((snapshot.film_plan or {}).get("audio_plan") or {})
        if not build:
            return {"available": False, "events": [], "overrides": adopted, "observed_revision": snapshot.revision}
        result = build["result"]
        asset = next((a for a in snapshot.assets if a.asset_id == result.get("sfx_catalog_asset_id") and a.kind == "sfx_catalog"), None)
        if asset is None or asset.sha256 != result.get("sfx_catalog_sha256"):
            raise ValueError("模板音效清单未登记或摘要不符，请重新制备")
        registered = self.media_path(project_id, asset.asset_id)
        expected_root = self._dir(project_id) / "builds" / build["run_id"] / "attempt-1" / "project"
        # Content-addressed registration can retain an identical older build's
        # path. Read this build's own catalog and attest both copies; never make
        # the older asset path stand in for a missing or changed current output.
        path = expected_root / "sfx-catalog.json"
        if (expected_root.resolve() != expected_root or path.is_symlink() or not path.is_file()
                or path.stat().st_size > 4 * 1024 * 1024):
            raise ValueError("模板音效清单不属于服务制备结果")
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != asset.sha256:
            raise MotionConflictError("模板音效清单已变化，请重新制备")
        if registered != path:
            with registered.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != asset.sha256:
                    raise MotionConflictError("已登记的模板音效清单已变化，请重新制备")
        catalog = json.loads(raw)
        if catalog.get("shape_sha256") != shape:
            raise ValueError("模板音效清单对应的动作编排已变化")
        sounds: list[dict[str, Any]] = []
        for event in catalog["events"]:
            stem_id = "ma_" + event["stem_sha256"][:24]
            stem = next((a for a in snapshot.assets if a.asset_id == stem_id and a.kind == "template_sfx"), None)
            if stem is None or stem.sha256 != event["stem_sha256"]:
                raise ValueError("模板音效试听资源缺失")
            stem_path = self.media_path(project_id, stem_id)
            with stem_path.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != stem.sha256:
                    raise MotionConflictError("模板音效试听内容已变化，请重新制备")
            sounds.append({k: event[k] for k in ("event_id", "group_instance_id", "source_event_index", "source_cue_sha256", "start_frame", "type", "samples", "sample_rate")}
                          | {"stem_asset_id": stem_id, "options": next((row["options"] for row in adopted if row["event_id"] == event["event_id"]), None)})
        with self._lock:
            self._check_revision(self._require(project_id), base_revision)
        return {"available": True, "events": sounds, "overrides": adopted, "catalog_sha256": asset.sha256,
                "shape_sha256": shape, "observed_revision": snapshot.revision}

    def set_sfx_override(self, project_id: str, base_revision: int, event_id: str,
                         expected_catalog_sha256: str | None, options: dict[str, Any] | None) -> MotionProject:
        from motion.sfx import SfxOptions, overrides
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        if snapshot.executable_trust != "local" or not snapshot.film_plan:
            raise ValueError("仅本机可信且已编排的工程可修改单音效")
        old = overrides(snapshot.film_plan.get("audio_plan") or {})
        config = SfxOptions.model_validate(options).model_dump(exclude_none=True) if options is not None else None
        adopted = None
        if config is not None:
            review = self.sfx_review(project_id, base_revision)
            if not review["available"] or not expected_catalog_sha256 or review["catalog_sha256"] != expected_catalog_sha256:
                raise MotionConflictError("模板音效或动作编排已变化，请先制备并核对新的音效清单")
            event = next((row for row in review["events"] if row["event_id"] == event_id), None)
            if event is None:
                raise ValueError("所选模板音效已不存在")
            if config["mode"] == "replace":
                info = self.sound_asset_info(project_id, config["asset_id"])
                if config["source_end_ms"] > info["duration_ms"]:
                    raise ValueError("替换音效选段超出实际音轨时长")
                remaining_ms = (snapshot.film_plan["total_frames"] - event["start_frame"]) * 1000 / snapshot.film_plan["fps"]
                if config["source_end_ms"] - config["source_start_ms"] > remaining_ms and not config["trim_at_film_end"]:
                    raise ValueError("替换音效超过整片结尾，请缩短或明确允许结尾裁切")
            adopted = {k: event[k] for k in ("event_id", "group_instance_id", "source_event_index", "source_cue_sha256")} | {"options": config}
        elif not any(row["event_id"] == event_id for row in old):
            return snapshot
        replacement = [row for row in old if row["event_id"] != event_id]
        if adopted:
            replacement.append(adopted)
        replacement.sort(key=lambda row: row["event_id"])
        if sorted(old, key=lambda row: row["event_id"]) == replacement:
            return snapshot
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            if p.film_plan is None:
                raise MotionConflictError("模板音效对应编排已不存在")
            p.film_plan["audio_plan"]["sfx_overrides"] = replacement
            p.current_build_id = None
            self._projects[project_id] = p
            self._save(p)
            return copy.deepcopy(p)

    def display_video_info(self, project_id: str, asset_id: str) -> dict[str, Any]:
        from motion.media_edit import source_frames
        snapshot = self.get(project_id)
        asset = next((a for a in snapshot.assets if a.asset_id == asset_id and a.kind == "video"), None)
        if asset is None:
            raise ValueError("请选择当前工程已登记的展示视频")
        if self._probe is None:
            raise RuntimeError("视频信息服务尚未就绪")
        path = self.media_path(project_id, asset_id)
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != asset.sha256:
                raise MotionConflictError("展示素材内容已变化，请重新导入")
        info = self._probe.probe(path)
        width, height = int(info.width), int(info.height)
        rotation = int(getattr(info, "rotation", 0)) % 360
        if rotation in (90, 270):
            width, height = height, width
        if width < 32 or height < 18:
            raise ValueError("展示视频分辨率过小或无效")
        duration_ms = asset.duration_ms
        if duration_ms is None:
            from motion.timebase import source_clock_duration_ms
            video_seconds = getattr(info, "video_duration_seconds", None)
            duration_ms = (source_clock_duration_ms(video_seconds) if video_seconds is not None
                           else int(info.duration_ms))
        return {"asset_id": asset_id, "duration_ms": duration_ms, "source_frames": source_frames(duration_ms),
                "width": width, "height": height, "fps": 60, "rotation": rotation, "has_audio": bool(info.has_audio),
                "observed_revision": snapshot.revision}

    def set_source_audio(self, project_id: str, base_revision: int, group_instance_id: str,
                         slot_id: str, expected_asset_id: str, options: dict[str, Any] | None) -> MotionProject:
        from motion.selection import plan_group_contract
        from motion.media_edit import SourceAudioOptions
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        if snapshot.executable_trust != "local":
            raise ValueError("仅本机可信工程可采用展示原声")
        group = next((g for g in (snapshot.film_plan or {}).get("groups", []) if g.get("id") == group_instance_id), None)
        if not group:
            raise ValueError("分镜已不存在")
        definition = plan_group_contract(snapshot.film_plan or {}, group)
        if not any(s["id"] == slot_id and s["type"] == "video" for s in definition.get("slots", [])):
            raise ValueError("原声采用需要模板中的视频展示位置")
        value = group.get("slots", {}).get(slot_id)
        if not isinstance(value, dict) or value.get("asset_id") != expected_asset_id:
            raise MotionConflictError("展示素材已换选，未把原声设置应用到新素材")
        config = SourceAudioOptions.model_validate(options).model_dump() if options is not None else None
        # Hash/probe are outside the shared lock; the final write rechecks CAS.
        if config is not None and not self.display_video_info(project_id, expected_asset_id)["has_audio"]:
            raise ValueError("这份展示视频没有原声音轨，不能采用")
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            current = next((g for g in (p.film_plan or {}).get("groups", []) if g.get("id") == group_instance_id), None)
            if not current or current.get("slots", {}).get(slot_id, {}).get("asset_id") != expected_asset_id:
                raise MotionConflictError("展示位置已变化，原声草稿未覆盖新选择")
            before = content_fingerprint(p)
            current["slots"][slot_id]["original_audio_enabled"] = config is not None
            if config is None:
                current["slots"][slot_id].pop("source_audio", None)
            else:
                current["slots"][slot_id]["source_audio"] = config
            for binding in p.bindings:
                if binding["group_instance_id"] == group_instance_id and binding["slot_id"] == slot_id:
                    binding["include_source_audio"] = config is not None
            if content_fingerprint(p) == before:
                return copy.deepcopy(p)
            p.current_build_id = None
            self._save(p)
            self._projects[project_id] = p
            return copy.deepcopy(p)

    def set_video_edit(self, project_id: str, base_revision: int, group_instance_id: str,
                       slot_id: str, expected_asset_id: str, media_edit: dict[str, Any] | None) -> MotionProject:
        from motion.selection import plan_group_contract
        from motion.media_edit import validate_edit
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        source_group = next((g for g in (snapshot.film_plan or {}).get("groups", []) if g["id"] == group_instance_id), None)
        if source_group is None:
            raise ValueError("分镜已不存在")
        definition = plan_group_contract(snapshot.film_plan or {}, source_group)
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            group = next((g for g in (p.film_plan or {}).get("groups", []) if g["id"] == group_instance_id), None)
            if not group:
                raise ValueError("分镜已不存在")
            if not any(s["id"] == slot_id and s["type"] == "video" for s in definition.get("slots", [])):
                raise ValueError("取用设置必须用于模板中的视频展示位置")
            value = group.get("slots", {}).get(slot_id)
            if not isinstance(value, dict) or value.get("asset_id") != expected_asset_id:
                raise MotionConflictError("展示素材已换选，未把旧设置应用到新素材")
            asset = next((a for a in p.assets if a.asset_id == expected_asset_id and a.kind == "video"), None)
            if not asset or asset.duration_ms is None:
                raise ValueError("展示视频缺少已登记时长，请重新导入")
            before = content_fingerprint(p)
            if media_edit is None:
                value.pop("media_edit", None)
                value.pop("offset_seconds", None)
            else:
                value["media_edit"] = validate_edit(media_edit, asset.duration_ms)
                value.pop("offset_seconds", None)
            if content_fingerprint(p) == before:
                return copy.deepcopy(p)
            p.current_build_id = None
            self._save(p)
            self._projects[project_id] = p
            return copy.deepcopy(p)

    def _tracking_document(self, project_id: str, base_revision: int) -> tuple[MotionProject, dict[str, Any]]:
        from motion.tracking_review import canonical_points
        p = self.get(project_id)
        self._check_revision(p, base_revision)
        master = p.narration_master
        if master and tracking_platform_unsupported(master):
            raise ValueError(TRACKING_PLATFORM_MESSAGE)
        if not master or not master.get("tracking") or not p.source:
            raise ValueError("请先准备原声主轨和实际人物跟踪")
        track = master["tracking"]
        if master.get("source_asset_id") != p.source.asset_id or master.get("source_sha256") != p.source.sha256:
            raise MotionConflictError("人物主轨不再对应当前原片，请重新准备")
        for identity, digest, kind in ((master["asset_id"], master["sha256"], "master"),
                                       (track["asset_id"], track["sha256"], "tracking")):
            asset = next((a for a in p.assets if a.asset_id == identity and a.kind == kind), None)
            if not asset or asset.sha256 != digest:
                raise ValueError("人物审阅的主轨或轨迹未登记")
            path = self.media_path(project_id, identity)
            with path.open("rb") as stream:
                if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                    raise MotionConflictError("人物审阅输入已变化，请重新准备")
        path = self.media_path(project_id, track["asset_id"])
        if path.stat().st_size > 8 * 1024 * 1024:
            raise ValueError("人物轨迹文件过大")
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != track["sha256"]:
            raise MotionConflictError("人物轨迹在读取时发生变化")
        data = json.loads(raw)
        if (not isinstance(data, dict) or data.get("schema_version") != 1 or data.get("timebase") != "output_frames"
                or data.get("coordinate_space") != "normalized" or data.get("subject_id") != track["subject_id"]
                or data.get("total_frames") != master["total_frames"]):
            raise ValueError("人物轨迹身份或时钟与主轨不一致")
        data["samples"] = canonical_points(data.get("samples", []), master["total_frames"])
        receipt_ref = track.get("review_receipt")
        if receipt_ref:
            from motion.tracking_review import validate_receipt
            receipt_asset = next((a for a in p.assets if a.asset_id == receipt_ref["asset_id"] and a.kind == "tracking_review"), None)
            if not receipt_asset or receipt_asset.sha256 != receipt_ref.get("sha256"):
                raise ValueError("人物审阅回执未登记")
            receipt_bytes = self.media_path(project_id, receipt_asset.asset_id).read_bytes()
            if hashlib.sha256(receipt_bytes).hexdigest() != receipt_asset.sha256:
                raise MotionConflictError("人物审阅回执已变化")
            receipt = json.loads(receipt_bytes)
            validate_receipt(receipt, master, require_confirmation=track.get("review_status") == "confirmed")
            if receipt["confirmed"] != (track.get("review_status") == "confirmed"):
                raise ValueError("人物确认状态与回执不一致")
        return p, data

    def tracking_review(self, project_id: str, base_revision: int) -> dict[str, Any]:
        from motion.tracking_review import cut_frames, tracking_issues
        p, data = self._tracking_document(project_id, base_revision)
        master = p.narration_master
        assert master is not None
        track = master["tracking"]
        preview_id = track.get("preview_asset_id")
        if not any(a.asset_id == preview_id and a.kind == "tracking_preview" for a in p.assets):
            preview_id = None
        return {"project_id": project_id, "revision": p.revision, "master_sha256": master["sha256"],
                "tracking_sha256": track["sha256"], "subject_id": track["subject_id"], "total_frames": master["total_frames"],
                "width": data.get("source_width", master.get("width")), "height": data.get("source_height", master.get("height")),
                "preview_asset_id": preview_id, "samples": data["samples"], "cut_frames": cut_frames(master),
                "issues": tracking_issues(data["samples"], master), "review_status": track.get("review_status", "review-required"),
                "review_receipt_asset_id": (track.get("review_receipt") or {}).get("asset_id")}

    def save_tracking_review(self, project_id: str, base_revision: int, expected_master_sha256: str,
                             expected_tracking_sha256: str, samples: list[dict[str, Any]], confirmed: bool) -> MotionProject:
        from motion.build import file_sha256
        from motion.tracking_review import canonical_points, review_binding, tracking_issues
        snapshot, data = self._tracking_document(project_id, base_revision)
        master = snapshot.narration_master
        assert master is not None
        if master["sha256"] != expected_master_sha256 or master["tracking"]["sha256"] != expected_tracking_sha256:
            raise MotionConflictError("人物审阅目标已变化，未覆盖新轨迹")
        if snapshot.executable_trust != "local" or type(confirmed) is not bool:
            raise ValueError("仅本机工程可保存审阅，确认值必须为布尔值")
        if confirmed:
            preview_asset = next((a for a in snapshot.assets if a.asset_id == master["tracking"].get("preview_asset_id")
                                  and a.kind == "tracking_preview"), None)
            if not preview_asset or file_sha256(self.media_path(project_id, preview_asset.asset_id)) != preview_asset.sha256:
                raise ValueError("请重新准备可播放的当前主轨审阅副本，再核对人物")
        rows = canonical_points(samples, master["total_frames"])
        old = {row["frame"]: row for row in data["samples"]}
        for row in rows:
            previous = old.get(row["frame"], {})
            if any(row.get(key) != previous.get(key) for key in ("cx", "cy", "h", "w")):
                row["origin"] = "manual"
            elif previous.get("origin"):
                row["origin"] = previous["origin"]
            else:
                row.pop("origin", None)
        issues = tracking_issues(rows, master)
        if confirmed and any(issue["severity"] == "error" for issue in issues):
            raise ValueError("人物轨迹尚有缺失范围或切点，请修正后再确认")
        if rows == data["samples"] and confirmed == (master["tracking"].get("review_status") == "confirmed"):
            return snapshot
        previous_track = copy.deepcopy(master["tracking"])
        # Receipts are immutable bytes and must survive archive relocation.
        # Reconstruct an optional previous path from its registered asset on undo.
        previous_path_present = "path" in previous_track
        previous_track.pop("path", None)
        directory = self._dir(project_id) / "tracking-reviews" / uuid.uuid4().hex
        directory.mkdir(parents=True, exist_ok=False)
        committed = False
        try:
            path = directory / "tracking.json"
            data.update(samples=rows, review_status="confirmed" if confirmed else "crop-and-subject-review-required",
                        review_method="explicit-user-subject-and-crop-review")
            atomic_write_text(path, json.dumps(data, ensure_ascii=False, allow_nan=False))
            digest = file_sha256(path)
            tracking_asset = MotionAsset("ma_" + digest[:24], str(path), path.name, digest, path.stat().st_size, "tracking")
            next_track = {**previous_track, "asset_id": tracking_asset.asset_id, "path": str(path), "sha256": digest,
                          "review_status": data["review_status"], "issues": issues}
            next_track.pop("review_receipt", None)
            master["tracking"] = next_track
            receipt = {**review_binding(master), "confirmed": confirmed, "confirmed_at": time.time(),
                       "sample_count": len(rows), "previous_tracking": previous_track,
                       "previous_tracking_had_path": previous_path_present, "issues": issues}
            receipt_path = directory / "review-receipt.json"
            atomic_write_text(receipt_path, json.dumps(receipt, ensure_ascii=False, allow_nan=False))
            receipt_hash = file_sha256(receipt_path)
            receipt_asset = MotionAsset("ma_" + receipt_hash[:24], str(receipt_path), receipt_path.name, receipt_hash,
                                        receipt_path.stat().st_size, "tracking_review")
            next_track["review_receipt"] = {"asset_id": receipt_asset.asset_id, "sha256": receipt_hash}
            with self._lock:
                live = self._require(project_id)
                self._check_revision(live, base_revision)
                if not live.narration_master or live.narration_master["tracking"]["sha256"] != expected_tracking_sha256:
                    raise MotionConflictError("人物轨迹已在审阅期间改变")
                p = copy.deepcopy(live)
                p.narration_master = master
                for asset in (tracking_asset, receipt_asset):
                    if not any(a.asset_id == asset.asset_id for a in p.assets):
                        p.assets.append(asset)
                p.current_build_id = None
                self._save(p)
                committed = True
                self._projects[project_id] = p
                return copy.deepcopy(p)
        finally:
            if not committed:
                shutil.rmtree(directory)

    def undo_tracking_review(self, project_id: str, base_revision: int, expected_receipt_asset_id: str) -> MotionProject:
        from motion.build import file_sha256
        from motion.tracking_review import review_binding
        snapshot, _ = self._tracking_document(project_id, base_revision)
        master = snapshot.narration_master
        assert master is not None
        receipt_ref = master["tracking"].get("review_receipt") or {}
        if receipt_ref.get("asset_id") != expected_receipt_asset_id:
            raise MotionConflictError("人物轨迹已再次修改，不能撤销到更早的状态")
        receipt_asset = next((a for a in snapshot.assets if a.asset_id == expected_receipt_asset_id and a.kind == "tracking_review"), None)
        path = self.media_path(project_id, expected_receipt_asset_id)
        if not receipt_asset or receipt_asset.sha256 != receipt_ref.get("sha256") or file_sha256(path) != receipt_asset.sha256:
            raise MotionConflictError("人物审阅回执已变化")
        receipt = json.loads(path.read_text())
        if any(receipt.get(key) != value for key, value in review_binding(master).items()):
            raise MotionConflictError("人物审阅回执不再对应当前主轨")
        previous = receipt["previous_tracking"]
        asset = next((a for a in snapshot.assets if a.asset_id == previous["asset_id"] and a.kind == "tracking"), None)
        if not asset or asset.sha256 != previous["sha256"] or file_sha256(self.media_path(project_id, asset.asset_id)) != asset.sha256:
            raise MotionConflictError("上一版人物轨迹已变化")
        if receipt.get("previous_tracking_had_path"):
            previous["path"] = asset.path
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            if not p.narration_master or (p.narration_master["tracking"].get("review_receipt") or {}).get("asset_id") != expected_receipt_asset_id:
                raise MotionConflictError("人物轨迹已再次修改")
            p.narration_master["tracking"] = copy.deepcopy(previous)
            p.current_build_id = None
            self._save(p)
            self._projects[project_id] = p
            return copy.deepcopy(p)

    def media_path(self, project_id: str, asset_id: str) -> Path:
        p = self.get(project_id)
        asset = next((a for a in p.assets if a.asset_id == asset_id), None)
        if asset is None:
            raise KeyError("Motion asset not found")
        path = Path(asset.path).resolve(strict=True)
        if not path.is_relative_to(self._dir(project_id).resolve()) or not path.is_file():
            raise ValueError("Motion media path is outside this project")
        return path

    def validate(self, project_id: str, base_revision: int | None = None) -> dict[str, Any]:
        from motion.contracts import plan_engine_profile, refresh_plan_readiness, validate_film_plan
        from motion.selection import selection_profile
        p = self.get(project_id)
        if base_revision is not None:
            self._check_revision(p, base_revision)
        report = validate_film_plan(p.film_plan or {}, p.narration_master)
        if p.film_plan:
            from motion.media_collections import collection_issues
            registered = {asset.asset_id: asdict(asset) for asset in p.assets}
            if p.source:
                registered[p.source.asset_id] = asdict(p.source)
            try:
                report["issues"].extend(collection_issues(p.film_plan, registered))
                from motion.fonts import font_issues
                report["issues"].extend(font_issues(p.film_plan, registered, require_all=True))
            except ValueError:
                pass  # The structural validator has already reported the bad engine lock.
            if self._probe is not None:
                from motion.contracts import resolve_group
                from motion.media_edit import display_aspect_mismatch
                try:
                    plan_version = plan_engine_profile(p.film_plan).version
                except ValueError:
                    plan_version = None  # Structural validation owns an invalid engine lock.
                video_info: dict[str, dict[str, Any]] = {}
                for index, group in enumerate(p.film_plan.get("groups", [])):
                    if plan_version is None or not isinstance(group, dict):
                        continue
                    try:
                        definition = resolve_group(group["package_id"], group["package_version"],
                                                   group["group_id"], engine_version=plan_version)
                    except (KeyError, TypeError, ValueError):
                        continue  # Structural validation owns an unknown group.
                    bindings = group.get("slots")
                    if not isinstance(bindings, dict):
                        continue  # Structural validation owns malformed slots.
                    for slot in definition.get("slots", []):
                        if slot.get("type") != "video" or slot.get("aspect") in (None, "preserve"):
                            continue
                        value = bindings.get(slot["id"])
                        if not isinstance(value, dict) or not isinstance(value.get("asset_id"), str):
                            continue  # The media binding validator reports missing/invalid media.
                        asset_id = value["asset_id"]
                        try:
                            if asset_id not in video_info:
                                video_info[asset_id] = self.display_video_info(project_id, asset_id)
                            info = video_info[asset_id]
                            edit = value.get("media_edit")
                            mismatch = display_aspect_mismatch(info["width"], info["height"], slot["aspect"],
                                edit.get("crop") if isinstance(edit, dict) else None, slot.get("aspectTolerance", .12))
                        except (OSError, RuntimeError, ValueError, KeyError, TypeError):
                            report["issues"].append({"code": "motion.display-video-geometry-unavailable", "severity": "error",
                                "group_instance_id": group.get("id"), "group_index": index, "slot_id": slot["id"],
                                "path": f"groups[{index}].slots.{slot['id']}",
                                "message": f"分镜 {index + 1} · {slot.get('label', slot['id'])}：无法核对展示视频画幅，请检查素材或重新导入。"})
                            continue
                        if mismatch:
                            report["issues"].append({"code": "motion.display-video-aspect", "severity": "error",
                                "group_instance_id": group.get("id"), "group_index": index, "slot_id": slot["id"],
                                "path": f"groups[{index}].slots.{slot['id']}",
                                "message": f"分镜 {index + 1} · {slot.get('label', slot['id'])}：展示视频画幅不符合模板要求的 {slot['aspect']}。请在素材的“取用片段与构图”中裁切并核对画面。"})
        selection = p.template_selection
        profile = selection_profile(selection)
        templates = self.runtime_for_engine(profile.version)
        if not selection:
            report["issues"].append({"code": "motion.selection-required", "message": "请明确选择本片的模板与风格", "severity": "error", "path": "template_selection"})
        elif any(group.get("package_id") != selection["package_id"] or group.get("package_version") != selection["package_version"]
                 for group in (p.film_plan or {}).get("groups", []) if isinstance(group, dict)):
            report["issues"].append({"code": "motion.selected-style-mismatch", "message": "已有组与当前选择的风格不一致，请确认后重新编排", "severity": "error", "path": "template_selection"})
        if selection and p.film_plan:
            try:
                matching = (plan_engine_profile(p.film_plan).version == profile.version
                            and p.film_plan.get("layout", "landscape") == selection.get("layout", "landscape"))
            except ValueError:
                matching = False
            if not matching:
                report["issues"].append({"code": "motion.selected-engine-mismatch", "message": "现有编排的版本或版式与新选择不同，请明确重新编排；不会自动替换旧动画。", "severity": "error", "path": "template_selection"})
        refresh_plan_readiness(report)
        if report["ready_for_preview"]:
            snapshot_timing: Callable[[dict[str, Any]], dict[str, Any]] | None = getattr(templates, "validate_snapshot_timing", None)
            timing_method: Callable[[dict[str, Any]], dict[str, Any]] | None = getattr(templates, "validate_timing", None)
            if callable(snapshot_timing):
                timing = snapshot_timing(asdict(p))
            elif callable(timing_method):
                timing = timing_method(p.film_plan or {})
            else:
                timing = {"valid": False, "issues": [{"code": "motion.timing-unavailable",
                    "message": "模板动作检查服务尚未就绪，请准备后再制作。", "severity": "error", "path": "groups"}]}
            report["timing"] = timing
            report["issues"].extend(timing["issues"])
            if not timing["valid"] and not timing["issues"]:
                report["issues"].append({"code": "motion.timing-failed", "severity": "error",
                    "message": "模板动作检查未通过，请重新检查。", "path": "groups"})
            refresh_plan_readiness(report)
        report["observed_revision"] = p.revision
        runtime = templates.availability()
        if base_revision is not None:
            with self._lock:
                self._check_revision(self._require(project_id), base_revision)
        return {"plan": report, "runtime": runtime}

    def start_build(self, project_id: str, base_revision: int, source_action_id: str, *, operation: str = "build") -> dict[str, Any]:
        """总指挥 11-15 (旧 motion 口播工程只保不改，只让它们能出片): a final export confirms, as they are now, the action
        times still waiting for a look and the presenter tracking, through the same paths the person's own confirmation
        takes (update, save_tracking_review: the review receipt the build seals is made as before), and then builds.
        What was confirmed this way is said back (``auto_confirmed``) for the editor to mention; when it cannot be done
        (no playable review copy, the tracking has a gap) the build says what is missing as before."""
        auto_confirmed: list[str] = []
        if operation == "build":
            base_revision, auto_confirmed = self._confirm_for_export(project_id, base_revision)
        result = self._start_build(project_id, base_revision, source_action_id, operation=operation)
        return {**result, "auto_confirmed": auto_confirmed} if auto_confirmed else result

    def _confirm_for_export(self, project_id: str, base_revision: int) -> tuple[int, list[str]]:
        from motion.tracking_review import require_review_metadata
        p = self.get(project_id)
        with self._lock:
            self._check_revision(self._require(project_id), base_revision)
        revision, said = base_revision, []
        plan = copy.deepcopy(p.film_plan) if isinstance(p.film_plan, dict) else None
        changed = 0
        for group in (plan or {}).get("groups", []) if plan else []:
            cues = []
            for cue in group.get("cues", []):
                source, semantic = cue.get("source"), cue.get("semantic_review_required") is True
                if source == "needs_review" or (source == "manual_verified" and semantic):
                    cues.append({"id": cue["id"], "output_frame": cue["output_frame"], "source": "manual_verified"})
                    changed += 1
                elif source == "aligned" and semantic:
                    kept = dict(cue)
                    kept.pop("semantic_review_required", None)
                    cues.append(kept)
                    changed += 1
                else:
                    cues.append(cue)
            group["cues"] = cues
        if plan and changed:
            p = self.update(project_id, revision, {"film_plan": plan})
            revision = p.revision
            said.append("动作落点")
        if p.narration_master:
            try:
                require_review_metadata(p.narration_master)
            except ValueError:
                try:
                    doc = self.tracking_review(project_id, revision)
                    if doc["review_status"] != "confirmed":
                        p = self.save_tracking_review(project_id, revision, doc["master_sha256"], doc["tracking_sha256"], doc["samples"], True)
                        revision = p.revision
                        said.append("人物跟踪")
                except (ValueError, KeyError, OSError, MotionConflictError) as exc:
                    # not confirmable as it is (no playable review copy, a gap in the tracking): the build's own blocker says so
                    logger.info("[motion] export could not confirm the tracking by itself: %s", exc)
        return revision, said

    def _start_build(self, project_id: str, base_revision: int, source_action_id: str, *, operation: str = "build") -> dict[str, Any]:
        if operation not in ("build", "prepare-master", "prepare-preview"):
            raise ValueError("unsupported Motion operation")
        if not source_action_id.strip():
            raise ValueError("source_action_id is required")
        from motion.selection import selection_profile
        prepared_project = self.get(project_id)
        profile = selection_profile(prepared_project.template_selection)
        templates = self.runtime_for_engine(profile.version)
        validation = self.validate(project_id) if operation != "prepare-master" else None
        # Probe outside the state lock. Full-film candidate readiness cannot
        # veto independently supported source/clock/tracking preparation.
        master_runtime = templates.availability() if operation == "prepare-master" else None
        with self._lock:
            p = self._require(project_id)
            fingerprint = content_fingerprint(p)
            previous = next((b for b in p.builds if b["source_action_id"] == source_action_id), None)
            if previous:
                if previous.get("operation", "build") != operation or fingerprint not in (previous["input_fingerprint"], previous.get("output_fingerprint")):
                    raise MotionConflictError("same action id cannot be reused for changed content")
                return copy.deepcopy(previous)
            self._check_revision(p, base_revision)
            if p.executable_trust != "local":
                return {"status": "blocked", "blockers": [{"code": "motion.untrusted-import", "message": "导入工程的运行代码尚未核验，仅可查看素材和已有产物"}]}
            if operation == "prepare-master":
                if not profile.master_adapter_ready:
                    return {"status": "blocked", "blockers": [{"code": "motion.master-integration-pending", "message": "此引擎的原声与人物跟踪适配尚未验收。"}]}
                assert master_runtime is not None
                master_status = master_runtime.get("operations", {}).get("prepare_master", master_runtime)
                if not master_status.get("available", False):
                    return {"status": "blocked", "blockers": master_status.get("blockers", [])}
                if not p.source or not p.subtitle or not p.subtitle.get("confirmed") or not p.subtitle.get("valid"):
                    return {"status": "blocked", "blockers": [{"code": "motion.confirmed-content-required", "message": "请先导入主视频并校对确认字幕"}]}
                if not callable(getattr(templates, "prepare_master", None)):
                    return {"status": "blocked", "blockers": [{"code": "motion.master-service-unavailable", "message": "原声与人物轨迹制备服务尚未就绪"}]}
            else:
                assert validation is not None
                if operation == "prepare-preview" and not callable(getattr(templates, "prepare_preview", None)):
                    return {"status": "blocked", "blockers": [{"code": "motion.preview-service-unavailable", "message": "有声预览制备服务尚未就绪"}]}
                operation_runtime = validation["runtime"].get("operations", {}).get(operation.replace("-", "_"), validation["runtime"])
                blockers = list(operation_runtime.get("blockers", []))
                report = validation["plan"]
                if operation == "build":
                    from motion.tracking_review import require_review_metadata
                    try:
                        require_review_metadata(p.narration_master or {})
                    except ValueError as exc:
                        blockers.append({"code": "motion.tracking-review-required", "message": plain_vendor_text(str(exc))})
                readiness_key = "ready_for_preview" if operation == "prepare-preview" else "ready_for_build"
                if not report.get(readiness_key, False):
                    blockers += report.get("preview_blockers" if operation == "prepare-preview" else "issues",
                        [{"code": "motion.plan-incomplete", "message": "整片方案尚未通过校验"}])
                if blockers or not operation_runtime.get("available", False):
                    return {"status": "blocked", "blockers": blockers, "validation": validation}
            if any(b["status"] in ("pending", "running") for b in p.builds):
                raise MotionConflictError("a Motion build is already running")
            run = register_run(project_id=project_id, project_type="motion")
            step_id = f"motion.{operation}"
            register_step(run, step_id=step_id, label="准备 Motion 原声与人物轨迹" if operation == "prepare-master" else "构建 Motion 整片",
                          produces=["resources"] if operation == "prepare-master" else ["render"])
            update_step_status(run, step_id=step_id, status="running")
            attempt_dir = self._dir(project_id) / "builds" / run.id / "attempt-1"
            attempt_dir.mkdir(parents=True, exist_ok=False)
            snapshot = asdict(copy.deepcopy(p))
            snapshot_text = json.dumps(snapshot, ensure_ascii=False, indent=2)
            atomic_write_text(attempt_dir / "snapshot.json", snapshot_text)
            build = {"snapshot_sha256": hashlib.sha256(snapshot_text.encode("utf-8")).hexdigest(),
                     "snapshot_size_bytes": len(snapshot_text.encode("utf-8")), "run_id": run.id, "source_action_id": source_action_id, "input_fingerprint": fingerprint,
                     "base_revision": p.revision, "attempt": 1, "attempt_path": str(attempt_dir),
                     "status": "running", "applied": False, "started_at": time.time(), "project_type": "motion", "operation": operation}
            p.builds.append(build)
            self._runs[run.id] = run
            register_artifact(run, artifact_type="memo", title="Motion 构建快照", producer="motion.build",
                              path=str(attempt_dir / "snapshot.json"), provenance=copy.deepcopy(build), artifact_id="motion.build-task")
            self._persist_run(run)
            self._save(p, content_changed=False)
            cancel = threading.Event()
            self._cancel[run.id] = cancel
        def work() -> None:
            try:
                method = (templates.prepare_master if operation == "prepare-master" else
                          templates.prepare_preview if operation == "prepare-preview" else templates.build)
                result = method(snapshot, attempt_dir, cancel)
                self._finish_build(project_id, run.id, fingerprint, result=result, cancelled=cancel.is_set())
            except Exception as exc:
                self._finish_build(project_id, run.id, fingerprint, error=plain_vendor_text(str(exc)), cancelled=cancel.is_set(),
                                   error_code=getattr(exc, "code", None), blockers=getattr(exc, "blockers", None))
        try:
            self._runner.run_background(work, task_name=f"motion-build:{project_id}:{run.id}")
        except Exception as exc:
            self._finish_build(project_id, run.id, fingerprint, error=plain_vendor_text(str(exc)))
            raise
        return copy.deepcopy(build)

    def _finish_build(self, project_id: str, run_id: str, fingerprint: str, *,
                      result: dict[str, Any] | None = None, error: str | None = None, cancelled: bool = False,
                      error_code: str | None = None, blockers: list[dict[str, Any]] | None = None) -> None:
        # Hashing encoded media can be expensive. Validate service output before
        # acquiring the content lock, then only apply the detached facts inside it.
        produced_assets = []
        if result is not None and not cancelled and not error:
            for raw in result.get("assets", []):
                asset = MotionAsset(**raw)
                asset_path = Path(asset.path).resolve(strict=True)
                attempt = (self._dir(project_id) / "builds" / run_id / "attempt-1").resolve()
                if not asset_path.is_relative_to(attempt) or not asset_path.is_file():
                    raise ValueError("runtime asset is outside its reserved attempt")
                with asset_path.open("rb") as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() != asset.sha256:
                        raise ValueError("runtime asset digest mismatch")
                produced_assets.append(asset)
        with self._lock:
            p = self._require(project_id)
            build = next(b for b in p.builds if b["run_id"] == run_id)
            run = self._runs[run_id]
            build["finished_at"] = time.time()
            build["status"] = "cancelled" if cancelled else "failed" if error else "done"
            build["error"] = error
            if error_code:
                build["error_code"] = error_code
            if blockers:
                build["blockers"] = copy.deepcopy(blockers)
            if cancelled or error:
                build["applied"] = False
            if result is not None and not cancelled and not error:
                # Publication may classify copied, previously orphaned assets
                # as generated again. Check the user's content before changing
                # that history metadata, or an unchanged duplicate looks stale.
                build["applied"] = content_fingerprint(p) == fingerprint
                build["result"] = result
                for asset in produced_assets:
                    if not any(a.asset_id == asset.asset_id for a in p.assets):
                        p.assets.append(asset)
                if build["applied"] and build.get("operation") == "prepare-master":
                    master = result.get("master")
                    if not isinstance(master, dict):
                        raise ValueError("master service did not produce a typed NarrationMaster")
                    p.narration_master = copy.deepcopy(master)
                    p.current_build_id = None
                elif build["applied"]:
                    p.current_build_id = run_id
                    build["output_asset_id"] = result.get("output_asset_id")
                    build["preview_asset_id"] = result.get("preview_asset_id")
                else:
                    build["stale"] = True
                if build["applied"]:
                    build["output_fingerprint"] = content_fingerprint(p)
            update_step_status(run, step_id=f"motion.{build.get('operation', 'build')}", status="failed" if cancelled or error else "done",
                               error_message="已取消" if cancelled else error)
            run.status = "failed" if cancelled or error else "done"
            metadata = next(a for a in run.artifacts if a.id == "motion.build-task")
            metadata.provenance.update(copy.deepcopy(build))
            self._save(p, content_changed=build.get("operation") == "prepare-master" and build["applied"])
            self._persist_run(run)
            self._cancel.pop(run_id, None)

    def cancel(self, project_id: str, run_id: str) -> dict[str, Any]:
        with self._lock:
            p = self._require(project_id)
            build = next((b for b in p.builds if b["run_id"] == run_id), None)
            if build is None:
                raise KeyError("Motion run does not belong to this project")
            if build.get("imported_history") or build.get("status") not in ("pending", "running"):
                return copy.deepcopy(build)
            owned_run = self._runs.get(run_id)
            if owned_run is None or owned_run.project_id != project_id or owned_run.project_type != "motion":
                raise MotionConflictError("Motion cancellation cannot target another project's run")
            event = self._cancel.get(run_id)
            if event:
                event.set()
                build["cancel_requested"] = True
                self._save(p, content_changed=False)
            return copy.deepcopy(build)

    def adopt_transcript(self, project_id: str, base_revision: int, run_id: str) -> MotionProject:
        with self._lock:
            p = self._require(project_id)
            self._check_revision(p, base_revision)
            build = next((b for b in p.builds if b["run_id"] == run_id), None)
            candidate = build.get("transcript_candidate") if build and build.get("status") == "done" else None
            if not isinstance(candidate, dict):
                raise ValueError("该任务没有可采用的完整识别候选")
            if p.source is None or candidate.get("source_asset_id") != p.source.asset_id:
                raise MotionConflictError("候选对应另一份主视频，不能覆盖当前字幕")
            self._validate_cues(candidate["cues"], p.source.duration_ms)
            p.subtitle = {**copy.deepcopy(candidate), "confirmed": False, "adopted_from_run_id": run_id}
            self._invalidate_content_dependents(p)
            build["adopted_at"] = time.time()
            self._save(p)
            return copy.deepcopy(p)

    def start_transcription(self, project_id: str, base_revision: int, source_action_id: str,
                            provider: str = "gemini", language_hint: str | None = None,
                            *, operation: str = "transcribe") -> dict[str, Any]:
        if self._transcriber is None or self._billing is None or self._audio_extractor is None:
            raise RuntimeError("Motion 识别服务尚未完成供应商和计费接入，可先导入 SRT")
        if operation not in ("transcribe", "align-words") or provider not in ("gemini", "volcengine") or not source_action_id.strip():
            raise ValueError("invalid ASR provider or source_action_id")
        with self._lock:
            p = self._require(project_id)
            fingerprint = content_fingerprint(p)
            request_fingerprint = hashlib.sha256(f"{fingerprint}:{operation}:{provider}:{language_hint}".encode()).hexdigest()
            previous = next((b for b in p.builds if b["source_action_id"] == source_action_id), None)
            if previous:
                if (previous.get("operation") != operation or previous.get("provider") != provider
                        or previous.get("language_hint") != language_hint
                        or fingerprint not in (previous["input_fingerprint"], previous.get("output_fingerprint"))):
                    raise MotionConflictError("same ASR action id cannot be reused for changed inputs")
                return copy.deepcopy(previous)
            self._check_revision(p, base_revision)
            if not p.source or not p.source.duration_ms:
                raise ValueError("请先导入可读取时长的主视频")
            if operation == "align-words" and (not p.subtitle or not p.subtitle.get("confirmed")
                    or not p.subtitle.get("valid") or p.subtitle.get("source_asset_id") != p.source.asset_id):
                raise ValueError("请先保存并确认与当前原片关联的台词，逐词候选不会替换原文")
            if any(b["status"] in ("pending", "running") for b in p.builds):
                raise MotionConflictError("Motion 已有进行中的任务")
            snapshot = copy.deepcopy(p)
            run = register_run(project_id=project_id, project_type="motion")
            step_id = f"motion.{operation}"
            label = "核对 Motion 逐词时间" if operation == "align-words" else "识别 Motion 台词"
            register_step(run, step_id=step_id, label=label, produces=["subtitle"])
            update_step_status(run, step_id=step_id, status="running")
            directory = self._dir(project_id) / "builds" / run.id / "attempt-1"
            directory.mkdir(parents=True, exist_ok=False)
            record = {"run_id": run.id, "source_action_id": source_action_id, "input_fingerprint": fingerprint,
                      "request_fingerprint": request_fingerprint, "operation": operation, "provider": provider,
                      "language_hint": language_hint,
                      "base_revision": p.revision, "status": "running", "applied": False, "started_at": time.time(),
                      "attempt_path": str(directory)}
            p.builds.append(record)
            self._runs[run.id] = run
            register_artifact(run, artifact_type="memo", title=label, producer=step_id,
                              provenance=copy.deepcopy(record), artifact_id="motion.transcribe-task")
            self._save(p, content_changed=False)
            self._persist_run(run)
            cancel = threading.Event()
            self._cancel[run.id] = cancel
        def work() -> None:
            error = None
            subtitle = None
            word_candidate = None
            transcript_asset = None
            try:
                from services.billing_client import rmb_to_credits
                from services.pricing_client import get_pricing_client
                if cancel.is_set():
                    raise RuntimeError("已取消")
                source = snapshot.source
                assert source is not None
                with Path(source.path).open("rb") as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() != source.sha256:
                        raise MotionConflictError("source media changed after the transcription snapshot")
                audio = self._audio_extractor(Path(source.path), directory / "source.m4a")
                minutes = max(1.0, (source.duration_ms or 0) / 60000)
                credits = max(1, rmb_to_credits(minutes * get_pricing_client().per_min_rmb("asr", provider)))
                if cancel.is_set():
                    raise RuntimeError("已取消")
                billing_meta = {"service_kind": "asr", "provider": provider, "module": "voiceover", "project_type": "motion",
                                "project_id": project_id, "run_id": run.id, "operation": operation, "duration_min": round(minutes, 2)}
                with self._billing.billed(ref_id=f"asr:motion:{project_id}:{run.id}:attempt-1", estimated_credits=credits,
                     meta=billing_meta, reason=f"{label} (≈ {minutes:.1f} min)") as bill:
                    result = self._transcriber(audio, language_hint, provider)
                    bill.meta_settle = copy.deepcopy(billing_meta)
                with Path(source.path).open("rb") as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() != source.sha256:
                        raise MotionConflictError("source media changed while transcription was running")
                from motion.word_timing import transcription_cues, alignment_candidate
                raw_result = json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False)
                cues = transcription_cues(result, run.id, provider)
                self._validate_cues(cues, source.duration_ms)
                result_path = directory / "transcript.json"
                atomic_write_text(result_path, raw_result)
                digest = hashlib.sha256(result_path.read_bytes()).hexdigest()
                transcript_asset = MotionAsset("asr_"+run.id, str(result_path), result_path.name, digest, result_path.stat().st_size, "subtitle")
                if operation == "align-words":
                    word_candidate = alignment_candidate(snapshot, cues)
                    word_candidate.update(evidence_asset_id=transcript_asset.asset_id, evidence_sha256=digest)
                else:
                    issues = [{"code": "asr.word-review", "cue_id": cue["id"], "severity": "warning",
                               "message": "此句词表与正文或时间不一致，保留原始结果供核对，不作为对齐证据。"}
                              for cue in cues if any(w["timing_source"] == "needs_review" for w in cue["word_timestamps"])]
                    subtitle = {"asset_id": transcript_asset.asset_id, "path": str(result_path), "source_asset_id": source.asset_id,
                                "raw_sha256": digest, "encoding": "utf-8", "cues": cues, "issues": issues,
                                "valid": True, "text_source": "asr", "timing_source": "asr",
                                "word_timing_source": "asr" if any(c["word_timestamps"] for c in cues) else "none",
                                "confirmed": False, "timebase": "source"}
            except Exception as exc:
                error = plain_vendor_text(str(exc))
            with self._lock:
                current = self._require(project_id)
                entry = next(b for b in current.builds if b["run_id"] == run.id)
                entry.update(status="cancelled" if cancel.is_set() else "failed" if error else "done",
                             error=error, finished_at=time.time())
                if transcript_asset is not None:
                    entry["result"] = {"assets": [asdict(transcript_asset)]}
                    if not any(a.asset_id == transcript_asset.asset_id for a in current.assets):
                        current.assets.append(transcript_asset)
                    entry["stale"] = content_fingerprint(current) != fingerprint
                if word_candidate is not None:
                    entry["word_alignment_candidate"] = word_candidate
                if subtitle is not None:
                    entry["transcript_candidate"] = subtitle
                    entry["applied"] = not cancel.is_set() and not entry["stale"] and not current.subtitle
                    if entry["applied"]:
                        current.subtitle = subtitle
                        self._invalidate_content_dependents(current)
                        entry["output_fingerprint"] = content_fingerprint(current)
                update_step_status(run, step_id=step_id, status="failed" if error or cancel.is_set() else "done", error_message=error)
                next(a for a in run.artifacts if a.id == "motion.transcribe-task").provenance.update(copy.deepcopy(entry))
                if transcript_asset is not None:
                    register_artifact(run, artifact_type="subtitle", title=label+"候选", producer=step_id,
                                      path=transcript_asset.path, provenance={"asset_id": transcript_asset.asset_id,
                                      "source_asset_id": snapshot.source.asset_id if snapshot.source else None,
                                      "operation": operation, "applied": entry["applied"]})
                self._save(current, content_changed=entry["applied"])
                self._persist_run(run)
                self._cancel.pop(run.id, None)
        try:
            self._runner.run_background(work, task_name=f"motion-asr:{project_id}:{run.id}")
        except Exception as exc:
            with self._lock:
                current = self._require(project_id)
                record.update(status="failed", error=plain_vendor_text(str(exc)), finished_at=time.time())
                update_step_status(run, step_id=step_id, status="failed", error_message=plain_vendor_text(str(exc)))
                next(a for a in run.artifacts if a.id == "motion.transcribe-task").provenance.update(copy.deepcopy(record))
                self._save(current, content_changed=False)
                self._persist_run(run)
                self._cancel.pop(run.id, None)
            raise
        return copy.deepcopy(record)

    def adopt_word_alignment(self, project_id: str, base_revision: int, run_id: str, *,
                             retime_cue_ids: list[str] | None = None) -> MotionProject:
        from motion.word_timing import alignment_candidate, alignment_fingerprint, transcription_cues
        selection = cast(object, [] if retime_cue_ids is None else retime_cue_ids)
        if not isinstance(selection, list):
            raise ValueError("请明确选择不重复的句界候选")
        identities = cast(list[object], selection)
        if (len(identities) > 5000
                or any(not isinstance(identity, str) or not identity for identity in identities)
                or len(identities) != len(set(identities))):
            raise ValueError("请明确选择不重复的句界候选")
        selected = cast(list[str], identities)
        snapshot = self.get(project_id)
        self._check_revision(snapshot, base_revision)
        entry = next((b for b in snapshot.builds if b["run_id"] == run_id and b.get("operation") == "align-words"), None)
        candidate = entry.get("word_alignment_candidate") if entry and entry.get("status") == "done" and not entry.get("imported_history") else None
        if entry is None or not candidate:
            raise ValueError("没有可采用的匹配词时间；请先对照原片核对正文和句边界")
        if not candidate["matched_cue_count"] and not selected and not entry.get("alignment_adopted_at"):
            raise ValueError("没有可采用的匹配词时间；请先对照原片核对正文和句边界")
        asset = next((a for a in snapshot.assets if a.asset_id == candidate["evidence_asset_id"]), None)
        if not asset or asset.sha256 != candidate["evidence_sha256"]:
            raise ValueError("逐词证据资产缺失或不一致")
        evidence = Path(self.media_path(project_id, asset.asset_id))
        with evidence.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != asset.sha256:
                raise ValueError("逐词证据文件已改变，未采用")
        if snapshot.source is None:
            raise MotionConflictError("原片已更新")
        with Path(self.media_path(project_id, snapshot.source.asset_id)).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != snapshot.source.sha256:
                raise MotionConflictError("原片文件已改变，未采用逐词候选")
        verified_boundaries: dict[str, dict[str, Any]] = {}
        if selected:
            raw = evidence.read_bytes()
            if hashlib.sha256(raw).hexdigest() != asset.sha256:
                raise ValueError("逐词证据文件已改变，未采用")
            recognized = transcription_cues(json.loads(raw), run_id, entry["provider"])
            verified = alignment_candidate(snapshot, recognized)
            verified_boundaries = {row["cue_id"]: row["boundary_candidate"] for row in verified["proposals"] if row["boundary_candidate"]}
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            self._check_revision(p, base_revision)
            current_entry = next(b for b in p.builds if b["run_id"] == run_id)
            if current_entry.get("alignment_output_fingerprint") == alignment_fingerprint(p):
                if set(current_entry.get("alignment_retimed_cue_ids", [])) != set(selected):
                    raise MotionConflictError("这个候选已按另一选择采用，请核对已保存的句界")
                return p
            if (not p.subtitle or not p.source or p.source.sha256 != candidate["source_sha256"]
                    or p.source.asset_id != candidate["source_asset_id"]
                    or alignment_fingerprint(p) != candidate["subtitle_fingerprint"]):
                raise MotionConflictError("原片、台词或已有词表已更新，未覆盖较新的校对")
            proposals = {row["cue_id"]: row for row in candidate["proposals"] if row["compatible"]}
            if set(selected) - verified_boundaries.keys():
                raise ValueError("所选句界没有唯一、完整且有效的原始词证据，请先对照原片校对")
            for cue in p.subtitle["cues"]:
                if cue["id"] in selected:
                    boundary = verified_boundaries[cue["id"]]
                    cue.update(start_ms=boundary["start_ms"], end_ms=boundary["end_ms"],
                               word_timestamps=copy.deepcopy(boundary["word_timestamps"]))
                elif cue["id"] in proposals:
                    cue["word_timestamps"] = copy.deepcopy(proposals[cue["id"]]["word_timestamps"])
            if selected:
                for left, right in zip(p.subtitle["cues"], p.subtitle["cues"][1:]):
                    if (left["id"] in selected or right["id"] in selected) and left["end_ms"] > right["start_ms"]:
                        raise ValueError("所选句界与相邻句重叠，请同时核对相邻句候选或先手动校对句界")
                p.subtitle["confirmed"] = False
                p.subtitle["boundary_timing_source"] = "explicit_asr_word_span"
            p.subtitle["word_timing_source"] = "asr_exact_match"
            self._invalidate_content_dependents(p)
            current_entry["alignment_adopted_at"] = time.time()
            current_entry["alignment_retimed_cue_ids"] = sorted(selected)
            current_entry["alignment_output_fingerprint"] = alignment_fingerprint(p)
            current_entry["output_fingerprint"] = content_fingerprint(p)
            self._save(p)
            self._projects[project_id] = p
            return copy.deepcopy(p)

    def _record_director_exchange(self, project_id: str, run_id: str) -> None:
        if self._conversation_recorder is None:
            return
        snapshot = self.get(project_id)
        entry = next(b for b in snapshot.builds if b["run_id"] == run_id)
        receipt_state = "undo" if entry.get("undone_at") else "adopt" if entry.get("adopted_at") else "candidate"
        if (entry.get("conversation_recorded") and entry.get("conversation_receipt_state") == receipt_state) or not entry.get("director_candidate"):
            return
        try:
            self._conversation_recorder(snapshot, copy.deepcopy(entry))
            error = None
        except Exception as exc:
            # A conversation store outage cannot turn a completed candidate
            # into an implicit retry of an already executed model request.
            error = plain_vendor_text(str(exc))
        with self._lock:
            p = self._require(project_id)
            current = next(b for b in p.builds if b["run_id"] == run_id)
            current.update(conversation_recorded=error is None, conversation_error=error,
                           conversation_receipt_state=receipt_state if error is None else None)
            self._save(p, content_changed=False)

    def compare_takes(self, **kwargs: Any) -> dict[str, Any]:
        from motion.takes import compare
        return compare(self, **kwargs)

    def restore_take(self, **kwargs: Any) -> MotionProject:
        from motion.takes import restore
        return restore(self, **kwargs)

    def take_media(self, project_id: str, run_id: str) -> Path:
        from motion.takes import media
        return media(self, project_id, run_id)

    def start_reference(self, **kwargs: Any) -> dict[str, Any]:
        from motion.references import start_read
        return start_read(self, **kwargs)

    def edit_reference(self, **kwargs: Any) -> MotionProject:
        from motion.references import edit_reference
        return edit_reference(self, **kwargs)

    def adopt_reference(self, **kwargs: Any) -> MotionProject:
        from motion.references import adopt_reference
        return adopt_reference(self, **kwargs)

    def set_reference_intents(self, project_id: str, base_revision: int, intents: list[dict[str, Any]]) -> MotionProject:
        from motion.references import ReferenceInput
        if len(intents) > 8:
            raise ValueError("最多添加 8 份参考资料")
        verified = [ReferenceInput.model_validate(v).model_dump() for v in intents]
        with self._lock:
            p = self._require(project_id)
            self._check_revision(p, base_revision)
            if p.reference_intents != verified:
                p.reference_intents = verified
                self._save(p)
            return copy.deepcopy(p)

    def start_director(self, project_id: str, base_revision: int, source_action_id: str,
                       instructions: str, phase: str = "film", scope: str = "film") -> dict[str, Any]:
        from motion.director import director_context
        from motion.script_preparation import script_context
        from services.llm_service.model_policy import EXECUTION_MODEL
        if self._director is None:
            raise RuntimeError("语义导演服务尚未就绪")
        if not instructions.strip() or len(instructions) > 4000 or not 0 < len(source_action_id) <= 200:
            raise ValueError("请填写 1–4000 字的导演要求和有效操作 ID")
        if phase not in ("film", "script"):
            raise ValueError("无效的导演工作阶段")
        if scope not in ("film", "display_text") or (phase == "script" and scope != "film"):
            raise ValueError("仅修改展示文字只能用于作品编排阶段")
        with self._lock:
            p = self._require(project_id)
            fingerprint = content_fingerprint(p)
            previous = next((b for b in p.builds if b.get("source_action_id") == source_action_id), None)
            if previous:
                if (previous.get("operation") != "director" or previous.get("instructions") != instructions
                        or previous.get("phase", "film") != phase
                        or previous.get("scope", "film") != scope
                        or fingerprint not in (previous.get("input_fingerprint"), previous.get("output_fingerprint"), previous.get("undo_fingerprint"))):
                    raise MotionConflictError("同一导演操作 ID 不能用于不同请求或已变化的工程")
                return copy.deepcopy(previous)
            self._check_revision(p, base_revision)
            if p.executable_trust != "local":
                raise ValueError("请使用本机工程调用导演")
            if phase == "film" and (not p.subtitle or not p.subtitle.get("confirmed")):
                raise ValueError("请在本机工程保存并确认台词后使用语义导演")
            if any(b["status"] in ("pending", "running") for b in p.builds):
                raise MotionConflictError("Motion 已有进行中的任务")
            snapshot = copy.deepcopy(p)
        # Frozen catalog verification and full semantic context can perform IO
        # and substantial work; keep both outside the shared project lock.
        if phase == "script":
            script_context(asdict(snapshot))
        else:
            director_context(asdict(snapshot), scope=scope)
        with self._lock:
            p = self._require(project_id)
            previous = next((b for b in p.builds if b.get("source_action_id") == source_action_id), None)
            if previous:
                if (previous.get("operation") != "director" or previous.get("instructions") != instructions
                        or previous.get("phase", "film") != phase or previous.get("scope", "film") != scope
                        or content_fingerprint(p) not in (previous.get("input_fingerprint"), previous.get("output_fingerprint"), previous.get("undo_fingerprint"))):
                    raise MotionConflictError("同一导演操作 ID 不能用于不同请求或已变化的工程")
                return copy.deepcopy(previous)
            self._check_revision(p, base_revision)
            if content_fingerprint(p) != fingerprint:
                raise MotionConflictError("准备导演上下文期间工程内容已改变，请重新审阅")
            if any(b["status"] in ("pending", "running") for b in p.builds):
                raise MotionConflictError("Motion 已有进行中的任务")
            history = [{"user": b["instructions"], "assistant": b["director_candidate"]["reply"]}
                       for b in p.builds if b.get("operation") == "director" and b.get("phase", "film") == phase
                       and b.get("status") == "done" and not b.get("stale") and not b.get("imported_history")
                       and b.get("director_candidate")][-6:]
            run = register_run(project_id=project_id, project_type="motion")
            register_step(run, step_id="motion.director", label="Motion 文案导演" if phase == "script" else "Motion 语义导演",
                          produces=["memo" if phase == "script" else "storyboard"])
            update_step_status(run, step_id="motion.director", status="running")
            directory = self._dir(project_id) / "builds" / run.id / "attempt-1"
            directory.mkdir(parents=True, exist_ok=False)
            record = {"run_id": run.id, "source_action_id": source_action_id, "operation": "director",
                      "phase": phase, "scope": scope,
                      "instructions": instructions, "input_fingerprint": fingerprint, "base_revision": p.revision,
                      "requested_model": EXECUTION_MODEL, "status": "running", "applied": False,
                      "started_at": time.time(), "attempt_path": str(directory)}
            p.builds.append(record)
            self._runs[run.id] = run
            register_artifact(run, artifact_type="memo", title="Motion 语义导演任务", producer="motion.director",
                              provenance=copy.deepcopy(record), artifact_id="motion.director-task")
            self._save(p, content_changed=False)
            self._persist_run(run)
            cancel = threading.Event()
            self._cancel[run.id] = cancel
        def work() -> None:
            error: str | None = None
            candidate: dict[str, Any] | None = None
            asset: MotionAsset | None = None
            result: dict[str, Any] = {}
            try:
                if cancel.is_set():
                    raise RuntimeError("已取消")
                propose = self._director.propose_script if phase == "script" else self._director.propose
                result = propose(asdict(snapshot), instructions, model=record["requested_model"], history=history,
                                 **({"scope": scope} if phase == "film" else {}))
                candidate = {**result["proposal"], "project_id": project_id, "base_revision": snapshot.revision,
                             "actual_provider": result["actual_provider"], "actual_model": result["actual_model"]}
                if phase == "film" and candidate.get("mode") == "plan" and isinstance(candidate.get("plan"), dict):
                    candidate["timing_validation"] = self._director_timing(snapshot, candidate["plan"], cancel)
                    if candidate["timing_validation"]["valid"] is not True:
                        candidate["review_notes"] = [*candidate.get("review_notes", []),
                            "模板动作或声音衔接需要调整；候选保留供对照，当前不能采用。"]
                target = directory / "director-result.json"
                atomic_write_text(target, json.dumps({"candidate": candidate, "raw_response": result["raw_response"]},
                                                    ensure_ascii=False, indent=2, allow_nan=False))
                digest = hashlib.sha256(target.read_bytes()).hexdigest()
                asset = MotionAsset("director_" + run.id, str(target), target.name, digest, target.stat().st_size, "planning")
            except Exception as exc:
                error = plain_vendor_text(str(exc))
            with self._lock:
                current = self._require(project_id)
                entry = next(b for b in current.builds if b["run_id"] == run.id)
                entry.update(status="cancelled" if cancel.is_set() else "failed" if error else "done",
                             error="已取消" if cancel.is_set() else error, finished_at=time.time(),
                             stale=content_fingerprint(current) != fingerprint)
                if asset is not None:
                    entry["result"] = {"assets": [asdict(asset)]}
                    current.assets.append(asset)
                    entry["director_candidate"] = candidate
                    entry["candidate_asset_id"] = asset.asset_id
                    entry["actual_provider"] = result["actual_provider"]
                    entry["actual_model"] = result["actual_model"]
                    entry["previous_film_plan"] = copy.deepcopy(snapshot.film_plan)
                    entry["previous_script_preparation"] = copy.deepcopy(snapshot.script_preparation)
                    entry["previous_speech_preparation"] = copy.deepcopy(snapshot.speech_preparation)
                    register_artifact(run, artifact_type="memo" if phase == "script" else "storyboard",
                                      title="Motion 文案候选" if phase == "script" else "Motion 语义导演候选", producer="motion.director",
                                      path=asset.path, artifact_id="motion.director-candidate",
                                      provenance={"asset_id": asset.asset_id, "sha256": asset.sha256, "applied": False,
                                                  "stale": entry["stale"], "actual_provider": result["actual_provider"], "actual_model": result["actual_model"]})
                update_step_status(run, step_id="motion.director", status="failed" if error or cancel.is_set() else "done", error_message=entry["error"])
                next(a for a in run.artifacts if a.id == "motion.director-task").provenance.update(copy.deepcopy(entry))
                self._save(current, content_changed=False)
                self._persist_run(run)
                self._cancel.pop(run.id, None)
            if error is None and not cancel.is_set():
                self._record_director_exchange(project_id, run.id)
        try:
            self._runner.run_background(work, task_name=f"motion-director:{project_id}:{run.id}")
        except Exception as exc:
            with self._lock:
                current = self._require(project_id)
                record.update(status="failed", error=plain_vendor_text(str(exc)), finished_at=time.time())
                update_step_status(run, step_id="motion.director", status="failed", error_message=plain_vendor_text(str(exc)))
                next(a for a in run.artifacts if a.id == "motion.director-task").provenance.update(copy.deepcopy(record))
                self._save(current, content_changed=False)
                self._persist_run(run)
                self._cancel.pop(run.id, None)
            raise
        return copy.deepcopy(record)

    def retry_director_conversation(self, project_id: str, run_id: str) -> MotionProject:
        snapshot = self.get(project_id)
        entry = next((b for b in snapshot.builds if b["run_id"] == run_id), None)
        if not entry or entry.get("operation") != "director" or entry.get("status") != "done" or entry.get("imported_history"):
            raise ValueError("此任务没有可同步的本机导演对话")
        self._record_director_exchange(project_id, run_id)
        return self.get(project_id)

    def adopt_director(self, project_id: str, base_revision: int, run_id: str, *, undo: bool = False) -> MotionProject:
        snapshot = self.get(project_id)
        entry = next((b for b in snapshot.builds if b["run_id"] == run_id), None)
        if (not entry or entry.get("operation") != "director" or entry.get("status") != "done"
                or entry.get("imported_history") or entry.get("cancel_requested") or snapshot.executable_trust != "local"):
            raise ValueError("该任务没有可采用的本机导演候选")
        candidate: dict[str, Any] = entry.get("director_candidate") or {}
        script_mode = entry.get("phase", "film") == "script"
        if (candidate.get("mode") != ("script" if script_mode else "plan")
                or not isinstance(candidate.get("script" if script_mode else "plan"), dict)):
            raise ValueError("检查答复没有可采用的文案或编排")
        artifact = next((a for a in snapshot.assets if a.asset_id == entry.get("candidate_asset_id")), None)
        if not artifact or not Path(artifact.path).resolve().is_relative_to(self._dir(project_id).resolve()):
            raise ValueError("导演候选证据缺失或不属于此工程")
        encoded = Path(artifact.path).read_bytes()
        if (hashlib.sha256(encoded).hexdigest() != artifact.sha256
                or json.loads(encoded).get("candidate") != candidate):
            raise MotionConflictError("导演候选证据已变化，请重新生成")
        # A historical candidate may predate timing receipts. Recheck the exact
        # plan on first adoption, without blocking idempotent replay or undo.
        if not script_mode and not undo and not entry.get("applied"):
            if self._director_timing(snapshot, candidate["plan"])["valid"] is not True:
                raise ValueError("模板动作或声音衔接仍需调整，导演候选尚不能采用")
        with self._lock:
            p = copy.deepcopy(self._require(project_id))
            current_entry = next(b for b in p.builds if b["run_id"] == run_id)
            fingerprint = content_fingerprint(p)
            replay_key = "undo_fingerprint" if undo else "output_fingerprint"
            if ((undo and current_entry.get("undone_at")) or (not undo and current_entry.get("applied"))) and fingerprint == current_entry.get(replay_key):
                return copy.deepcopy(p)
            self._check_revision(p, base_revision)
            expected = current_entry.get("output_fingerprint") if undo else current_entry["input_fingerprint"]
            if fingerprint != expected or (not undo and current_entry.get("undone_at")) or (undo and not current_entry.get("applied")):
                raise MotionConflictError("工程已更新，候选或撤销不能覆盖后续修改。请重新生成或手工核对")
            # Immutable artifact must still match the current ledger after IO.
            if current_entry.get("director_candidate") != candidate or content_fingerprint(snapshot) != fingerprint:
                raise MotionConflictError("核对候选期间工程已更新")
            if script_mode:
                from motion.script_preparation import prepare_script
                p.script_preparation = (copy.deepcopy(current_entry.get("previous_script_preparation")) if undo else
                    prepare_script(candidate["script"]["text"], confirmed=False, source="director", candidate_run_id=run_id))
                p.speech_preparation = copy.deepcopy(current_entry.get("previous_speech_preparation")) if undo else None
            else:
                p.film_plan = copy.deepcopy(current_entry.get("previous_film_plan") if undo else candidate["plan"])
            if undo and content_fingerprint(p) != current_entry["input_fingerprint"]:
                raise MotionConflictError("原编排回执不再匹配采用前的工程，撤销未执行")
            changed = content_fingerprint(p) != fingerprint
            if changed:
                p.current_build_id = None
            current_entry.update({"undone_at" if undo else "adopted_at": time.time(),
                                  replay_key: content_fingerprint(p), "applied": not undo})
            self._save(p, content_changed=changed)
            self._projects[project_id] = p
            run = self._runs.get(run_id)
            if run is not None:
                receipt = register_artifact(run, artifact_type="memo", title="撤销导演方案" if undo else "采用导演方案",
                           producer="motion.director", source="user", artifact_id="motion.director-undo" if undo else "motion.director-receipt",
                           provenance={"run_id": run_id, "project_id": project_id, "revision": p.revision,
                                       "input_fingerprint": fingerprint, "output_fingerprint": content_fingerprint(p)})
                receipt.status = "approved"
                self._persist_run(run)
        self._record_director_exchange(project_id, run_id)
        return self.get(project_id)

    def recover_interrupted(self) -> int:
        from services.motion_template_service.process_lease import quiescent_work

        recovered = 0
        for run in list(self._runs.values()):
            if run.project_type != "motion" or run.status not in ("running", "pending"):
                continue
            try:
                with self._lock:
                    if run.id in self._cancel or not re.fullmatch(r"run_[0-9a-f]{12}", run.id):
                        continue
                    p = self._require(run.project_id)
                    build = next(b for b in p.builds if b["run_id"] == run.id)
                    baseline = copy.deepcopy(build)
                    attempt = self._dir(run.project_id) / "builds" / run.id / "attempt-1"

                def record_interruption(error: str, code: str) -> bool:
                    with self._lock:
                        if (run.id in self._cancel or self._runs.get(run.id) is not run
                                or run.status not in ("running", "pending")):
                            return False
                        current = self._require(run.project_id)
                        entry = next(b for b in current.builds if b["run_id"] == run.id)
                        if entry != baseline:
                            return False
                        entry.update(status="failed", applied=False, finished_at=time.time(), error=error, error_code=code)
                        update_step_status(run, step_id=run.current_step_id or "motion.build", status="failed", error_message=error)
                        for artifact in run.artifacts:
                            if artifact.id in ("motion.build-task", "motion.transcribe-task", "motion.director-task",
                                               "motion.speech-task", "motion.presenter-task", "motion.reference-task"):
                                artifact.provenance.update(copy.deepcopy(entry))
                        self._save(current, content_changed=False)
                        self._persist_run(run)
                        return True

                # No shared state lock while waiting for an independent guardian.
                # Recheck state after waiting; never interrupt this App's live task.
                try:
                    if attempt.resolve() != attempt:
                        raise OSError("Motion attempt contains a symbolic link")
                    with quiescent_work(attempt):
                        recovered += int(record_interruption(
                            "应用重启中断任务；已有产物保留，尚未确认完成", "motion.interrupted"))
                except OSError:
                    recovered += int(record_interruption(
                        "应用中断任务；尚无法确认后台进程已停止，文件已保留，清理与永久删除暂不可用",
                        "motion.process-cleanup-unverified"))
            except (KeyError, StopIteration, ValueError):
                continue
        return recovered

    def duplicate_project(self, source_project_id: str, target_project_id: str, title: str | None = None) -> MotionProject:
        with self._lock:
            original = copy.deepcopy(self._require(source_project_id))
            if any(b.get("status") in ("pending", "running") for b in original.builds):
                raise MotionConflictError("wait for active Motion work before duplicating")
            baseline = content_fingerprint(original)
            target = self._dir(target_project_id)
            if target.parent.exists():
                raise MotionConflictError("duplicate destination already exists")
            source_dir = self._dir(source_project_id)
            target.parent.mkdir(parents=True, exist_ok=False)
            (target.parent / ".motion-copying").touch(exist_ok=False)
        try:
            # A copy starts with no build history. Keep only build files that
            # the surviving project state still names (master/tracking files
            # and registered generated assets), not old frame caches, inputs,
            # snapshots and full render workspaces. Check even skipped content
            # for links so a copy never silently accepts an unsafe project.
            if any(item.is_symlink() for item in source_dir.rglob("*")):
                raise ValueError("cannot duplicate symlinked Motion project")
            raw = asdict(original)
            referenced_builds: set[Path] = set()

            def collect_build_paths(value: Any) -> None:
                if isinstance(value, dict):
                    for entry in value.values():
                        collect_build_paths(entry)
                elif isinstance(value, list):
                    for entry in value:
                        collect_build_paths(entry)
                elif isinstance(value, str):
                    candidate = Path(value)
                    if candidate.is_absolute():
                        if not candidate.is_relative_to(source_dir):
                            return
                        relative = candidate.relative_to(source_dir)
                    else:
                        relative = candidate
                    if relative.parts and relative.parts[0] == "builds" and ".." not in relative.parts:
                        referenced_builds.add(relative)

            for field, value in raw.items():
                if field not in ("builds", "current_build_id"):
                    collect_build_paths(value)
            shutil.copytree(source_dir, target, symlinks=True,
                            ignore=lambda directory, names: {"builds"} if Path(directory) == source_dir and "builds" in names else set())
            for relative in sorted(referenced_builds):
                original_path = source_dir / relative
                copied_path = target / relative
                if original_path.is_file():
                    copied_path.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(original_path, copied_path)
                elif original_path.is_dir():
                    shutil.copytree(original_path, copied_path, dirs_exist_ok=True)
            def relocate(value: Any, key: str = "") -> Any:
                if isinstance(value, dict):
                    return {k: relocate(v, k) for k, v in value.items()}
                if isinstance(value, list):
                    return [relocate(v, key) for v in value]
                if isinstance(value, str) and (key == "path" or key.endswith("_path")):
                    candidate = Path(value)
                    if candidate.is_absolute() and candidate.is_relative_to(source_dir):
                        return str(target / candidate.relative_to(source_dir))
                return value
            raw = relocate(raw)
            raw.update(project_id=target_project_id, origin_project_id=source_project_id,
                       revision=0, created_at=time.time(), updated_at=time.time(), builds=[], current_build_id=None)
            p = project_from_dict(raw)
            if title is not None:
                p.title = title[:200]
            with self._lock:
                current = self._require(source_project_id)
                if content_fingerprint(current) != baseline or any(b.get("status") in ("pending", "running") for b in current.builds):
                    raise MotionConflictError("source project changed during duplication; retry from the current revision")
                self._projects[target_project_id] = p
                self._save(p, content_changed=False)
            (target.parent / ".motion-copying").unlink(missing_ok=True)
            return copy.deepcopy(p)
        except Exception:
            with self._lock:
                self._projects.pop(target_project_id, None)
            shutil.rmtree(target.parent, ignore_errors=True)
            raise

    def purge_project(self, project_id: str, *, stage: bool = False) -> dict[str, Any]:
        """Called only by the existing explicitly confirmed permanent-delete UI.

        Refuse while work is alive, so late writers cannot recreate deleted
        files. Deleting the registry card alone remains the shared recycle bin.
        ``stage=True`` moves the project aside (services.project_purge) instead
        of deleting it, so the desktop app can put it in the system trash.
        """
        from services.motion_template_service.process_lease import quiescent_work

        with self._lock:
            p = self._require(project_id)
            if self._asset_imports.get(project_id) or any(b.get("status") in ("pending", "running") for b in p.builds):
                raise MotionConflictError("Motion 任务仍在运行，请先取消并等待任务停止后再永久删除")
            root = self._dir(project_id).parent
            identity = root.stat()
        try:
            with quiescent_work(root):
                with self._lock:
                    current = self._require(project_id)
                    after = root.stat()
                    if ((identity.st_dev, identity.st_ino) != (after.st_dev, after.st_ino)
                            or self._asset_imports.get(project_id)
                            or any(b.get("status") in ("pending", "running") for b in current.builds)):
                        raise MotionConflictError("Motion 工程或任务已变化，请重新查看后再永久删除")
                    if stage:
                        from services.project_purge import ProjectPurgeConflict, stage_directory, staging_path
                        try:
                            stage_directory(root, staging_path(self._root, project_id))
                        except ProjectPurgeConflict as exc:
                            raise MotionConflictError(str(exc)) from exc
                        except OSError as exc:
                            raise MotionConflictError(f"无法移动 Motion 工程文件，工程已保留：{exc.strerror or exc}") from exc
                    else:
                        # 制作尝试里冻结的引擎副本路径可能超过 Windows 的 MAX_PATH，删除也要走扩展路径。
                        from services.motion_template_service.longpath import io_path
                        shutil.rmtree(io_path(root))
                    self._projects.pop(project_id, None)
                    for run_id in [rid for rid, run in self._runs.items() if run.project_id == project_id and run.project_type == "motion"]:
                        self._runs.pop(run_id, None)
                    return {"removed": True, "path": str(root), "staged": stage}
        except OSError as exc:
            raise MotionConflictError("尚无法确认 Motion 后台进程已停止，保留工程，请稍后核对再永久删除") from exc
