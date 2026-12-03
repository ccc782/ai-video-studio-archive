"""Named collection inputs; source selection stays separate from animation time."""
from __future__ import annotations

from typing import Annotated, Any, Literal, cast

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, model_validator

from .media_edit import source_frames


class SequenceBinding(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["sequence"]
    asset_id: str = Field(min_length=1, max_length=200)
    source_start_frame: int = Field(ge=0)


class WallWork(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    asset_id: str = Field(min_length=1, max_length=200)
    source_start_frame: int = Field(ge=0)
    source_end_frame: int = Field(gt=0)
    title: str = Field(default="", max_length=200)
    author: str = Field(default="", max_length=200)
    category: str = Field(default="", max_length=100)

    @model_validator(mode="after")
    def ordered(self) -> WallWork:
        if not 60 <= self.source_end_frame - self.source_start_frame <= 240:
            raise ValueError("作品墙每份素材请明确选择 1–4 秒片段")
        return self


class WallBinding(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    kind: Literal["wall-sprites"]
    works: list[WallWork] = Field(min_length=27, max_length=389)


CollectionBinding = Annotated[SequenceBinding | WallBinding, Field(discriminator="kind")]
_binding: TypeAdapter[SequenceBinding | WallBinding] = TypeAdapter(CollectionBinding)
COLLECTION_KINDS = frozenset({"sequence", "wall-sprites"})


def _size(value: object) -> list[int]:
    if not isinstance(value, list):
        raise ValueError("模板素材缺少尺寸合同")
    dimensions = cast(list[object], value)
    if len(dimensions) != 2 or any(not isinstance(v, int) or isinstance(v, bool) or v <= 0 for v in dimensions):
        raise ValueError("模板素材尺寸须为两个正整数")
    return cast(list[int], dimensions)


def preparation_contract(slot: dict[str, Any], definition: dict[str, Any]) -> dict[str, Any]:
    kind = slot["type"]
    if kind == "sequence":
        count, fps = definition.get("originalFrames"), definition.get("originalFps")
        size = _size(definition.get("referenceSize"))
        if type(count) is not int or count <= 0 or type(fps) is not int or fps not in (30, 60):
            raise ValueError("模板连续视频缺少已登记的帧数、帧率或尺寸合同")
        return {"kind": kind, "frames": count, "fps": fps, "size": size,
                "aspect": definition.get("aspect", slot.get("aspect")),
                "source_frames": (count * 60 + fps - 1) // fps}
    if kind == "wall-sprites":
        count = definition.get("originalSprites", definition.get("originalItems"))
        minimum = definition.get("minimumUniqueWorks", slot.get("minUniqueWorks", 27))
        tile = _size(definition.get("tileSize", [192, 108]))
        if type(count) is not int or type(minimum) is not int or not 27 <= minimum <= count <= 389:
            raise ValueError("模板作品墙缺少已登记的展示数量或尺寸合同")
        return {"kind": kind, "display_items": count, "minimum_unique": minimum,
                "tile_size": tile, "grid": [4, 4]}
    raise ValueError("此位置不接受连续视频或作品墙")


def binding_asset_ids(value: object) -> list[str]:
    if not isinstance(value, dict):
        return []
    data = cast(dict[str, Any], value)
    if data.get("kind") == "wall-sprites":
        works = data.get("works")
        return [cast(dict[str, Any], row)["asset_id"] for row in cast(list[object], works)
                if isinstance(row, dict) and isinstance(cast(dict[str, Any], row).get("asset_id"), str)] if isinstance(works, list) else []
    return [data["asset_id"]] if isinstance(data.get("asset_id"), str) else []


def validate_collection(value: object, contract: dict[str, Any],
                        assets: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    binding = _binding.validate_python(value)
    if binding.kind != contract["kind"]:
        raise ValueError("素材集合类型与模板展示位置不一致")
    rows = binding.works if isinstance(binding, WallBinding) else [binding]
    if isinstance(binding, WallBinding) and not contract["minimum_unique"] <= len(rows) <= contract["display_items"]:
        raise ValueError(f"作品墙需要 {contract['minimum_unique']}–{contract['display_items']} 份不同作品")
    if len({row.asset_id for row in rows}) != len(rows):
        raise ValueError("同一素材不能重复计为独立作品")
    digests: set[str] = set()
    for row in rows:
        if assets is None:
            continue  # Shape-only FilmPlan validation; owner/build validates identities.
        asset = assets.get(row.asset_id)
        if not asset or asset.get("kind") != "video":
            raise ValueError("连续视频和作品墙只接受当前工程已登记的视频")
        digest = asset.get("sha256")
        if not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
            raise ValueError("集合素材缺少有效内容摘要")
        if digest in digests:
            raise ValueError("相同文件内容不能重复计为独立作品")
        digests.add(digest)
        end = row.source_end_frame if isinstance(row, WallWork) else row.source_start_frame + contract["source_frames"]
        duration = asset.get("duration_ms")
        if not isinstance(duration, int) or isinstance(duration, bool):
            raise ValueError("集合素材需要已登记的有效视频时长")
        if end > source_frames(duration):
            raise ValueError("所选素材区间不足，不能循环或补帧满足模板")
    return binding.model_dump()


def collection_issues(plan: dict[str, Any], assets: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Resolve exact slot contracts and registered content outside state locks."""
    from .contracts import collection_contracts, plan_engine_profile
    issues: list[dict[str, Any]] = []
    profile = plan_engine_profile(plan)
    for index, raw_group in enumerate(plan.get("groups", [])):
        if not isinstance(raw_group, dict):
            continue  # The ordinary FilmPlan validator reports malformed groups.
        group = cast(dict[str, Any], raw_group)
        try:
            contracts = collection_contracts(group.get("package_id", ""), group.get("package_version", ""),
                group.get("group_id", ""), engine_version=profile.version, layout=plan.get("layout", "landscape"))
        except ValueError:
            continue  # Unknown package/group identity is reported by FilmPlan.
        raw_slots = group.get("slots", {})
        if not isinstance(raw_slots, dict):
            continue
        slots = cast(dict[str, Any], raw_slots)
        for slot_id, value in slots.items():
            typed = isinstance(value, dict) and cast(dict[str, Any], value).get("kind") in COLLECTION_KINDS
            if slot_id not in contracts and not typed:
                continue
            try:
                if slot_id not in contracts:
                    raise ValueError("此模板位置不接受素材集合")
                validate_collection(cast(object, value), contracts[slot_id], assets)
            except ValueError as exc:
                issues.append({"code": "motion.collection-invalid", "message": str(exc), "severity": "error",
                               "path": f"groups[{index}].slots.{slot_id}", "group_instance_id": group.get("id")})
    return issues
