"""Service-owned one-pack execution plan; paths never come from client commands."""
from __future__ import annotations

from copy import deepcopy
import json
import math
from pathlib import Path
import shutil
import sys
import threading
from typing import Any, NoReturn

from motion.build import build_identity, file_sha256, seal_dependencies, verify_sealed_dependencies
from motion.contracts import canonical_digest, collection_contracts, cues_to_upstream, resolve_group
from motion.media_collections import binding_asset_ids, collection_issues, COLLECTION_KINDS
from motion.fonts import font_issues, plan_font_requirements
from motion.runtime_identity import runtime_package, verify_frozen_runtime
from motion.slot_values import scalar_value
from motion.selection import snapshot_profile
from motion.editmap import canonical_edit_map
from motion.media_edit import validate_binding
from motion.sfx import overrides
from motion.tracking_review import require_review_metadata, tracking_issues, validate_receipt
from .bridges import subtitle_script, tracking_face
from .longpath import io_path
from .process import child_environment, run_command
from .mixer import effective_settings, final_mix_graph
from .source_audio import prepare_source_audio, source_audio_plan
from .sfx import prepare_sfx_inputs
from .service import MotionRuntimeError
from .toolchain import VerifiedToolchain
from .text_layout import inspection_request, read_inspection, require_export_layout
from .shot_thumbnails import MAX_RAW_BYTES, MAX_THUMBNAIL_BYTES, publish_shot_thumbnails, verify_shot_thumbnails
from .audio_reuse import copy_audio_project, find_audio_reuse, media_identity, preparation_signature
from .storage import StorageBudget, input_copy_bytes, pcm_output_bytes, runtime_copy_bytes
from .music import macro_music, selected_music, verified_macro_music


def write_json(path: Path, value: Any) -> None:
    # 回执都写在本次尝试目录里，和复制进去的引擎副本一样深：Windows 上同样走扩展长度路径
    with io_path(path).open("x", encoding="utf-8") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)
        stream.write("\n")


def unsupported(code: str, message: str, **details: Any) -> NoReturn:
    raise MotionRuntimeError(code, message, [{"code": code, "message": message, **details}])


def validate_master_edit_map(master: dict[str, Any], total: int) -> None:
    spans = canonical_edit_map(master.get("edit_map") or [], master.get("source_total_frames", total))
    if spans[-1]["output_end_frame"] != total:
        unsupported("motion.edit-map-duration", "Prepared master duration does not match the retained clips.")
    identity = canonical_edit_map([], master.get("source_total_frames", total))
    if spans != identity and (master.get("edit_map_sha256") != canonical_digest(spans) or not master.get("subtitle_cues")):
        unsupported("motion.edit-map-unprepared", "Nonidentity clips require a sealed prepared master and remapped subtitles.")


def _project_file_manifest(project: Path) -> dict[str, Any]:
    records: list[dict[str, Any]] = []
    for path in sorted(project.rglob("*")):
        if path.is_symlink():
            unsupported("motion.generated-symlink", "Generated projects cannot contain linked inputs.")
        if path.is_file():
            records.append({"path": path.relative_to(project).as_posix(),
                            "sha256": file_sha256(path), "bytes": path.stat().st_size})
    return {"files": records, "closure_sha256": canonical_digest(records)}


def _verify_project(project: Path, manifest: dict[str, Any]) -> None:
    if _project_file_manifest(project) != manifest:
        unsupported("motion.generated-input-changed", "A generated source, frame, font, image or sound file changed during export.")


def copy_node_dependencies(runtime_root: Path, runtime: Path, attempt: Path,
                           toolchain: VerifiedToolchain | None = None) -> None:
    """Freeze installed dependencies separately from the upstream source tree."""
    base = toolchain.node_modules if toolchain else runtime_root / "node_modules"
    prefix = base.relative_to(toolchain.root).as_posix() + "/" if toolchain else ""
    # 目标在制作尝试目录深处，playwright-core 的相对路径又长，Windows 上可能超过 MAX_PATH：
    # 遍历、复制、哈希和 stat 都走 io_path，记录里的路径仍用原始相对路径。
    candidates = ([toolchain.root / name for name in sorted(toolchain.files) if name.startswith(prefix)] if toolchain else
                  [base / path.relative_to(io_path(base)) for package in ("acorn", "playwright-core")
                   for path in sorted(io_path(base / package).rglob("*"))])
    records: list[dict[str, Any]] = []
    for path in candidates:
        source = io_path(path)
        if source.is_symlink():
            unsupported("motion.node-package-symlink", "Runtime Node dependencies must be ordinary files.")
        if not source.is_file():
            continue
        relative = Path("node_modules") / path.relative_to(base)
        target = io_path(runtime / relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        digest = file_sha256(target)
        expected = (toolchain.files.get(path.relative_to(toolchain.root).as_posix()) if toolchain else None)
        if (digest != file_sha256(source) or (toolchain and (expected is None
                or digest != expected["sha256"] or target.stat().st_size != expected["bytes"]))):
            unsupported("motion.node-package-changed", "An installed Node dependency changed while being frozen.")
        records.append({"path": relative.as_posix(), "sha256": digest, "bytes": target.stat().st_size})
    if toolchain:
        expected_paths = {"node_modules/" + name.removeprefix(base.relative_to(toolchain.root).as_posix() + "/")
                          for name in toolchain.files if name.startswith(base.relative_to(toolchain.root).as_posix() + "/")}
        if {record["path"] for record in records} != expected_paths:
            unsupported("motion.node-package-changed", "An installed Node dependency disappeared while being frozen.")
    write_json(attempt / "node-dependencies.json", {"files": records, "sha256": canonical_digest(records)})


def copy_runtime_sources(runtime_root: Path, runtime: Path, lock: dict[str, Any]) -> None:
    """把完整的冻结源码闭包复制进本次尝试；后续命令只用这份私有副本，不再打开可变的工程文件。"""
    for relative in [*lock["files"], "baseline.lock.json", "source-tree.json"]:
        # packs/ 下的相对路径接近 90 字符，叠加尝试目录后可能超过 Windows 的 MAX_PATH。
        source, target = io_path(runtime_root / relative), io_path(runtime / relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        expected = lock["files"][relative]["sha256"] if relative in lock["files"] else file_sha256(source)
        if file_sha256(target) != expected:
            unsupported("motion.runtime-copy-changed", "The engine changed while it was being frozen.")


def execute(snapshot: dict[str, Any], attempt: Path, runtime_root: Path,
            readiness: dict[str, Any], cancel: threading.Event, *, export_video: bool = True,
            toolchain: VerifiedToolchain | None = None) -> dict[str, Any]:
    try:
        profile = snapshot_profile(snapshot)
    except ValueError as exc:
        raise MotionRuntimeError("motion.project-engine-mismatch", "编排和风格的引擎／版式身份不一致。") from exc
    if readiness.get("engineBaseline", profile.baseline()) != profile.baseline():
        unsupported("motion.project-engine-mismatch", "Execution readiness belongs to another registered engine.")
    plan, master = snapshot["film_plan"], snapshot["narration_master"]
    total, fps = plan["total_frames"], plan["fps"]
    if len(attempt.parents) < 3 or attempt.parent.parent.name != "builds":
        unsupported("motion.attempt-layout-invalid", "Expected a handler-created project/builds/run/attempt directory.")
    project_root = attempt.parents[2]
    validate_master_edit_map(master, total)
    selection = snapshot.get("template_selection") or {}
    packages = {(g["package_id"], g["package_version"]) for g in plan["groups"]}
    if packages != {(selection.get("package_id"), selection.get("package_version"))}:
        unsupported("motion.package-selection-mismatch", "The full film must use the selected exact stable package.")
    package_id, version = next(iter(packages))
    runtime_version = profile.version
    try:
        lock = verify_frozen_runtime(runtime_root, engine_version=runtime_version)
        package_path, _ = runtime_package(runtime_root, lock, package_id, version)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.runtime-integrity", "所选引擎与模板包未通过独立版本及源码核验。") from exc
    audio = plan["audio_plan"]
    try:
        settings = effective_settings(snapshot.get("audio_settings"))
    except ValueError as exc:
        raise MotionRuntimeError("motion.audio-settings-invalid", str(exc)) from exc
    if any(e.get("origin") != "template" for e in audio.get("events", [])):
        unsupported("motion.adopted-audio-unsupported", "User-adopted audio events require the extended whole-film mixer; no event will be discarded.")
    subtitle = snapshot.get("subtitle") or {}
    if not subtitle.get("confirmed") or not subtitle.get("valid") or subtitle.get("timebase") != "source":
        unsupported("motion.subtitle-confirmation-required", "Confirm valid source-clock subtitles for the unchanged narration master.")
    if subtitle.get("source_asset_id") != master["source_asset_id"]:
        unsupported("motion.subtitle-source-mismatch", "Subtitles and narration master must use the same unchanged source asset.")
    tracking: dict[str, Any] = master.get("tracking") or {}
    if not tracking.get("asset_id"):
        unsupported("motion.tracking-artifact-required", "Select the actual frozen face-tracking JSON asset, not only its metadata hash.")
    assets = {a["asset_id"]: a for a in [snapshot.get("source"), *snapshot.get("assets", [])] if a}
    collection_errors = collection_issues(plan, assets)
    if collection_errors:
        unsupported("motion.collection-invalid", "集合素材校验未通过。", issues=collection_errors)
    font_errors = font_issues(plan, assets, require_all=True)
    if font_errors:
        unsupported("motion.font-invalid", "模板字体校验未通过。", issues=font_errors)
    try:
        music_id = selected_music(settings, assets)
    except ValueError as exc:
        raise MotionRuntimeError("motion.music-selection-required", str(exc)) from exc
    consumed: dict[str, dict[str, Any]] = {}
    def consume(identity: str, role: str, expected: str | None = None) -> None:
        asset = assets.get(identity)
        if not asset:
            unsupported("motion.asset-missing", "A required build asset is not registered in this project.", asset_id=identity)
        if expected and asset.get("sha256") != expected:
            unsupported("motion.asset-hash-mismatch", "The accepted asset hash differs from the narration/tracking contract.", asset_id=identity)
        if not asset.get("sha256"):
            unsupported("motion.asset-hash-required", "Every consumed project asset needs a content digest.", asset_id=identity)
        registered = Path(asset["path"])
        if registered.is_absolute():
            try:
                relative = registered.relative_to(project_root).as_posix()
            except ValueError as exc:
                raise MotionRuntimeError("motion.asset-outside-project", "Registered media escaped this project.") from exc
        else:
            relative = registered.as_posix()
        consumed[identity] = {"id": identity, "role": role, "path": relative, "sha256": asset["sha256"]}
    master_asset_id = master.get("asset_id") or master["source_asset_id"]
    consume(master_asset_id, "master", master["sha256"])
    consume(tracking["asset_id"], "tracking", tracking["sha256"])
    review_ref = require_review_metadata(master) if export_video else tracking.get("review_receipt")
    if review_ref:
        consume(review_ref["asset_id"], "tracking_review", review_ref["sha256"])
    if subtitle.get("asset_id"):
        consume(subtitle["asset_id"], "subtitle", subtitle.get("raw_sha256"))
    # Word evidence belongs to the same sealed attempt as the raw subtitle.
    # A referenced ASR JSON cannot be changed behind an aligned anchor.
    for word in master.get("word_timestamps", []):
        if word.get("status") == "mapped" and word.get("evidence_asset_id"):
            consume(word["evidence_asset_id"], "word_timing")
    for group in plan["groups"]:
        for value in group.get("slots", {}).values():
            for asset_id in binding_asset_ids(value):
                consume(asset_id, "media")
    for override in overrides(audio):
        if override["options"]["mode"] == "replace":
            consume(override["options"]["asset_id"], "audio")
    if music_id is not None:
        consume(music_id, "audio")
    font_id = plan.get("mono_font_asset_id")
    required_fonts = plan_font_requirements(plan)
    supplied_fonts = plan.get("external_font_bindings", {})
    for identity, binding in supplied_fonts.items():
        consume(binding["asset_id"], "font", required_fonts[identity]["sha256"])
    if font_id:
        consume(font_id, "font")
    elif "SFM" in (package_path / "style.css").read_text() and not Path("/System/Library/Fonts/SFNSMono.ttf").is_file():
        unsupported("motion.font-required", "This package requires an explicitly licensed mono_font_asset_id outside the validated macOS system-font environment.")
    budget = StorageBudget(attempt, cancel)
    mix_bytes = pcm_output_bytes(total, fps)
    runtime_bytes = runtime_copy_bytes(runtime_root, lock, toolchain)
    budget.checkpoint("freeze-inputs", {"sealed_inputs": input_copy_bytes(project_root, list(consumed.values())),
                                      "final_mix_pcm": mix_bytes, **runtime_bytes})
    frozen = attempt / "inputs"
    dependency_manifest = seal_dependencies(project_root, list(consumed.values()), frozen, engine_version=runtime_version)
    write_json(attempt / "input-manifest.json", dependency_manifest)
    paths = {r["id"]: frozen / r["path"] for r in dependency_manifest["dependencies"]}
    try:
        tracking_data = json.loads(paths[tracking["asset_id"]].read_text())
        errors = [issue for issue in tracking_issues(tracking_data["samples"], master) if issue["severity"] == "error"]
        if errors:
            unsupported("motion.tracking-repair-required", "人物跟踪缺少必要覆盖或精剪切点，先修正后再制备模板预览。", issues=errors)
        face = tracking_face(tracking_data, tracking, total)
        if review_ref:
            validate_receipt(json.loads(paths[review_ref["asset_id"]].read_text()), master, require_confirmation=export_video)
        safe_subtitles = subtitle_script(master.get("subtitle_cues", subtitle["cues"]), fps=fps, total_frames=total, cue_ranges=master["cue_ranges"])
    except (ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.bridge-data-invalid", str(exc)) from exc
    write_json(attempt / "face-data.json", face)
    (attempt / "subtitles-safe.js").write_text(safe_subtitles, encoding="utf-8")

    runtime = attempt / "runtime"
    budget.checkpoint("freeze-runtime", {"final_mix_pcm": mix_bytes, **runtime_bytes})
    copy_runtime_sources(runtime_root, runtime, lock)
    # Only explicitly locked installed Node packages are consumed. Freeze all
    # actual package bytes; no npm/network/install step occurs in this flow.
    copy_node_dependencies(runtime_root, runtime, attempt, toolchain)
    if toolchain:
        write_json(attempt / "toolchain-receipt.json", toolchain.receipt())
    # System fonts are licensed external runtime inputs: fingerprint them but do
    # not silently redistribute Apple font bytes inside the generated project.
    external_fonts = []
    for name in ("SFNSMono.ttf", "SFNS.ttf", "PingFang.ttc"):
        path = Path("/System/Library/Fonts") / name
        if path.is_file():
            external_fonts.append({"path": str(path), "sha256": file_sha256(path), "bytes": path.stat().st_size,
                                   "role": "external-system-font", "redistributed": False})
    write_json(attempt / "external-fonts.json", {"files": external_fonts,
               "closure_sha256": canonical_digest(external_fonts),
               "limitation": "Platform font fallback and glyph/layout equivalence require visual acceptance on the target host."})

    tools = (toolchain.tools if toolchain else
             {key: Path(value) for key, value in readiness["tools"].items() if value})
    env = child_environment(work=attempt, executables=[tools[k] for k in ("python", "node", "ffmpeg", "ffprobe")],
                            runtime=runtime, browser=tools["browser"])
    logs = []
    project = attempt / "project"
    def run(name: str, argv: list[str], *, timeout: float = 3600) -> None:
        budget.checkpoint(name, {"final_mix_pcm": mix_bytes} if not (project / "mix.wav").is_file() else {})
        log = attempt / (name + ".log")
        run_command(argv, cwd=attempt, env=env, cancel_event=cancel, log_path=log, timeout=timeout)
        logs.append(log.name)
    preparation_sha256 = preparation_signature(runtime_root)
    try:
        reused = find_audio_reuse(snapshot, project_root,
            external_fonts=json.loads((attempt / "external-fonts.json").read_text()),
            toolchain_receipt=toolchain.receipt() if toolchain else None,
            preparation_sha256=preparation_sha256, cancel=cancel)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.audio-reuse-integrity", "上一版本封存校验失败，未复用素材。") from exc
    reuse_receipt = None
    if reused is None:
        budget.checkpoint("prepare-new-media", {"final_mix_pcm": mix_bytes})
        display_edits: dict[str, dict[str, Any]] = {}
        collections: dict[str, dict[str, Any]] = {}
        scenes = []
        for group in plan["groups"]:
            slots = {}
            definition = resolve_group(group["package_id"], group["package_version"], group["group_id"],
                                       engine_version=runtime_version, layout=plan.get("layout", "landscape"))
            declared = {slot["id"]: slot for slot in definition["slots"]}
            contracts = collection_contracts(group["package_id"], group["package_version"], group["group_id"],
                engine_version=runtime_version, layout=plan.get("layout", "landscape"))
            for slot_id, value in group.get("slots", {}).items():
                if declared[slot_id]["type"] in ("text", "dynamicText", "number"):
                    scalar = scalar_value(declared[slot_id], value)
                    if scalar is not None:
                        slots[slot_id] = scalar
                    continue
                if declared[slot_id]["type"] in COLLECTION_KINDS:
                    from .collections import peak_bytes, prepare_collection
                    contract = contracts[slot_id]
                    identities = binding_asset_ids(value)
                    identity = canonical_digest({"contract": contract, "binding": value,
                        "sources": {key: assets[key]["sha256"] for key in identities}})
                    destination = attempt / "collection-media" / identity
                    if identity not in collections:
                        budget.checkpoint("prepare-collection", {"collection_media": peak_bytes(contract, len(identities)), "final_mix_pcm": mix_bytes})
                        try:
                            collections[identity] = prepare_collection(value, contract, assets, paths, destination,
                                runtime=runtime, tools=tools, env=env, cancel=cancel)
                        except ValueError as exc:
                            raise MotionRuntimeError("motion.collection-prepare-failed", str(exc)) from exc
                    slots[slot_id] = collections[identity]["value"]
                    continue
                if isinstance(value, dict) and value.get("asset_id"):
                    if value.get("media_edit") is not None:
                        from .display_media import prepare_display_video
                        asset = assets[value["asset_id"]]
                        if not any(slot["id"] == slot_id and slot["type"] == "video" for slot in definition["slots"]):
                            unsupported("motion.display-edit-slot-invalid", "Video edits require a declared template video slot.")
                        try:
                            video_settings = validate_binding(value, asset_id=asset["asset_id"], kind=asset["kind"], duration_ms=asset.get("duration_ms"))["media_edit"]
                        except ValueError as exc:
                            raise MotionRuntimeError("motion.display-edit-invalid", str(exc)) from exc
                        identity = canonical_digest({"source_sha256": asset["sha256"], "settings": video_settings})
                        prepared = attempt / "display-media" / (identity + ".mp4")
                        if identity not in display_edits:
                            prepared.parent.mkdir(exist_ok=True)
                            try:
                                receipt = prepare_display_video(paths[value["asset_id"]], prepared, video_settings,
                                            ffmpeg=tools["ffmpeg"], ffprobe=tools["ffprobe"], env=env, cancel=cancel)
                            except ValueError as exc:
                                raise MotionRuntimeError("motion.display-edit-prepare-failed", str(exc)) from exc
                            display_edits[identity] = {"path": prepared.relative_to(attempt).as_posix(), **receipt}
                        slots[slot_id] = {"path": str(prepared), "offset": 0}
                        continue
                    # Only typed media offset is forwarded; no paths/code/argv from UI.
                    offset = value.get("offset_seconds", 0)
                    if isinstance(offset, bool) or not isinstance(offset, (int, float)) or not math.isfinite(offset) or offset < 0:
                        unsupported("motion.media-offset-invalid", "Media offsets must be finite nonnegative seconds.")
                    slots[slot_id] = {"path": str(paths[value["asset_id"]]), "offset": offset}
                else:
                    slots[slot_id] = value if isinstance(value, str) else value.get("text") if isinstance(value, dict) else value
            scenes.append({"id": group["id"], "sceneId": group["group_id"], "startFrame": group["start_frame"],
                           "endFrame": group["end_frame"], "slots": slots, "cues": cues_to_upstream(group)})
        spec: dict[str, Any] = {"pack": package_id, "fps": fps, "brand": snapshot["title"],
                "presenterLabel": "主讲人", "scenes": scenes, "narrationDuration": total / fps,
                "music": macro_music(settings, assets, paths, engine_version=runtime_version),
                "mix": {"musicVolume": 0.5}}
        spec.update(version=version, layout=plan.get("layout", "landscape"),
                    narrationClock="edited-narration", repairPolicy={"mode": "off"})
        if font_id:
            spec["monoFontFile"] = str(paths[font_id])
        if supplied_fonts:
            spec["externalFontFiles"] = {identity: str(paths[binding["asset_id"]]) for identity, binding in supplied_fonts.items()}
        write_json(attempt / "spec.json", spec)
        write_json(attempt / "collection-media-manifest.json", {"collections": collections,
            "policy": "sealed-source-inputs; explicit-intervals; no-loop-or-padding"})
        write_json(attempt / "display-media-manifest.json", {"schema_version": 1, "edits": display_edits,
                   "policy": "explicit 60fps selection; optional 16:9 cover crop; no source audio or implicit looping"})
        write_json(attempt / "adapter-inputs.json", {"engine_version": runtime_version,
                   "package_id": package_id, "package_version": version, "talk": str(paths[master_asset_id]),
                   "face": str(attempt / "face-data.json"), "subtitles": str(attempt / "subtitles-safe.js"),
                   "total_frames": total, "tracking_sha256": tracking["sha256"], "subject_id": tracking["subject_id"]})
        worker = Path(__file__).with_name("worker.py")
        run("macro-build", [str(tools["python"]), "-I", "-B", str(worker), str(attempt), package_id])
    else:
        budget.checkpoint("reuse-prepared-media", {
            "prepared_project_copy": sum(row["bytes"] for row in reused.manifest["files"]),
            "final_mix_pcm": mix_bytes})
        try:
            reuse_receipt = copy_audio_project(reused, project, cancel)
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise MotionRuntimeError("motion.cancelled" if cancel.is_set() else "motion.audio-reuse-integrity",
                "声音重制备取消或封存资源在复制时改变，未发布本次构建。") from exc
        write_json(attempt / "media-reuse.json", reuse_receipt)
    macro_plan = json.loads((project / "macro_plan.json").read_text())
    if macro_plan["end_frame"] != total or macro_plan["fps"] != fps:
        unsupported("motion.compiled-clock-mismatch", "The official builder returned a different narration frame clock.")
    if reused is None:
        run("collect-sfx", [str(tools["node"]), str(Path(__file__).with_name("collect_sfx.mjs")), str(runtime),
                           str(project / "index.html"), str(project / "sfx.json"), str(project / "sfx-identities.json")])
    # Inspect the actual compiled page at native size without changing template
    # CSS, text, timing or fonts. Preview remains available for locating issues.
    inspector = attempt / "layout-inspector"
    inspector.mkdir()
    checker_files = {}
    for name in ("inspect_text_layout.mjs", "text_layout.mjs"):
        target = inspector / name
        shutil.copyfile(Path(__file__).with_name(name), target)
        checker_files[name] = file_sha256(target)
    try:
        layout_request = inspection_request(plan, macro_plan, capture_thumbnails=True)
        budget.checkpoint("inspect-shot-thumbnails", {"shot_thumbnails": len(layout_request["groups"]) * (MAX_RAW_BYTES + MAX_THUMBNAIL_BYTES)})
        write_json(attempt / "text-layout-input.json", layout_request)
        layout_path = attempt / "text-layout.json"
        run("inspect-text-layout", [str(tools["node"]), str(inspector / "inspect_text_layout.mjs"), str(runtime),
                                   str(project / "index.html"), str(attempt / "text-layout-input.json"), str(layout_path)], timeout=900)
        text_layout = read_inspection(layout_path, layout_request)
        shot_thumbnails, thumbnail_assets = publish_shot_thumbnails(attempt, layout_request, text_layout)
        layout_digest = file_sha256(layout_path)
    except (ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.text-layout-invalid", "文字排版检查回执不完整，未发布本次构建。") from exc
    if export_video:
        require_export_layout(text_layout)
    try:
        adopted_source_audio = source_audio_plan(plan["groups"], macro_plan, assets)
        source_audio = (reused.compiled_audio.get("source_audio") if reused else
                        prepare_source_audio(adopted_source_audio, paths, project, attempt, total,
                            ffmpeg=tools["ffmpeg"], ffprobe=tools["ffprobe"], env=env, cancel=cancel)
                        if adopted_source_audio else None)
    except ValueError as exc:
        raise MotionRuntimeError("motion.source-audio-invalid", str(exc)) from exc
    if source_audio and reused is None:
        write_json(project / "source-audio-plan.json", source_audio)
    compiled_audio = {"schema_version": 1, "policy": "template_first", "mixer_count": 1,
                      "audio": macro_plan["audio"], "sfx": json.loads((project / "sfx.json").read_text()),
                      "narration_sha256": master["sha256"], "fps": fps, "total_frames": total,
                      "audio_settings": settings, "audio_settings_sha256": canonical_digest(settings),
                      "boundary_policy": {"opening_template_lead": "official_clamp_to_frame_zero",
                                          "film_end_tails": "official_trim_at_film_end",
                                          "internal_group_tails": "continuous_single_film_mix"}}
    if source_audio:
        compiled_audio["source_audio"] = source_audio
    try:
        sfx_inputs = ({"overrides": reused.compiled_audio.get("sfx_overrides", [])} if reused else
                      prepare_sfx_inputs(snapshot, project, attempt, paths, assets,
                          ffmpeg=tools["ffmpeg"], ffprobe=tools["ffprobe"], env=env, cancel=cancel))
    except (ValueError, KeyError) as exc:
        raise MotionRuntimeError("motion.sfx-override-invalid", str(exc)) from exc
    write_json(attempt / "sfx-inputs.json", sfx_inputs)
    if sfx_inputs["overrides"]:
        compiled_audio["sfx_overrides"] = [{k: v for k, v in row.items() if k != "prepared_path"} for row in sfx_inputs["overrides"]]
    audio_hash = canonical_digest(compiled_audio)
    write_json(attempt / "compiled-audio-plan.json", {**compiled_audio, "compiled_template_sha256": audio_hash})
    accepted_default = audio.get("template_event_policy") == "preserve_all" and not audio.get("events")
    if not accepted_default and audio.get("compiled_template_sha256") != audio_hash:
        unsupported("motion.audio-plan-adoption-required", "The exact compiled whole-film template sound plan needs adoption before mixing.",
                    compiled_template_sha256=audio_hash, candidate_path=str(attempt / "compiled-audio-plan.json"))
    if audio.get("events"):
        # No equivalent event-list schema is silently inferred from asset IDs.
        unsupported("motion.audio-event-override-unsupported", "Explicit event replacements need the extended mixer. Adopt preserve_all with the reviewed compiled plan to keep the original template events.")
    if reused is None:
        run("synthesize-audio", [str(tools["python"]), "-I", "-B", str(Path(__file__).with_name("sfx_worker.py")), str(attempt)])
    sfx_catalog = json.loads((project / "sfx-catalog.json").read_text())
    try:
        music_source = paths[music_id] if music_id is not None else None
        music_sha256 = assets[music_id]["sha256"] if music_id is not None else None
        music_offset = settings.get("music_offset_seconds", 0)
        music_receipt = verified_macro_music(project, source=music_source, source_sha256=music_sha256,
                                             offset_seconds=music_offset, total_frames=total, fps=fps)
    except (ValueError, OSError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.music-prepare-failed", str(exc)) from exc
    music_receipt["asset_id"] = music_id
    write_json(attempt / "music-selection.json", music_receipt)
    duration = str(total / fps)
    foreground = bool(source_audio and "foreground" in source_audio["stems"])
    graph, effective_mix = final_mix_graph(total, fps, settings, foreground=foreground)
    show = ["-i", str(project / "showaudio.wav")] if (project / "showaudio.wav").is_file() else ["-f", "lavfi", "-t", duration, "-i", "anullsrc=r=44100:cl=stereo"]
    run("mix-whole-film", [str(tools["ffmpeg"]), "-n", "-loglevel", "error", "-i", str(project / "voice.wav"), *show,
                         "-i", str(project / "bgm.wav"), "-i", str(project / "sfx.wav"),
                         *(["-i", str(project / "foreground-audio.wav")] if foreground else []), "-filter_complex", graph,
                         "-map", "[out]", "-c:a", "pcm_s16le", str(project / "mix.wav")])
    run("record-mix", [str(tools["python"]), "-B", "-s", str(runtime / "scripts/mix_recipe.py"), "save", str(project), duration,
                       str(effective_mix["effectiveMusicVolume"]), "file", graph])
    recipe_path = project / "mix_recipe.json"
    recipe = json.loads(recipe_path.read_text())
    recipe.update(appEffectiveMix=effective_mix, appSettingsSha256=canonical_digest(settings), adapterRevision="adudir-motion-adapter/1")
    recipe["appMusicSelection"] = music_receipt
    recipe["appTemplateSfx"] = {"catalog_sha256": file_sha256(project / "sfx-catalog.json"),
        "template_sfx_sha256": sfx_catalog["template_sfx_sha256"], "sfx_sha256": sfx_catalog["sfx_sha256"],
        "overrides": compiled_audio.get("sfx_overrides", []), "normalization": sfx_catalog["normalization"]}
    if source_audio:
        recipe["appSourceAudio"] = source_audio
        recipe["appInputOrder"] = ["voice.wav", "showaudio.wav or silence", "bgm.wav", "sfx.wav"] + (["foreground-audio.wav"] if foreground else [])
        if foreground:
            recipe["fileSha256"]["foreground-audio.wav"] = file_sha256(project / "foreground-audio.wav")
    recipe_path.write_text(json.dumps(recipe, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    generated = _project_file_manifest(project)
    write_json(attempt / "generated-dependencies.json", generated)
    output = attempt / "film.mp4"
    if export_video:
        run("export", [str(tools["python"]), "-B", "-s", str(runtime / "scripts/export_project.py"), str(project), str(output),
                       "--fps", "60", "--width", str(plan["width"]), "--height", str(plan["height"]), "--segments", "1",
                       "--audio", str(project / "mix.wav"), "--browser", str(tools["browser"])])
    verify_sealed_dependencies(frozen, dependency_manifest)
    _verify_project(project, generated)
    if file_sha256(layout_path) != layout_digest or any(file_sha256(inspector / name) != digest for name, digest in checker_files.items()):
        unsupported("motion.text-layout-changed", "The layout inspection receipt or checker changed during export.")
    for font in external_fonts:
        if file_sha256(Path(font["path"])) != font["sha256"]:
            unsupported("motion.system-font-changed", "An external system font changed during export.")
    if cancel.is_set():
        unsupported("motion.cancelled", "Motion build was cancelled before publication.")
    export_manifest = Path(str(output) + ".manifest.json")
    if export_video and (not output.is_file() or not export_manifest.is_file()):
        unsupported("motion.output-missing", "Official export did not produce both encoded film and verification manifest.")
    verify_shot_thumbnails(thumbnail_assets)
    budget.checkpoint("publication")
    identity = build_identity(snapshot, dependency_manifest["closure_sha256"])
    output_digest = file_sha256(output) if export_video else None
    audio_digest = file_sha256(project / "mix.wav")
    output_id, mix_id = "ma_" + output_digest[:24] if output_digest else None, "ma_" + audio_digest[:24]
    output_assets = [{"asset_id": mix_id, "path": str(project / "mix.wav"), "filename": "mix.wav", "sha256": audio_digest,
                      "size_bytes": (project / "mix.wav").stat().st_size, "kind": "mixed_audio", "duration_ms": round(total / fps * 1000)}]
    output_assets.extend(thumbnail_assets)
    for event in sfx_catalog["events"]:
        path = project / event["stem_path"]
        output_assets.append({"asset_id": "ma_" + event["stem_sha256"][:24], "path": str(path), "filename": path.name,
            "sha256": event["stem_sha256"], "size_bytes": path.stat().st_size, "kind": "template_sfx",
            "duration_ms": round(event["samples"] / event["sample_rate"] * 1000)})
    catalog_path = project / "sfx-catalog.json"
    catalog_sha = file_sha256(catalog_path)
    output_assets.append({"asset_id": "ma_" + catalog_sha[:24], "path": str(catalog_path), "filename": catalog_path.name,
        "sha256": catalog_sha, "size_bytes": catalog_path.stat().st_size, "kind": "sfx_catalog"})
    if export_video:
        output_assets.insert(0, {"asset_id": output_id, "path": str(output), "filename": output.name, "sha256": output_digest,
                                "size_bytes": output.stat().st_size, "kind": "render", "duration_ms": round(total / fps * 1000)})
    result = {"output_path": str(output) if export_video else None, "output_sha256": output_digest, "project_path": str(project),
              "assets": output_assets, "output_asset_id": output_id, "preview_asset_id": output_id,
              "mixed_audio_asset_id": mix_id, "build_manifest_path": str(export_manifest) if export_video else None,
              "manifest_path": str(export_manifest) if export_video else None, "input_manifest_path": str(attempt / "input-manifest.json"),
              "generated_manifest_path": str(attempt / "generated-dependencies.json"),
              "generated_manifest_sha256": file_sha256(attempt / "generated-dependencies.json"),
              "preview_protocol_version": 1, "total_frames": total, "fps": fps, "width": plan["width"], "height": plan["height"],
              "text_layout": text_layout, "text_layout_path": str(layout_path), "text_layout_sha256": layout_digest,
              "text_layout_checker_files": checker_files, "shot_thumbnails": shot_thumbnails,
              "external_font_manifest_path": str(attempt / "external-fonts.json"),
              "external_font_manifest_sha256": file_sha256(attempt / "external-fonts.json"),
              "compiled_audio_plan": {**compiled_audio, "compiled_template_sha256": audio_hash},
              "sfx_catalog_asset_id": "ma_" + catalog_sha[:24], "sfx_catalog_sha256": catalog_sha,
              "sfx_shape_sha256": sfx_catalog["shape_sha256"],
              "mixed_audio_path": str(project / "mix.wav"), "mixed_audio_sha256": audio_digest,
              "engine_baseline": readiness["engineBaseline"], "build_identity": identity,
              "source_revision": snapshot["revision"], "actual_recompute_scope": "whole_film_mix" if reused else "full_film",
              "media_preparation_sha256": preparation_sha256, "media_reuse_identity": media_identity(snapshot),
              "media_reuse": reuse_receipt,
              "music_selection": music_receipt,
              "storage_budget": budget.receipt(), "storage_budget_sha256": file_sha256(attempt / "storage-budget.json"),
              "adapter_revision": "adudir-motion-adapter/1", "derived_project_files": ["face.js", "subtitles.js"],
              "logs": logs, "quality_status": "encoded-not-visually-accepted" if export_video else "compiled-preview-not-visually-accepted",
              "verification": "App dependency closure verified; " + ("official full decode and every output frame timestamp. " if export_video else "MP4 export not requested. ") + "No visual/listening acceptance claimed."}
    write_json(attempt / "build-result.json", result)
    return result
