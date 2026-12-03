"""Owner-supplied fonts referenced by asset ID and the frozen pack contract."""
from __future__ import annotations

from pathlib import Path
import struct
from typing import Any, cast

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator


class FontBinding(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    asset_id: str = Field(min_length=1, max_length=200)
    usage_confirmed: bool

    @field_validator("usage_confirmed")
    @classmethod
    def confirmed(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("请确认此字体可用于本工程及可编辑工程")
        return value


_bindings: TypeAdapter[dict[str, FontBinding]] = TypeAdapter(dict[str, FontBinding])
FONT_EXTENSIONS = frozenset({".ttf", ".otf", ".woff", ".woff2"})


def verify_font_container(path: Path) -> None:
    """Bounded binary-container check. Glyph/layout acceptance stays with Chromium."""
    size = path.stat().st_size
    if path.suffix.lower() not in FONT_EXTENSIONS or not 12 <= size <= 32 * 1024 * 1024:
        raise ValueError("请选择不超过32MB的TTF、OTF、WOFF或WOFF2字体文件")
    with path.open("rb") as stream:
        header = stream.read(48)
        signature = header[:4]
        if path.suffix.lower() in {".woff", ".woff2"}:
            expected = b"wOFF" if path.suffix.lower() == ".woff" else b"wOF2"
            minimum = 44 if signature == b"wOFF" else 48
            if signature != expected or size < minimum or len(header) < minimum or struct.unpack(">I", header[8:12])[0] != size or not struct.unpack(">H", header[12:14])[0]:
                raise ValueError("字体容器无效，文件内容与格式不一致")
        else:
            if len(header) < 12 or signature not in {b"\x00\x01\x00\x00", b"OTTO", b"true"}:
                raise ValueError("字体容器无效，文件内容与格式不一致")
            count = struct.unpack(">H", header[4:6])[0]
            if not 1 <= count <= 4096 or size < 12 + 16 * count:
                raise ValueError("字体目录缺失或不完整")
            stream.seek(12)
            for _ in range(count):
                row = stream.read(16)
                if len(row) != 16:
                    raise ValueError("字体目录缺失或不完整")
                offset, length = struct.unpack(">II", row[8:16])
                if offset < 12 + 16 * count or offset + length > size:
                    raise ValueError("字体目录引用了文件范围外的内容")


def font_asset_ids(plan: dict[str, Any]) -> list[str]:
    raw = plan.get("external_font_bindings", {})
    if not isinstance(raw, dict):
        return []
    return [value.asset_id for value in _bindings.validate_python(raw).values()]


def plan_font_requirements(plan: dict[str, Any]) -> dict[str, dict[str, Any]]:
    from .contracts import font_requirements, plan_engine_profile
    profile = plan_engine_profile(plan)
    requirements: dict[str, dict[str, Any]] = {}
    packages: set[tuple[str, str]] = set()
    groups = plan.get("groups", [])
    if not isinstance(groups, list):
        raise ValueError("字体必须属于已保存的镜头组编排")
    for raw in cast(list[object], groups):
        if not isinstance(raw, dict):
            continue
        group = cast(dict[str, Any], raw)
        package = (group.get("package_id", ""), group.get("package_version", ""))
        if not all(isinstance(value, str) and value for value in package):
            raise ValueError("字体必须属于有明确版本的模板包")
        if package in packages:
            continue
        packages.add(package)
        for item in font_requirements(*package, engine_version=profile.version):
            previous = requirements.get(item["id"])
            if previous is not None and previous != item:
                raise ValueError("不同模板的同名字体合同不一致，请分别制作")
            requirements[item["id"]] = item
    return requirements


def validate_font_binding(value: object, requirement: dict[str, Any],
                          assets: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    binding = FontBinding.model_validate(value)
    if assets is not None:
        asset = assets.get(binding.asset_id)
        if not asset or asset.get("kind") != "font":
            raise ValueError("请选择当前工程已登记的字体")
        if asset.get("sha256") != requirement["sha256"]:
            raise ValueError(f"{requirement['family']}字体与模板登记的版本不一致，请提供指定字体")
        if Path(asset.get("path", "")).suffix.lower() != requirement["extension"]:
            raise ValueError("字体文件格式与模板合同不一致")
    return binding.model_dump()


def font_issues(plan: dict[str, Any], assets: dict[str, dict[str, Any]] | None = None,
                *, require_all: bool = False) -> list[dict[str, Any]]:
    issues: list[dict[str, Any]] = []
    raw: object = plan.get("external_font_bindings", {})
    if not raw and isinstance(raw, dict) and not require_all:
        return []
    requirements = plan_font_requirements(plan)
    try:
        values = _bindings.validate_python(raw)
    except ValueError as exc:
        return [{"code": "motion.font-invalid", "message": str(exc), "severity": "error", "path": "external_font_bindings"}]
    for identity in sorted(set(values) | (set(requirements) if require_all else set())):
        requirement = requirements.get(identity)
        path = "external_font_bindings." + identity
        try:
            if requirement is None:
                raise ValueError("此模板未声明这个字体位置")
            binding = values.get(identity)
            if binding is None:
                if not requirement.get("required", True):
                    continue
                raise ValueError(f"请提供模板所需的{requirement['family']}字体（{requirement.get('weight', 400)}）")
            validate_font_binding(binding.model_dump(), requirement, assets)
        except ValueError as exc:
            issues.append({"code": "motion.font-invalid", "message": str(exc), "severity": "error", "path": path})
    return issues
