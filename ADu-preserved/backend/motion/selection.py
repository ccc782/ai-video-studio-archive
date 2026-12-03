"""Project intent and persisted plan identity, independent of build readiness."""
from __future__ import annotations

from typing import Any, cast

from .contracts import get_template_catalog, plan_engine_profile, resolve_group
from .runtime_identity import RuntimeProfile, runtime_profile


def selection_profile(value: object) -> RuntimeProfile:
    if value is None:
        return runtime_profile()
    if not isinstance(value, dict):
        raise ValueError("Motion template selection must be an object")
    return runtime_profile(cast(dict[str, Any], value).get("engine_version"))


def validate_selection(value: dict[str, Any]) -> None:
    fields = {"template_id", "style_id", "package_id", "package_version",
              "engine_version", "selection_source", "layout"}
    if set(value) - fields:
        raise ValueError("template selection cannot supply runtime paths or other undeclared fields")
    profile = selection_profile(value)
    layout = value.get("layout", "landscape")
    if not isinstance(layout, str):
        raise ValueError("Motion layout must be a string")
    if value.get("selection_source", "user") != "user":
        raise ValueError("template selection requires explicit user intent")
    for template in get_template_catalog(engine_version=profile.version, layout=layout)["templates"]:
        for style in template["styles"]:
            if (template["id"] == value.get("template_id") and style["id"] == value.get("style_id")
                    and style["package_id"] == value.get("package_id")
                    and style["package_version"] == value.get("package_version")):
                return
    raise ValueError("template/style selection does not match the exact engine and layout catalog")


def plan_group_contract(plan: dict[str, Any], group: dict[str, Any]) -> dict[str, Any]:
    # A newly saved style intent must never reinterpret existing group slots.
    profile = plan_engine_profile(plan)
    return resolve_group(group["package_id"], group["package_version"], group["group_id"],
                         engine_version=profile.version, layout=plan.get("layout", "landscape"))


def snapshot_profile(snapshot: dict[str, Any]) -> RuntimeProfile:
    """Executable identity comes from the saved plan, with no choice relabelling."""
    selection = snapshot.get("template_selection")
    selected = selection_profile(selection)
    raw_plan = snapshot.get("film_plan")
    if raw_plan is None:
        return selected
    if not isinstance(raw_plan, dict):
        raise ValueError("Motion plan must be an object")
    plan = cast(dict[str, Any], raw_plan)
    profile = plan_engine_profile(plan)
    lock = cast(dict[str, Any], plan.get("package_lock") or {})
    commit = lock.get("engine_commit")
    if commit != profile.commit:
        raise ValueError("Motion plan commit does not match the registered engine")
    if selection is not None:
        choice = cast(dict[str, Any], selection)
        if profile.version != selected.version or plan.get("layout", "landscape") != choice.get("layout", "landscape"):
            raise ValueError("Motion selection and saved plan engine/layout differ")
    return profile
