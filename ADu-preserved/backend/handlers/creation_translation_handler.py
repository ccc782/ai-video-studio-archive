"""Coordinator for the Translation CreationAdapter vertical sample."""

from __future__ import annotations

from collections.abc import Callable
from handlers.creation_session_handler import CreationSessionHandler
from services.creation_runtime.translation_adapter import (
    AttachmentFacts,
    TRANSLATION_MEDIA_ROUTE,
    TranslationCreationAdapter,
    TranslationLaunchPlan,
    TranslationLaunchPort,
)
from state.creation_session_state import (
    CreationBrief,
    CreationSession,
    IntakeAttachmentRef,
    LaunchBinding,
    LaunchReceipt,
    ProjectTypeCandidate,
)


class CreationTranslationHandler:
    def __init__(
        self,
        *,
        sessions: CreationSessionHandler,
        adapter: TranslationCreationAdapter,
        launch_port: TranslationLaunchPort,
        model_work_available: Callable[[], bool],
    ) -> None:
        self._sessions = sessions
        self._adapter = adapter
        self._launch_port = launch_port
        self._model_work_available = model_work_available

    def prepare(
        self,
        session_id: str,
        *,
        brief: CreationBrief,
        attachments: list[IntakeAttachmentRef],
    ) -> tuple[CreationSession, list[AttachmentFacts]]:
        facts = self._adapter.inspect_attachments(attachments)
        readiness = self._adapter.evaluate_readiness(
            facts,
            model_work_available=self._model_work_available(),
        )
        session = self._sessions.update_intake(
            session_id,
            brief=brief,
            attachments=attachments,
            candidate_types=[ProjectTypeCandidate(
                project_type="translation",
                confidence=1.0,
                reason="用户显式选择翻译助手",
                route_id=TRANSLATION_MEDIA_ROUTE,
            )],
            selected_type="translation",
            selected_route=TRANSLATION_MEDIA_ROUTE,
            readiness=readiness,
        )
        return session, facts

    def materialize(
        self,
        session_id: str,
        *,
        idempotency_key: str,
        language_hints: list[str] | None = None,
    ) -> tuple[CreationSession, TranslationLaunchPlan, LaunchReceipt]:
        session = self._sessions.get(session_id)
        if session is None:
            raise KeyError(f"creation session not found: {session_id}")

        facts = self._adapter.inspect_attachments(session.attachments)
        readiness = self._adapter.evaluate_readiness(
            facts,
            model_work_available=self._model_work_available(),
        )
        plan = self._adapter.build_launch_plan(
            session_id=session.id,
            idempotency_key=idempotency_key,
            brief=session.brief,
            attachments=session.attachments,
            facts=facts,
            readiness=readiness,
            language_hints=language_hints,
        )
        binding = LaunchBinding(
            idempotency_key=idempotency_key,
            project_id=plan.project_id,
            project_type=plan.project_type,
            route_id=plan.route_id,
        )
        launching = self._sessions.begin_launch(
            session_id,
            binding=binding,
        )
        existing_receipt = launching.launch.receipt if launching.launch else None
        if existing_receipt is not None and existing_receipt.status == "succeeded":
            recovered = self._sessions.record_launch_receipt(
                session_id,
                receipt=existing_receipt,
                feedback_text=self._launch_feedback(plan, existing_receipt),
                feedback_module_id="translation",
                feedback_surface_id="subtitle",
                feedback_capability_id="translation.transcribe.confirm",
            )
            return recovered, plan, existing_receipt

        completed_steps = self._completed_prefix(plan, launching)

        def _record_step(step_id: str) -> None:
            self._sessions.record_launch_step(
                session_id,
                idempotency_key=idempotency_key,
                step_id=step_id,
            )
        receipt = self._adapter.execute_launch(
            plan,
            port=self._launch_port,
            completed_steps=completed_steps,
            on_step_completed=_record_step,
        )
        final_session = self._sessions.record_launch_receipt(
            session_id,
            receipt=receipt,
            feedback_text=self._launch_feedback(plan, receipt),
            feedback_module_id="translation",
            feedback_surface_id="subtitle",
            feedback_capability_id="translation.transcribe.confirm",
        )
        return final_session, plan, receipt

    def launch(
        self,
        session_id: str,
        *,
        idempotency_key: str,
        language_hints: list[str] | None = None,
    ) -> tuple[CreationSession, TranslationLaunchPlan, LaunchReceipt]:
        """Compatibility alias for the former combined launch endpoint."""
        return self.materialize(
            session_id,
            idempotency_key=idempotency_key,
            language_hints=language_hints,
        )

    @staticmethod
    def _launch_feedback(
        plan: TranslationLaunchPlan,
        receipt: LaunchReceipt,
    ) -> str:
        if receipt.status == "succeeded":
            return (
                f"已收到 {plan.source.display_name}，素材已安全导入字幕工程。"
                "接下来会核算识别与翻译用量；低于 1000 积分且可安全重试时直接开始。"
            )
        if receipt.status == "partial":
            return "工程已部分准备完成，可以重试导入；已经完成的本地步骤不会重复执行。"
        return "字幕工程准备失败。请检查素材读取提示后重试。"

    @staticmethod
    def _completed_prefix(
        plan: TranslationLaunchPlan,
        session: CreationSession,
    ) -> list[str]:
        binding = session.launch
        if binding is None or binding.last_completed_step is None:
            return []
        try:
            index = plan.actions.index(binding.last_completed_step)  # type: ignore[arg-type]
        except ValueError:
            return []
        return list(plan.actions[: index + 1])


__all__ = ["CreationTranslationHandler"]
