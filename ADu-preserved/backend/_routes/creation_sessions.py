"""Thin HTTP boundary for durable AI-native creation sessions."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from handlers.creation_translation_handler import CreationTranslationHandler
from handlers.creation_motion_handler import CreationMotionHandler
from handlers.motion_handler import MotionConflictError
from services.director_production.workspace import DirectorWorkspaceError
from services.creation_runtime.translation_adapter import (
    AttachmentFacts,
    TranslationLaunchPlan,
)
from state import get_state_service
from state.conversation_database import ConversationConflict
from state.creation_session_state import (
    AttachmentKind,
    CreationBrief,
    CreationMessageArtifact,
    CreationMessage,
    CreationSession,
    IntakeAttachmentRef,
    LaunchReceipt,
    CreationProjectType,
)

router = APIRouter(prefix="/api/creation-sessions", tags=["creation-sessions"])


class PrepareMotionSessionRequest(BaseModel):
    brief: CreationBrief
    attachments: list[IntakeAttachmentRef] = Field(default_factory=list, max_length=32)


class LaunchMotionSessionRequest(BaseModel):
    idempotency_key: str = Field(min_length=1, max_length=200)


def _require_creation_motion(handler: AppHandler) -> CreationMotionHandler:
    coordinator = getattr(handler, "creation_motion", None)
    if coordinator is None:
        raise HTTPError(503, "Motion creation runtime is not ready")
    return coordinator


@router.post("/{session_id}/motion/prepare")
def prepare_motion_session(session_id: str, request: PrepareMotionSessionRequest,
                           handler: AppHandler = Depends(get_state_service)) -> dict[str, object]:
    try:
        session, facts = _require_creation_motion(handler).prepare(session_id, brief=request.brief, attachments=request.attachments)
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    return {"session": asdict(session), "attachment_facts": facts}


@router.post("/{session_id}/motion/launch")
def launch_motion_session(session_id: str, request: LaunchMotionSessionRequest,
                          handler: AppHandler = Depends(get_state_service)) -> dict[str, object]:
    try:
        session, plan, receipt = _require_creation_motion(handler).launch(session_id, idempotency_key=request.idempotency_key)
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except MotionConflictError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    except RuntimeError as exc:
        raise HTTPError(503, str(exc), quiet=True) from exc
    return {"session": asdict(session), "plan": asdict(plan), "receipt": asdict(receipt)}


class CreateCreationSessionRequest(BaseModel):
    idempotency_key: str | None = Field(default=None, max_length=200)


class CreationSessionResponse(BaseModel):
    session: CreationSession


class CreationSessionListResponse(BaseModel):
    sessions: list[CreationSession]


class ProjectConversationArchive(BaseModel):
    format: Literal["adu-project-conversation/1"] = "adu-project-conversation/1"
    source_project_id: str = Field(min_length=1, max_length=240)
    project_type: CreationProjectType
    route_id: str | None = Field(default=None, max_length=160)
    messages: list[CreationMessage] = Field(max_length=10_000)


class CaptureHomeIntentRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    selected_type: CreationProjectType | None = None
    attachment_kinds: list[AttachmentKind] = Field(
        default_factory=lambda: list[AttachmentKind](),
        max_length=8,
    )
    idempotency_key: str = Field(min_length=1, max_length=200)


class DiscussHomeCreationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    idempotency_key: str = Field(min_length=1, max_length=200)
    attachments: list[IntakeAttachmentRef] = Field(
        default_factory=lambda: list[IntakeAttachmentRef](),
        max_length=4,
    )


class DiscussHomeCreationResponse(BaseModel):
    session: CreationSession
    assistant_text: str
    brief_ready: bool
    recommended_type: CreationProjectType | None = None


class ConfirmHomeDiscussionRequest(BaseModel):
    objective: str = Field(min_length=1, max_length=20_000)
    selected_type: CreationProjectType
    idempotency_key: str = Field(min_length=1, max_length=200)


class ResolveExecutionPolicyRequest(BaseModel):
    capability_id: str = Field(min_length=1, max_length=120)
    risk_level: Literal["R1", "R2", "R3"]
    estimated_credits: int | None = Field(default=None, ge=0)
    blockers: list[str] = Field(default_factory=list, max_length=32)
    existing_content_count: int = Field(default=0, ge=0)
    overwrites_existing_content: bool = False
    overwrites_locked_content: bool = False
    irreversible: bool = False
    retryable: bool = True


class ResolveExecutionPolicyResponse(BaseModel):
    policy: Literal[
        "auto_run",
        "confirm_cost",
        "confirm_destructive",
        "blocked",
    ]
    threshold_credits: int
    estimated_credits: int | None
    reason: str
    can_cancel: bool


class AppendProjectExchangeRequest(BaseModel):
    user_text: str = Field(min_length=1, max_length=20_000)
    assistant_text: str = Field(min_length=1, max_length=40_000)
    idempotency_key: str = Field(min_length=1, max_length=200)
    module_id: str = Field(min_length=1, max_length=80)
    surface_id: str = Field(min_length=1, max_length=80)
    capability_id: str | None = Field(default=None, max_length=120)
    user_artifacts: list[CreationMessageArtifact] = Field(
        default_factory=lambda: list[CreationMessageArtifact](), max_length=32,
    )
    assistant_artifacts: list[CreationMessageArtifact] = Field(
        default_factory=lambda: list[CreationMessageArtifact](),
        max_length=32,
    )


class AppendProjectMessageArtifactsRequest(BaseModel):
    exchange_idempotency_key: str = Field(min_length=1, max_length=200)
    artifacts: list[CreationMessageArtifact] = Field(min_length=1, max_length=32)


class EnsureProjectConversationRequest(BaseModel):
    project_type: CreationProjectType
    route_id: str | None = Field(default=None, max_length=160)


class PrepareTranslationSessionRequest(BaseModel):
    brief: CreationBrief
    attachments: list[IntakeAttachmentRef] = Field(min_length=1, max_length=1)


class PrepareTranslationSessionResponse(BaseModel):
    session: CreationSession
    attachment_facts: list[AttachmentFacts]


class LaunchTranslationSessionRequest(BaseModel):
    idempotency_key: str = Field(min_length=1, max_length=200)
    language_hints: list[str] | None = Field(default=None, max_length=8)


class LaunchTranslationSessionResponse(BaseModel):
    session: CreationSession
    plan: TranslationLaunchPlan
    receipt: LaunchReceipt


def _require_creation_translation(
    handler: AppHandler,
) -> CreationTranslationHandler:
    coordinator = getattr(handler, "creation_translation", None)
    if not isinstance(coordinator, CreationTranslationHandler):
        raise HTTPError(503, "translation creation runtime is not ready")
    return coordinator


@router.get("/search")
def search_conversations(q: str = Query(min_length=1, max_length=500),
                         limit: int = Query(default=50, ge=1, le=200),
                         handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"matches": handler.creation_sessions.search_conversations(q, limit)}


@router.get("/{session_id}/history")
def conversation_turn_history(session_id: str, after: int = Query(default=0, ge=0),
                              limit: int = Query(default=100, ge=1, le=200),
                              handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    try:
        return handler.creation_sessions.turn_history(session_id, after=after, limit=limit)
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc


@router.post("", response_model=CreationSessionResponse)
def create_creation_session(
    request: CreateCreationSessionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        session = handler.creation_sessions.create(
            idempotency_key=request.idempotency_key,
        )
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.get("", response_model=CreationSessionListResponse)
def list_creation_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionListResponse:
    sessions = handler.creation_sessions.list_recent(limit=limit)
    return CreationSessionListResponse(sessions=sessions)


@router.post(
    "/execution-policy",
    response_model=ResolveExecutionPolicyResponse,
)
def resolve_execution_policy(
    request: ResolveExecutionPolicyRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ResolveExecutionPolicyResponse:
    policy = handler.creation_sessions.resolve_execution_policy(
        capability_id=request.capability_id,
        risk_level=request.risk_level,
        estimated_credits=request.estimated_credits,
        blockers=request.blockers,
        existing_content_count=request.existing_content_count,
        overwrites_existing_content=request.overwrites_existing_content,
        overwrites_locked_content=request.overwrites_locked_content,
        irreversible=request.irreversible,
        retryable=request.retryable,
    )
    return ResolveExecutionPolicyResponse(**asdict(policy))


@router.get("/by-project/{project_id}", response_model=CreationSessionResponse)
def get_creation_session_by_project(
    project_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        from services.director_production.demo_conversation import project_conversation
        session = project_conversation(handler.creation_sessions, project_id)
    except DirectorWorkspaceError as exc:
        raise HTTPError(exc.status, str(exc), {"code": exc.code}, quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    if session is None:
        raise HTTPError(404, "creation session not found", quiet=True)
    return CreationSessionResponse(session=session)


@router.post(
    "/by-project/{project_id}/ensure",
    response_model=CreationSessionResponse,
)
def ensure_project_conversation(
    project_id: str,
    request: EnsureProjectConversationRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        from services.director_production.demo_conversation import project_conversation
        session = project_conversation(
            handler.creation_sessions, project_id, ensure=True,
            project_type=request.project_type,
            route_id=request.route_id,
        )
    except DirectorWorkspaceError as exc:
        raise HTTPError(exc.status, str(exc), {"code": exc.code}, quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.get("/by-project/{project_id}/conversation-archive", response_model=ProjectConversationArchive)
def export_project_conversation(
    project_id: str, handler: AppHandler = Depends(get_state_service),
) -> ProjectConversationArchive:
    try:
        session = handler.creation_sessions.get_by_project(project_id)
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    if session is None or session.selected_type is None:
        raise HTTPError(404, "project conversation not found", quiet=True)
    return ProjectConversationArchive(
        source_project_id=project_id, project_type=session.selected_type,
        route_id=session.selected_route, messages=session.messages,
    )


@router.post("/by-project/{project_id}/conversation-archive", response_model=CreationSessionResponse)
def restore_project_conversation(
    project_id: str, request: ProjectConversationArchive,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        session = handler.creation_sessions.restore_project_conversation(
            project_id, project_type=request.project_type,
            route_id=request.route_id, messages=request.messages,
        )
    except ValueError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.post(
    "/by-project/{project_id}/exchanges",
    response_model=CreationSessionResponse,
)
def append_project_exchange(
    project_id: str,
    request: AppendProjectExchangeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        from services.director_production.demo_conversation import prepare_demo_conversation_write
        prepare_demo_conversation_write(handler.creation_sessions, project_id)
        session = handler.creation_sessions.append_project_exchange(
            project_id,
            user_text=request.user_text,
            assistant_text=request.assistant_text,
            idempotency_key=request.idempotency_key,
            module_id=request.module_id,
            surface_id=request.surface_id,
            capability_id=request.capability_id,
            assistant_artifacts=request.assistant_artifacts,
            user_artifacts=request.user_artifacts,
        )
    except DirectorWorkspaceError as exc:
        raise HTTPError(exc.status, str(exc), {"code": exc.code}, quiet=True) from exc
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.post(
    "/by-project/{project_id}/message-artifacts",
    response_model=CreationSessionResponse,
)
def append_project_message_artifacts(
    project_id: str,
    request: AppendProjectMessageArtifactsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        from services.director_production.demo_conversation import prepare_demo_conversation_write
        prepare_demo_conversation_write(handler.creation_sessions, project_id)
        session = handler.creation_sessions.append_project_message_artifacts(
            project_id,
            exchange_idempotency_key=request.exchange_idempotency_key,
            artifacts=request.artifacts,
        )
    except DirectorWorkspaceError as exc:
        raise HTTPError(exc.status, str(exc), {"code": exc.code}, quiet=True) from exc
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.get("/{session_id}", response_model=CreationSessionResponse)
def get_creation_session(
    session_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        session = handler.creation_sessions.get(session_id)
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    if session is None:
        raise HTTPError(404, "creation session not found", quiet=True)
    return CreationSessionResponse(session=session)


@router.post(
    "/{session_id}/home-intent",
    response_model=CreationSessionResponse,
)
def capture_home_intent(
    session_id: str,
    request: CaptureHomeIntentRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        session = handler.creation_sessions.capture_home_intent(
            session_id,
            text=request.text,
            selected_type=request.selected_type,
            idempotency_key=request.idempotency_key,
            attachment_kinds=request.attachment_kinds,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.post(
    "/{session_id}/discussion",
    response_model=DiscussHomeCreationResponse,
)
def discuss_home_creation(
    session_id: str,
    request: DiscussHomeCreationRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DiscussHomeCreationResponse:
    try:
        result = handler.creation_discussion.discuss(
            session_id,
            text=request.text,
            idempotency_key=request.idempotency_key,
            attachments=request.attachments,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ConversationConflict as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return DiscussHomeCreationResponse(
        session=result.session,
        assistant_text=result.assistant_text,
        brief_ready=result.brief_ready,
        recommended_type=result.recommended_type,
    )


@router.post(
    "/{session_id}/discussion/confirm",
    response_model=CreationSessionResponse,
)
def confirm_home_discussion(
    session_id: str,
    request: ConfirmHomeDiscussionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> CreationSessionResponse:
    try:
        session = handler.creation_sessions.confirm_home_discussion(
            session_id,
            objective=request.objective,
            selected_type=request.selected_type,
            idempotency_key=request.idempotency_key,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return CreationSessionResponse(session=session)


@router.post(
    "/{session_id}/translation/prepare",
    response_model=PrepareTranslationSessionResponse,
)
def prepare_translation_session(
    session_id: str,
    request: PrepareTranslationSessionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> PrepareTranslationSessionResponse:
    coordinator = _require_creation_translation(handler)
    try:
        session, facts = coordinator.prepare(
            session_id,
            brief=request.brief,
            attachments=request.attachments,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return PrepareTranslationSessionResponse(
        session=session,
        attachment_facts=facts,
    )


@router.post(
    "/{session_id}/translation/materialize",
    response_model=LaunchTranslationSessionResponse,
)
def materialize_translation_session(
    session_id: str,
    request: LaunchTranslationSessionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> LaunchTranslationSessionResponse:
    coordinator = _require_creation_translation(handler)
    try:
        session, plan, receipt = coordinator.materialize(
            session_id,
            idempotency_key=request.idempotency_key,
            language_hints=request.language_hints,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return LaunchTranslationSessionResponse(
        session=session,
        plan=plan,
        receipt=receipt,
    )


@router.post(
    "/{session_id}/translation/launch",
    response_model=LaunchTranslationSessionResponse,
)
def launch_translation_session(
    session_id: str,
    request: LaunchTranslationSessionRequest,
    handler: AppHandler = Depends(get_state_service),
) -> LaunchTranslationSessionResponse:
    coordinator = _require_creation_translation(handler)
    try:
        session, plan, receipt = coordinator.materialize(
            session_id,
            idempotency_key=request.idempotency_key,
            language_hints=request.language_hints,
        )
    except KeyError as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    return LaunchTranslationSessionResponse(
        session=session,
        plan=plan,
        receipt=receipt,
    )
