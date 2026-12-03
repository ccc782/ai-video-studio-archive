"""Typed display-video selection, independent of narration and template clocks."""
from __future__ import annotations

import math
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class DisplayCrop(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    zoom: float = Field(default=1, ge=1, le=4)
    position_x: float = Field(default=0.5, ge=0, le=1)
    position_y: float = Field(default=0.5, ge=0, le=1)


class VideoEdit(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    schema_version: int = Field(default=1, ge=1, le=1)
    source_start_frame: int = Field(ge=0)
    source_end_frame: int = Field(gt=0)
    crop: DisplayCrop | None = None

    @model_validator(mode="after")
    def ordered(self) -> VideoEdit:
        if self.source_end_frame <= self.source_start_frame:
            raise ValueError("展示片段的终点必须晚于起点")
        return self


class SourceAudioOptions(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    gain: float = Field(default=1, ge=0, le=4)
    priority: Literal["under_narration", "foreground"] = "under_narration"


class MediaBindingValue(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    asset_id: str = Field(min_length=1, max_length=200)
    original_audio_enabled: bool = False
    source_audio: SourceAudioOptions | None = None
    media_edit: VideoEdit | None = None
    offset_seconds: float | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def one_clock(self) -> MediaBindingValue:
        if self.media_edit is not None and self.offset_seconds not in (None, 0):
            raise ValueError("不能同时使用旧起点偏移和新片段设置")
        if self.original_audio_enabled and self.source_audio is None:
            raise ValueError("采用展示原声需要明确音量和口播优先关系")
        if not self.original_audio_enabled and self.source_audio is not None:
            raise ValueError("关闭展示原声时不能保留已采用的声音设置")
        return self


def source_frames(duration_ms: int) -> int:
    if type(duration_ms) is not int or duration_ms <= 0:
        raise ValueError("展示视频缺少有效时长，请重新导入或检查素材")
    return duration_ms * 60 // 1000


def validate_edit(value: dict[str, Any], duration_ms: int) -> dict[str, Any]:
    edit = VideoEdit.model_validate(value)
    if edit.source_end_frame > source_frames(duration_ms):
        raise ValueError("展示片段超出已登记素材时长")
    return edit.model_dump()


def validate_binding(value: dict[str, Any], *, asset_id: str, kind: str,
                     duration_ms: int | None) -> dict[str, Any]:
    binding = MediaBindingValue.model_validate(value)
    if binding.asset_id != asset_id:
        raise ValueError("取用设置属于另一份素材")
    if binding.media_edit is not None:
        if kind != "video" or duration_ms is None:
            raise ValueError("片段和裁切设置只适用于已登记时长的视频")
        validate_edit(binding.media_edit.model_dump(), duration_ms)
    if kind != "video" and binding.offset_seconds not in (None, 0):
        raise ValueError("起点偏移只适用于视频")
    if kind != "video" and (binding.original_audio_enabled or binding.source_audio is not None):
        raise ValueError("展示原声只适用于视频")
    result = binding.model_dump(exclude_none=True)
    if binding.media_edit is not None:
        result["media_edit"] = binding.media_edit.model_dump()
    return result


def crop_geometry(width: int, height: int, crop: dict[str, Any]) -> dict[str, int]:
    """16:9 cover rectangle with even decoded pixels; UI uses the same geometry."""
    if type(width) is not int or type(height) is not int or width < 32 or height < 18:
        raise ValueError("展示视频分辨率过小或无效")
    config = DisplayCrop.model_validate(crop)
    crop_width = math.floor(min(width, height * 16 / 9) / config.zoom / 2) * 2
    crop_height = math.floor(crop_width * 9 / 16 / 2) * 2
    if crop_width < 32 or crop_height < 18:
        raise ValueError("裁切区过小，请降低放大比例")
    x = math.floor((width - crop_width) * config.position_x / 2) * 2
    y = math.floor((height - crop_height) * config.position_y / 2) * 2
    return {"x": x, "y": y, "width": crop_width, "height": crop_height}


def display_aspect_mismatch(width: int, height: int, aspect: str | float | int | None,
                            crop: dict[str, Any] | None, tolerance: float = .12) -> bool:
    """Mirror the frozen adapter's display ratio check before heavy compilation."""
    if aspect is None or aspect == "preserve":
        return False
    if isinstance(aspect, str):
        left, separator, right = aspect.partition(":")
        if not separator:
            raise ValueError("无效的模板展示比例")
        try:
            expected = float(left) / float(right)
        except (ValueError, ZeroDivisionError) as exc:
            raise ValueError("无效的模板展示比例") from exc
    else:
        expected = float(aspect)
    if not math.isfinite(expected) or expected <= 0 or not math.isfinite(tolerance) or tolerance < 0:
        raise ValueError("无效的模板展示比例")
    if crop is not None:
        geometry = crop_geometry(width, height, crop)
        width, height = geometry["width"], geometry["height"]
    if width <= 0 or height <= 0:
        raise ValueError("展示视频分辨率无效")
    return abs(width / height / expected - 1) > tolerance
