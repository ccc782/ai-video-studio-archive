"""App-trusted runtime profiles shared by readiness and isolated workers.

Only code-reviewed profiles can execute. A release label, project selection or
self-attested runtime lock cannot register another engine or package version.
"""
from __future__ import annotations

from dataclasses import dataclass
from copy import deepcopy
import hashlib
import json
from pathlib import Path, PurePosixPath
from typing import Any, cast

# The only registered engine. Data saved without an explicit engine version, or
# pinned to any other version, is unsupported: it is not converted or upgraded.
DEFAULT_ENGINE_VERSION = "3.13.0-rc.2"


class RuntimeIdentityError(ValueError):
    pass


@dataclass(frozen=True)
class RuntimeProfile:
    version: str
    commit: str
    source_tree_sha256: str
    closure_sha256: str
    packs: tuple[tuple[str, int], ...]
    repository: str = "https://github.com/adunext/adu-motion-video"
    fps: int = 60
    width: int = 1920
    height: int = 1080
    # A newer SDK may contain two exact versions of the same style and a
    # manifest ID that differs from its directory. Never infer either path.
    package_bindings: tuple[tuple[str, str, str, int], ...] = ()
    lock_schema: str = "adudir-motion-runtime-lock/1"
    app_adapter_ready: bool = True
    # Source normalization and Vision tracking have their own verified route;
    # accepting a master does not certify every template's full-film adapter.
    master_adapter_ready: bool = False
    # An inspectable candidate can use the complete preview pipeline before
    # final export/episode quality certification. It never changes baseline ID.
    preview_adapter_ready: bool = False

    def baseline(self) -> dict[str, Any]:
        return {"repository": self.repository, "version": self.version, "commit": self.commit,
                "fps": self.fps, "width": self.width, "height": self.height,
                "style_count": len(self.packs), "group_count": sum(count for _, count in self.packs)}


_PROFILES = (RuntimeProfile(
    version='3.13.0-rc.2', commit='f1465a0cf55225bbd6fff05a4867976811b9b652',
    source_tree_sha256='d5f7fbb5cc1e9b16e1738d8505150397bd4ccb7ebee005894512facd9e9c70ea',
    closure_sha256='f9c6d060bb875bb99b150a530c2e6c090854d830125e983b742bc4c442bf31a9',
    packs=(
        ('classic-performance', 3),
        ('continuous-performance', 2),
        ('stage-performance', 3),
        ('editorial-performance', 13),
        ('kinetic-performance', 4),
        ('paper-balance', 1),
        ('paper-ball-performance', 2),
        ('anim4-showcase-macro', 10),
        ('doubao-console-performance', 4),
        ('vivid-sticker-performance', 5),
    ),
    package_bindings=(
        ('anim4-showcase-macro', '1.3.1-candidate', 'packs/dark-3d-showcase/1.3.1-candidate', 10),
        ('classic-performance', '1.0.0', 'packs/classic-performance/1.0.0', 3),
        ('classic-performance', '1.1.0-candidate', 'packs/classic-performance/1.1.0-candidate', 3),
        ('continuous-performance', '1.0.0', 'packs/continuous-performance/1.0.0', 2),
        ('continuous-performance', '1.1.0-candidate', 'packs/continuous-performance/1.1.0-candidate', 2),
        ('doubao-console-performance', '0.3.0-candidate', 'packs/doubao-console-performance/0.3.0-candidate', 4),
        ('editorial-performance', '1.2.0-candidate', 'packs/editorial-performance/1.2.0-candidate', 13),
        ('kinetic-performance', '1.2.0-candidate', 'packs/kinetic-performance/1.2.0-candidate', 4),
        ('paper-balance', '1.0.0', 'packs/paper-balance/1.0.0', 1),
        ('paper-balance', '1.1.0-candidate', 'packs/paper-balance/1.1.0-candidate', 1),
        ('paper-ball-performance', '1.0.0', 'packs/paper-ball-performance/1.0.0', 2),
        ('paper-ball-performance', '1.1.0-candidate', 'packs/paper-ball-performance/1.1.0-candidate', 2),
        ('stage-performance', '1.0.0', 'packs/stage-performance/1.0.0', 3),
        ('stage-performance', '1.1.0-candidate', 'packs/stage-performance/1.1.0-candidate', 3),
        ('vibrant-color-performance', '0.1.0-candidate', 'packs/vibrant-color-performance/0.1.0-candidate', 7),
        ('vivid-sticker-performance', '0.2.0-candidate', 'packs/vivid-sticker-performance/0.2.0-candidate', 5),
    ),
    lock_schema="adudir-motion-runtime-lock/2",
    master_adapter_ready=True,
    preview_adapter_ready=True,
),)


def registered_profiles() -> tuple[RuntimeProfile, ...]:
    return _PROFILES


def runtime_profile(version: object = DEFAULT_ENGINE_VERSION) -> RuntimeProfile:
    for profile in _PROFILES:
        if isinstance(version, str) and profile.version == version:
            return profile
    raise RuntimeIdentityError("Unsupported Motion engine version; a trusted App profile is required")


def _object(value: object) -> dict[str, Any]:
    if not isinstance(value, dict) or any(not isinstance(key, str) for key in cast(dict[Any, Any], value)):
        raise RuntimeIdentityError("Runtime identity requires a JSON object")
    return cast(dict[str, Any], value)


def _rows(value: object) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        raise RuntimeIdentityError("Runtime identity requires a JSON list")
    return [_object(row) for row in cast(list[Any], value)]


def _file(root: Path, relative: object) -> Path:
    if not isinstance(relative, str) or not relative or "\\" in relative:
        raise RuntimeIdentityError("Missing, linked or escaped runtime file")
    name = PurePosixPath(relative)
    path = root / relative
    if (name.is_absolute() or ".." in name.parts or name.as_posix() != relative
            or path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(root)):
        raise RuntimeIdentityError("Missing, linked or escaped runtime file: " + relative)
    return path


def _package_dependencies(root: Path, relative: str, manifest: dict[str, Any],
                          files: dict[str, Any]) -> None:
    """A package cannot depend on local caches absent from its source release."""
    declared = _object(manifest.get("files", {}))
    for name, digest in declared.items():
        if "__pycache__" in PurePosixPath(name).parts or name.endswith((".pyc", ".pyo")):
            raise RuntimeIdentityError("Runtime package declares generated Python cache: " + name)
        source_name = relative + "/" + name
        path = _file(root, source_name)
        if (not isinstance(digest, str) or _object(files.get(source_name)).get("sha256") != digest
                or hashlib.sha256(path.read_bytes()).hexdigest() != digest):
            raise RuntimeIdentityError("Runtime package dependency differs from the trusted source closure: " + name)
    for scene in _rows(manifest.get("scenes")):
        # Full-source packs identify scene spans inside a sealed scenes.js;
        # authored units additionally identify their entire source block file.
        name = scene.get("sourceCodeFile")
        if name is None:
            continue
        if not isinstance(name, str):
            raise RuntimeIdentityError("Runtime package scene source needs an explicit file")
        source_name = relative + "/" + name
        digest = hashlib.sha256(_file(root, source_name).read_bytes()).hexdigest()
        if digest != scene.get("sourceBlockSha256") or digest != _object(files.get(source_name)).get("sha256"):
            raise RuntimeIdentityError("Runtime package scene source differs from the trusted source closure: " + name)


def _packages(root: Path, lock: dict[str, Any], profile: RuntimeProfile) -> list[dict[str, Any]]:
    packages = _rows(lock.get("packages"))
    expected = {(identity, version): (path, count) for identity, version, path, count in profile.package_bindings}
    seen: set[tuple[str, str]] = set()
    files = _object(lock.get("files"))
    for package in packages:
        identity, version = package.get("id"), package.get("version")
        if (not isinstance(identity, str)
                or not isinstance(version, str) or not version or "/" in version or "\\" in version):
            raise RuntimeIdentityError("Runtime package identity is missing, duplicated or unrecognized")
        key = (identity, version)
        if key not in expected or key in seen:
            raise RuntimeIdentityError("Runtime package identity is missing, duplicated or unrecognized")
        seen.add(key)
        relative, group_count = expected[key]
        if package.get("path") != relative:
            raise RuntimeIdentityError("Runtime package path differs from its declared identity")
        manifest_name = relative + "/manifest.json"
        raw = _file(root, manifest_name).read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if (digest != package.get("manifestSha256")
                or digest != _object(files.get(manifest_name)).get("sha256")):
            raise RuntimeIdentityError("Runtime package manifest differs from the trusted source closure")
        manifest = _object(json.loads(raw))
        groups = [scene.get("id") for scene in _rows(manifest.get("scenes"))]
        if (manifest.get("id") != identity or manifest.get("version") != version
                or groups != package.get("groups") or len(groups) != group_count
                or any(not isinstance(group, str) for group in groups) or len(set(groups)) != len(groups)):
            raise RuntimeIdentityError("Runtime package versions or groups differ from the sealed manifest")
        _package_dependencies(root, relative, manifest, files)
    if seen != set(expected):
        raise RuntimeIdentityError("Runtime does not contain the trusted profile's exact packages")
    return packages


def verify_frozen_runtime(root: Path, *, engine_version: str | None = None) -> dict[str, Any]:
    """Verify source bytes and declared package versions before importing code.

    This is a source boundary, not a source of visual release certification or
    a verifier for separately sealed toolchain/media/font dependencies.
    """
    root = root.resolve()
    lock = _object(json.loads(_file(root, "baseline.lock.json").read_bytes()))
    profile = runtime_profile(lock.get("engineVersion") if engine_version is None else engine_version)
    if (lock.get("schema") != profile.lock_schema
            or lock.get("sourceRepository") != profile.repository
            or lock.get("sourceCommit") != profile.commit or lock.get("engineVersion") != profile.version):
        raise RuntimeIdentityError("Unexpected engine version or commit")
    tree_raw = _file(root, "source-tree.json").read_bytes()
    if hashlib.sha256(tree_raw).hexdigest() != profile.source_tree_sha256 or lock.get("sourceTreeSha256") != profile.source_tree_sha256:
        raise RuntimeIdentityError("Upstream source tree differs from the pinned tree")
    tree = {row["path"]: row for row in _rows(_object(json.loads(tree_raw)).get("tree")) if row.get("type") == "blob"}
    files = _object(lock.get("files"))
    canonical = json.dumps(files, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode()
    if hashlib.sha256(canonical).hexdigest() != profile.closure_sha256 or lock.get("dependencyClosureSha256") != profile.closure_sha256:
        raise RuntimeIdentityError("Runtime dependency closure differs from the pinned closure")
    for relative, value in files.items():
        expected = _object(value)
        data = _file(root, relative).read_bytes()
        blob = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
        if (hashlib.sha256(data).hexdigest() != expected.get("sha256") or blob != expected.get("gitBlobSha1")
                or blob != _object(tree.get(relative, {})).get("sha") or len(data) != expected.get("bytes")):
            raise RuntimeIdentityError("Runtime source identity mismatch: " + relative)
    _packages(root, lock, profile)
    for path in root.rglob("*"):
        relative = path.relative_to(root)
        if any(part in {"node_modules", ".venv"} for part in relative.parts):
            continue
        if path.name == ".DS_Store" and not path.is_symlink() and path.is_file() and relative.as_posix() not in files:
            continue
        if path.is_symlink() or (path.is_file() and relative.as_posix() not in files
                               and relative.as_posix() not in {"baseline.lock.json", "source-tree.json"}):
            raise RuntimeIdentityError("Unsealed runtime file: " + relative.as_posix())
    return lock


def runtime_package(root: Path, lock: dict[str, Any], package_id: object,
                    version: object = None) -> tuple[Path, dict[str, Any]]:
    """Resolve an exact package from an independently verified runtime lock.

    Absent version supports older App-generated worker inputs only: the unique
    verified package record owns that value, never a guessed version string.
    """
    profile = runtime_profile(lock.get("engineVersion"))
    packages = _packages(root.resolve(), lock, profile)
    matches = [package for package in packages if package["id"] == package_id
               and (version is None or package["version"] == version)]
    if len(matches) != 1:
        raise RuntimeIdentityError("Unknown or ambiguous frozen package version")
    package = matches[0]
    return _file(root.resolve(), package["path"] + "/manifest.json").parent, deepcopy(package)
