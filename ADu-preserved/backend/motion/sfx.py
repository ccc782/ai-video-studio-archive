"""Explicit edits of stable authored sound instances; no automatic matching."""
from __future__ import annotations

from copy import deepcopy
from typing import Any, Literal, cast

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .contracts import canonical_digest


class SfxOptions(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    mode: Literal["mute", "gain", "replace"]
    gain: float = Field(default=1, ge=0, le=4)
    asset_id: str | None = Field(default=None, min_length=1, max_length=200)
    source_start_ms: int | None = Field(default=None, ge=0)
    source_end_ms: int | None = Field(default=None, gt=0)
    trim_at_film_end: bool = False

    @model_validator(mode="after")
    def explicit_selection(self) -> SfxOptions:
        if self.mode == "replace":
            if not self.asset_id or self.source_start_ms is None or self.source_end_ms is None or self.source_end_ms <= self.source_start_ms:
                raise ValueError("替换音效需要已登记素材和明确的试听片段")
        elif self.asset_id is not None or self.source_start_ms is not None or self.source_end_ms is not None or self.trim_at_film_end:
            raise ValueError("模板静音或音量设置不能包含替换素材与裁切设置")
        if self.mode == "mute" and self.gain != 1:
            raise ValueError("静音不需要音量设置")
        return self


class SfxOverride(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    event_id: str = Field(min_length=1, max_length=300)
    group_instance_id: str = Field(min_length=1, max_length=200)
    source_event_index: int = Field(ge=0)
    source_cue_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    options: SfxOptions

    @model_validator(mode="after")
    def stable_id(self) -> SfxOverride:
        if self.event_id != event_id(self.group_instance_id, self.source_event_index):
            raise ValueError("音效身份与分镜不一致")
        return self


def event_id(group: str, index: int) -> str:
    return f"{group}:sfx:{index}"


def overrides(audio: object) -> list[dict[str, Any]]:
    if not isinstance(audio, dict):
        raise ValueError("单音效设置需要明确的声音计划对象")
    value = cast(dict[str, Any], audio).get("sfx_overrides", [])
    if not isinstance(value, list) or len(cast(list[Any], value)) > 2000:
        raise ValueError("单音效设置必须是有界列表")
    result = [SfxOverride.model_validate(row).model_dump(exclude_none=True) for row in cast(list[Any], value)]
    if len({row["event_id"] for row in result}) != len(result):
        raise ValueError("同一个模板动作不能同时采用多个音效设置")
    return result


def sound_shape(snapshot: dict[str, Any]) -> str:
    """Conservative compiler-input identity, independent of sound-only settings."""
    plan = deepcopy(snapshot.get("film_plan") or {})
    for key in ("audio_plan", "continuity", "locked", "proposal_id", "edit_map_review_required"):
        plan.pop(key, None)
    for group in plan.get("groups", []):
        group.pop("locked", None)
        for slot in group.get("slots", {}).values():
            if isinstance(slot, dict):
                cast(dict[str, Any], slot).pop("original_audio_enabled", None)
                cast(dict[str, Any], slot).pop("source_audio", None)
    master: dict[str, Any] = snapshot.get("narration_master") or {}
    return canonical_digest({"title": snapshot.get("title"), "template_selection": snapshot.get("template_selection"),
        "plan": plan, "master_clock": {k: master.get(k) for k in ("sha256", "total_frames", "fps", "cue_ranges", "edit_map_sha256")}})
