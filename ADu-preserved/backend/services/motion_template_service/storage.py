"""Attempt-local free-space preflight, not a renderer size or disk-quota claim."""
from __future__ import annotations

from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading
from typing import Any, Callable

from motion.build import project_relative_file
from .service import MotionRuntimeError
from .toolchain import VerifiedToolchain

# App policy, independent of the frozen template's media/quality settings.
FREE_HEADROOM_BYTES = 256 * 1024 * 1024


def input_copy_bytes(root: Path, dependencies: list[dict[str, Any]]) -> int:
    """Count actual bytes once per content-addressed target used by the sealer.

    The sealer still verifies all SHA values; this estimate grants no trust.
    Conflicting sizes for a declared digest use the larger size until sealing
    rejects the changed input. No files are copied or opened for writing here.
    """
    targets: dict[tuple[str, str], int] = {}
    for dependency in dependencies:
        source = project_relative_file(root, dependency["path"])
        key = (dependency["sha256"], source.suffix.lower())
        targets[key] = max(targets.get(key, 0), source.stat().st_size)
    return sum(targets.values())


def runtime_copy_bytes(root: Path, lock: dict[str, Any],
                       toolchain: VerifiedToolchain | None) -> dict[str, int]:
    source_bytes = sum((root / name).stat().st_size
                       for name in [*lock["files"], "baseline.lock.json", "source-tree.json"])
    base = toolchain.node_modules if toolchain else root / "node_modules"
    if toolchain:
        prefix = base.relative_to(toolchain.root).as_posix() + "/"
        node_bytes = sum(row["bytes"] for name, row in toolchain.files.items() if name.startswith(prefix))
    else:
        node_bytes = sum(p.stat().st_size for package in ("acorn", "playwright-core")
                         for p in (base / package).rglob("*") if p.is_file() and not p.is_symlink())
    return {"runtime_source_copy": source_bytes, "node_dependencies_copy": node_bytes}


def pcm_output_bytes(total_frames: int, fps: int) -> int:
    """48kHz stereo s16 output payload plus a 4KiB WAV/container allowance."""
    if type(total_frames) is not int or type(fps) is not int or total_frames <= 0 or fps <= 0:
        raise ValueError("Storage preflight requires a positive integer frame clock")
    samples = (total_frames * 48000 + fps - 1) // fps
    return samples * 2 * 2 + 4096


def available_bytes(path: Path) -> int:
    # Query the destination filesystem, including its current available quota.
    return shutil.disk_usage(path).free


def _size(value: int) -> str:
    return f"{value / (1024 ** 3):.2f} GiB" if value >= 1024 ** 3 else f"{value / (1024 ** 2):.1f} MiB"


class StorageBudget:
    def __init__(self, attempt: Path, cancel: threading.Event, *,
                 probe: Callable[[Path], int] = available_bytes) -> None:
        if not attempt.is_absolute() or attempt.resolve() != attempt or not attempt.is_dir():
            raise MotionRuntimeError("motion.storage-path-invalid", "磁盘检查需要本次制作的普通独立目录。")
        self.attempt, self.cancel, self.probe = attempt, cancel, probe
        self._checks: list[dict[str, Any]] = []
        if (attempt / "storage-budget.json").exists() or (attempt / "storage-budget.json").is_symlink():
            raise MotionRuntimeError("motion.storage-receipt-exists", "本次制作的磁盘检查回执已存在，请使用新的制作尝试。")

    def receipt(self) -> dict[str, Any]:
        return {"schema_version": 1, "headroom_bytes": FREE_HEADROOM_BYTES,
                "policy": "known additional writes plus free headroom; destination-volume checkpoints; no disk reservation or quota",
                "unbounded_outputs": ["encoded video", "generated image frames", "template/source audio intermediates", "logs and metadata"],
                "limitation": "Does not predict peak disk usage or reserve space against concurrent writers. Never deletes old versions or user media.",
                "checks": deepcopy(self._checks)}

    def checkpoint(self, stage: str, known_writes: dict[str, int] | None = None) -> None:
        if self.cancel.is_set():
            raise MotionRuntimeError("motion.cancelled", "磁盘检查前已取消本次制作。")
        writes = dict(known_writes or {})
        if not stage or any(type(size) is not int or size < 0 for size in writes.values()):
            raise ValueError("Storage checks require named nonnegative integer write sizes")
        try:
            free = self.probe(self.attempt)
        except OSError as exc:
            raise MotionRuntimeError("motion.storage-check-failed", "无法读取制作磁盘的可用空间，请检查磁盘连接后重试。") from exc
        if type(free) is not int or free < 0:
            raise MotionRuntimeError("motion.storage-check-failed", "制作磁盘返回了无效的可用空间。")
        required = sum(writes.values()) + FREE_HEADROOM_BYTES
        row = {"stage": stage, "available_bytes": free, "known_writes": writes,
               "known_additional_bytes": sum(writes.values()), "required_free_bytes": required,
               "missing_bytes": max(0, required - free), "sufficient_for_known_writes": free >= required}
        self._checks.append(row)
        target = self.attempt / "storage-budget.json"
        if target.is_symlink():
            raise MotionRuntimeError("motion.storage-receipt-invalid", "磁盘检查回执被替换，未继续本次制作。")
        fd, name = tempfile.mkstemp(prefix=".storage-budget-", dir=self.attempt)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as stream:
                json.dump(self.receipt(), stream, ensure_ascii=False, indent=2, allow_nan=False)
                stream.write("\n")
            os.replace(name, target)
        finally:
            Path(name).unlink(missing_ok=True)
        if free < required:
            message = (f"制作磁盘空间不足：当前可用 {_size(free)}，本阶段已知新增文件及保留余量至少需要 {_size(required)}。"
                       "请在此磁盘释放空间后重试；旧版本和原素材保留。")
            raise MotionRuntimeError("motion.storage-insufficient", message,
                                     [{"code": "motion.storage-insufficient", "message": message, **row,
                                       "headroom_bytes": FREE_HEADROOM_BYTES, "estimate_is_full_peak": False}])
