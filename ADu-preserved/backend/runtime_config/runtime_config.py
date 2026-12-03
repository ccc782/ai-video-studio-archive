"""Runtime configuration model."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass
class RuntimeConfig:
    outputs_dir: Path
    settings_file: Path
