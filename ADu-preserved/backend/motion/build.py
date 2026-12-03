"""Seal actual inputs before executing a Motion build, independent of upstream hashes."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
import shutil
import tempfile
from typing import Any

from motion.contracts import MotionValidationError, canonical_digest
from motion.runtime_identity import DEFAULT_ENGINE_VERSION, runtime_profile, verify_frozen_runtime
from motion.selection import snapshot_profile

RUNTIME_CLOSURE_SHA256 = "99755e6218309a8a930168dd49732c6ce5126b7a3acf1ba252623ced22263015"

DEPENDENCY_ROLES = frozenset({"master", "tracking", "subtitle", "image", "frame",
                              "audio", "font", "package", "runtime", "license", "media", "word_timing", "tracking_review"})
_FORBIDDEN_PARTS = frozenset({".git", ".aws", "node_modules", "__pycache__", ".venv", "venv"})
_FORBIDDEN_NAMES = frozenset({".env", "credentials", "id_rsa", "id_ed25519"})


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def project_relative_file(root: Path, relative: str) -> Path:
    """Resolve only ordinary project files; imported code is not made trusted here."""
    if not isinstance(relative, str) or not relative or "\\" in relative:
        raise MotionValidationError("invalid_dependency_path", "Use a project-relative POSIX path.")
    candidate = Path(relative)
    if candidate.is_absolute() or any(part in (".", "..") for part in candidate.parts):
        raise MotionValidationError("unsafe_dependency_path", "Dependencies must stay inside the project.")
    if any(part in _FORBIDDEN_PARTS or part in _FORBIDDEN_NAMES or part.startswith(".env.")
           for part in candidate.parts):
        raise MotionValidationError("excluded_dependency", "Credentials, caches and installed dependencies are not build inputs.")
    root = root.resolve()
    path = root / candidate
    # Reject symlinks rather than relying on their current targets remaining fixed.
    current = root
    for part in candidate.parts:
        current /= part
        if current.is_symlink():
            raise MotionValidationError("symlink_dependency", "Symlinks cannot be frozen as executable or media dependencies.")
    resolved = path.resolve()
    if not resolved.is_relative_to(root) or not resolved.is_file():
        raise MotionValidationError("missing_dependency", "A declared project dependency is missing.", {"path": relative})
    return resolved


def seal_dependencies(project_root: Path, dependencies: list[dict[str, Any]],
                      destination_root: Path, *, engine_version: str = DEFAULT_ENGINE_VERSION) -> dict[str, Any]:
    """Copy declared consumed files into a new attempt; hash the copied bytes.

    The caller supplies a server-assembled dependency list, never arbitrary paths
    from the UI. A successful manifest describes the attempt-local frozen files;
    downstream commands must not reopen the live project files.
    """
    profile = runtime_profile(engine_version)
    if not dependencies:
        raise MotionValidationError("empty_dependency_closure", "No actual build dependencies were declared.")
    destination_root = destination_root.resolve()
    if destination_root.exists() and any(destination_root.iterdir()):
        raise MotionValidationError("attempt_not_empty", "Each build attempt must have a new empty input directory.")
    destination_root.mkdir(parents=True, exist_ok=True)
    records = []
    seen: set[str] = set()
    for dependency in dependencies:
        identity, role = dependency.get("id"), dependency.get("role")
        if not isinstance(identity, str) or not identity or identity in seen:
            raise MotionValidationError("duplicate_dependency", "Every consumed dependency needs a unique stable identity.")
        if role not in DEPENDENCY_ROLES:
            raise MotionValidationError("invalid_dependency_role", "Every consumed file needs a declared role.")
        seen.add(identity)
        relative = dependency.get("path")
        source = project_relative_file(project_root, relative)
        digest = file_sha256(source)
        expected = dependency.get("sha256")
        if expected and digest != expected:
            raise MotionValidationError("dependency_changed", "A selected input no longer matches its accepted content.", {"id": identity})
        suffix = source.suffix.lower()
        sealed_relative = f"{digest[:2]}/{digest}{suffix}"
        target = destination_root / sealed_relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            fd, temporary = tempfile.mkstemp(prefix=".sealing-", dir=target.parent)
            os.close(fd)
            try:
                shutil.copyfile(source, temporary)
                if file_sha256(Path(temporary)) != digest:
                    raise MotionValidationError("dependency_changed_during_seal", "An input changed while being frozen.", {"id": identity})
                os.replace(temporary, target)
            finally:
                Path(temporary).unlink(missing_ok=True)
        if file_sha256(target) != digest:
            raise MotionValidationError("frozen_dependency_corrupt", "Existing frozen content is corrupt.")
        records.append({"id": identity, "role": role, "path": sealed_relative,
                        "source_relative_path": relative, "sha256": digest,
                        "bytes": target.stat().st_size})
    records.sort(key=lambda item: item["id"])
    return {"schema_version": 1, "engine_baseline": profile.baseline(),
            "dependencies": records, "closure_sha256": canonical_digest(records)}


def verify_sealed_dependencies(root: Path, manifest: dict[str, Any]) -> None:
    records = manifest.get("dependencies", [])
    if not records or canonical_digest(records) != manifest.get("closure_sha256"):
        raise MotionValidationError("dependency_manifest_changed", "Dependency closure is incomplete or was edited.")
    for record in records:
        path = project_relative_file(root, record["path"])
        if path.stat().st_size != record["bytes"] or file_sha256(path) != record["sha256"]:
            raise MotionValidationError("frozen_dependency_changed", "Frozen input changed during the build.", {"id": record["id"]})


def build_identity(snapshot: dict[str, Any], closure_sha256: str) -> str:
    return canonical_digest({"snapshot": snapshot, "closure_sha256": closure_sha256,
                             "engine_commit": snapshot_profile(snapshot).commit})


def assert_runtime_trusted(runtime_root: Path, lock: dict[str, Any], *,
                           engine_version: str = DEFAULT_ENGINE_VERSION) -> None:
    """Only application-pinned code is executable, never an archive's self-signed lock."""
    try:
        verified = verify_frozen_runtime(runtime_root, engine_version=engine_version)
    except (OSError, ValueError) as exc:
        raise MotionValidationError("untrusted_runtime", "This engine is not the application-pinned revision.") from exc
    if lock != verified:
        raise MotionValidationError("untrusted_runtime", "The supplied lock differs from the independently verified engine.")
