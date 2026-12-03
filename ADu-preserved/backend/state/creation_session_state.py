"""Persistent state for an AI-native creation intake session.

Creation sessions exist before a project does. The desktop runtime persists
them in ``app_data_root()/conversations.sqlite3``; the JSON adapter below is
retained for legacy migration and isolated tests, outside ``projects_root``.
This module deliberately contains no LLM or module-specific business logic.
It only defines the durable contract and a small storage boundary that later
CreationAdapters can build on.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Literal, Protocol, cast

from services.fs_utils import atomic_write_text

_logger = logging.getLogger(__name__)

CreationSessionStatus = Literal[
    "collecting",
    "ready",
    "launching",
    "bound",
    "failed",
    "cancelled",
]
CreationMessageRole = Literal["user", "assistant", "system", "tool"]
CreationProjectType = Literal[
    "motion",
    "motion-film",
    "voiceover",
    "video-editing",
    "screenplay",
    "director-production",
    "translation",
    "vlog",
    "commerce",
    "ai-project",
]
AttachmentKind = Literal["audio", "video", "image", "document", "folder", "unknown"]
ReadinessLevel = Literal["collecting", "ready", "blocked"]
LaunchReceiptStatus = Literal["succeeded", "partial", "failed"]
CreationScalar = str | int | float | bool | None

_VALID_SESSION_ID = re.compile(r"^cs_[a-f0-9]{24}$")
_VALID_THREAD_ID = re.compile(r"^ct_[a-f0-9]{24}$")


@dataclass(frozen=True)
class CreationMessageArtifact:
    """Typed, JSON-safe attachment carried by a conversation message."""

    id: str
    schema: str
    payload: dict[str, object]
    created_at: float


@dataclass(frozen=True)
class CreationMessage:
    id: str
    role: CreationMessageRole
    text: str
    created_at: float
    idempotency_key: str | None = None
    module_id: str | None = None
    surface_id: str | None = None
    capability_id: str | None = None
    artifacts: list[CreationMessageArtifact] = field(
        default_factory=list[CreationMessageArtifact]
    )


@dataclass(frozen=True)
class ProjectTypeCandidate:
    project_type: CreationProjectType
    confidence: float
    reason: str
    route_id: str | None = None


@dataclass(frozen=True)
class IntakeAttachmentRef:
    id: str
    display_name: str
    kind: AttachmentKind
    local_path: str
    size_bytes: int | None = None
    duration_seconds: float | None = None
    mime_type: str | None = None


@dataclass(frozen=True)
class CreationBrief:
    objective: str = ""
    title: str | None = None
    target_language: str | None = None
    output_format: str | None = None
    constraints: list[str] = field(default_factory=list[str])
    module_payload_version: int = 1
    module_payload: dict[str, CreationScalar] = field(
        default_factory=dict[str, CreationScalar]
    )


@dataclass(frozen=True)
class ReadinessIssue:
    code: str
    message: str
    field: str | None = None


@dataclass(frozen=True)
class ReadinessReport:
    level: ReadinessLevel = "collecting"
    can_materialize_workspace: bool = False
    can_start_local_prep: bool = False
    can_start_model_work: bool = False
    blockers: list[ReadinessIssue] = field(default_factory=list[ReadinessIssue])
    warnings: list[ReadinessIssue] = field(default_factory=list[ReadinessIssue])


@dataclass(frozen=True)
class LaunchReceipt:
    id: str
    status: LaunchReceiptStatus
    project_id: str
    project_type: CreationProjectType
    route_id: str
    completed_steps: list[str]
    created_at: float
    opened_surface: str | None = None
    production_run_id: str | None = None
    error_code: str | None = None


@dataclass(frozen=True)
class LaunchBinding:
    idempotency_key: str
    project_id: str
    project_type: CreationProjectType
    route_id: str
    last_completed_step: str | None = None
    production_run_id: str | None = None
    error_code: str | None = None
    receipt: LaunchReceipt | None = None
    input_fingerprint: str | None = None


@dataclass(frozen=True)
class CreationSession:
    id: str
    thread_id: str
    status: CreationSessionStatus
    created_at: float
    updated_at: float
    revision: int = 0
    schema_version: int = 1
    idempotency_key: str | None = None
    bound_project_id: str | None = None
    selected_type: CreationProjectType | None = None
    selected_route: str | None = None
    candidate_types: list[ProjectTypeCandidate] = field(default_factory=list[ProjectTypeCandidate])
    messages: list[CreationMessage] = field(default_factory=list[CreationMessage])
    brief: CreationBrief = field(default_factory=CreationBrief)
    attachments: list[IntakeAttachmentRef] = field(default_factory=list[IntakeAttachmentRef])
    readiness: ReadinessReport = field(default_factory=ReadinessReport)
    launch: LaunchBinding | None = None


class CreationSessionStore(Protocol):
    def find_by_project(self, project_id: str) -> CreationSession | None: ...

    def find_by_idempotency(self, key: str) -> CreationSession | None: ...

    def get(self, session_id: str) -> CreationSession | None: ...

    def list_recent(self, limit: int = 50) -> list[CreationSession]: ...

    def save(self, session: CreationSession) -> None: ...


def validate_creation_session_id(session_id: str) -> None:
    if not _VALID_SESSION_ID.fullmatch(session_id):
        raise ValueError("invalid creation session id")


def validate_creation_thread_id(thread_id: str) -> None:
    if not _VALID_THREAD_ID.fullmatch(thread_id):
        raise ValueError("invalid creation thread id")


def _require_dict(value: object, field_name: str) -> dict[str, object]:
    if not isinstance(value, dict):
        raise ValueError(f"{field_name} must be an object")
    return cast(dict[str, object], value)


def _as_list(value: object) -> list[object]:
    if not isinstance(value, list):
        return []
    return cast(list[object], value)


def _as_dict(value: object) -> dict[str, object]:
    if not isinstance(value, dict):
        return {}
    return cast(dict[str, object], value)


def _as_str(value: object, default: str = "") -> str:
    return value if isinstance(value, str) else default


def _as_optional_str(value: object) -> str | None:
    return value if isinstance(value, str) else None


def _as_float(value: object, default: float = 0.0) -> float:
    if isinstance(value, bool):
        return default
    if isinstance(value, int | float):
        return float(value)
    return default


def _as_optional_float(value: object) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return float(value)
    return None


def _as_optional_int(value: object) -> int | None:
    if isinstance(value, bool):
        return None
    return value if isinstance(value, int) else None


def _parse_message_artifact(value: object) -> CreationMessageArtifact | None:
    item = _as_dict(value)
    artifact_id = _as_str(item.get("id")).strip()
    schema = _as_str(item.get("schema")).strip()
    payload = _as_dict(item.get("payload"))
    if not artifact_id or not schema:
        return None
    return CreationMessageArtifact(
        id=artifact_id,
        schema=schema,
        payload=payload,
        created_at=_as_float(item.get("created_at")),
    )


def _parse_issue(value: object) -> ReadinessIssue:
    item = _require_dict(value, "readiness issue")
    return ReadinessIssue(
        code=_as_str(item.get("code")),
        message=_as_str(item.get("message")),
        field=_as_optional_str(item.get("field")),
    )


def _parse_launch_receipt(value: object) -> LaunchReceipt | None:
    item = _as_dict(value)
    if not item:
        return None
    status = _as_str(item.get("status"), "failed")
    if status not in ("succeeded", "partial", "failed"):
        status = "failed"
    project_type = _as_str(item.get("project_type"))
    if project_type not in _PROJECT_TYPES:
        return None
    return LaunchReceipt(
        id=_as_str(item.get("id")),
        status=status,
        project_id=_as_str(item.get("project_id")),
        project_type=project_type,
        route_id=_as_str(item.get("route_id")),
        completed_steps=[
            step for step in _as_list(item.get("completed_steps"))
            if isinstance(step, str)
        ],
        created_at=_as_float(item.get("created_at")),
        opened_surface=_as_optional_str(item.get("opened_surface")),
        production_run_id=_as_optional_str(item.get("production_run_id")),
        error_code=_as_optional_str(item.get("error_code")),
    )


def creation_session_from_dict(payload: dict[str, object]) -> CreationSession:
    """Parse a persisted session while ignoring unknown forward fields."""
    session_id = _as_str(payload.get("id"))
    thread_id = _as_str(payload.get("thread_id"))
    validate_creation_session_id(session_id)
    validate_creation_thread_id(thread_id)

    status_raw = _as_str(payload.get("status"), "collecting")
    statuses: tuple[CreationSessionStatus, ...] = (
        "collecting", "ready", "launching", "bound", "failed", "cancelled",
    )
    status: CreationSessionStatus = status_raw if status_raw in statuses else "collecting"  # type: ignore[assignment]

    candidates: list[ProjectTypeCandidate] = []
    for raw in _as_list(payload.get("candidate_types")):
        item = _require_dict(raw, "project type candidate")
        project_type = _as_str(item.get("project_type"))
        if project_type not in _PROJECT_TYPES:
            continue
        candidates.append(ProjectTypeCandidate(
            project_type=project_type,
            confidence=max(0.0, min(1.0, _as_float(item.get("confidence")))),
            reason=_as_str(item.get("reason")),
            route_id=_as_optional_str(item.get("route_id")),
        ))

    messages: list[CreationMessage] = []
    for raw in _as_list(payload.get("messages")):
        item = _require_dict(raw, "creation message")
        role = _as_str(item.get("role"), "user")
        if role not in ("user", "assistant", "system", "tool"):
            role = "user"
        artifacts = [
            artifact
            for artifact in (
                _parse_message_artifact(value)
                for value in _as_list(item.get("artifacts"))
            )
            if artifact is not None
        ]
        messages.append(CreationMessage(
            id=_as_str(item.get("id")),
            role=role,
            text=_as_str(item.get("text")),
            created_at=_as_float(item.get("created_at")),
            idempotency_key=_as_optional_str(item.get("idempotency_key")),
            module_id=_as_optional_str(item.get("module_id")),
            surface_id=_as_optional_str(item.get("surface_id")),
            capability_id=_as_optional_str(item.get("capability_id")),
            artifacts=artifacts,
        ))

    brief_raw = _require_dict(payload.get("brief", {}), "brief")
    constraints = [item for item in _as_list(brief_raw.get("constraints")) if isinstance(item, str)]
    module_payload_raw: object = brief_raw.get("module_payload", {})
    module_payload: dict[str, CreationScalar] = {}
    for key, value in _as_dict(module_payload_raw).items():
        if value is None or isinstance(value, str | int | float | bool):
            module_payload[key] = value
    brief = CreationBrief(
        objective=_as_str(brief_raw.get("objective")),
        title=_as_optional_str(brief_raw.get("title")),
        target_language=_as_optional_str(brief_raw.get("target_language")),
        output_format=_as_optional_str(brief_raw.get("output_format")),
        constraints=constraints,
        module_payload_version=_as_optional_int(brief_raw.get("module_payload_version")) or 1,
        module_payload=module_payload,
    )

    attachments: list[IntakeAttachmentRef] = []
    for raw in _as_list(payload.get("attachments")):
        item = _require_dict(raw, "attachment")
        kind = _as_str(item.get("kind"), "unknown")
        if kind not in ("audio", "video", "image", "document", "folder", "unknown"):
            kind = "unknown"
        attachments.append(IntakeAttachmentRef(
            id=_as_str(item.get("id")),
            display_name=_as_str(item.get("display_name")),
            kind=kind,
            local_path=_as_str(item.get("local_path")),
            size_bytes=_as_optional_int(item.get("size_bytes")),
            duration_seconds=_as_optional_float(item.get("duration_seconds")),
            mime_type=_as_optional_str(item.get("mime_type")),
        ))

    readiness_raw = _require_dict(payload.get("readiness", {}), "readiness")
    level = _as_str(readiness_raw.get("level"), "collecting")
    if level not in ("collecting", "ready", "blocked"):
        level = "collecting"
    blockers_raw = readiness_raw.get("blockers", [])
    warnings_raw = readiness_raw.get("warnings", [])
    readiness = ReadinessReport(
        level=level,
        can_materialize_workspace=readiness_raw.get("can_materialize_workspace") is True,
        can_start_local_prep=readiness_raw.get("can_start_local_prep") is True,
        can_start_model_work=readiness_raw.get("can_start_model_work") is True,
        blockers=[_parse_issue(item) for item in _as_list(blockers_raw)],
        warnings=[_parse_issue(item) for item in _as_list(warnings_raw)],
    )

    launch: LaunchBinding | None = None
    launch_raw = payload.get("launch")
    if isinstance(launch_raw, dict):
        item = cast(dict[str, object], launch_raw)
        launch_type = _as_str(item.get("project_type"))
        if launch_type in _PROJECT_TYPES:
            launch = LaunchBinding(
                idempotency_key=_as_str(item.get("idempotency_key")),
                project_id=_as_str(item.get("project_id")),
                project_type=launch_type,
                route_id=_as_str(item.get("route_id")),
                last_completed_step=_as_optional_str(item.get("last_completed_step")),
                production_run_id=_as_optional_str(item.get("production_run_id")),
                error_code=_as_optional_str(item.get("error_code")),
                receipt=_parse_launch_receipt(item.get("receipt")),
                input_fingerprint=_as_optional_str(item.get("input_fingerprint")),
            )

    selected_type_raw = _as_optional_str(payload.get("selected_type"))
    selected_type = selected_type_raw if selected_type_raw in _PROJECT_TYPES else None
    revision = _as_optional_int(payload.get("revision")) or 0
    schema_version = _as_optional_int(payload.get("schema_version")) or 1
    return CreationSession(
        id=session_id,
        thread_id=thread_id,
        status=status,
        created_at=_as_float(payload.get("created_at")),
        updated_at=_as_float(payload.get("updated_at")),
        revision=max(0, revision),
        schema_version=max(1, schema_version),
        idempotency_key=_as_optional_str(payload.get("idempotency_key")),
        bound_project_id=_as_optional_str(payload.get("bound_project_id")),
        selected_type=selected_type,
        selected_route=_as_optional_str(payload.get("selected_route")),
        candidate_types=candidates,
        messages=messages,
        brief=brief,
        attachments=attachments,
        readiness=readiness,
        launch=launch,
    )


_PROJECT_TYPES: tuple[CreationProjectType, ...] = (
    "motion", "motion-film",
    "voiceover", "video-editing", "screenplay", "translation", "vlog", "commerce", "ai-project", "director-production",
)


class JsonCreationSessionStore:
    """One atomic JSON file per pre-project creation session."""

    def __init__(self, root: Path) -> None:
        self._root = root

    def _path(self, session_id: str) -> Path:
        validate_creation_session_id(session_id)
        return self._root / f"{session_id}.json"

    def get(self, session_id: str) -> CreationSession | None:
        path = self._path(session_id)
        if not path.is_file():
            return None
        return self._read(path)

    def _find(self, *, project_id: str | None = None, key: str | None = None) -> CreationSession | None:
        matches = [session for path in self._root.glob("cs_*.json")
                   if (session := self._read(path)) is not None
                   and ((key is not None and session.idempotency_key == key)
                        or (project_id is not None and (session.bound_project_id == project_id
                            or (session.launch and session.launch.project_id == project_id))))]
        return max(matches, key=lambda item: item.updated_at) if matches else None

    def find_by_project(self, project_id: str) -> CreationSession | None:
        return self._find(project_id=project_id)

    def find_by_idempotency(self, key: str) -> CreationSession | None:
        return self._find(key=key)

    def list_recent(self, limit: int = 50) -> list[CreationSession]:
        if limit < 1:
            return []
        if not self._root.is_dir():
            return []
        sessions: list[CreationSession] = []
        for path in self._root.glob("cs_*.json"):
            session = self._read(path)
            if session is not None:
                sessions.append(session)
        sessions.sort(key=lambda item: item.updated_at, reverse=True)
        return sessions[: min(limit, 200)]

    def save(self, session: CreationSession) -> None:
        validate_creation_session_id(session.id)
        validate_creation_thread_id(session.thread_id)
        self._root.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(asdict(session), ensure_ascii=False, indent=2)
        atomic_write_text(self._path(session.id), payload)

    def _read(self, path: Path) -> CreationSession | None:
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                raise ValueError("session root must be an object")
            return creation_session_from_dict(cast(dict[str, object], raw))
        except (OSError, UnicodeError, json.JSONDecodeError, ValueError, TypeError) as exc:
            _logger.warning("Skipping corrupt creation session %s: %s", path, exc)
            return None


__all__ = [
    "AttachmentKind",
    "CreationBrief",
    "CreationMessage",
    "CreationMessageArtifact",
    "CreationMessageRole",
    "CreationProjectType",
    "CreationSession",
    "CreationSessionStatus",
    "CreationSessionStore",
    "IntakeAttachmentRef",
    "JsonCreationSessionStore",
    "LaunchBinding",
    "LaunchReceipt",
    "LaunchReceiptStatus",
    "ProjectTypeCandidate",
    "ReadinessIssue",
    "ReadinessLevel",
    "ReadinessReport",
    "creation_session_from_dict",
    "validate_creation_session_id",
    "validate_creation_thread_id",
]
