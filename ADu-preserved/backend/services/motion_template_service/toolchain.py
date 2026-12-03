"""Closed, offline dependencies supplied by the trusted desktop installer.

This manifest is App configuration, never project/request input. Its hashes
detect changed installation bytes; the installer/App signature establishes the
manifest's provenance. Frozen template sources remain a separate closure.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import stat
import sys
from typing import Any, cast

from motion.runtime_identity import registered_profiles

TOOLS = frozenset({"python", "node", "ffmpeg", "ffprobe", "browser", "vision_tracker"})
TRACKER_SOURCE_SHA256 = "8317e79e0d1475faf3b8d54fafd549e97bec33b384fceaf8f7d6269df05433bc"
NODE_PACKAGES = {"acorn": "8.15.0", "playwright-core": "1.58.2"}
# The sealed tools are engine-independent: every registered runtime ships the
# same Vision tracker source and licence. New toolchains are stamped with the
# default engine; ones stamped with another registered engine stay valid until
# that engine's profile is removed.
TOOLCHAIN_ENGINE_IDENTITIES = frozenset((profile.version, profile.commit) for profile in registered_profiles())
Stamp = tuple[int, int, int, int, int, int]


class ToolchainError(ValueError):
    code = "motion.toolchain-integrity"


def host_identity() -> tuple[str, str]:
    machine = platform.machine().lower()
    arch = {"aarch64": "arm64", "arm64": "arm64", "x86_64": "x64", "amd64": "x64"}.get(machine, machine)
    return sys.platform, arch


def _relative(value: object) -> str:
    if not isinstance(value, str) or not value or "\\" in value or "\0" in value:
        raise ToolchainError("Toolchain paths must be canonical relative POSIX paths")
    path = PurePosixPath(value)
    if not path.parts or path.is_absolute() or any(part in (".", "..") for part in path.parts) or path.as_posix() != value:
        raise ToolchainError("Toolchain paths must not escape or alias the installed closure")
    return value


def _object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ToolchainError("Duplicate key in toolchain manifest")
        result[key] = value
    return result


def _stamp(value: os.stat_result) -> Stamp:
    return (value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns, value.st_ctime_ns, value.st_mode)


def _inventory(root: Path) -> dict[str, Stamp]:
    if not root.is_absolute() or root.is_symlink() or root.resolve(strict=True) != root or not root.is_dir():
        raise ToolchainError("Toolchain root must be an existing unlinked absolute directory")
    records = {"": _stamp(root.stat())}
    def failed_scan(error: OSError) -> None:
        raise error
    for directory, folders, files in os.walk(root, followlinks=False, onerror=failed_scan):
        for name in [*folders, *files]:
            path = Path(directory) / name
            info = path.lstat()
            if not (stat.S_ISREG(info.st_mode) or stat.S_ISDIR(info.st_mode)):
                raise ToolchainError("Toolchain contains a link or non-regular entry")
            records[path.relative_to(root).as_posix()] = _stamp(info)
    return records


@dataclass(frozen=True)
class VerifiedToolchain:
    root: Path
    tools: dict[str, Path]
    node_modules: Path
    files: dict[str, dict[str, Any]]
    licenses: tuple[str, ...]
    manifest_sha256: str
    stamps: dict[str, Stamp]

    def unchanged(self) -> bool:
        """A successful digest cache is reusable only with identical metadata."""
        try:
            return _inventory(self.root) == self.stamps
        except (OSError, ValueError):
            return False

    def receipt(self) -> dict[str, Any]:
        return {"schema": 1, "root": str(self.root), "manifestSha256": self.manifest_sha256,
                "fileCount": len(self.files), "licenses": list(self.licenses),
                "visionTrackerSourceSha256": TRACKER_SOURCE_SHA256, "verified": True}


def verify_toolchain(root: Path) -> VerifiedToolchain:
    """Validate the entire shipped closure before exposing an executable."""
    try:
        before = _inventory(root)
        manifest = root / "manifest.json"
        if not manifest.is_file() or manifest.stat().st_size > 32 * 1024 * 1024:
            raise ToolchainError("Missing or oversized Motion toolchain manifest")
        raw = manifest.read_bytes()
        decoded: object = json.loads(raw, object_pairs_hook=_object)
        if not isinstance(decoded, dict):
            raise ToolchainError("Motion toolchain manifest must be an object")
        data = cast(dict[str, Any], decoded)
        expected_platform, expected_arch = host_identity()
        if (type(data.get("schema")) is not int or data["schema"] != 1
                or (data.get("engineVersion"), data.get("sourceCommit")) not in TOOLCHAIN_ENGINE_IDENTITIES
                or data.get("platform") != expected_platform or data.get("arch") != expected_arch):
            raise ToolchainError("Motion toolchain schema, engine, platform or architecture does not match this App")
        if data.get("visionTrackerSourceSha256") != TRACKER_SOURCE_SHA256:
            raise ToolchainError("Precompiled Vision tracker is not bound to the frozen Swift source")
        raw_files: object = data.get("files")
        if not isinstance(raw_files, dict):
            raise ToolchainError("Motion toolchain needs a bounded complete file manifest")
        files = cast(dict[str, object], raw_files)
        if not files or len(files) > 200000:
            raise ToolchainError("Motion toolchain needs a bounded complete file manifest")
        listed: dict[str, dict[str, Any]] = {}
        for relative, raw_expected in files.items():
            name = _relative(relative)
            if not isinstance(raw_expected, dict):
                raise ToolchainError("Invalid Motion toolchain file record")
            expected = cast(dict[str, Any], raw_expected)
            if (name == "manifest.json" or type(expected.get("bytes")) is not int or expected["bytes"] < 0
                    or not isinstance(expected.get("sha256"), str)
                    or not re.fullmatch(r"[0-9a-f]{64}", expected["sha256"])):
                raise ToolchainError("Invalid Motion toolchain file record")
            path = root / name
            if name not in before or not stat.S_ISREG(before[name][-1]) or path.stat().st_size != expected["bytes"]:
                raise ToolchainError(f"Missing or changed Motion dependency: {name}")
            with path.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            if digest != expected["sha256"]:
                raise ToolchainError(f"Motion dependency digest mismatch: {name}")
            listed[name] = {"bytes": expected["bytes"], "sha256": digest}
        actual = {name for name, info in before.items() if stat.S_ISREG(info[-1])} - {"manifest.json"}
        # Finder may add display metadata after installation. It is not code or
        # a dependency. Links still fail inventory, and listed metadata is hashed.
        actual -= {name for name in actual if PurePosixPath(name).name == ".DS_Store" and name not in listed}
        if actual != set(listed):
            raise ToolchainError("Installed Motion toolchain contains files outside its sealed closure")
        raw_licenses: object = data.get("licenses")
        if not isinstance(raw_licenses, list):
            raise ToolchainError("Motion toolchain must retain its sealed third-party license files")
        licenses = [_relative(name) for name in cast(list[object], raw_licenses)]
        if not licenses or len(licenses) != len(set(licenses)) or any(name not in listed or listed[name]["bytes"] == 0 for name in licenses):
            raise ToolchainError("Motion toolchain must retain its sealed third-party license files")
        raw_values: object = data.get("tools")
        if not isinstance(raw_values, dict):
            raise ToolchainError("Motion toolchain must supply every required local executable")
        values = cast(dict[str, object], raw_values)
        required_tools = TOOLS - {"vision_tracker"} if expected_platform == "win32" else TOOLS
        if expected_platform == "win32" and data.get("capabilities") != {"visionTracking": "unavailable"}:
            raise ToolchainError("Windows Motion profile must explicitly disable Apple Vision tracking")
        if set(values) != set(required_tools):
            raise ToolchainError("Motion toolchain must supply every required local executable")
        tools: dict[str, Path] = {}
        for name, relative in values.items():
            name_in_closure = _relative(relative)
            path = root / name_in_closure
            if name_in_closure not in listed or not os.access(path, os.X_OK):
                raise ToolchainError(f"Missing or non-executable Motion tool: {name}")
            if expected_platform == "win32":
                with path.open("rb") as stream:
                    header = stream.read(64)
                    offset = int.from_bytes(header[60:64], "little")
                    stream.seek(offset)
                    pe = stream.read(6)
                machine = 0x8664 if expected_arch == "x64" else 0xAA64
                if len(header) != 64 or header[:2] != b"MZ" or pe[:4] != b"PE\0\0" or int.from_bytes(pe[4:6], "little") != machine:
                    raise ToolchainError(f"Motion Windows tool is not native target PE code: {name}")
            tools[name] = path
        node_relative = _relative(data.get("nodeModules"))
        node_modules = root / node_relative
        if node_relative not in before or not stat.S_ISDIR(before[node_relative][-1]):
            raise ToolchainError("Motion nodeModules must be a sealed installed directory")
        for package, version in NODE_PACKAGES.items():
            metadata = node_modules / package / "package.json"
            if metadata.relative_to(root).as_posix() not in listed or json.loads(metadata.read_text(encoding="utf-8")).get("version") != version:
                raise ToolchainError(f"Motion Node dependency must be {package}=={version}")
        after = _inventory(root)
        if after != before:
            raise ToolchainError("Motion toolchain changed during verification")
        return VerifiedToolchain(root, tools, node_modules, listed, tuple(licenses), hashlib.sha256(raw).hexdigest(), after)
    except ToolchainError:
        raise
    except (OSError, ValueError, TypeError, KeyError) as exc:
        raise ToolchainError(f"Motion toolchain could not be verified: {type(exc).__name__}: {exc}") from exc
