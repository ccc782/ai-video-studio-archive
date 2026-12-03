"""Reuse a locally attested visual project only for whole-film gain changes.

This is not a render cache: content must match exactly apart from audio_settings,
all consumed inputs are sealed again, and the new attempt owns independent bytes.
Imported history never provides executable or media preparation authority.
"""
from __future__ import annotations

from dataclasses import dataclass, replace
import hashlib
import json
from pathlib import Path
import re
import threading
from typing import Any

from motion.build import build_identity, file_sha256, project_relative_file, verify_sealed_dependencies
from motion.contracts import canonical_digest
from motion.selection import snapshot_profile
from motion.sfx import sound_shape
from state.motion_state import content_fingerprint, project_from_dict
from .mixer import effective_settings


class AudioReuseError(ValueError):
    pass


@dataclass(frozen=True)
class AudioReuse:
    attempt: Path
    run_id: str
    snapshot_sha256: str
    manifest: dict[str, Any]
    compiled_audio: dict[str, Any]


def _json(root: Path, relative: str) -> tuple[dict[str, Any], str]:
    if root.resolve() != root:
        raise AudioReuseError("上一版本的证据目录包含链接")
    path = project_relative_file(root, relative)
    if path.stat().st_size > 64 * 1024 * 1024:
        raise AudioReuseError("上一版本的封存证据超过读取容量")
    raw = path.read_bytes()
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise AudioReuseError("上一版本的封存证据格式无效")
    return data, hashlib.sha256(raw).hexdigest()


def media_identity(raw: dict[str, Any]) -> str:
    # Gain changes can reuse stems; another track/offset must prepare its own BGM.
    settings = effective_settings(raw.get("audio_settings"))
    music = {key: settings[key] for key in ("music_asset_id", "music_offset_seconds") if key in settings}
    return content_fingerprint(replace(project_from_dict(raw), audio_settings=music))


def preparation_signature(runtime_root: Path) -> str:
    """Invalidate prepared visuals when any App adapter/domain code changes."""
    service = Path(__file__).resolve().parent
    backend = service.parents[1]
    sources = [*service.glob("*.py"), *service.glob("*.mjs"),
               *(backend / "motion").glob("*.py"), backend / "state/motion_state.py"]
    return canonical_digest({"runtime_lock_sha256": file_sha256(runtime_root / "baseline.lock.json"),
        "adapter_sources": [{"path": p.relative_to(backend).as_posix(), "sha256": file_sha256(p)}
                            for p in sorted(sources)]})


def find_audio_reuse(snapshot: dict[str, Any], project_root: Path, *,
                     external_fonts: dict[str, Any], toolchain_receipt: dict[str, Any] | None,
                     preparation_sha256: str, cancel: threading.Event) -> AudioReuse | None:
    """Only existing server-owned build receipts may select a previous attempt."""
    if snapshot.get("executable_trust") != "local":
        return None
    baseline = snapshot_profile(snapshot).baseline()
    identity = media_identity(snapshot)
    for build in reversed(snapshot.get("builds", [])):
        if (build.get("status") != "done" or not build.get("applied") or build.get("imported_history")
                or build.get("operation") not in {"build", "prepare-preview"}
                or not build.get("snapshot_sha256")):
            continue
        result = build.get("result") or {}
        if (result.get("adapter_revision") != "adudir-motion-adapter/1"
                or result.get("engine_baseline") != baseline
                or result.get("media_preparation_sha256") != preparation_sha256
                or result.get("media_reuse_identity") != identity):
            continue
        run_id = build.get("run_id", "")
        if not isinstance(run_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,160}", run_id):
            raise AudioReuseError("上一版本的任务身份无效")
        attempt = project_root / "builds" / run_id / "attempt-1"
        if attempt.resolve() != attempt:
            raise AudioReuseError("上一版本的任务目录包含链接")
        raw, digest = _json(attempt, "snapshot.json")
        if digest != build["snapshot_sha256"] or content_fingerprint(project_from_dict(raw)) != build.get("input_fingerprint"):
            raise AudioReuseError("上一版本的输入快照与封存身份不符")
        if raw.get("project_id") != snapshot.get("project_id") or raw.get("revision") != build.get("base_revision"):
            raise AudioReuseError("上一版本的输入快照属于其它工程或版本")
        if media_identity(raw) != identity or effective_settings(raw.get("audio_settings")) == effective_settings(snapshot.get("audio_settings")):
            continue
        if result.get("total_frames") != (snapshot.get("film_plan") or {}).get("total_frames") or result.get("fps") != 60:
            raise AudioReuseError("上一版本的完整时钟不符")
        fonts, _ = _json(attempt, "external-fonts.json")
        if fonts != external_fonts:
            return None
        if toolchain_receipt is not None:
            installed, _ = _json(attempt, "toolchain-receipt.json")
            if ({k: v for k, v in installed.items() if k != "root"}
                    != {k: v for k, v in toolchain_receipt.items() if k != "root"}):
                return None
        else:
            return None  # Development dependencies lack a sealed installed identity.
        inputs, _ = _json(attempt, "input-manifest.json")
        if snapshot_profile(raw).baseline() != baseline or inputs.get("engine_baseline") != baseline or result.get("build_identity") != build_identity(raw, inputs.get("closure_sha256", "")):
            raise AudioReuseError("上一版本的消费输入与制作身份不符")
        verify_sealed_dependencies(attempt / "inputs", inputs)
        generated, generated_sha = _json(attempt, "generated-dependencies.json")
        if generated_sha != result.get("generated_manifest_sha256") or canonical_digest(generated.get("files")) != generated.get("closure_sha256"):
            raise AudioReuseError("上一版本的生成资源清单不符")
        compiled, _ = _json(attempt, "compiled-audio-plan.json")
        expected = result.get("compiled_audio_plan")
        if compiled != expected or compiled.get("compiled_template_sha256") != canonical_digest({k: v for k, v in compiled.items() if k != "compiled_template_sha256"}):
            raise AudioReuseError("上一版本的声音编排证据不符")
        catalog, catalog_sha = _json(attempt, "project/sfx-catalog.json")
        if catalog_sha != result.get("sfx_catalog_sha256") or catalog.get("shape_sha256") != sound_shape(raw):
            raise AudioReuseError("上一版本的动作音效身份不符")
        if cancel.is_set():
            raise AudioReuseError("已取消声音重制备")
        return AudioReuse(attempt, run_id, digest, generated, compiled)
    return None


def copy_audio_project(reuse: AudioReuse, destination: Path, cancel: threading.Event) -> dict[str, Any]:
    """Copy, hash and close each declared file; no links or old paths are served."""
    source = reuse.attempt / "project"
    if source.is_symlink() or source.resolve() != source or destination.exists() or destination.is_symlink():
        raise AudioReuseError("声音重制备需要普通源目录和独立新目录")
    rows = reuse.manifest.get("files")
    if not isinstance(rows, list) or not rows:
        raise AudioReuseError("上一版本的生成资源闭包为空")
    expected = {row["path"] for row in rows}
    actual = set()
    for path in source.rglob("*"):
        if path.is_symlink():
            raise AudioReuseError("上一版本的生成资源包含链接")
        if path.is_file():
            actual.add(path.relative_to(source).as_posix())
    if actual != expected or len(expected) != len(rows):
        raise AudioReuseError("上一版本的生成资源缺失、重复或包含未封存文件")
    destination.mkdir()
    copied = 0
    for row in rows:
        if cancel.is_set():
            raise AudioReuseError("已取消声音重制备")
        original = project_relative_file(source, row["path"])
        if original.stat().st_size != row["bytes"]:
            raise AudioReuseError("上一版本的生成资源大小已改变")
        target = destination / row["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256(); count = 0
        with original.open("rb") as incoming, target.open("xb") as outgoing:
            while block := incoming.read(1024 * 1024):
                if cancel.is_set():
                    raise AudioReuseError("已取消声音重制备")
                outgoing.write(block); digest.update(block); count += len(block)
        if count != row["bytes"] or digest.hexdigest() != row["sha256"] or file_sha256(target) != row["sha256"]:
            raise AudioReuseError("上一版本的生成资源在复制时改变")
        copied += count
    # Every new attempt makes its ONE final mix and recipe from the same stems.
    for name in ("mix.wav", "mix_recipe.json"):
        (destination / name).unlink()
    # Covers are inspected again in this attempt, alongside its fresh layout
    # report. Only discard our previously verified derived JPEGs after copying.
    covers = destination / "__shot-thumbnails"
    if covers.exists():
        children = list(covers.iterdir())
        if covers.is_symlink() or len(children) > 200 or any(not child.is_file() or child.is_symlink()
                or not re.fullmatch(r"shot-\d{3}\.jpg", child.name) for child in children):
            raise AudioReuseError("上一版本的分镜封面目录无效")
        for child in children:
            child.unlink()
        covers.rmdir()
    return {"schema_version": 1, "source_run_id": reuse.run_id,
        "source_snapshot_sha256": reuse.snapshot_sha256,
        "source_generated_closure_sha256": reuse.manifest["closure_sha256"],
        "copied_files": len(rows), "copied_bytes": copied,
        "scope": "Same complete content except whole-film audio_settings; independent copied bytes, fresh final mix and layout/output checks. Not per-group incremental rendering."}
