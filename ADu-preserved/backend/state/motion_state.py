"""Motion V2 disk contract. Legacy VoiceoverProject is deliberately untouched."""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict, dataclass, field, fields
from typing import Any, Literal, cast


MotionEntryMode = Literal["recorded_video", "script", "topic"]
PROJECT_ID = re.compile(r"^[A-Za-z0-9_-]{4,128}$")


@dataclass
class MotionAsset:
    asset_id: str
    path: str
    filename: str
    sha256: str
    size_bytes: int
    kind: str
    attachment_id: str | None = None
    duration_ms: int | None = None


@dataclass
class MotionProject:
    project_id: str
    project_type: Literal["motion"] = "motion"
    schema_version: int = 1
    revision: int = 0
    title: str = "Motion"
    objective: str = ""
    entry_mode: MotionEntryMode = "recorded_video"
    script_preparation: dict[str, Any] | None = None
    speech_preparation: dict[str, Any] | None = None
    references: list[dict[str, Any]] = field(default_factory=lambda: list[dict[str, Any]]())
    reference_intents: list[dict[str, Any]] = field(default_factory=lambda: list[dict[str, Any]]())
    created_at: float = 0
    updated_at: float = 0
    source: MotionAsset | None = None
    subtitle: dict[str, Any] | None = None
    assets: list[MotionAsset] = field(default_factory=list)
    template_selection: dict[str, Any] | None = None
    edit_map: list[dict[str, int]] = field(default_factory=list)
    narration_master: dict[str, Any] | None = None
    film_plan: dict[str, Any] | None = None
    bindings: list[dict[str, Any]] = field(default_factory=list)
    audio_settings: dict[str, Any] = field(default_factory=lambda: {
        "music_enabled": True, "sfx_enabled": True,
        "music_gain": 1.0, "voice_gain": 1.0, "sfx_gain": 1.0,
    })
    builds: list[dict[str, Any]] = field(default_factory=list)
    current_build_id: str | None = None
    origin_project_id: str | None = None
    adoption_receipt: dict[str, Any] | None = None
    executable_trust: Literal["local", "untrusted-import"] = "local"


def validate_project_id(project_id: str) -> None:
    if not PROJECT_ID.fullmatch(project_id):
        raise ValueError("invalid motion project id")


def project_from_dict(raw: dict[str, Any]) -> MotionProject:
    validate_project_id(raw.get("project_id", ""))
    if raw.get("project_type") != "motion" or raw.get("schema_version") != 1:
        raise ValueError("unsupported Motion project type or schema; legacy projects are not migrated")
    if type(raw.get("revision")) is not int or raw["revision"] < 0:
        raise ValueError("invalid Motion content revision")
    if raw.get("entry_mode") not in ("recorded_video", "script", "topic"):
        raise ValueError("invalid Motion entry mode")
    allowed = {f.name for f in fields(MotionProject)}
    values = {k: v for k, v in raw.items() if k in allowed}
    asset_fields = {f.name for f in fields(MotionAsset)}
    def asset(value: dict[str, Any]) -> MotionAsset:
        return MotionAsset(**{k: v for k, v in value.items() if k in asset_fields})
    values["source"] = asset(raw["source"]) if raw.get("source") else None
    values["assets"] = [asset(a) for a in raw.get("assets", [])]
    if raw.get("script_preparation") is not None:
        from motion.script_preparation import prepare_script
        if not isinstance(raw["script_preparation"], dict):
            raise ValueError("invalid Motion script preparation")
        script = cast(dict[str, Any], raw["script_preparation"])
        if set(script) != {"text", "confirmed", "source", "content_sha256", "candidate_run_id"}:
            raise ValueError("invalid Motion script preparation fields")
        verified = prepare_script(script["text"], confirmed=script["confirmed"], source=script["source"],
                                  candidate_run_id=script.get("candidate_run_id"))
        if verified != script:
            raise ValueError("Motion script preparation integrity mismatch")
    from motion.references import ReferenceInput, validate_references
    values["references"] = validate_references(raw.get("references") or [])
    intents: object = raw.get("reference_intents") or []
    if not isinstance(intents, list):
        raise ValueError("invalid Motion reference intents")
    rows = cast(list[object], intents)
    if len(rows) > 8:
        raise ValueError("invalid Motion reference intents")
    values["reference_intents"] = [ReferenceInput.model_validate(v).model_dump() for v in rows]
    return MotionProject(**values)


def content_fingerprint(project: MotionProject) -> str:
    """Progress, attempts and timestamps never invalidate a content snapshot."""
    # Every preview resource checks this fingerprint under the owner's lock (or
    # from an isolated snapshot). JSON serialization only reads the content;
    # recursively copying its subtitle/master/plan trees adds no protection.
    # Normalize dataclasses when the encoder reaches them, preserving the exact
    # canonical bytes while excluding progress and generated assets beforehand.
    generated_ids = {asset.asset_id if isinstance(asset, MotionAsset) else asset.get("asset_id")
                     for build in project.builds
                     for asset in cast(list[MotionAsset | dict[str, Any]],
                                       cast(dict[str, Any], build.get("result") or {}).get("assets", []))}
    payload = {f.name: getattr(project, f.name) for f in fields(project)
               if f.name not in {"revision", "created_at", "updated_at", "builds", "current_build_id"}}
    payload["assets"] = [asset for asset in project.assets if asset.asset_id not in generated_ids]
    # Adding optional preparation must not invalidate pre-existing build receipts.
    for optional in ("script_preparation", "speech_preparation"):
        if payload[optional] is None:
            payload.pop(optional)
    for optional in ("references", "reference_intents"):
        if not payload[optional]:
            payload.pop(optional)
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":"), allow_nan=False, default=asdict).encode()).hexdigest()
