"""Canonical state model for backend runtime state."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from state.production_run_state import ProductionRun

if TYPE_CHECKING:
    from state.app_settings import AppSettings


# ============================================================
# Top-level state
# ============================================================


@dataclass
class AppState:
    app_settings: AppSettings
    # v2.1 §8 — 跨工程统一制作流水线追踪。key 是 run.id；同 project 可有多 run。
    production_runs: dict[str, ProductionRun] = field(default_factory=lambda: {})
