"""Read-only ProjectManifest view over the existing per-module stores.

The renderer project list is still the write owner.  This module deliberately
does not migrate or rewrite any module ``project.json``; it only discovers
projects whose type can be proven from an existing state contract.  Corrupt or
ambiguous roots are returned as isolated issues instead of being guessed into a
homepage card.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, cast

ManifestProjectType = Literal[
    "motion",
    "video-editing", "screenplay", "voiceover", "translation", "vlog",
]

_MAX_STATE_BYTES = 32 * 1024 * 1024
_MAX_MEDIA_REFS = 500
_PROJECT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,128}$")


@dataclass(frozen=True)
class ManifestMediaRef:
    role: str
    path: str
    available: bool


@dataclass(frozen=True)
class DiscoveredProjectManifest:
    project_id: str
    project_type: ManifestProjectType
    schema_version: int
    title: str
    created_at_ms: int
    updated_at_ms: int
    domain_state_ref: str
    module_state_refs: list[str]
    media_refs: list[ManifestMediaRef]


@dataclass(frozen=True)
class ProjectDiscoveryIssue:
    project_id: str
    state_refs: list[str]
    reason: str


@dataclass(frozen=True)
class ProjectDiscoveryResult:
    projects: list[DiscoveredProjectManifest]
    quarantined: list[ProjectDiscoveryIssue]


@dataclass(frozen=True)
class _Candidate:
    project_type: ManifestProjectType
    state_ref: str
    path: Path
    raw: dict[str, object]
    title: str
    media_refs: list[ManifestMediaRef]


def _read_object(path: Path) -> dict[str, object]:
    size = path.stat().st_size
    if size > _MAX_STATE_BYTES:
        raise ValueError(f"state file exceeds {_MAX_STATE_BYTES} bytes")
    parsed = cast(object, json.loads(path.read_text(encoding="utf-8")))
    if not isinstance(parsed, dict):
        raise ValueError("state root is not an object")
    return cast(dict[str, object], parsed)


def _text(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""


def _object(value: object) -> dict[str, object]:
    return cast(dict[str, object], value) if isinstance(value, dict) else {}


def _items(value: object) -> list[object]:
    return cast(list[object], value) if isinstance(value, list) else []


def _schema_version(raw: dict[str, object]) -> int:
    value = raw.get("version")
    if isinstance(value, int) and not isinstance(value, bool) and value > 0:
        return value
    return 1


def _timestamp_ms(value: object, fallback_ms: int) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0:
        return fallback_ms
    numeric = float(value)
    return round(numeric if numeric >= 10_000_000_000 else numeric * 1000)


def _path_is_file(raw_path: str) -> bool:
    if raw_path.startswith("file://"):
        # Module stores currently persist plain absolute paths. Keep file URLs
        # visible in the manifest, but do not guess percent-decoding semantics.
        return False
    try:
        return Path(raw_path).expanduser().is_file()
    except OSError:
        return False


def _media_ref(role: str, value: object) -> ManifestMediaRef | None:
    path = _text(value)
    if not path:
        return None
    return ManifestMediaRef(role=role, path=path, available=_path_is_file(path))


def _dedupe_media(refs: list[ManifestMediaRef]) -> list[ManifestMediaRef]:
    out: list[ManifestMediaRef] = []
    seen: set[tuple[str, str]] = set()
    for ref in refs:
        key = (ref.role, ref.path)
        if key in seen:
            continue
        seen.add(key)
        out.append(ref)
        if len(out) >= _MAX_MEDIA_REFS:
            break
    return out


def _translation_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    filename = _text(raw.get("source_filename"))
    title = Path(filename).stem if filename else f"翻译 · {project_id}"
    refs = [
        ref for ref in (
            _media_ref("source", raw.get("source_path")),
            _media_ref("source-audio", raw.get("source_audio_path")),
        ) if ref is not None
    ]
    for item in _items(raw.get("exports")):
        export = _object(item)
        for role, key in (("export", "file_path"), ("burnt-in-export", "burnt_in_video_path")):
            ref = _media_ref(role, export.get(key))
            if ref is not None:
                refs.append(ref)
    return _Candidate("translation", state_ref, path, raw, title, refs)


def _vlog_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    theme = _text(_object(raw.get("goal")).get("theme"))
    head = next((part.strip() for part in theme.replace("：", ":").split(":") if part.strip()), "")
    title = head[:30] if head else f"VLOG · {project_id}"
    refs: list[ManifestMediaRef] = []
    for item in _items(raw.get("clips")):
        clip = _object(item)
        for role, key in (("source", "path"), ("thumbnail", "thumbnail_path"), ("transcript-cache", "transcript_cache_path")):
            ref = _media_ref(role, clip.get(key))
            if ref is not None:
                refs.append(ref)
    return _Candidate("vlog", state_ref, path, raw, title, refs)


def _voiceover_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    topic = _text(raw.get("topic"))
    title = topic[:30] if topic else f"视编 · {project_id}"
    refs: list[ManifestMediaRef] = []
    for role, key in (
        ("source-video", "source_video_path"),
        ("source-audio", "source_audio_path"),
        ("avatar-image", "photo_avatar_image_path"),
        ("lipsync-source", "lipsync_material_path"),
        ("render", "rendered_mp4_path"),
    ):
        ref = _media_ref(role, raw.get(key))
        if ref is not None:
            refs.append(ref)
    return _Candidate("voiceover", state_ref, path, raw, title, refs)


def _motion_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    if raw.get("project_type") != "motion" or raw.get("schema_version") != 1 or raw.get("project_id") != project_id:
        raise ValueError("Motion identity or schema is invalid; never load with the legacy handler")
    refs = [ref for item in _items(raw.get("assets"))
            if (ref := _media_ref("motion-asset", _object(item).get("path"))) is not None]
    return _Candidate("motion", state_ref, path, raw, _text(raw.get("title")) or "Motion", refs)


def _storyboard_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    source = _text(raw.get("source_video_path"))
    title = Path(source).stem[:30] if source else f"导演 · {project_id}"
    refs: list[ManifestMediaRef] = []
    source_ref = _media_ref("source-video", source)
    if source_ref is not None:
        refs.append(source_ref)
    for item in _items(raw.get("shots")):
        ref = _media_ref("shot-media", _object(item).get("user_clip_path"))
        if ref is not None:
            refs.append(ref)
    return _Candidate("video-editing", state_ref, path, raw, title, refs)


def _director_source_candidate(project_id: str, state_ref: str, path: Path, raw: dict[str, object]) -> _Candidate:
    refs: list[ManifestMediaRef] = []
    try:
        originals = sorted(
            item for item in path.parent.iterdir()
            if item.is_file() and item.name.startswith("original")
        )
    except OSError:
        originals = []
    for original in originals:
        refs.append(ManifestMediaRef("source-video", str(original), True))
    source_url = _text(raw.get("source_url"))
    title = Path(source_url).stem[:30] if source_url and "://" not in source_url else f"导演 · {project_id}"
    return _Candidate("video-editing", state_ref, path, raw, title, refs)


def _short_drama_artifact_refs(root: Path) -> list[str]:
    """Short-drama media is evidence of a project, not enough to rebuild popcut."""
    refs: list[str] = []
    for name in ("assets", "storyboard", "dubbing"):
        try:
            if (root / name).exists():
                refs.append(name)
        except OSError:
            continue
    return refs


def discover_project_manifests(root: Path) -> ProjectDiscoveryResult:
    """Build a conservative read-only index from the existing module stores."""
    projects: list[DiscoveredProjectManifest] = []
    quarantined: list[ProjectDiscoveryIssue] = []
    if not root.is_dir():
        return ProjectDiscoveryResult(projects=projects, quarantined=quarantined)

    try:
        project_roots = sorted(root.iterdir(), key=lambda item: item.name)
    except OSError as exc:
        return ProjectDiscoveryResult(
            projects=projects,
            quarantined=[ProjectDiscoveryIssue("<root>", [], f"projects root is unreadable: {exc}")],
        )

    for project_root in project_roots:
        if project_root.name.startswith("_"):
            continue
        if project_root.is_symlink():
            quarantined.append(ProjectDiscoveryIssue(
                project_root.name, [], "symlinked project directory is not scanned",
            ))
            continue
        try:
            if not project_root.is_dir():
                continue
            if not _PROJECT_ID_RE.fullmatch(project_root.name):
                raise ValueError("invalid project directory id")
        except (OSError, ValueError) as exc:
            quarantined.append(ProjectDiscoveryIssue(project_root.name, [], str(exc)))
            continue

        project_id = project_root.name
        candidates: list[_Candidate] = []
        state_errors: list[str] = []
        marker_specs = (
            ("motion/project.json", _motion_candidate),
            ("subtitle/project.json", _translation_candidate),
            ("vlog/project.json", _vlog_candidate),
            ("voiceover/project.json", _voiceover_candidate),
            ("storyboard.json", _storyboard_candidate),
            ("source/metadata.json", _director_source_candidate),
        )
        present_refs: list[str] = []
        for state_ref, builder in marker_specs:
            path = project_root / state_ref
            try:
                exists = path.is_file()
            except OSError as exc:
                state_errors.append(f"{state_ref}: {exc}")
                continue
            if not exists:
                continue
            present_refs.append(state_ref)
            try:
                candidates.append(builder(project_id, state_ref, path, _read_object(path)))
            except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
                state_errors.append(f"{state_ref}: {exc}")

        if state_errors:
            quarantined.append(ProjectDiscoveryIssue(
                project_id, present_refs, "; ".join(state_errors),
            ))
            continue

        types = {candidate.project_type for candidate in candidates}
        if len(types) > 1:
            quarantined.append(ProjectDiscoveryIssue(
                project_id,
                [candidate.state_ref for candidate in candidates],
                f"conflicting module stores: {', '.join(sorted(types))}",
            ))
            continue
        if not candidates:
            artifact_refs = _short_drama_artifact_refs(project_root)
            if artifact_refs:
                quarantined.append(ProjectDiscoveryIssue(
                    project_id,
                    artifact_refs,
                    "short-drama media exists but no durable short-drama state identifies title/schema; index shell not guessed",
                ))
            continue

        primary = candidates[0]
        try:
            fallback_ms = round(max(candidate.path.stat().st_mtime for candidate in candidates) * 1000)
        except OSError:
            fallback_ms = 0
        created_values = [
            _timestamp_ms(candidate.raw.get("created_at"), fallback_ms)
            for candidate in candidates
        ]
        updated_values = [
            _timestamp_ms(candidate.raw.get("updated_at"), fallback_ms)
            for candidate in candidates
        ]
        title = next((candidate.title for candidate in candidates if candidate.title), primary.title)
        projects.append(DiscoveredProjectManifest(
            project_id=project_id,
            project_type=primary.project_type,
            schema_version=max(_schema_version(candidate.raw) for candidate in candidates),
            title=title,
            created_at_ms=min(created_values) if created_values else fallback_ms,
            updated_at_ms=max(updated_values) if updated_values else fallback_ms,
            domain_state_ref=primary.state_ref,
            module_state_refs=[candidate.state_ref for candidate in candidates],
            media_refs=_dedupe_media([
                ref for candidate in candidates for ref in candidate.media_refs
            ]),
        ))

    return ProjectDiscoveryResult(projects=projects, quarantined=quarantined)


__all__ = [
    "DiscoveredProjectManifest",
    "ManifestMediaRef",
    "ProjectDiscoveryIssue",
    "ProjectDiscoveryResult",
    "discover_project_manifests",
]
