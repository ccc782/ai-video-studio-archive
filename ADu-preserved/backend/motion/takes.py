"""Compare and explicitly reuse sealed whole-film builds, never a second history store."""
from __future__ import annotations

import copy
import hashlib
import json
import re
import time
from dataclasses import asdict, replace
from pathlib import Path
from typing import Any, Callable, Literal, cast

from motion.build import build_identity, file_sha256, project_relative_file, verify_sealed_dependencies
from motion.contracts import canonical_digest, get_template_catalog, plan_engine_profile, validate_film_plan
from motion.selection import plan_group_contract, selection_profile, snapshot_profile
from motion.editmap import canonical_edit_map, remap_subtitles
from motion.media_edit import validate_binding
from motion.media_collections import binding_asset_ids, collection_issues, COLLECTION_KINDS
from motion.fonts import font_asset_ids, font_issues
from motion.sfx import overrides, sound_shape
from services.motion_template_service.mixer import effective_settings
from state.motion_state import MotionAsset, MotionProject, content_fingerprint, project_from_dict
from state.production_run_state import register_artifact


class TakeIntegrityError(ValueError):
    pass


CONTENT_FIELDS = ("title", "objective", "entry_mode", "script_preparation", "speech_preparation",
                  "references", "reference_intents", "source", "subtitle", "edit_map", "narration_master",
                  "template_selection", "film_plan", "audio_settings")


def _read_json(path: Path, root: Path, limit: int = 64 * 1024 * 1024) -> tuple[dict[str, Any], str]:
    if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(root.resolve()) or path.stat().st_size > limit:
        raise TakeIntegrityError("版本证据缺失、越界或超过容量")
    raw = path.read_bytes()
    result = json.loads(raw)
    if not isinstance(result, dict): raise TakeIntegrityError("版本证据格式无效")
    return cast(dict[str, Any], result), hashlib.sha256(raw).hexdigest()


def _attempt(owner: Any, project: MotionProject, run_id: str) -> tuple[dict[str, Any], Path]:
    build: dict[str, Any] | None = next((b for b in project.builds if b.get("run_id") == run_id), None)
    if (not re.fullmatch(r"[A-Za-z0-9_-]{1,160}", run_id) or not build or build.get("status") != "done"
            or build.get("operation", "build") != "build" or not cast(dict[str, Any], build.get("result") or {}).get("output_asset_id")):
        raise ValueError("请选择已经完成并保存整片 MP4 的制作版本")
    path = owner._dir(project.project_id) / "builds" / run_id / "attempt-1"
    if path.resolve() != path:
        raise TakeIntegrityError("版本目录包含链接或已经移动")
    return build, path


def _asset(owner: Any, project: MotionProject, asset_id: str, expected: str, kind: str | None = None) -> MotionAsset:
    asset = next((a for a in [*project.assets, *([project.source] if project.source else [])] if a.asset_id == asset_id), None)
    if not asset or asset.sha256 != expected or (kind and asset.kind != kind):
        raise TakeIntegrityError("版本素材未登记或身份已改变")
    root = owner._dir(project.project_id)
    original = Path(asset.path)
    relative = original.relative_to(root).as_posix() if original.is_absolute() else original.as_posix()
    path = project_relative_file(root, relative)
    if path.stat().st_size != asset.size_bytes or file_sha256(path) != expected:
        raise TakeIntegrityError("版本素材内容已改变，不能播放或采用")
    return asset


def verify_take(owner: Any, project: MotionProject, run_id: str) -> dict[str, Any]:
    build, attempt = _attempt(owner, project, run_id)
    result = build["result"]
    raw, snapshot_sha = _read_json(attempt / "snapshot.json", attempt)
    if build.get("snapshot_sha256") and build["snapshot_sha256"] != snapshot_sha:
        raise TakeIntegrityError("制作输入快照摘要不符")
    snapshot = project_from_dict(raw)
    if snapshot.revision != build.get("base_revision") or content_fingerprint(snapshot) != build.get("input_fingerprint"):
        raise TakeIntegrityError("制作输入快照与原版本内容指纹不符")
    if not build.get("imported_history") and snapshot.project_id != project.project_id:
        raise TakeIntegrityError("制作输入快照属于另一工程")
    manifest, _ = _read_json(attempt / "input-manifest.json", attempt)
    baseline = snapshot_profile(raw).baseline()
    if manifest.get("engine_baseline") != baseline:
        raise TakeIntegrityError("版本采用的模板引擎与当前冻结合同不同")
    if result.get("engine_baseline") != baseline:
        raise TakeIntegrityError("版本制作回执与保存编排的引擎不一致")
    verify_sealed_dependencies(attempt / "inputs", manifest)
    if result.get("build_identity") != build_identity(raw, manifest["closure_sha256"]):
        raise TakeIntegrityError("输入依赖封存与制作版本身份不一致")
    generated, generated_sha = _read_json(attempt / "generated-dependencies.json", attempt)
    if (generated_sha != result.get("generated_manifest_sha256")
            or canonical_digest(generated.get("files")) != generated.get("closure_sha256")):
        raise TakeIntegrityError("版本生成资源清单已改变")
    output = _asset(owner, project, result["output_asset_id"], result.get("output_sha256", ""), "render")
    mix = _asset(owner, project, result.get("mixed_audio_asset_id", ""), result.get("mixed_audio_sha256", ""), "mixed_audio")
    # Attest the attempt's own files too: content-addressed registration may
    # legitimately point to byte-identical assets from an earlier attempt.
    for path, asset in ((attempt / "film.mp4", output), (attempt / "project" / "mix.wav", mix)):
        relative = path.relative_to(attempt).as_posix()
        actual = project_relative_file(attempt, relative)
        if actual.stat().st_size != asset.size_bytes or file_sha256(actual) != asset.sha256:
            raise TakeIntegrityError("历史版本自己的成片或最终混音已改变")
    if result.get("fps") != 60 or type(result.get("total_frames")) is not int or result["total_frames"] <= 0:
        raise TakeIntegrityError("完整版本缺少有效时钟")
    catalog, catalog_sha = _read_json(attempt / "project" / "sfx-catalog.json", attempt, 4 * 1024 * 1024)
    if catalog_sha != result.get("sfx_catalog_sha256") or catalog.get("shape_sha256") != sound_shape(asdict(snapshot)):
        raise TakeIntegrityError("版本的动作音效清单已变化")
    return {"catalog": catalog, "build": build, "snapshot": snapshot, "raw": raw, "attempt": attempt, "dependencies": manifest,
            "output": output, "mix": mix, "snapshot_sha256": snapshot_sha}


def _clock(project: MotionProject) -> dict[str, Any]:
    return {"source": {k: asdict(project.source).get(k) for k in ("asset_id", "sha256", "duration_ms")} if project.source else None,
            "subtitle": project.subtitle, "edit_map": project.edit_map, "narration_master": project.narration_master}


def _restore_blockers(current: MotionProject, verified: dict[str, Any], *, restore_content: bool = False) -> list[str]:
    old: MotionProject = verified["snapshot"]
    build = verified["build"]
    problems: list[str] = []
    if current.executable_trust != "local" or build.get("imported_history"):
        problems.append("导入历史仅供离线审阅；请在本机重新制备后采用")
    if not restore_content and _clock(current) != _clock(old):
        problems.append("主视频、已确认台词、精剪或主轨已改变，不能仅采用旧版编排；请先审阅完整内容恢复")
    if not restore_content and (not current.subtitle or not current.subtitle.get("confirmed") or not current.narration_master):
        problems.append("请先确认当前台词与主轨")
    previous = {g["id"]: g for g in (old.film_plan or {}).get("groups", [])}
    locked = [g for g in (current.film_plan or {}).get("groups", []) if g.get("locked")]
    if restore_content and locked and _clock(current) != _clock(old):
        problems.append("当前锁定分镜依赖当前台词与主轨，不能恢复另一条主轨")
    for group in locked:
        target = previous.get(group["id"])
        if target is None or {k:v for k,v in target.items() if k != "locked"} != {k:v for k,v in group.items() if k != "locked"}:
            problems.append(f"当前锁定分镜 {group['id']} 与所选版本不同")
    if locked and (current.audio_settings != old.audio_settings or (current.film_plan or {}).get("audio_plan") != (old.film_plan or {}).get("audio_plan")):
        problems.append("当前存在锁定分镜，不能恢复会改变其声音的整片配方")
    return problems


def _facts(project: MotionProject, generated_ids: set[str] | None = None) -> dict[str, Any]:
    source = project.source
    selection = project.template_selection or {}
    style_title = next((style["title"] for template in get_template_catalog(engine_version=selection_profile(project.template_selection).version,
                        layout=selection.get("layout", "landscape"))["templates"] for style in template["styles"]
                        if style["package_id"] == selection.get("package_id") and style["package_version"] == selection.get("package_version")), "已保存风格")
    groups: list[dict[str, Any]] = (project.film_plan or {}).get("groups", [])
    generated = generated_ids if generated_ids is not None else {
        asset["asset_id"] for build in project.builds
        for asset in cast(list[dict[str, Any]], cast(dict[str, Any], build.get("result") or {}).get("assets", []))}
    plan = project.film_plan or {}
    group_titles = {group["id"]: plan_group_contract(plan, group)["title"] for group in groups}
    return {"style_title": style_title, "group_titles": group_titles,
            "assets": [{"asset_id": asset.asset_id, "filename": asset.filename, "kind": asset.kind,
                        "duration_ms": asset.duration_ms} for asset in project.assets if asset.asset_id not in generated],
            "title": project.title, "objective": project.objective, "entry_mode": project.entry_mode,
            "speech_preparation": project.speech_preparation,
            "script_preparation": project.script_preparation, "references": project.references,
            "source": {"filename": source.filename, "asset_id": source.asset_id, "sha256": source.sha256, "duration_ms": source.duration_ms} if source else None,
            "subtitle": {k:(project.subtitle or {}).get(k) for k in ("confirmed", "cues", "raw_sha256", "timebase")},
            "edit_map": project.edit_map, "master": {k:(project.narration_master or {}).get(k) for k in ("sha256", "total_frames", "fps", "cue_ids")},
            "template_selection": project.template_selection,
            "engine_baseline": plan_engine_profile(plan).baseline(), "layout": plan.get("layout", "landscape"),
            "groups": (project.film_plan or {}).get("groups", []), "continuity": (project.film_plan or {}).get("continuity", []),
            "audio_plan": (project.film_plan or {}).get("audio_plan"), "audio_settings": project.audio_settings}


def describe(owner: Any, project: MotionProject, run_id: str) -> dict[str, Any]:
    build, _ = _attempt(owner, project, run_id)
    base = {"run_id": run_id, "base_revision": build.get("base_revision"), "finished_at": build.get("finished_at"),
            "input_fingerprint": build.get("input_fingerprint"), "imported_history": bool(build.get("imported_history"))}
    try:
        verified = verify_take(owner, project, run_id)
        snapshot = verified["snapshot"]
        output, mix = verified["output"], verified["mix"]
        # Compare both inventories using the same known output classification.
        # Restored provenance alone must not look like a user changed materials.
        generated_ids = {asset["asset_id"] for entry in project.builds
                         for asset in cast(list[dict[str, Any]], cast(dict[str, Any], entry.get("result") or {}).get("assets", []))}
        return {**base, "verified": True, "facts": _facts(snapshot, generated_ids), "restore_blockers": _restore_blockers(project, verified),
                "text_restore_blockers": [b for b in _restore_blockers(project, verified) if not b.startswith("当前锁定分镜") and not b.startswith("当前存在锁定分镜")],
                "content_restore_blockers": _restore_blockers(project, verified, restore_content=True),
                "content_restore_changes": ["master" if key == "narration_master" else "groups" if key == "film_plan" else key
                                            for key in CONTENT_FIELDS if getattr(project, key) != getattr(snapshot, key)],
                "media": {"asset_id": output.asset_id, "sha256": output.sha256, "size_bytes": output.size_bytes,
                          "total_frames": build["result"]["total_frames"], "fps": 60, "mixed_audio_sha256": mix.sha256},
                "integrity_scope": "snapshot, consumed input closure, generated manifest, encoded MP4 and final mix",
                "sound_events": [{"group_instance_id": event.get("group_instance_id"), "start_frame": event.get("start_frame"),
                                  "event_id": event.get("event_id")} for event in verified["catalog"].get("events", [])],
                "input_dependencies": [{"asset_id": row["id"], "role": row["role"], "sha256": row["sha256"], "size_bytes": row["bytes"]} for row in verified["dependencies"]["dependencies"]],
                "quality_status": build["result"].get("quality_status", "requires-viewing-and-listening")}
    except (ValueError, KeyError, OSError, TypeError) as exc:
        return {**base, "verified": False, "error": str(exc), "restore_blockers": ["版本完整性尚未通过，不能播放或采用"],
                "content_restore_blockers": ["版本完整性尚未通过，不能恢复内容"]}


def compare(owner: Any, project_id: str, base_revision: int, left_run_id: str, right_run_id: str) -> dict[str, Any]:
    if left_run_id == right_run_id: raise ValueError("请选择两份不同的完整制作版本")
    project: MotionProject = owner.get(project_id); owner._check_revision(project, base_revision)
    left, right = describe(owner, project, left_run_id), describe(owner, project, right_run_id)
    changes: list[str] = []
    if left["verified"] and right["verified"]:
        for key in left["facts"]:
            if left["facts"][key] != right["facts"][key]: changes.append(key)
    with owner._lock: owner._check_revision(owner._require(project_id), base_revision)
    return {"project_id": project_id, "observed_revision": base_revision, "left": left, "right": right, "changed_sections": changes}


def media(owner: Any, project_id: str, run_id: str) -> Path:
    project: MotionProject = owner.get(project_id)
    verified = verify_take(owner, project, run_id)
    return Path(verified["output"].path)


def _validate_live_dependencies(owner: Any, project: MotionProject, verified: dict[str, Any]) -> None:
    for record in verified["dependencies"]["dependencies"]:
        _asset(owner, project, record["id"], record["sha256"])


def _validate_restored_clock(owner: Any, candidate: MotionProject) -> None:
    """Restore an attested clock as a unit, never relabel the current master."""
    from motion.tracking_review import require_review_metadata, validate_receipt
    source, subtitle, master = candidate.source, candidate.subtitle or {}, candidate.narration_master or {}
    if (source is None or not subtitle.get("valid") or not subtitle.get("confirmed") or subtitle.get("timebase") != "source"
            or subtitle.get("source_asset_id") != source.asset_id or master.get("source_asset_id") != source.asset_id
            or master.get("source_sha256") != source.sha256 or master.get("fps") != 60):
        raise TakeIntegrityError("旧版主视频、确认台词和主轨身份不一致，不能恢复")
    source_frames = master.get("source_total_frames") or ((source.duration_ms or 0) * 60 + 999) // 1000
    spans = canonical_edit_map(candidate.edit_map, source_frames)
    prepared = canonical_edit_map(master.get("edit_map") or [], source_frames)
    if spans != prepared or spans[-1]["output_end_frame"] != master.get("total_frames"):
        raise TakeIntegrityError("旧版精剪与已制备主轨不一致，不能恢复")
    owner._validate_cues(subtitle.get("cues") or [], source.duration_ms)
    mapped = remap_subtitles(subtitle["cues"], spans, source_frames)
    if ([cue["id"] for cue in mapped["cues"]] != master.get("cue_ids") or mapped["cue_ranges"] != master.get("cue_ranges")
            or (master.get("subtitle_cues") is not None and mapped["cues"] != master["subtitle_cues"])):
        raise TakeIntegrityError("旧版台词与主轨的输出时间不一致，不能恢复")
    reference = require_review_metadata(master)
    receipt = _asset(owner, candidate, reference["asset_id"], reference["sha256"])
    raw, _ = _read_json(Path(receipt.path), owner._dir(candidate.project_id), 4 * 1024 * 1024)
    validate_receipt(raw, master)


def _validate_plan(owner: Any, project: MotionProject) -> None:
    owner._validate_selection(project.template_selection or {})
    plan = project.film_plan or {}
    profile = snapshot_profile(asdict(project))
    result = validate_film_plan(plan, project.narration_master)
    if not result["valid"]:
        raise ValueError("采用后的编排不满足当前合同：" + "; ".join(row["message"] for row in result["issues"]))
    selection = project.template_selection or {}
    if any(g["package_id"] != selection.get("package_id") or g["package_version"] != selection.get("package_version") for g in plan["groups"]):
        raise ValueError("版本分镜与所选风格身份不一致")
    effective_settings(project.audio_settings)
    timing_method: Callable[[dict[str, Any]], dict[str, Any]] | None = getattr(owner.runtime_for_engine(profile.version), "validate_timing", None)
    if not callable(timing_method):
        raise ValueError("模板动作检查服务尚未就绪，暂不能采用版本")
    timing = timing_method(plan)
    if not timing.get("valid"):
        raise ValueError("采用后的模板动作窗口检查未通过")
    assets = {a.asset_id:a for a in project.assets}
    registered = {identity: asdict(asset) for identity, asset in assets.items()}
    if project.source:
        registered[project.source.asset_id] = asdict(project.source)
    problems = collection_issues(plan, registered)
    problems.extend(font_issues(plan, registered, require_all=True))
    if problems:
        raise ValueError("采用版本的素材集合无效：" + "; ".join(row["message"] for row in problems))
    for group in plan["groups"]:
        for slot in group["slots"].values():
            if isinstance(slot, dict) and cast(dict[str, Any], slot).get("kind") in COLLECTION_KINDS:
                continue
            if isinstance(slot, dict) and cast(dict[str, Any], slot).get("asset_id"):
                binding = cast(dict[str, Any], slot)
                asset = assets.get(binding["asset_id"])
                if asset is None: raise ValueError("分镜引用的素材已不存在")
                validate_binding(binding, asset_id=asset.asset_id, kind=asset.kind, duration_ms=asset.duration_ms)



def _reconcile_bindings(current: MotionProject, candidate: MotionProject) -> None:
    """Keep the existing binding CAS ledger aligned with changed media slots."""
    def slots(project: MotionProject) -> dict[tuple[str, str], dict[str, Any]]:
        result: dict[tuple[str, str], dict[str, Any]] = {}
        for group in (project.film_plan or {}).get("groups", []):
            for key, value in group["slots"].items():
                if isinstance(value, dict) and binding_asset_ids(cast(dict[str, Any], value)):
                    result[(group["id"], key)] = cast(dict[str, Any], value)
        return result
    before, after = slots(current), slots(candidate)
    for identity in set(before) | set(after):
        if before.get(identity) == after.get(identity):
            continue
        existing = next((row for row in candidate.bindings if (row["group_instance_id"], row["slot_id"]) == identity), None)
        if existing:
            candidate.bindings.remove(existing)
        value = after.get(identity)
        if value:
            candidate.bindings.append({"group_instance_id": identity[0], "slot_id": identity[1],
                **({"kind": value["kind"], "asset_ids": binding_asset_ids(value)} if value.get("kind") in COLLECTION_KINDS else {"asset_id": value["asset_id"]}),
                "revision": (existing or {}).get("revision", 0) + 1,
                "include_source_audio": bool(value.get("original_audio_enabled"))})


def restore(owner: Any, project_id: str, base_revision: int, run_id: str, source_action_id: str,
            mode: Literal["full", "group-text", "full-content"], group_id: str | None = None) -> MotionProject:
    from handlers.motion_handler import MotionConflictError
    if not source_action_id.strip() or len(source_action_id) > 200: raise ValueError("采用版本需要有效操作 ID")
    if mode not in ("full", "group-text", "full-content") or (mode == "group-text") != bool(group_id): raise ValueError("无效的版本采用范围")
    request = {"run_id": run_id, "mode": mode, "group_id": group_id}
    project: MotionProject = owner.get(project_id)
    previous = next((receipt for build in project.builds for receipt in build.get("take_adoptions", [])
                     if receipt["source_action_id"] == source_action_id), None)
    if previous:
        if previous["request"] != request or previous["output_fingerprint"] != content_fingerprint(project):
            raise MotionConflictError("采用版本的操作身份或当前内容已改变")
        return project
    if any(b.get("source_action_id") == source_action_id for b in project.builds): raise MotionConflictError("操作 ID 已用于另一项任务")
    owner._check_revision(project, base_revision)
    if any(b.get("status") in ("pending", "running") for b in project.builds): raise MotionConflictError("请等待当前任务完成后采用历史版本")
    verified = verify_take(owner, project, run_id)
    old: MotionProject = verified["snapshot"]
    blockers = _restore_blockers(project, verified, restore_content=mode == "full-content")
    if mode == "group-text":
        # A text-only edit does not restore the older source, audio or plan.
        blockers = [b for b in blockers if not b.startswith("当前锁定分镜") and not b.startswith("当前存在锁定分镜")]
    if blockers: raise MotionConflictError("；".join(blockers))
    candidate = copy.deepcopy(project)
    if mode in ("full", "full-content"):
        _validate_live_dependencies(owner, project, verified)
        for field in CONTENT_FIELDS if mode == "full-content" else ("template_selection", "film_plan", "audio_settings"):
            setattr(candidate, field, copy.deepcopy(getattr(old, field)))
        if mode == "full-content":
            _validate_restored_clock(owner, candidate)
        current_groups = {g["id"]:g for g in (project.film_plan or {}).get("groups", [])}
        for group in (candidate.film_plan or {}).get("groups", []):
            if group["id"] in current_groups:
                if "locked" in current_groups[group["id"]]: group["locked"] = current_groups[group["id"]]["locked"]
                else: group.pop("locked", None)
        # A previous full render attests the exact authored event identity.
        catalog = verified["catalog"]
        events = {e["event_id"]:e for e in catalog.get("events", [])}
        for row in overrides((candidate.film_plan or {}).get("audio_plan") or {}):
            if row["event_id"] not in events or row["source_cue_sha256"] != events[row["event_id"]]["source_cue_sha256"]:
                raise TakeIntegrityError("版本单音效不再属于对应模板动作")
    else:
        if not candidate.film_plan: raise ValueError("当前工程没有可恢复文字的分镜")
        target = next((g for g in candidate.film_plan["groups"] if g["id"] == group_id), None)
        origin = next((g for g in (old.film_plan or {}).get("groups", []) if g["id"] == group_id), None)
        if not target or not origin or target.get("locked"): raise MotionConflictError("分镜不存在或已锁定，不能采用旧文字")
        if any(target.get(k) != origin.get(k) for k in ("group_id", "package_id", "package_version", "source_cue_ids")):
            raise MotionConflictError("分镜组型或对应台词已改变，不能直接恢复旧文字")
        if (plan_engine_profile(candidate.film_plan).version != plan_engine_profile(old.film_plan or {}).version
                or candidate.film_plan.get("layout", "landscape") != (old.film_plan or {}).get("layout", "landscape")):
            raise MotionConflictError("分镜版本或版式已改变，不能直接恢复旧文字")
        contract = plan_group_contract(candidate.film_plan, target)
        for slot in contract["slots"]:
            if slot["type"] not in ("text", "dynamicText"): continue
            identity = slot["id"]
            if identity in origin["slots"]: target["slots"][identity] = copy.deepcopy(origin["slots"][identity])
            else: target["slots"].pop(identity, None)
    if mode in ("full", "full-content"):
        _reconcile_bindings(project, candidate)
    _validate_plan(owner, candidate)
    used: set[str] = set()
    if candidate.source: used.add(candidate.source.asset_id)
    master: dict[str, Any] = candidate.narration_master or {}
    tracking: dict[str, Any] = master.get("tracking") or {}
    review: dict[str, Any] = tracking.get("review_receipt") or {}
    used.update(value for value in (master.get("asset_id"), tracking.get("asset_id"), review.get("asset_id"),
        (candidate.subtitle or {}).get("asset_id"), (candidate.film_plan or {}).get("mono_font_asset_id")) if isinstance(value, str) and value)
    used.update(word["evidence_asset_id"] for word in master.get("word_timestamps", []) if word.get("status") == "mapped" and word.get("evidence_asset_id"))
    used.update(font_asset_ids(candidate.film_plan or {}))
    for group in (candidate.film_plan or {}).get("groups", []):
        for slot in group["slots"].values():
            used.update(binding_asset_ids(slot))
    used.update(row["options"]["asset_id"] for row in overrides((candidate.film_plan or {}).get("audio_plan") or {}) if row["options"]["mode"] == "replace")
    if mode == "full-content":
        used.update(row["asset_id"] for row in candidate.references)
        speech = candidate.speech_preparation or {}
        used.update(speech[key] for key in ("audio_asset_id", "evidence_asset_id") if speech.get(key))
    registered = {a.asset_id:a for a in [*candidate.assets, *([candidate.source] if candidate.source else [])]}
    for identity in used:
        if identity not in registered: raise TakeIntegrityError("当前制作依赖已缺失")
        _asset(owner, candidate, identity, registered[identity].sha256)
    before, after = content_fingerprint(project), content_fingerprint(candidate)
    # Copied projects can retain generated assets while dropping run history.
    # Compare the verified snapshot under today's generated-ID classification
    # and reconciled binding CAS ledger. Neither changes render inputs, which
    # live in the validated plan. Do not trust an output fingerprint or ignore
    # newly imported user inputs to decide that the old film still matches.
    can_reuse = after == content_fingerprint(replace(old, builds=project.builds, bindings=candidate.bindings))
    candidate.current_build_id = run_id if can_reuse else None
    receipt = {"source_action_id": source_action_id, "request": request, "input_fingerprint": before,
               "output_fingerprint": after, "adopted_at": time.time(), "base_revision": base_revision,
               "snapshot_sha256": verified["snapshot_sha256"], "requires_rebuild": not can_reuse}
    with owner._lock:
        current: MotionProject = owner._require(project_id)
        concurrent = next((item for build in current.builds for item in build.get("take_adoptions", [])
                           if item["source_action_id"] == source_action_id), None)
        if concurrent:
            if concurrent["request"] == request and concurrent["output_fingerprint"] == content_fingerprint(current):
                return copy.deepcopy(current)
            raise MotionConflictError("采用版本的操作身份或当前内容已改变")
        if any(build.get("source_action_id") == source_action_id for build in current.builds):
            raise MotionConflictError("操作 ID 已用于另一项任务")
        owner._check_revision(current, base_revision)
        if content_fingerprint(current) != before: raise MotionConflictError("核对历史版本期间工程已变化")
        if any(b.get("status") in ("pending", "running") for b in current.builds):
            raise MotionConflictError("核对版本期间启动了另一项任务，请等待后重试")
        latest_entry = next(b for b in current.builds if b["run_id"] == run_id)
        if any(latest_entry.get(key) != verified["build"].get(key) for key in ("result", "input_fingerprint", "snapshot_sha256", "status")):
            raise MotionConflictError("核对版本期间制作证据已改变")
        # Preserve progress/artifacts/receipts committed while checks ran: these
        # deliberately do not change the content revision or fingerprint.
        final = copy.deepcopy(current)
        for field in CONTENT_FIELDS if mode == "full-content" else ("template_selection", "film_plan", "audio_settings"):
            setattr(final, field, getattr(candidate, field))
        final.bindings = candidate.bindings
        final.current_build_id = candidate.current_build_id
        entry = next(b for b in final.builds if b["run_id"] == run_id)
        entry.setdefault("take_adoptions", []).append(receipt)
        if can_reuse: entry.update(applied=True, stale=False)
        owner._projects[project_id] = final; owner._save(final, content_changed=before != after)
        run = owner._runs.get(run_id)
        if run and run.project_id == project_id and run.project_type == "motion":
            register_artifact(run, artifact_type="memo", title="采用 Motion 制作版本", producer="motion.take-adoption",
                              artifact_id="motion.take-adoption:"+source_action_id, provenance=receipt)
            owner._persist_run(run)
        return copy.deepcopy(final)
