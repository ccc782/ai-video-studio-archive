"""Idempotent shared CreationSession handoff into the independent Motion store."""
from __future__ import annotations

import time
import uuid
from typing import Any

from handlers.creation_session_handler import CreationSessionHandler
from handlers.motion_handler import MotionConflictError, MotionHandler
from services.creation_runtime.motion_adapter import MOTION_ROUTE, MotionCreationAdapter, MotionLaunchPlan
from state.creation_session_state import CreationBrief, CreationSession, IntakeAttachmentRef, LaunchBinding, LaunchReceipt, ProjectTypeCandidate


class CreationMotionHandler:
    def __init__(self, *, sessions: CreationSessionHandler, adapter: MotionCreationAdapter, motion: MotionHandler) -> None:
        self._sessions, self._adapter, self._motion = sessions, adapter, motion

    def prepare(self, session_id: str, *, brief: CreationBrief, attachments: list[IntakeAttachmentRef]) -> tuple[CreationSession, list[dict[str, Any]]]:
        existing = self._sessions.get(session_id)
        if existing is None:
            raise KeyError("creation session not found")
        from motion.references import decode_intents
        decode_intents(brief.module_payload.get("reference_intents"))
        facts = self._adapter.inspect_attachments(attachments)
        readiness = self._adapter.evaluate_readiness(brief, attachments, facts)
        if existing.selected_type == "motion" and existing.brief == brief and existing.attachments == attachments and existing.readiness == readiness:
            return existing, facts
        session = self._sessions.update_intake(session_id, brief=brief, attachments=attachments,
            candidate_types=[ProjectTypeCandidate("motion", 1.0, "用户显式选择新版 Motion", MOTION_ROUTE)],
            selected_type="motion", selected_route=MOTION_ROUTE, readiness=readiness)
        return session, facts

    def launch(self, session_id: str, *, idempotency_key: str) -> tuple[CreationSession, MotionLaunchPlan, LaunchReceipt]:
        session = self._sessions.get(session_id)
        if session is None:
            raise KeyError("creation session not found")
        if session.selected_type != "motion":
            raise MotionConflictError("session is not a Motion creation session")
        plan = self._adapter.build_launch_plan(session_id, idempotency_key, session.brief, session.attachments)
        if session.launch and (session.launch.project_type != "motion" or session.launch.project_id != plan.project_id
                               or session.launch.input_fingerprint != plan.input_fingerprint):
            raise MotionConflictError("Motion launch identity or content differs from the saved action")
        if session.launch and session.launch.receipt and session.launch.receipt.status == "succeeded":
            return session, plan, session.launch.receipt
        facts = self._adapter.inspect_attachments(session.attachments)
        readiness = self._adapter.evaluate_readiness(session.brief, session.attachments, facts)
        if not readiness.can_start_local_prep:
            raise ValueError("Motion attachments are not ready for local import")
        session = self._sessions.begin_launch(session_id, binding=LaunchBinding(
            idempotency_key=idempotency_key, project_id=plan.project_id, project_type="motion",
            route_id=MOTION_ROUTE, input_fingerprint=plan.input_fingerprint))
        completed = []
        if session.launch and session.launch.last_completed_step in plan.actions:
            completed = list(plan.actions[:plan.actions.index(session.launch.last_completed_step) + 1])
        by_id = {a.id: a for a in session.attachments}
        for step in plan.actions:
            if step in completed:
                continue
            if step == "project.ensure":
                self._motion.init_empty(plan.project_id, title=plan.title, objective=plan.objective, entry_mode=plan.entry_mode)
            elif step == "motion.selection.persist" and plan.template_selection:
                project = self._motion.get(plan.project_id)
                if project.template_selection != plan.template_selection:
                    self._motion.update(plan.project_id, project.revision, {"template_selection": plan.template_selection})
            elif step in ("motion.source.import", "motion.subtitle.import"):
                attachment_id = plan.source_attachment_id if step == "motion.source.import" else plan.subtitle_attachment_id
                if attachment_id:
                    attachment = by_id[attachment_id]
                    project = self._motion.get(plan.project_id)
                    existing_id = project.source.attachment_id if project.source and step == "motion.source.import" else (project.subtitle or {}).get("attachment_id")
                    if existing_id != attachment_id:
                        self._motion.import_asset(plan.project_id, project.revision, attachment.local_path,
                            attachment_id=attachment_id, role="source" if step == "motion.source.import" else "subtitle", filename=attachment.display_name)
            elif step == "motion.materials.import":
                for attachment in session.attachments:
                    if attachment.id in (plan.source_attachment_id, plan.subtitle_attachment_id):
                        continue
                    project = self._motion.get(plan.project_id)
                    if not any(a.attachment_id == attachment.id for a in project.assets):
                        self._motion.import_asset(plan.project_id, project.revision, attachment.local_path,
                                                  attachment_id=attachment.id, role="asset", filename=attachment.display_name)
            elif step == "motion.references.persist" and plan.reference_intents:
                project = self._motion.get(plan.project_id)
                self._motion.set_reference_intents(plan.project_id, project.revision, list(plan.reference_intents))
            session = self._sessions.record_launch_step(session_id, idempotency_key=idempotency_key, step_id=step)
            completed.append(step)
        receipt = LaunchReceipt("lr_" + uuid.uuid4().hex[:24], "succeeded", plan.project_id, "motion", MOTION_ROUTE,
                                 completed, time.time(), opened_surface="script")
        session = self._sessions.record_launch_receipt(session_id, receipt=receipt,
            feedback_text=("已建立 Motion 工程，模板和素材已保存。你可以校对 SRT 或点击识别台词；打开页面不会自动识别。"
                if plan.entry_mode == "recorded_video" else "已建立 Motion 工程，原文与模板意向已保存。请先准备并确认文案，再添加本人的口播视频；页面不会自动调用生成服务。"),
            feedback_module_id="motion", feedback_surface_id="script", feedback_capability_id="motion.content")
        return session, plan, receipt
