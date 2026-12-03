"""Typed scalar input boundary; never coerce numbers from display text."""
from __future__ import annotations

import math
from typing import Any, cast


class SlotValueError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def scalar_value(slot: dict[str, Any], supplied: Any) -> str | int | float | None:
    kind = slot.get("type")
    if kind not in ("text", "dynamicText", "number"):
        raise SlotValueError("unsupported_scalar_slot", "This input is not a supported scalar template slot.")
    if supplied is None:
        if slot.get("required", True):
            raise SlotValueError("number_slot_required" if kind == "number" else "text_slot_required", "Provide this required template input.")
        return None
    value: Any = cast(dict[str, Any], supplied).get("value" if kind == "number" else "text") if isinstance(supplied, dict) else supplied
    if kind == "number":
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise SlotValueError("invalid_number_slot", "Provide a finite numeric value, not text or a boolean.")
        try:
            finite = math.isfinite(value)
        except OverflowError as exc:
            raise SlotValueError("invalid_number_slot", "Number exceeds the renderer's finite numeric range.") from exc
        if not finite:
            raise SlotValueError("invalid_number_slot", "Provide a finite numeric value, not text or a boolean.")
        if value == math.trunc(value) and abs(value) > 2**53 - 1:
            raise SlotValueError("invalid_number_slot", "Integer exceeds the renderer's exact numeric range.")
        for key, outside in (("min", value < slot.get("min", value)), ("max", value > slot.get("max", value))):
            if outside:
                raise SlotValueError("number_capacity_exceeded", f"Number is outside the template's {key} limit.")
    else:
        if not isinstance(value, str) or not value.strip():
            raise SlotValueError("text_slot_required", "Provide nonempty text for this template input.")
        if len(value) > slot.get("maxChars", 100000):
            raise SlotValueError("text_capacity_exceeded", "Text exceeds the authored slot capacity.")
    if slot.get("mustChange"):
        originals = [slot[key] for key in ("sourceText", "demoFallback", "placeholder") if slot.get(key) is not None]
        if not originals:
            raise SlotValueError("invalid_demo_contract", "This template requires replacement but has no recorded placeholder.")
        for original in originals:
            if kind == "number":
                try:
                    unchanged = value == float(original)
                except (ValueError, TypeError, OverflowError):
                    unchanged = False
            else:
                unchanged = isinstance(original, str) and isinstance(value, str) and value.strip() == original.strip()
            if unchanged:
                raise SlotValueError("demo_text_not_adopted" if kind != "number" else "demo_number_not_adopted", "Replace the template's demonstration value with this project's content.")
    return value
