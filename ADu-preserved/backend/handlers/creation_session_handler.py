"""Application service for durable pre-project creation sessions."""

from __future__ import annotations

import json
import threading
import time
import uuid
from typing import Any, TYPE_CHECKING
from dataclasses import replace

if TYPE_CHECKING:
    from state.conversation_database import ConversationDatabase

from services.creation_runtime.creation_intent_router import (
    recommend_creation_products,
)
from services.creation_runtime.creation_discussion import (
    project_creation_discussion,
)

from state.creation_session_state import (
    CreationBrief,
    CreationMessage,
    CreationMessageArtifact,
    CreationMessageRole,
    CreationProjectType,
    CreationSession,
    CreationSessionStore,
    AttachmentKind,
    IntakeAttachmentRef,
    LaunchBinding,
    LaunchReceipt,
    ProjectTypeCandidate,
    ReadinessReport,
)
from services.creation_runtime.execution_policy import (
    ActionExecutionPolicy,
    ActionRiskLevel,
    evaluate_action_execution_policy,
)


_PROJECT_TYPE_LABELS: dict[CreationProjectType, str] = {
    "motion": "Motion",
    "voiceover": "口播成片",
    "video-editing": "对话剪辑",
    "translation": "视频翻译",
    "screenplay": "AI 短剧",
    "vlog": "VLOG 剪辑",
    "commerce": "商品视频",
    "ai-project": "视频创作",
}


class CreationSessionHandler:
    """Own session identity, idempotent creation and persisted recovery.

    This first-phase handler intentionally does not route prompts, inspect
    attachments or launch projects. Those operations will be added through
    typed CreationAdapters instead of teaching this store business rules.
    """

    @staticmethod
    def resolve_execution_policy(
        *,
        capability_id: str,
        risk_level: ActionRiskLevel,
        estimated_credits: int | None,
        blockers: list[str],
        existing_content_count: int = 0,
        overwrites_existing_content: bool = False,
        overwrites_locked_content: bool = False,
        irreversible: bool = False,
        retryable: bool = True,
    ) -> ActionExecutionPolicy:
        return evaluate_action_execution_policy(
            capability_id=capability_id,
            risk_level=risk_level,
            estimated_credits=estimated_credits,
            blockers=blockers,
            existing_content_count=existing_content_count,
            overwrites_existing_content=overwrites_existing_content,
            overwrites_locked_content=overwrites_locked_content,
            irreversible=irreversible,
            retryable=retryable,
        )

    def __init__(self, store: CreationSessionStore, *, journal: ConversationDatabase | None = None) -> None:
        self._store = store
        self.journal = journal
        self._lock = threading.RLock()
        self._sessions: dict[str, CreationSession] = {}
        self._by_idempotency_key: dict[str, str] = {}
        self._by_project_id: dict[str, str] = {}
        for session in store.list_recent(limit=200):
            self._sessions[session.id] = session
            if session.idempotency_key:
                self._by_idempotency_key[session.idempotency_key] = session.id
            project_id = session.bound_project_id
            if project_id is None and session.launch is not None:
                project_id = session.launch.project_id
            if project_id:
                self._by_project_id[project_id] = session.id

    def create(self, *, idempotency_key: str | None = None) -> CreationSession:
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        with self._lock:
            if normalized_key:
                existing_id = self._by_idempotency_key.get(normalized_key)
                if existing_id is None:
                    stored = self._store.find_by_idempotency(normalized_key)
                    if stored is not None:
                        self._sessions[stored.id] = stored
                        self._by_idempotency_key[normalized_key] = stored.id
                        existing_id = stored.id
                if existing_id:
                    existing = self._sessions.get(existing_id) or self._store.get(existing_id)
                    if existing is not None:
                        self._sessions[existing.id] = existing
                        return existing

            now = time.time()
            session = CreationSession(
                id=f"cs_{uuid.uuid4().hex[:24]}",
                thread_id=f"ct_{uuid.uuid4().hex[:24]}",
                status="collecting",
                created_at=now,
                updated_at=now,
                idempotency_key=normalized_key,
            )
            self._store.save(session)
            self._sessions[session.id] = session
            if normalized_key:
                self._by_idempotency_key[normalized_key] = session.id
            return session

    def get(self, session_id: str) -> CreationSession | None:
        with self._lock:
            session = self._store.get(session_id)
            if session is not None:
                self._sessions[session.id] = session
                if session.idempotency_key:
                    self._by_idempotency_key[session.idempotency_key] = session.id
            return session

    def search_conversations(self, text: str, limit: int = 50) -> list[dict[str, Any]]:
        if self.journal is None:
            return []
        return self.journal.search(text, limit=limit)

    def turn_history(self, session_id: str, *, after: int = 0, limit: int = 100) -> dict[str, Any]:
        if self.get(session_id) is None:
            raise KeyError(session_id)
        if self.journal is None:
            return {"turns": [], "events": [], "next_cursor": after}
        return self.journal.history(session_id, after=after, limit=limit)

    def list_recent(self, limit: int = 50) -> list[CreationSession]:
        bounded_limit = max(1, min(limit, 200))
        with self._lock:
            sessions = self._store.list_recent(limit=bounded_limit)
            for session in sessions:
                self._sessions[session.id] = session
        sessions.sort(key=lambda item: item.updated_at, reverse=True)
        return sessions[:bounded_limit]

    def get_by_project(self, project_id: str) -> CreationSession | None:
        normalized_project_id = project_id.strip()
        if not normalized_project_id:
            raise ValueError("project_id must not be empty")
        if len(normalized_project_id) > 240:
            raise ValueError("project_id must be at most 240 characters")
        with self._lock:
            session_id = self._by_project_id.get(normalized_project_id)
            if session_id is None:
                stored = self._store.find_by_project(normalized_project_id)
                if stored is None:
                    return None
                self._sessions[stored.id] = stored
                self._by_project_id[normalized_project_id] = stored.id
                session_id = stored.id
            return self._require_locked(session_id)

    def ensure_bound_project(
        self,
        project_id: str,
        *,
        project_type: CreationProjectType,
        route_id: str | None = None,
    ) -> CreationSession:
        """Return the main thread for a project, creating one for legacy workspaces.

        This operation only creates conversation metadata. It never creates a
        business project, launches a model, or changes module state.
        """
        normalized_project_id = project_id.strip()
        normalized_route = route_id.strip() if route_id else None
        if not normalized_project_id:
            raise ValueError("project_id must not be empty")
        if len(normalized_project_id) > 240:
            raise ValueError("project_id must be at most 240 characters")
        if normalized_route is not None and len(normalized_route) > 160:
            raise ValueError("route_id must be at most 160 characters")
        with self._lock:
            existing = self.get_by_project(normalized_project_id)
            existing_id = existing.id if existing is not None else None
            if existing_id is not None:
                existing = self._require_locked(existing_id)
                if existing.selected_type not in (None, project_type):
                    raise ValueError("project conversation type does not match")
                return existing

            now = time.time()
            session = CreationSession(
                id=f"cs_{uuid.uuid4().hex[:24]}",
                thread_id=f"ct_{uuid.uuid4().hex[:24]}",
                status="bound",
                created_at=now,
                updated_at=now,
                bound_project_id=normalized_project_id,
                selected_type=project_type,
                selected_route=normalized_route,
            )
            self._store.save(session)
            self._sessions[session.id] = session
            self._by_project_id[normalized_project_id] = session.id
            return session

    def restore_project_conversation(
        self, project_id: str, *, project_type: CreationProjectType,
        route_id: str | None, messages: list[CreationMessage],
    ) -> CreationSession:
        """Restore portable conversation evidence, never source execution state.

        Existing nonempty conversations are immutable at this boundary. Repeating
        the same import is harmless; a concurrent new exchange prevents replacement.
        """
        if len({message.id for message in messages}) != len(messages):
            raise ValueError("duplicate archived message identity")
        with self._lock:
            session = self.ensure_bound_project(
                project_id, project_type=project_type, route_id=route_id,
            )
            if session.messages:
                if session.messages == messages:
                    return session
                raise ValueError("project conversation already contains messages")
            return self._save_locked(replace(session, messages=list(messages)))

    def restore_archived_session(self, project_id: str, source: CreationSession) -> CreationSession:
        """Restore imported discussion facts, never its execution authority.

        ADuDir demo promotion uses the same durable store and lock as ordinary
        conversation imports. A new exchange always wins over archived history.
        """
        if source.selected_type != "director-production":
            raise ValueError("archived discussion is not a Studio conversation")
        if len({message.id for message in source.messages}) != len(source.messages):
            raise ValueError("duplicate archived message identity")
        with self._lock:
            session = self.ensure_bound_project(project_id,
                project_type=source.selected_type, route_id=source.selected_route)
            if session.messages:
                return session
            readiness = replace(source.readiness, can_start_model_work=False)
            return self._save_locked(replace(session, messages=list(source.messages),
                brief=source.brief, attachments=list(source.attachments),
                candidate_types=list(source.candidate_types), readiness=readiness,
                launch=None, idempotency_key=None))

    def append_message(
        self,
        session_id: str,
        *,
        role: CreationMessageRole,
        text: str,
        idempotency_key: str | None = None,
        module_id: str | None = None,
        surface_id: str | None = None,
        capability_id: str | None = None,
        artifacts: list[CreationMessageArtifact] | None = None,
    ) -> CreationSession:
        normalized_artifacts = self._normalize_message_artifacts(artifacts or [])
        normalized_text = text.strip()
        if not normalized_text:
            raise ValueError("message text must not be empty")
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        with self._lock:
            session = self._require_locked(session_id)
            existing = next((message for message in session.messages
                if normalized_key and message.idempotency_key == normalized_key), None)
            if existing is not None:
                if normalized_artifacts and (
                    existing.role != role or existing.text != normalized_text
                    or self._artifact_facts(existing.artifacts) != self._artifact_facts(normalized_artifacts)
                ):
                    raise ValueError("message idempotency key has conflicting operation facts")
                return session
            message = CreationMessage(
                id=f"cm_{uuid.uuid4().hex[:24]}",
                role=role,
                text=normalized_text,
                created_at=time.time(),
                idempotency_key=normalized_key,
                module_id=module_id,
                surface_id=surface_id,
                capability_id=capability_id,
                artifacts=normalized_artifacts,
            )
            return self._save_locked(
                replace(session, messages=[*session.messages, message])
            )

    @staticmethod
    def _artifact_facts(artifacts: list[CreationMessageArtifact]) -> list[tuple[str, str, str]]:
        # Observation time may differ after a lost response; operation facts may not.
        return sorted((item.id, item.schema, json.dumps(
            {key: value for key, value in item.payload.items() if key != "observed_at"},
            sort_keys=True, ensure_ascii=False)) for item in artifacts)

    def append_project_exchange(
        self,
        project_id: str,
        *,
        user_text: str,
        assistant_text: str,
        idempotency_key: str,
        module_id: str,
        surface_id: str,
        capability_id: str | None = None,
        assistant_artifacts: list[CreationMessageArtifact] | None = None,
        user_artifacts: list[CreationMessageArtifact] | None = None,
    ) -> CreationSession:
        """Atomically persist one project-scoped user/assistant exchange.

        The exchange is written in one store save so an app restart cannot
        recover only the user's request without the assistant receipt. The
        shared idempotency key makes retries safe at the HTTP boundary.
        """
        normalized_project_id = project_id.strip()
        normalized_user = user_text.strip()
        normalized_assistant = assistant_text.strip()
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        normalized_module = module_id.strip()
        normalized_surface = surface_id.strip()
        if not normalized_project_id:
            raise ValueError("project_id must not be empty")
        if len(normalized_project_id) > 240:
            raise ValueError("project_id must be at most 240 characters")
        if not normalized_user or not normalized_assistant:
            raise ValueError("exchange messages must not be empty")
        if normalized_key is None:
            raise ValueError("idempotency_key must not be empty")
        if not normalized_module or not normalized_surface:
            raise ValueError("module_id and surface_id must not be empty")
        normalized_artifacts = self._normalize_message_artifacts(
            assistant_artifacts or []
        )

        normalized_user_artifacts = self._normalize_message_artifacts(user_artifacts or [])

        with self._lock:
            stored = self.get_by_project(normalized_project_id)
            if stored is None:
                raise KeyError(
                    f"creation session not found for project: {normalized_project_id}"
                )
            session = self._require_locked(stored.id)
            existing_roles = {
                message.role
                for message in session.messages
                if message.idempotency_key == normalized_key
            }
            if "user" in existing_roles and "assistant" in existing_roles:
                # The backend may commit the text before the renderer has built
                # its operation/attachment cards. Merge their evidence on retry.
                changed = False
                merged_messages: list[CreationMessage] = []
                for message in session.messages:
                    artifact_additions = (normalized_artifacts if message.role == "assistant" else normalized_user_artifacts)
                    if message.idempotency_key == normalized_key and artifact_additions:
                        by_id = {artifact.id: artifact for artifact in message.artifacts}
                        for artifact in artifact_additions:
                            previous = by_id.get(artifact.id)
                            if previous and self._artifact_facts([previous]) != self._artifact_facts([artifact]):
                                raise ValueError("message artifact identity has conflicting facts")
                            if previous is None:
                                by_id[artifact.id] = artifact
                                changed = True
                        message = replace(message, artifacts=list(by_id.values()))
                    merged_messages.append(message)
                if changed:
                    return self._save_locked(replace(session, messages=merged_messages))
                return session

            now = time.time()
            additions: list[CreationMessage] = []
            if "user" not in existing_roles:
                additions.append(CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="user",
                    artifacts=normalized_user_artifacts,
                    text=normalized_user,
                    created_at=now,
                    idempotency_key=normalized_key,
                    module_id=normalized_module,
                    surface_id=normalized_surface,
                    capability_id=capability_id,
                ))
            if "assistant" not in existing_roles:
                additions.append(CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="assistant",
                    text=normalized_assistant,
                    created_at=now,
                    idempotency_key=normalized_key,
                    module_id=normalized_module,
                    surface_id=normalized_surface,
                    capability_id=capability_id,
                    artifacts=normalized_artifacts,
                ))
            return self._save_locked(replace(
                session,
                messages=[*session.messages, *additions],
            ))

    def append_project_message_artifacts(
        self,
        project_id: str,
        *,
        exchange_idempotency_key: str,
        artifacts: list[CreationMessageArtifact],
    ) -> CreationSession:
        """Append typed artifacts to an exchange's assistant message.

        Artifact ids are idempotency keys. Existing ids are left untouched so
        receipt retries cannot duplicate or rewrite execution history.
        """
        normalized_project_id = project_id.strip()
        normalized_key = self._normalize_idempotency_key(
            exchange_idempotency_key
        )
        normalized_artifacts = self._normalize_message_artifacts(artifacts)
        if not normalized_project_id:
            raise ValueError("project_id must not be empty")
        if len(normalized_project_id) > 240:
            raise ValueError("project_id must be at most 240 characters")
        if normalized_key is None:
            raise ValueError("exchange_idempotency_key must not be empty")
        if not normalized_artifacts:
            raise ValueError("artifacts must not be empty")

        with self._lock:
            stored = self.get_by_project(normalized_project_id)
            if stored is None:
                raise KeyError(
                    f"creation session not found for project: {normalized_project_id}"
                )
            session = self._require_locked(stored.id)
            target_index = next((
                index for index, message in enumerate(session.messages)
                if message.role == "assistant"
                and message.idempotency_key == normalized_key
            ), None)
            if target_index is None:
                raise KeyError("assistant exchange message not found")
            target = session.messages[target_index]
            known_ids = {artifact.id for artifact in target.artifacts}
            existing_by_id = {artifact.id: artifact for artifact in target.artifacts}
            for artifact in normalized_artifacts:
                prior = existing_by_id.get(artifact.id)
                if prior is not None and self._artifact_facts([prior]) != self._artifact_facts([artifact]):
                    raise ValueError("artifact identity has conflicting operation facts")
            additions = [
                artifact for artifact in normalized_artifacts
                if artifact.id not in known_ids
            ]
            if not additions:
                return session
            messages = list(session.messages)
            messages[target_index] = replace(
                target,
                artifacts=[*target.artifacts, *additions],
            )
            return self._save_locked(replace(session, messages=messages))

    @staticmethod
    def _normalize_message_artifacts(
        artifacts: list[CreationMessageArtifact],
    ) -> list[CreationMessageArtifact]:
        if len(artifacts) > 32:
            raise ValueError("at most 32 artifacts may be appended at once")
        normalized: list[CreationMessageArtifact] = []
        seen_ids: set[str] = set()
        total_size = 0
        for artifact in artifacts:
            artifact_id = artifact.id.strip()
            schema = artifact.schema.strip()
            if not artifact_id or len(artifact_id) > 200:
                raise ValueError("artifact id must be 1-200 characters")
            if not schema.startswith("adudir.") or len(schema) > 160:
                raise ValueError("artifact schema must be an adudir schema")
            if artifact_id in seen_ids:
                continue
            try:
                encoded = json.dumps(
                    artifact.payload,
                    ensure_ascii=False,
                    separators=(",", ":"),
                    allow_nan=False,
                )
            except (TypeError, ValueError) as exc:
                raise ValueError("artifact payload must be JSON-safe") from exc
            total_size += len(encoded.encode("utf-8"))
            if total_size > 1_000_000:
                raise ValueError("artifact payload exceeds 1 MB")
            seen_ids.add(artifact_id)
            normalized.append(CreationMessageArtifact(
                id=artifact_id,
                schema=schema,
                payload=artifact.payload,
                created_at=artifact.created_at,
            ))
        return normalized

    def capture_home_intent(
        self,
        session_id: str,
        *,
        text: str,
        selected_type: CreationProjectType | None,
        idempotency_key: str,
        attachment_kinds: list[AttachmentKind] | None = None,
    ) -> CreationSession:
        """Persist the current homepage intent without launching anything."""
        normalized_text = text.strip()
        if not normalized_text:
            raise ValueError("message text must not be empty")
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        if normalized_key is None:
            raise ValueError("idempotency_key must not be empty")
        now = time.time()
        with self._lock:
            session = self._require_locked(session_id)
            existing_message = next((
                message
                for message in session.messages
                if message.idempotency_key == normalized_key
            ), None)
            if existing_message is not None and selected_type is None:
                return session
            if (
                existing_message is not None
                and selected_type is not None
                and session.selected_type == selected_type
            ):
                return session
            if any(
                message.idempotency_key == normalized_key
                for message in session.messages
            ) and session.status in ("launching", "bound"):
                raise ValueError("cannot replace intent after launch has started")
            if session.status in ("launching", "bound"):
                raise ValueError("cannot replace intent after launch has started")
            confirmed_type = session.brief.module_payload.get(
                "discussion_confirmed_type"
            )
            if (
                session.brief.module_payload.get("discussion_confirmed") is True
                and confirmed_type == selected_type
                and session.brief.objective.strip() == normalized_text
            ):
                return session
            candidates, recommended_type = recommend_creation_products(
                text=normalized_text,
                attachment_kinds=attachment_kinds or [],
                explicit_type=selected_type,
            )
            messages = session.messages
            if existing_message is None:
                message = CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="user",
                    text=normalized_text,
                    created_at=now,
                    idempotency_key=normalized_key,
                    module_id="creation",
                    surface_id="home",
                )
                messages = [*messages, message]
            brief = replace(
                session.brief,
                objective=normalized_text,
                title=session.brief.title or normalized_text[:80],
            )
            return self._save_locked(replace(
                session,
                status="collecting",
                selected_type=recommended_type,
                candidate_types=candidates,
                messages=messages,
                brief=brief,
            ))

    def record_home_discussion_exchange(
        self,
        session_id: str,
        *,
        user_text: str,
        assistant_text: str,
        idempotency_key: str,
        attachments: list[IntakeAttachmentRef] | None = None,
        expected_revision: int | None = None,
    ) -> CreationSession:
        """Persist one pre-project discussion turn atomically.

        Discussion can recommend a workflow, but it deliberately leaves
        ``selected_type`` empty. A project type is committed only after the
        user confirms the brief through the existing launch path.
        """
        normalized_user = user_text.strip()
        normalized_assistant = assistant_text.strip()
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        if not normalized_user or not normalized_assistant:
            raise ValueError("discussion messages must not be empty")
        if normalized_key is None:
            raise ValueError("idempotency_key must not be empty")

        with self._lock:
            session = self._require_locked(session_id)
            if expected_revision is not None and session.revision != expected_revision:
                raise ValueError("conversation changed while the reply was being generated; reload before continuing")
            if session.status in ("launching", "bound"):
                raise ValueError("cannot discuss intake after launch has started")
            existing_roles = {
                message.role
                for message in session.messages
                if message.idempotency_key == normalized_key
            }
            if "user" in existing_roles and "assistant" in existing_roles:
                return session

            merged_attachments = list(session.attachments)
            known_attachment_ids = {item.id for item in merged_attachments}
            for attachment in attachments or []:
                if attachment.id not in known_attachment_ids:
                    merged_attachments.append(attachment)
                    known_attachment_ids.add(attachment.id)
            projection = project_creation_discussion(
                session,
                user_text=normalized_user if "user" not in existing_roles else "",
                attachments=merged_attachments,
            )
            now = time.time()
            additions: list[CreationMessage] = []
            if "user" not in existing_roles:
                additions.append(CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="user",
                    text=normalized_user,
                    created_at=now,
                    idempotency_key=normalized_key,
                    module_id="creation",
                    surface_id="home-discussion",
                    capability_id="creative-intake",
                ))
            if "assistant" not in existing_roles:
                additions.append(CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="assistant",
                    text=normalized_assistant,
                    created_at=now,
                    idempotency_key=normalized_key,
                    module_id="creation",
                    surface_id="home-discussion",
                    capability_id="creative-intake",
                ))
            module_payload = {
                **session.brief.module_payload,
                "discussion_turn_count": projection.turn_count,
                "discussion_ready": projection.brief_ready,
                "discussion_recommended_type": projection.recommended_type or "",
            }
            brief = replace(
                session.brief,
                objective=projection.objective,
                title=session.brief.title or normalized_user[:80],
                module_payload=module_payload,
            )
            return self._save_locked(replace(
                session,
                status="collecting",
                selected_type=None,
                selected_route=None,
                candidate_types=projection.candidates,
                messages=[*session.messages, *additions],
                brief=brief,
                attachments=merged_attachments,
            ))

    def record_home_discussion_request(
        self, session_id: str, *, text: str, idempotency_key: str,
        attachments: list[IntakeAttachmentRef], expected_revision: int,
    ) -> CreationSession:
        """Persist the request and its attachment references before model I/O."""
        with self._lock:
            session = self._require_locked(session_id)
            if session.revision != expected_revision or session.status in {"launching", "bound"}:
                raise ValueError("conversation changed before the request was submitted")
            existing = next((m for m in session.messages if m.idempotency_key == idempotency_key and m.role == "user"), None)
            if existing and existing.text != text:
                raise ValueError("discussion request identity has conflicting text")
            if existing:
                return session
            message = CreationMessage(id=f"cm_{uuid.uuid4().hex[:24]}", role="user", text=text,
                created_at=time.time(), idempotency_key=idempotency_key, module_id="creation",
                surface_id="home-discussion", capability_id="creative-intake")
            return self._save_locked(replace(session, messages=[*session.messages, message], attachments=attachments))

    def confirm_home_discussion(
        self,
        session_id: str,
        *,
        objective: str,
        selected_type: CreationProjectType,
        idempotency_key: str,
    ) -> CreationSession:
        """Freeze an editable home brief before an existing module takes over."""
        normalized_objective = objective.strip()
        normalized_key = self._normalize_idempotency_key(idempotency_key)
        if not normalized_objective:
            raise ValueError("brief objective must not be empty")
        if normalized_key is None:
            raise ValueError("idempotency_key must not be empty")

        with self._lock:
            session = self._require_locked(session_id)
            if session.status in ("launching", "bound"):
                raise ValueError("cannot confirm brief after launch has started")
            existing = next((
                message
                for message in session.messages
                if message.idempotency_key == normalized_key
            ), None)
            if existing is not None:
                if (
                    session.brief.objective == normalized_objective
                    and session.brief.module_payload.get(
                        "discussion_confirmed_type"
                    ) == selected_type
                ):
                    return session
                raise ValueError("idempotency key already confirmed another brief")

            candidates, _recommended = recommend_creation_products(
                text=normalized_objective,
                attachment_kinds=[item.kind for item in session.attachments],
                explicit_type=selected_type,
            )
            attachment_summary = (
                f"已带入 {len(session.attachments)} 个素材。"
                if session.attachments
                else "暂未添加素材。"
            )
            summary_objective = normalized_objective.rstrip("。！？!? ")
            if len(summary_objective) > 240:
                summary_objective = f"{summary_objective[:239].rstrip()}…"
            handoff_text = (
                f"创作方向已确认：{_PROJECT_TYPE_LABELS[selected_type]}。"
                f"目标：{summary_objective}。{attachment_summary}"
                "我会沿用这些信息继续，不再重复询问。"
            )
            module_payload = {
                **session.brief.module_payload,
                "discussion_ready": True,
                "discussion_confirmed": True,
                "discussion_confirmed_type": selected_type,
                "discussion_handoff_summary": handoff_text,
            }
            brief = replace(
                session.brief,
                objective=normalized_objective,
                title=normalized_objective[:80],
                module_payload=module_payload,
            )
            handoff = CreationMessage(
                id=f"cm_{uuid.uuid4().hex[:24]}",
                role="assistant",
                text=handoff_text,
                created_at=time.time(),
                idempotency_key=normalized_key,
                module_id="creation",
                surface_id="project-handoff",
                capability_id="creative-intake.confirm",
            )
            return self._save_locked(replace(
                session,
                status="collecting",
                selected_type=selected_type,
                selected_route=None,
                candidate_types=candidates,
                messages=[*session.messages, handoff],
                brief=brief,
            ))

    def update_intake(
        self,
        session_id: str,
        *,
        brief: CreationBrief,
        attachments: list[IntakeAttachmentRef],
        candidate_types: list[ProjectTypeCandidate],
        selected_type: CreationProjectType | None,
        selected_route: str | None,
        readiness: ReadinessReport,
    ) -> CreationSession:
        with self._lock:
            session = self._require_locked(session_id)
            if session.status in ("launching", "bound"):
                raise ValueError("cannot replace intake after launch has started")
            discussion_payload = {
                key: value
                for key, value in session.brief.module_payload.items()
                if key.startswith("discussion_")
            }
            if discussion_payload:
                brief = replace(
                    brief,
                    module_payload={
                        **discussion_payload,
                        **brief.module_payload,
                    },
                )
            status = "ready" if readiness.level == "ready" else "collecting"
            return self._save_locked(replace(
                session,
                status=status,
                brief=brief,
                attachments=list(attachments),
                candidate_types=list(candidate_types),
                selected_type=selected_type,
                selected_route=selected_route,
                readiness=readiness,
            ))

    def begin_launch(
        self,
        session_id: str,
        *,
        binding: LaunchBinding,
    ) -> CreationSession:
        with self._lock:
            session = self._require_locked(session_id)
            launch = session.launch
            if launch is not None:
                if launch.idempotency_key == binding.idempotency_key:
                    if (launch.project_id != binding.project_id or launch.project_type != binding.project_type
                            or launch.route_id != binding.route_id
                            or (launch.input_fingerprint is not None and launch.input_fingerprint != binding.input_fingerprint)):
                        raise ValueError("same launch idempotency key cannot identify different content or project")
                    if (
                        launch.production_run_id is None
                        and binding.production_run_id is not None
                    ):
                        launch = replace(
                            launch,
                            production_run_id=binding.production_run_id,
                        )
                        session = self._save_locked(replace(
                            session,
                            launch=launch,
                        ))
                    if (
                        launch.receipt is not None
                        and launch.receipt.status == "succeeded"
                    ):
                        return session
                    if session.status == "failed":
                        resumed_binding = replace(
                            launch,
                            receipt=None,
                            error_code=None,
                        )
                        return self._save_locked(replace(
                            session,
                            status="launching",
                            launch=resumed_binding,
                        ))
                    return session
                raise ValueError("creation session already has a different launch")
            if session.status != "ready":
                raise ValueError("creation session is not ready to launch")
            return self._save_locked(replace(
                session,
                status="launching",
                bound_project_id=binding.project_id,
                launch=binding,
            ))

    def record_launch_step(
        self,
        session_id: str,
        *,
        idempotency_key: str,
        step_id: str,
    ) -> CreationSession:
        with self._lock:
            session = self._require_locked(session_id)
            binding = session.launch
            if binding is None or binding.idempotency_key != idempotency_key:
                raise ValueError("launch binding does not match step receipt")
            if binding.last_completed_step == step_id:
                return session
            return self._save_locked(replace(
                session,
                launch=replace(binding, last_completed_step=step_id),
            ))

    def record_launch_receipt(
        self,
        session_id: str,
        *,
        receipt: LaunchReceipt,
        feedback_text: str | None = None,
        feedback_module_id: str | None = None,
        feedback_surface_id: str | None = None,
        feedback_capability_id: str | None = None,
    ) -> CreationSession:
        normalized_feedback = feedback_text.strip() if feedback_text else ""
        feedback_key = f"launch-receipt:{receipt.id}"
        with self._lock:
            session = self._require_locked(session_id)
            binding = session.launch
            if binding is None:
                raise ValueError("launch has not started")
            if (
                receipt.project_id != binding.project_id
                or receipt.project_type != binding.project_type
                or receipt.route_id != binding.route_id
            ):
                raise ValueError("launch receipt does not match binding")
            completed_step = (
                receipt.completed_steps[-1]
                if receipt.completed_steps
                else binding.last_completed_step
            )
            updated_binding = replace(
                binding,
                last_completed_step=completed_step,
                production_run_id=receipt.production_run_id,
                error_code=receipt.error_code,
                receipt=receipt,
            )
            status = "bound" if receipt.status == "succeeded" else "failed"
            messages = session.messages
            if normalized_feedback and not any(
                message.idempotency_key == feedback_key
                for message in messages
            ):
                messages = [*messages, CreationMessage(
                    id=f"cm_{uuid.uuid4().hex[:24]}",
                    role="assistant",
                    text=normalized_feedback,
                    created_at=time.time(),
                    idempotency_key=feedback_key,
                    module_id=feedback_module_id,
                    surface_id=feedback_surface_id,
                    capability_id=feedback_capability_id,
                )]
            if (
                session.status == status
                and session.launch == updated_binding
                and messages is session.messages
            ):
                return session
            return self._save_locked(replace(
                session,
                status=status,
                launch=updated_binding,
                messages=messages,
            ))

    def _require_locked(self, session_id: str) -> CreationSession:
        session = self._store.get(session_id)
        if session is None:
            raise KeyError(f"creation session not found: {session_id}")
        self._sessions[session.id] = session
        return session

    def _save_locked(self, session: CreationSession) -> CreationSession:
        now = time.time()
        updated = replace(
            session,
            revision=session.revision + 1,
            updated_at=max(now, session.updated_at),
        )
        self._store.save(updated)
        self._sessions[updated.id] = updated
        if updated.idempotency_key:
            self._by_idempotency_key[updated.idempotency_key] = updated.id
        project_id = updated.bound_project_id
        if project_id is None and updated.launch is not None:
            project_id = updated.launch.project_id
        if project_id:
            self._by_project_id[project_id] = updated.id
            from services.event_hub import hub
            hub.emit({"type": "project-conversation-changed", "projectId": project_id,
                      "payload": {"revision": updated.revision}})
        return updated

    @staticmethod
    def _normalize_idempotency_key(value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            return None
        if len(normalized) > 200:
            raise ValueError("idempotency_key must be at most 200 characters")
        return normalized


__all__ = ["CreationSessionHandler"]
