"""Typed transient events emitted from persisted production truth.

WorkEvent is a delivery envelope, not a second state store. Consumers must
reload CreationSession, ProductionRun or module state after reconnecting.
"""

from __future__ import annotations

import time
import uuid
from dataclasses import dataclass, field
from typing import Literal

from state.production_run_state import ProductionStatus, ProjectTypeStr

WorkEventKind = Literal["progress", "milestone", "blocked", "failure"]
WorkEventScalar = str | int | float | bool | None


@dataclass(frozen=True)
class WorkEvent:
    event_id: str
    run_id: str
    project_id: str
    project_type: ProjectTypeStr
    step_id: str | None
    status: ProductionStatus
    kind: WorkEventKind
    occurred_at: float
    revision: int
    message: str
    progress: float | None = None
    facts: dict[str, WorkEventScalar] = field(
        default_factory=dict[str, WorkEventScalar]
    )


def create_work_event(
    *,
    run_id: str,
    project_id: str,
    project_type: ProjectTypeStr,
    step_id: str | None,
    status: ProductionStatus,
    kind: WorkEventKind,
    revision: int,
    message: str,
    progress: float | None = None,
    facts: dict[str, WorkEventScalar] | None = None,
) -> WorkEvent:
    return WorkEvent(
        event_id=f"we_{uuid.uuid4().hex[:24]}",
        run_id=run_id,
        project_id=project_id,
        project_type=project_type,
        step_id=step_id,
        status=status,
        kind=kind,
        occurred_at=time.time(),
        revision=revision,
        message=message,
        progress=progress,
        facts=dict(facts or {}),
    )


__all__ = [
    "WorkEvent",
    "WorkEventKind",
    "WorkEventScalar",
    "create_work_event",
]
