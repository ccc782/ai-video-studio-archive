"""Explicit Motion intake roles; entering a workspace never starts model work."""
from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from state.creation_session_state import CreationBrief, IntakeAttachmentRef, ReadinessIssue, ReadinessReport

MOTION_ROUTE = "motion.authored-film"


@dataclass(frozen=True)
class MotionLaunchPlan:
    id: str
    project_id: str
    project_type: str
    route_id: str
    title: str
    objective: str
    entry_mode: str
    input_fingerprint: str
    template_selection: dict[str, Any] | None
    source_attachment_id: str | None
    subtitle_attachment_id: str | None
    reference_intents: tuple[dict[str, Any], ...] = ()
    actions: tuple[str, ...] = ("project.ensure", "motion.selection.persist", "motion.source.import", "motion.subtitle.import", "motion.materials.import", "motion.references.persist", "workspace.open")


class MotionCreationAdapter:
    def __init__(self, *, allowed_roots: list[Path], inspector: Any = None) -> None:
        self._roots = [p.resolve() for p in allowed_roots]
        self._inspector = inspector

    def inspect_attachments(self, attachments: list[IntakeAttachmentRef]) -> list[dict[str, Any]]:
        facts: list[dict[str, Any]] = []
        for item in attachments:
            source = Path(item.local_path).expanduser()
            path = source.resolve()
            valid_path = not source.is_symlink() and any(path.is_relative_to(r) for r in self._roots)
            readable = valid_path and path.is_file() and path.stat().st_size > 0
            fact = {"attachment_id": item.id, "kind": "subtitle" if path.suffix.lower() == ".srt" else item.kind,
                    "readable": readable, "size_bytes": path.stat().st_size if readable else 0,
                    "error_code": None if readable else "attachment.path-not-staged",
                    "error_message": None if readable else "附件尚未进入安全暂存区或文件不可读"}
            if readable and fact["kind"] == "video" and self._inspector is not None:
                inspected = self._inspector.inspect(item)
                fact.update(asdict(inspected))
            facts.append(fact)
        return facts

    def evaluate_readiness(self, brief: CreationBrief, attachments: list[IntakeAttachmentRef], facts: list[dict[str, Any]]) -> ReadinessReport:
        issues: list[ReadinessIssue] = []
        payload = brief.module_payload
        selection = {key: payload[key] for key in ("template_id", "style_id", "package_id", "package_version", "engine_version", "selection_source", "layout") if key in payload}
        if selection:
            from motion.selection import validate_selection
            try:
                validate_selection(selection)
            except ValueError as exc:
                issues.append(ReadinessIssue("motion.selection-invalid", str(exc), "template_selection"))
        if payload.get("entry_mode", "recorded_video") not in ("recorded_video", "script", "topic"):
            issues.append(ReadinessIssue("motion.entry-mode-invalid", "请选择有效的内容起点"))
        if brief.module_payload_version != 1:
            issues.append(ReadinessIssue("motion.payload-version", "Motion 创建信息版本不支持"))
        from motion.references import decode_intents
        try:
            decode_intents(payload.get("reference_intents"))
        except (ValueError, TypeError):
            issues.append(ReadinessIssue("motion.references-invalid", "参考资料地址或正文格式无效，请核对后重试"))
        ids = [a.id for a in attachments]
        if len(ids) != len(set(ids)):
            issues.append(ReadinessIssue("motion.duplicate-attachment", "附件身份重复"))
        by_id = {f["attachment_id"]: f for f in facts}
        selected: list[Any] = []
        for role, kind in (("source_attachment_id", "video"), ("subtitle_attachment_id", "subtitle")):
            value = payload.get(role)
            if not value:
                continue
            selected.append(value)
            fact = by_id.get(value) if isinstance(value, str) else None
            if not fact or not fact["readable"] or fact["kind"] != kind:
                issues.append(ReadinessIssue("motion.attachment-role-invalid", "所选主视频或 SRT 不可用", role))
        if len(selected) != len(set(selected)):
            issues.append(ReadinessIssue("motion.attachment-role-conflict", "同一附件不能同时作为主视频和字幕"))
        unassigned = [a for a in attachments if a.id not in selected]
        if any((a.kind == "video" and not payload.get("source_attachment_id"))
               or (Path(a.display_name).suffix.lower() == ".srt" and not payload.get("subtitle_attachment_id")) for a in unassigned):
            issues.append(ReadinessIssue("motion.attachment-role-required", "请明确选择主视频和对应字幕，不能按附件顺序猜测"))
        return ReadinessReport(level="blocked" if issues else "ready", can_materialize_workspace=not issues,
                               can_start_local_prep=not issues, can_start_model_work=False, blockers=issues)

    def build_launch_plan(self, session_id: str, idempotency_key: str, brief: CreationBrief,
                          attachments: list[IntakeAttachmentRef]) -> MotionLaunchPlan:
        if not idempotency_key.strip():
            raise ValueError("idempotency_key is required")
        digest = hashlib.sha256(f"motion:{session_id}:{idempotency_key.strip()}".encode()).hexdigest()[:20]
        facts = {"brief": asdict(brief), "attachments": [asdict(a) for a in attachments]}
        fingerprint = hashlib.sha256(json.dumps(facts, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        from motion.references import decode_intents
        payload = brief.module_payload
        selection = {key: payload[key] for key in ("template_id", "style_id", "package_id", "package_version", "engine_version", "selection_source", "layout") if key in payload}
        return MotionLaunchPlan("mlp_" + digest, "project-motion-" + digest, "motion", MOTION_ROUTE,
                                (brief.title or brief.objective or "Motion")[:80], brief.objective,
                                str(payload.get("entry_mode", "recorded_video")), fingerprint, selection or None,
                                source_id if isinstance(source_id := payload.get("source_attachment_id"), str) else None,
                                subtitle_id if isinstance(subtitle_id := payload.get("subtitle_attachment_id"), str) else None,
                                tuple(decode_intents(payload.get("reference_intents"))))  # type: ignore[arg-type]
