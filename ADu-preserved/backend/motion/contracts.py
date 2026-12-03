"""Versioned Motion contracts and fail-closed build validation.

This module validates preparation state; it does not certify visual quality or
turn upstream release status into App release readiness.
"""
from __future__ import annotations

from copy import deepcopy
from functools import lru_cache
import hashlib
import json
import re
from pathlib import Path
from typing import Any, cast, TypeGuard

from motion.catalog_labels import catalog_slot_labels
from motion.runtime_identity import (DEFAULT_ENGINE_VERSION, RuntimeIdentityError,
                                     RuntimeProfile, runtime_profile, verify_frozen_runtime)
from motion.slot_values import SlotValueError, scalar_value
from motion.media_collections import COLLECTION_KINDS, preparation_contract, validate_collection
from motion.person_tracking import TRACKING_PLATFORM_MESSAGE, tracking_platform_unsupported

ENGINE_BASELINE = runtime_profile().baseline()
SCHEMA_VERSION = 1


class MotionValidationError(ValueError):
    def __init__(self, code: str, message: str, details: Any = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details if details is not None else {}

    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "details": self.details}


def canonical_digest(value: Any) -> str:
    try:
        encoded = json.dumps(value, ensure_ascii=False, sort_keys=True,
                             separators=(",", ":"), allow_nan=False).encode("utf-8")
    except (ValueError, TypeError) as exc:
        raise MotionValidationError("invalid_json", "Motion data must be finite JSON.") from exc
    return hashlib.sha256(encoded).hexdigest()


def plan_engine_profile(plan: dict[str, Any]) -> RuntimeProfile:
    raw = plan.get("package_lock")
    if raw is None:
        # Every supported plan carries a lock; an unlocked plan predates the
        # versioned runtimes and is not opened, converted or upgraded.
        raise MotionValidationError("unsupported_engine", "Unsupported Motion engine version; a trusted App profile is required")
    if not isinstance(raw, dict):
        raise MotionValidationError("package_lock_required", "Engine lock must be an object.")
    lock = cast(dict[str, Any], raw)
    try:
        return runtime_profile(lock.get("engine_version"))
    except RuntimeIdentityError as exc:
        raise MotionValidationError("unsupported_engine", str(exc)) from exc


@lru_cache(maxsize=2)
def _source_catalog(engine_version: str = DEFAULT_ENGINE_VERSION) -> dict[str, Any]:
    try:
        profile = runtime_profile(engine_version)
    except RuntimeIdentityError as exc:
        raise MotionValidationError("unsupported_engine", str(exc)) from exc
    root = Path(__file__).resolve().parents[2]
    # Only App-registered source profiles can supply metadata. Cache this fixed
    # contract snapshot; actual execution independently verifies source again.
    runtime = root / "resources/motion-runtime" / profile.version
    lock = verify_frozen_runtime(runtime, engine_version=profile.version)
    manifests = {f"{package['id']}@{package['version']}": json.loads(
        (runtime / package["path"] / "manifest.json").read_text(encoding="utf-8"))
        for package in lock["packages"]}
    return {"catalog": json.loads((runtime / "references/template-catalog.json").read_text(encoding="utf-8")),
            "manifests": manifests}


def _manifest(source: dict[str, Any], package_id: str, version: str) -> dict[str, Any] | None:
    manifest = source["manifests"].get(f"{package_id}@{version}", source["manifests"].get(package_id))
    return manifest if manifest and manifest.get("version") == version else None


def get_template_catalog(*, engine_version: str = DEFAULT_ENGINE_VERSION,
                         layout: str = "landscape") -> dict[str, Any]:
    source = _source_catalog(engine_version)
    profile = runtime_profile(engine_version)
    if layout not in ("landscape", "portrait"):
        raise MotionValidationError("unsupported_layout", "Select a verified engine layout.")
    templates = []
    for template in source["catalog"]["templates"]:
        styles = []
        for style in template["styles"]:
            declared_layouts = cast(dict[str, Any], style.get("layouts") or {})
            if "layouts" in style and layout not in declared_layouts:
                continue
            layout_definition = cast(dict[str, Any], declared_layouts.get(layout, {}))
            selection = layout_definition.get("selection", style.get("portraitSelection") if layout == "portrait" else style["selection"])
            if not selection:
                continue
            if not isinstance(selection, str) or "@" not in selection:
                raise MotionValidationError("invalid_package_identity", "Catalog needs an explicit package version.")
            package_id, version = selection.split("@", 1)
            manifest = _manifest(source, package_id, version)
            if manifest is None:
                raise MotionValidationError("unknown_package", "Catalog selection is not in the trusted engine's exact packages.")
            manifest_layouts = manifest.get("layouts", {"landscape": {"width": manifest.get("width", 1920), "height": manifest.get("height", 1080)}})
            if layout not in manifest_layouts:
                continue
            groups = []
            for scene in manifest["scenes"]:
                text_slots = deepcopy([slot for slot in scene.get("slots", []) if slot["type"] in ("text", "dynamicText")])
                text_labels = catalog_slot_labels(text_slots)
                for slot in text_slots:
                    slot["label"] = text_labels[slot["id"]]
                media_source = [slot for slot in scene.get("slots", []) if slot["type"] in ("image", "video")]
                media_labels = catalog_slot_labels(media_source)
                media_slots = [
                    {"id": slot["id"], "label": media_labels[slot["id"]],
                     "kind": slot["type"], "required": slot.get("required", True),
                     "aspect": slot.get("aspect"),
                     **({"video_policy": {"rate": slot["playback"].get("rate", 1),
                          "baseline_source_seconds": (slot["playback"]["end"] - slot["playback"]["start"]) * slot["playback"].get("rate", 1),
                          "terminal_hold_seconds": slot["playback"].get("terminalHoldSeconds", 0)}} if slot.get("playback") else {})}
                    for slot in media_source
                ]
                number_slots = deepcopy([slot for slot in scene.get("slots", []) if slot["type"] == "number"])
                number_labels = catalog_slot_labels(number_slots)
                for slot in number_slots:
                    slot["label"] = number_labels[slot["id"]]
                groups.append({
                    "id": scene["id"], "title": scene.get("title", scene["id"]),
                    "slots": media_slots, "text_slots": text_slots, "cues": deepcopy(scene.get("cues", [])),
                    "min_frames": scene.get("minFrames", 1),
                    "max_hold_frames": scene.get("maxHoldFrames", 0),
                    "requires_face_tracking": bool(scene.get("requiresFaceTracking")),
                    **({"number_slots": number_slots} if number_slots else {}),
                    **({"collection_slots": [{"id": slot["id"], "label": catalog_slot_labels([slot])[slot["id"]],
                          "kind": slot["type"], "required": slot.get("required", True),
                          "preparation": preparation_contract(slot, manifest.get("assetDefinitions", {}).get(slot["id"], {}))}
                         for slot in scene.get("slots", []) if slot["type"] in COLLECTION_KINDS]}
                       if any(slot["type"] in COLLECTION_KINDS for slot in scene.get("slots", [])) else {}),
                    **({"unsupported_slot_types": sorted({slot["type"] for slot in scene.get("slots", [])
                         if slot["type"] not in ("talk", "text", "dynamicText", "number", "image", "video")
                         and slot["type"] not in COLLECTION_KINDS})}
                       if any(slot["type"] not in ("talk", "text", "dynamicText", "number", "image", "video")
                              for slot in scene.get("slots", [])) else {}),
                })
            demo_path = style.get("portraitDemo") if layout == "portrait" and style.get("portraitDemo") else style.get("demo")
            styles.append({
                "id": style["id"], "title": style["title"],
                "description": style.get("scope", "完整镜头组；需本期真人素材及逐项验收"),
                "package_id": package_id, "package_version": version,
                "availability": "adapting", "requirements": style.get("requires", []),
                **({"font_requirements": deepcopy(manifest["externalFonts"])} if manifest.get("externalFonts") else {}),
                "groups": groups,
                # Binary demos are not in the source-only runtime. Do not expose
                # a broken URL or silently substitute a Remotion palette tile.
                "demo_status": "not_bundled", "source_demo_path": demo_path,
                "source_demo_id": Path(demo_path).stem if isinstance(demo_path, str) else style["id"],
                "demo_preview_basis": style.get("previewBasis"),
            })
        if styles:
            templates.append({"id": template["id"], "name": template["title"], "styles": styles})
    return {"schema_version": SCHEMA_VERSION, "engine_version": profile.version,
            "engine_baseline": profile.baseline(), "templates": templates,
            "layout": layout, "width": 1920 if layout == "landscape" else 1080,
            "height": 1080 if layout == "landscape" else 1920,
            "runtime": {"available": False, "blockers": [
                "App runtime and real-media film acceptance are not certified."
            ]}}


def resolve_group(package_id: str, version: str, group_id: str, *,
                  engine_version: str = DEFAULT_ENGINE_VERSION, layout: object = None) -> dict[str, Any]:
    if not all(isinstance(cast(object, value), str) for value in (package_id, version, group_id)):
        raise MotionValidationError("invalid_group_identity", "Package, version and group IDs must be strings.")
    manifest = _manifest(_source_catalog(engine_version), package_id, version)
    if not manifest:
        raise MotionValidationError("unknown_package", "Select an exact package in the specified frozen engine.")
    if layout is not None and (not isinstance(layout, str) or layout not in manifest.get("layouts", {"landscape": {}})):
        raise MotionValidationError("unsupported_layout", "This exact package does not provide the selected layout.")
    for group in manifest["scenes"]:
        if group["id"] == group_id:
            return deepcopy(group)
    raise MotionValidationError("unknown_group", "The group is not in the selected frozen package.")


def font_requirements(package_id: str, version: str, *, engine_version: str = DEFAULT_ENGINE_VERSION) -> list[dict[str, Any]]:
    manifest = _manifest(_source_catalog(engine_version), package_id, version)
    if manifest is None:
        raise MotionValidationError("unknown_package", "字体合同不属于当前冻结模板包")
    return deepcopy(manifest.get("externalFonts", []))


def collection_contracts(package_id: str, version: str, group_id: str, *,
                         engine_version: str = DEFAULT_ENGINE_VERSION, layout: object = None) -> dict[str, dict[str, Any]]:
    group = resolve_group(package_id, version, group_id, engine_version=engine_version, layout=layout)
    manifest = _manifest(_source_catalog(engine_version), package_id, version)
    assert manifest is not None
    definitions = manifest.get("assetDefinitions", {})
    return {slot["id"]: preparation_contract(slot, definitions.get(slot["id"], {}))
            for slot in group.get("slots", []) if slot["type"] in COLLECTION_KINDS}


def _integer(value: Any) -> TypeGuard[int]:
    return isinstance(value, int) and not isinstance(value, bool)


def refresh_plan_readiness(report: dict[str, Any]) -> dict[str, Any]:
    """Pending anchors may be auditioned, but never certify an export.

    Only the explicit review state is deferrable. Unknown timing sources,
    fabricated word evidence and every other contract error still block preview.
    Call again after adding media, selection or official timing diagnostics.
    """
    def pending_review(item: dict[str, Any]) -> bool:
        return item.get("code") == "unverified_cue" and (
            item.get("cue_source") == "needs_review" or (
                item.get("cue_source") in ("manual_verified", "aligned")
                and item.get("semantic_review_required") is True))

    report["pending_reviews"] = [item for item in report["issues"] if pending_review(item)]
    report["preview_blockers"] = [item for item in report["issues"] if not pending_review(item)]
    report["valid"] = report["ready_for_build"] = not report["issues"]
    report["ready_for_preview"] = not report["preview_blockers"]
    return report


def validate_film_plan(plan: dict[str, Any], master: dict[str, Any] | None = None) -> dict[str, Any]:
    """Check complete frame coverage, authored-group inputs and whole-film audio.

    Drafts remain saveable. Only this result with no errors is buildable; a
    separate service readiness check must also pass. All frame ranges are
    [start_frame,end_frame), and cue output_frame is already global.
    """
    issues: list[dict[str, Any]] = []
    def issue(code: str, message: str, path: str, **details: Any) -> None:
        issues.append({"code": code, "message": message, "path": path,
                       "severity": "error", **details})
    if not isinstance(plan, dict):
        return refresh_plan_readiness({"issues": [{
            "code": "invalid_plan", "message": "Film plan must be an object.",
            "path": "plan", "severity": "error"}], "coverage": [], "total_frames": 0,
            "actual_recompute_scope": "full_film"})
    if master is not None and not isinstance(master, dict):
        issue("invalid_master", "Narration master must be an object.", "master")
        master = None
    try:
        profile = plan_engine_profile(plan)
    except MotionValidationError as exc:
        issue(exc.code, str(exc), "package_lock"); profile = runtime_profile()
    layout = plan.get("layout", "landscape")
    if layout not in ("landscape", "portrait"):
        issue("unsupported_output", "Layout is not supported by this engine contract.", "layout")
    width, height = (1080, 1920) if layout == "portrait" else (1920, 1080)
    for key, expected in (("fps", 60), ("width", width), ("height", height)):
        if not _integer(plan.get(key)) or plan.get(key) != expected:
            issue("unsupported_output", f"The selected layout requires {key}={expected}.", key)
    total = plan.get("total_frames")
    if not _integer(total) or total <= 0:
        issue("invalid_total_frames", "total_frames must be a positive integer.", "total_frames")
        total = 0
    if not master:
        issue("master_required", "Confirm a narration master before building.", "master")
    else:
        if master.get("fps") != 60 or master.get("total_frames") != total:
            issue("master_duration_mismatch", "Master and film must have exactly the same 60fps frame count.", "master")
        if not master.get("source_asset_id") or not master.get("sha256"):
            issue("master_identity_required", "Master needs an asset identity and content digest.", "master")
        tracking = master.get("tracking")
        if tracking_platform_unsupported(master):
            issue("tracking_platform_unsupported", TRACKING_PLATFORM_MESSAGE, "master.tracking")
        elif not isinstance(tracking, dict) or not tracking.get("sha256"):
            issue("tracking_required", "All first-release groups require a frozen face-tracking artifact.", "master.tracking")
        elif (tracking.get("timebase") != "output_frames" or
              tracking.get("coordinate_space") not in ("normalized", "source_pixels") or
              not tracking.get("subject_id") or tracking.get("total_frames") != total):
            issue("invalid_tracking_contract", "Tracking must name subject, coordinate space and every output frame.", "master.tracking")
    if plan.get("edit_map_review_required"):
        issue("edit_map_review_required", "Review group boundaries and remapped cue anchors after changing clip selection.", "groups")
    groups = plan.get("groups", [])
    if not isinstance(groups, list):
        groups = []
        issue("invalid_groups", "Groups must be an ordered array.", "groups")
    if not groups:
        issue("groups_required", "Choose authored groups covering the whole film.", "groups")
    cursor = 0
    ids: set[str] = set()
    packages: set[tuple[str, str]] = set()
    coverage = []
    master_cues = master.get("cue_ids", []) if master else []
    if not isinstance(master_cues, list) or any(not isinstance(value, str) for value in master_cues):
        issue("invalid_master_cues", "Master cue IDs must be strings.", "master.cue_ids")
        master_cues = []
    known_cue_ids = set(master_cues)
    if master and (not master_cues or len(known_cue_ids) != len(master_cues)):
        issue("invalid_master_cues", "Master requires unique ordered original cue IDs.", "master.cue_ids")
    ranges = master.get("cue_ranges", []) if master else []
    cue_ranges: dict[str, dict[str, Any]] = {}
    if not isinstance(ranges, list):
        ranges = []
    for cue_range in ranges:
        if (not isinstance(cue_range, dict) or not isinstance(cue_range.get("id"), str)
                or not _integer(cue_range.get("start_frame")) or not _integer(cue_range.get("end_frame"))
                or not 0 <= cue_range["start_frame"] < cue_range["end_frame"] <= total):
            issue("invalid_master_cue_range", "Master cue ranges must be nonempty output-frame intervals.", "master.cue_ranges")
            continue
        if cue_range["id"] in cue_ranges:
            issue("duplicate_master_cue_range", "Each original cue must have one output range.", "master.cue_ranges")
        cue_ranges[cue_range["id"]] = cue_range
    if master and set(cue_ranges) != known_cue_ids:
        issue("master_cue_ranges_required", "Every confirmed original cue needs its actual output-frame range.", "master.cue_ranges")
    flattened_cues: list[str] = []
    covered_cues: set[str] = set()
    for i, group in enumerate(groups):
        path = f"groups[{i}]"
        if not isinstance(group, dict):
            issue("invalid_group", "Group must be an object.", path); continue
        group = cast(dict[str, Any], group)
        gid = group.get("id")
        if not isinstance(gid, str) or not gid or gid in ids:
            issue("duplicate_group_identity", "Every group instance needs a unique ID.", path + ".id")
        else:
            ids.add(gid)
        start, end = group.get("start_frame"), group.get("end_frame")
        if not _integer(start) or not _integer(end) or start < 0 or end <= start:
            issue("invalid_group_range", "Group range must be nonempty integer [start,end).", path)
            continue
        if start != cursor:
            issue("coverage_overlap" if start < cursor else "coverage_gap",
                  "Groups must cover the narration once without gaps or duplicate speech.", path,
                  expected_start_frame=cursor, actual_start_frame=start)
        if end > total:
            issue("group_out_of_bounds", "Group extends beyond the narration master.", path)
        cursor = end
        coverage.append({"group_instance_id": gid, "start_frame": start, "end_frame": end})
        package_id = group.get("package_id", "")
        version = group.get("package_version", "")
        if not isinstance(package_id, str) or not isinstance(version, str):
            issue("invalid_package_identity", "Package identity and version must be strings.", path)
            continue
        packages.add((package_id, version))
        try:
            contract = resolve_group(package_id, version, group.get("group_id", ""), engine_version=profile.version, layout=layout)
        except MotionValidationError as exc:
            issue(exc.code, str(exc), path + ".group_id"); continue
        if end - start < contract.get("minFrames", 1):
            issue("group_too_short", "The authored performance cannot fit this duration.", path,
                  min_frames=contract.get("minFrames"))
        source_cues = group.get("source_cue_ids", [])
        if not isinstance(source_cues, list) or not source_cues:
            issue("source_cues_required", "Bind the group to original transcript cue IDs.", path + ".source_cue_ids")
        else:
            for cue_id in source_cues:
                if not isinstance(cue_id, str) or (known_cue_ids and cue_id not in known_cue_ids):
                    issue("unknown_source_cue", "Group refers to an unknown transcript cue.", path + ".source_cue_ids")
                elif cue_id in covered_cues:
                    issue("duplicate_source_cue", "Do not narrate the same source cue in two groups.", path + ".source_cue_ids")
                else:
                    covered_cues.add(cue_id)
                    flattened_cues.append(cue_id)
                    cue_range = cue_ranges.get(cue_id)
                    if cue_range and not (start <= cue_range["start_frame"] and cue_range["end_frame"] <= end):
                        issue("source_cue_outside_group", "Group frames must contain their declared narration cues.", path + ".source_cue_ids", cue_id=cue_id)
        slots = group.get("slots", {})
        if not isinstance(slots, dict):
            issue("invalid_slots", "Slots must be keyed by stable slot ID.", path + ".slots"); slots = {}
        slots = cast(dict[str, Any], slots)
        contract_slots: dict[str, dict[str, Any]] = {slot["id"]: slot for slot in cast(list[dict[str, Any]], contract.get("slots", []))}
        for slot_id in slots:
            if not isinstance(cast(object, slot_id), str):
                issue("invalid_slot_identity", "Slot IDs must be strings.", path + ".slots")
                continue
            if slot_id not in contract_slots:
                issue("unknown_slot", "This slot is not part of the chosen group.", path + ".slots." + slot_id)
        for slot_id, slot in contract_slots.items():
            value = slots.get(slot_id)
            if slot["type"] == "talk":
                continue  # sole presenter comes from NarrationMaster
            if slot["type"] in ("text", "dynamicText", "number"):
                try:
                    scalar_value(slot, value)
                except SlotValueError as exc:
                    issue(exc.code, str(exc), path + ".slots." + slot_id)
            elif slot["type"] in COLLECTION_KINDS:
                if value is None and not slot.get("required", True):
                    continue
                try:
                    media_contract = collection_contracts(package_id, version, group["group_id"], engine_version=profile.version, layout=layout)[slot_id]
                    validate_collection(value, media_contract)
                except ValueError as exc:
                    issue("motion.collection-invalid", str(exc), path + ".slots." + slot_id)
            elif slot["type"] not in ("image", "video"):
                issue("unsupported_slot_type", "This template input requires an implemented typed media preparation route.", path + ".slots." + slot_id, slot_type=slot["type"])
            elif slot.get("required", True) and not (isinstance(value, dict) and value.get("asset_id")):
                issue("media_slot_required", "Bind a project asset to this media slot.", path + ".slots." + slot_id)
        cues = group.get("cues", [])
        if not isinstance(cues, list):
            cues = []
            issue("invalid_cues", "Cues must be an array of global output-frame anchors.", path + ".cues")
        cues_by_id: dict[str, dict[str, Any]] = {}
        declared_cues = {cue["id"]: cue for cue in contract.get("cues", [])}
        for cue in cues:
            if not isinstance(cue, dict):
                issue("invalid_cue", "Cue must be an object.", path + ".cues"); continue
            if not isinstance(cue.get("id"), str) or cue["id"] not in declared_cues:
                issue("unknown_cue", "Cue ID is not declared by the chosen group.", path + ".cues")
                continue
            if cue.get("id") in cues_by_id:
                issue("duplicate_cue", "Cue identity is repeated in this group.", path + ".cues")
            cues_by_id[cue.get("id", "")] = cue
            frame = cue.get("output_frame")
            if not _integer(frame) or not start <= frame < end:
                issue("cue_out_of_bounds", "Cue must use a global output frame inside this group's display range.", path + ".cues")
            # A verified frame/word is not semantic approval. Imported authored
            # plans may retain an explicit request to audition the speech match.
            if cue.get("source") not in ("manual_verified", "aligned") or cue.get("semantic_review_required") is True:
                issue("unverified_cue", "Use aligned word timing or an explicitly verified manual anchor.", path + ".cues",
                      cue_source=cue.get("source"), cue_id=cue["id"], output_frame=frame,
                      group_instance_id=group.get("id"), semantic_review_required=cue.get("semantic_review_required") is True)
            if cue.get("source") == "aligned" and not cue.get("word_id"):
                issue("cue_word_required", "Aligned cues must refer to an actual aligned word.", path + ".cues")
            elif cue.get("source") == "aligned":
                words = (master or {}).get("word_timestamps", [])
                matches = [word for word in words if isinstance(word, dict) and word.get("id") == cue["word_id"]] if isinstance(words, list) else []
                word = matches[0] if len(matches) == 1 else None
                if (not word or word.get("status") != "mapped" or word.get("timing_source") not in ("asr", "legacy_asr")
                        or word.get("source_cue_id") not in group.get("source_cue_ids", [])
                        or not _integer(word.get("output_start_frame")) or not _integer(word.get("output_end_frame"))
                        or not start <= word["output_start_frame"] < word["output_end_frame"] <= end
                        or frame != word["output_start_frame"]):
                    issue("aligned_word_mismatch", "The word must be unique, current, retained by this group and anchored at its actual output start frame.", path + ".cues")
        for cue in contract.get("cues", []):
            if cue.get("required") and cue["id"] not in cues_by_id:
                issue("cue_required", f"Add required cue {cue['id']}.", path + ".cues")
    if cursor != total:
        issue("incomplete_coverage", "The final group must end at the master frame count.", "groups")
    if len(packages) > 1:
        issue("cross_package_not_supported", "First release builds one frozen package per film.", "groups")
    if master_cues and flattened_cues != master_cues:
        issue("source_order_mismatch", "Group content order must match the confirmed narration master; rebuild the master to reorder speech.", "groups")
    if known_cue_ids - covered_cues:
        issue("uncovered_source_cues", "The plan omits original transcript content.", "groups",
              cue_ids=sorted(known_cue_ids - covered_cues))
    lock = plan.get("package_lock")
    if not isinstance(lock, dict) or lock.get("engine_commit") != profile.commit:
        issue("package_lock_required", "Lock the exact selected engine revision.", "package_lock")
    continuity = plan.get("continuity", [])
    if not isinstance(continuity, list):
        continuity = []
    pairs = {}
    for entry in continuity:
        if (not isinstance(entry, dict) or not isinstance(entry.get("from_group_id"), str)
                or not isinstance(entry.get("to_group_id"), str)):
            issue("invalid_continuity", "Continuity endpoints must be group IDs.", "continuity")
            continue
        key = (entry["from_group_id"], entry["to_group_id"])
        if key in pairs:
            issue("duplicate_continuity", "Each group handoff must have one intent.", "continuity")
        pairs[key] = entry
    for left, right in zip(groups, groups[1:]):
        if not isinstance(left, dict) or not isinstance(right, dict):
            continue
        if not isinstance(left.get("id"), str) or not isinstance(right.get("id"), str):
            continue
        edge = pairs.get((left["id"], right["id"]))
        if not edge or edge.get("kind") not in ("continuous", "cut", "turn", "chapter"):
            issue("continuity_required", "Describe each actual neighboring group handoff.", "continuity")
        elif not edge.get("visual_intent") or not edge.get("audio_intent"):
            issue("continuity_intent_required", "Record visual and audio handoff intent.", "continuity")
    _validate_audio(plan.get("audio_plan"), master, total, ids, issue)
    # Drafts may omit required fonts until the plan has been saved and inputs
    # can be bound. Supplied bindings must already follow the frozen contract.
    if "external_font_bindings" in plan:
        from motion.fonts import font_issues
        try:
            issues.extend(font_issues(plan))
        except ValueError as exc:
            issue("motion.font-invalid", str(exc), "external_font_bindings")
    return refresh_plan_readiness({"issues": issues,
            "coverage": coverage, "total_frames": total,
            "actual_recompute_scope": "full_film"})


def _validate_audio(audio: Any, master: dict[str, Any] | None, total: int,
                    group_ids: set[str], issue: Any) -> None:
    if not isinstance(audio, dict):
        issue("audio_plan_required", "Build one whole-film audio plan.", "audio_plan"); return
    if audio.get("policy") != "template_first" or audio.get("mixer_count") != 1:
        issue("invalid_audio_policy", "Use template-first sound and exactly one final mixer.", "audio_plan")
    narration = audio.get("narration", {})
    if not isinstance(narration, dict) or not master or narration.get("asset_id") != master.get("source_asset_id"):
        issue("narration_identity_mismatch", "Audio must use the single narration master.", "audio_plan.narration")
    seen: set[str] = set()
    events = audio.get("events", [])
    if not isinstance(events, list):
        issue("invalid_audio_events", "Audio events must be an array.", "audio_plan.events"); return
    from .sfx import overrides
    try:
        for override in overrides(audio):
            if override["group_instance_id"] not in group_ids:
                issue("unknown_sfx_group", "先恢复将被移除分镜的单音效默认设置。", "audio_plan.sfx_overrides")
    except ValueError as exc:
        issue("invalid_sfx_overrides", str(exc), "audio_plan.sfx_overrides")
    for event in events:
        if not isinstance(event, dict):
            issue("invalid_audio_event", "Audio event must be an object.", "audio_plan.events"); continue
        event_id = event.get("id")
        if not isinstance(event_id, str) or not event_id or event_id in seen:
            issue("duplicate_audio_event", "Every source sound instance needs a unique ID.", "audio_plan.events")
        else:
            seen.add(event_id)
        if event.get("origin") not in ("template", "user_adopted"):
            issue("unapproved_audio_event", "Old automatic sound matching cannot inject events.", "audio_plan.events")
        if not isinstance(event.get("group_instance_id"), str) or event["group_instance_id"] not in group_ids:
            issue("unknown_audio_group", "Sound must reference a stable group instance.", "audio_plan.events")
        start, length = event.get("start_frame"), event.get("duration_frames")
        if not _integer(start) or not _integer(length) or length <= 0:
            issue("invalid_audio_range", "Sound timing must use integer output frames.", "audio_plan.events")
        elif (start < 0 or start + length > total) and event.get("boundary_policy") != "explicit_trim":
            issue("audio_tail_out_of_bounds", "Explicitly decide how to handle the film-start lead or film-end tail.", "audio_plan.events")
        if not event.get("asset_id"):
            issue("audio_asset_required", "Freeze the actual required sound resource.", "audio_plan.events")


def cues_to_upstream(group: dict[str, Any]) -> dict[str, dict[str, int]]:
    """Exactly one conversion boundary; output frames are already absolute.

    Do not add group.start_frame here. Upstream `frame` accepts a global frame.
    """
    return {cue["id"]: {"frame": cue["output_frame"]} for cue in group.get("cues", [])}


def invalidation_for(change: str, *, group_id: str | None = None,
                     has_adopted_source_audio: bool = False) -> dict[str, Any]:
    rules = {
        "display_text": ["visual", "adjacent_continuity"],
        "subtitle_text": ["alignment", "cues", "visual", "adjacent_continuity"],
        "edit_map": ["master", "tracking", "alignment", "cues", "visual", "audio", "continuity"],
        "narration": ["master", "tracking", "alignment", "cues", "visual", "audio", "continuity"],
        "group_order": ["master", "tracking", "alignment", "cues", "visual", "audio", "continuity"],
        "media_binding": ["visual", "adjacent_continuity"],
        "music": ["audio", "final_encode"],
    }
    if change not in rules:
        raise MotionValidationError("unknown_change", "Unknown Motion change category.")
    logical = list(rules[change])
    if change == "media_binding" and has_adopted_source_audio:
        logical.extend(["audio", "final_encode"])
    return {"change": change, "group_id": group_id, "invalidates": logical,
            "actual_visual_recompute": "full_film" if "visual" in logical else "none",
            "requires_asr": False, "requires_tts": False}
