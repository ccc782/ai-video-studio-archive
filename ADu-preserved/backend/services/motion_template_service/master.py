"""Normalize one accepted narration clip and prepare real local Vision tracking."""
from __future__ import annotations

from fractions import Fraction
import json
import math
from pathlib import Path
import re
import shutil
import sys
import threading
from typing import Literal, Any

from motion.build import file_sha256, seal_dependencies, verify_sealed_dependencies
from motion.contracts import canonical_digest
from motion.editmap import canonical_edit_map, remap_subtitles
from motion.tracking_review import sampling_frames, tracking_issues
from motion.timebase import seconds_to_frame
from motion.runtime_identity import verify_frozen_runtime
from motion.selection import snapshot_profile, validate_selection
from .adapter import unsupported, write_json
from .process import child_environment, run_command
from .service import MotionRuntimeError
from .toolchain import TRACKER_SOURCE_SHA256, VerifiedToolchain
from .storage import StorageBudget, input_copy_bytes, pcm_output_bytes


def normalize_media(source: Path, attempt: Path, cancel: threading.Event,
                    *, ffmpeg: Path, ffprobe: Path, runtime: Path,
                    edit_map: list[dict[str, int]] | None = None,
                    storage_budget: StorageBudget | None = None) -> dict[str, Any]:
    """A real, testable FFmpeg 60fps/CFR conversion; no face or speech inference."""
    env = child_environment(work=attempt, executables=[ffmpeg, ffprobe, Path(sys.executable)], runtime=runtime)
    def run(name: str, argv: list[str]) -> Path:
        if storage_budget:
            storage_budget.checkpoint(name)
        log = attempt / (name + ".log")
        run_command(argv, cwd=attempt, env=env, cancel_event=cancel, log_path=log)
        return log
    raw_probe = run("probe-source", [str(ffprobe), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(source)])
    data = json.loads(raw_probe.read_text())
    video = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    audio = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
    if not video or not audio:
        unsupported("motion.source-av-required", "The primary source needs both video and real narration audio.")
    origin = float(data.get("format", {}).get("start_time") or 0)
    offset = float(video.get("start_time") or origin) - origin
    duration = float(video.get("duration") or data.get("format", {}).get("duration") or 0)
    if not math.isfinite(duration) or duration <= 0 or not math.isfinite(offset) or abs(offset) > 1 / 60:
        unsupported("motion.source-clock-invalid", "Source video must start on the narration clock and have a finite duration.")
    total = seconds_to_frame(duration)
    if total <= 0:
        unsupported("motion.source-too-short", "Source contains no complete output frame.")
    end = total / 60
    source_total = total
    spans = canonical_edit_map(edit_map or [], source_total)
    identity = spans == canonical_edit_map([], source_total)
    if storage_budget:
        storage_budget.checkpoint("normalized-audio-payload", {
            "normalized_audio_pcm": pcm_output_bytes(source_total, 60),
            **({"retained_audio_pcm": pcm_output_bytes(spans[-1]["output_end_frame"], 60)} if not identity else {})})
    output = attempt / ("narration-master.mov" if identity else "source-normalized.mov")
    vf = "fps=60:start_time=0,scale=ceil(iw/2)*2:ceil(ih/2)*2,tpad=stop_mode=clone:stop_duration=0.016666666667"
    run("normalize-master", [str(ffmpeg), "-n", "-v", "error", "-i", str(source),
                            "-map", "0:v:0", "-map", "0:a:0", "-vf", vf, "-frames:v", str(total),
                            "-af", f"aresample=48000:first_pts=0,apad,atrim=duration={end}",
                            "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "60",
                            "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(output)])
    if not identity:
        normalized_source = output
        output = attempt / "narration-master.mov"
        count = len(spans)
        graph = ["[0:v]split=" + str(count) + "".join(f"[v{i}]" for i in range(count)),
                 "[0:a]asplit=" + str(count) + "".join(f"[a{i}]" for i in range(count))]
        for i, span in enumerate(spans):
            start, stop = span["source_start_frame"], span["source_end_frame"]
            graph.extend([f"[v{i}]trim=start_frame={start}:end_frame={stop},setpts=PTS-STARTPTS[cv{i}]",
                          f"[a{i}]atrim=start_sample={start*800}:end_sample={stop*800},asetpts=PTS-STARTPTS[ca{i}]"])
        graph.append("".join(f"[cv{i}][ca{i}]" for i in range(count)) + f"concat=n={count}:v=1:a=1[cutv][cuta]")
        total = spans[-1]["output_end_frame"]
        end = total / 60
        run("edit-master", [str(ffmpeg), "-n", "-v", "error", "-i", str(normalized_source),
                            "-filter_complex", ";".join(graph), "-map", "[cutv]", "-map", "[cuta]",
                            "-frames:v", str(total), "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "60",
                            "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(output)])
    probe_log = run("probe-master", [str(ffprobe), "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", str(output)])
    result = json.loads(probe_log.read_text())
    v = next((s for s in result["streams"] if s["codec_type"] == "video"), {})
    a = next((s for s in result["streams"] if s["codec_type"] == "audio"), {})
    if (int(v.get("nb_read_frames", 0)) != total or Fraction(v.get("avg_frame_rate", "0/1")) != 60
            or not a or abs(float(v.get("duration", 0)) - end) > 1 / 60 + 0.001
            or abs(float(a.get("duration", 0)) - end) > 0.025):
        unsupported("motion.master-probe-mismatch", "Normalized master failed exact frame-count or audio-duration verification.")
    clock_log = run("probe-master-clock", [str(ffprobe), "-v", "error", "-select_streams", "v:0", "-show_frames",
                                           "-show_entries", "frame=best_effort_timestamp_time", "-of", "json", str(output)])
    clock = json.loads(clock_log.read_text()).get("frames", [])
    if len(clock) != total or any(abs(float(frame.get("best_effort_timestamp_time", "nan")) - i / 60) > 2e-6
                                   or not math.isfinite(float(frame.get("best_effort_timestamp_time", "nan")))
                                   for i, frame in enumerate(clock)):
        unsupported("motion.master-frame-clock-invalid", "Every master presentation timestamp must equal its output frame divided by 60.")
    run("decode-master", [str(ffmpeg), "-v", "error", "-xerror", "-i", str(output), "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"])
    return {"path": str(output), "sha256": file_sha256(output), "fps": 60, "total_frames": total,
            "width": int(v["width"]), "height": int(v["height"]),
            "duration_ms": round(end * 1000), "source_duration_seconds": duration,
            "source_total_frames": source_total, "edit_map": spans, "edit_map_sha256": canonical_digest(spans),
            "normalization": "Source normalized once at 60fps; selected frame ranges and their matching 800-sample PCM intervals assembled at original speed."}



from motion.person_tracking import TRACKING_PLATFORM_UNSUPPORTED  # noqa: E402


# 总指挥 11-15: without Vision (Windows) the person is tracked with OpenCV's YuNet face detector (yunet_face_track.py), on
# the toolchain's own Python with the model the app already ships for 美颜; its box is calibrated to Vision's rectangle.
YUNET_SCRIPT = Path(__file__).with_name("yunet_face_track.py")
YUNET_MODEL = Path(__file__).resolve().parents[1] / "beauty_models" / "face_detection_yunet_2023mar.onnx"
YUNET_MODEL_SHA256 = "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"


def person_tracker(platform: str = sys.platform) -> Literal["vision", "yunet"] | None:
    """Which tracker this system has: macOS's Vision; elsewhere YuNet when its script and model are in place."""
    if platform == "darwin":
        return "vision"
    return "yunet" if YUNET_SCRIPT.is_file() and YUNET_MODEL.is_file() else None


def person_tracking_supported() -> bool:
    return person_tracker() is not None


def _asset(identity: str, path: str, digest: str, kind: str, normalized: dict[str, Any]) -> dict[str, Any]:
    p = Path(path)
    return {"asset_id": identity, "path": str(p), "filename": p.name, "sha256": digest,
            "size_bytes": p.stat().st_size, "kind": kind, "duration_ms": normalized["duration_ms"] if kind in ("master", "tracking_preview") else None}


def _master_record(source: dict[str, Any], normalized: dict[str, Any], mapped_subtitles: dict[str, Any], cue_ranges: Any,
                   *, tracking: dict[str, Any] | None) -> dict[str, Any]:
    return {"schema_version": 1, "source_asset_id": source["asset_id"], "source_sha256": source["sha256"],
            "asset_id": "ma_" + normalized["sha256"][:24], "sha256": normalized["sha256"], "media_path": normalized["path"],
            "fps": 60, "total_frames": normalized["total_frames"], "source_total_frames": normalized["source_total_frames"],
            "width": normalized["width"], "height": normalized["height"],
            "cue_ids": [c["id"] for c in mapped_subtitles["cues"]], "cue_ranges": cue_ranges,
            "subtitle_cues": mapped_subtitles["cues"], "deleted_cue_ids": mapped_subtitles["deleted_cue_ids"],
            "word_timestamps": mapped_subtitles["word_timestamps"],
            "tracking": tracking,
            "edit_map": normalized["edit_map"], "edit_map_sha256": normalized["edit_map_sha256"],
            "normalization": normalized["normalization"]}


def _track_person(snapshot: dict[str, Any], attempt: Path, runtime: Path, cancel: threading.Event, *,
                  toolchain: VerifiedToolchain | None, lock: dict[str, Any], budget: StorageBudget, source: dict[str, Any],
                  normalized: dict[str, Any], mapped_subtitles: dict[str, Any], cue_ranges: Any,
                  tracker_kind: Literal["vision", "yunet"] = "vision") -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The person half of the narration master and its silent review copy: macOS's Vision (unchanged), or elsewhere
    YuNet (总指挥 11-15) with the same output: the same rows, coordinates, sampling and review copy."""
    ffmpeg = str(toolchain.tools["ffmpeg"]) if toolchain else shutil.which("ffmpeg")
    ffprobe = str(toolchain.tools["ffprobe"]) if toolchain else shutil.which("ffprobe")
    assert ffmpeg and ffprobe
    yunet = tracker_kind == "yunet"
    python = toolchain.tools["python"] if toolchain else Path(sys.executable)
    swift = None if toolchain or yunet else shutil.which("swiftc")
    if not yunet and (sys.platform != "darwin" or (not toolchain and not swift)):
        unsupported("motion.vision-platform-required", "Normalization succeeded, but real face tracking requires the validated macOS Vision/Swift runtime. No center crop or fake tracking was substituted.",
                    normalized_media_path=normalized["path"], normalization_report_path=str(attempt / "normalization-report.json"))
    total = normalized["total_frames"]
    samples = sampling_frames(total, normalized["edit_map"])
    frames = attempt / "tracking-frames"
    frames.mkdir()
    executables = ([Path(ffmpeg), Path(ffprobe), python] if yunet else
                   [toolchain.tools[name] for name in ("ffmpeg", "ffprobe", "vision_tracker", "python")] if toolchain else
                   [Path(ffmpeg), Path(ffprobe), Path(swift or ""), Path(sys.executable)])
    env = child_environment(work=attempt, executables=executables, runtime=runtime)
    def run(name: str, argv: list[str]) -> Path:
        budget.checkpoint(name)
        log = attempt / (name + ".log")
        run_command(argv, cwd=attempt, env=env, cancel_event=cancel, log_path=log)
        return log
    # Vision's normalized coordinates must describe the actual source canvas.
    # Letterboxing into a portrait canvas would move/widen landscape subjects
    # when those coordinates are applied to the unpadded narration master.
    extra = sorted(set(samples) - set(range(0, total, 15)))
    select = "select=eq(mod(n\\,15)\\,0)" + "".join(f"+eq(n\\,{frame})" for frame in extra) + ",scale=720:-2:flags=lanczos"
    run("extract-tracking", [ffmpeg, "-n", "-v", "error", "-i", normalized["path"], "-map", "0:v:0", "-vf", select,
                              "-fps_mode", "vfr", "-q:v", "3", str(frames / "sample_%06d.jpg")])
    if len(list(frames.glob("sample_*.jpg"))) != len(samples):
        unsupported("motion.tracking-frame-mismatch", "Tracking extraction did not preserve the master frame indices.")
    if yunet:
        # the script and model frozen into the attempt, as the Vision tracker is: what ran is what was checked
        script, model = attempt / YUNET_SCRIPT.name, attempt / YUNET_MODEL.name
        shutil.copyfile(YUNET_SCRIPT, script)
        shutil.copyfile(YUNET_MODEL, model)
        if file_sha256(model) != YUNET_MODEL_SHA256 or file_sha256(script) != file_sha256(YUNET_SCRIPT):
            unsupported("motion.tracking-source-changed", "The YuNet person tracker changed while being frozen.")
        # -I: never the attempt folder or this module's folder on sys.path (a sibling collections.py would shadow the stdlib)
        result_log = run("track-faces", [str(python), "-I", "-B", str(script), str(frames), "1", str(model)])
    else:
        swift_source = attempt / "face_track.swift"
        shutil.copyfile(runtime / "scripts/face_track.swift", swift_source)
        tracker_digest = lock["files"]["scripts/face_track.swift"]["sha256"]
        if file_sha256(swift_source) != tracker_digest or tracker_digest != TRACKER_SOURCE_SHA256:
            unsupported("motion.tracking-source-changed", "The official Vision tracker changed while being frozen.")
        tracker = attempt / "vision-face-tracker"
        if toolchain:
            installed = toolchain.tools["vision_tracker"]
            expected = toolchain.files[installed.relative_to(toolchain.root).as_posix()]
            shutil.copyfile(installed, tracker)
            tracker.chmod(0o700)
            if file_sha256(tracker) != expected["sha256"] or tracker.stat().st_size != expected["bytes"]:
                unsupported("motion.tracking-binary-changed", "Installed Vision tracker changed while being frozen.")
            write_json(attempt / "toolchain-receipt.json", toolchain.receipt())
        else:
            assert swift is not None
            run("compile-tracking", [swift, "-O", str(swift_source), "-o", str(tracker)])
        result_log = run("track-faces", [str(tracker), str(frames), "1"])
    rows = []
    for line in result_log.read_text().splitlines():
        match = re.fullmatch(r"sample_(\d{6})\.jpg (\S+) (\S+) (\S+) (\S+)", line.strip())
        if not match:
            continue  # missing faces remain missing; coverage validation rejects gaps
        index = int(match[1]) - 1
        if not 0 <= index < len(samples):
            unsupported("motion.tracking-output-invalid", "Vision returned an unknown sampled frame.")
        rows.append({"frame": samples[index], "cx": float(match[2]), "cy": float(match[3]), "w": float(match[4]),
                     "h": float(match[5]), "origin": tracker_kind})
    subject = source["asset_id"] + ":primary-largest-face"
    tracking = {"schema_version": 1, "timebase": "output_frames", "coordinate_space": "normalized",
                "subject_id": subject, "total_frames": total, "samples": rows,
                "source_width": normalized["width"], "source_height": normalized["height"],
                "method": "local-OpenCV-YuNet-largest-face" if yunet else "local-macOS-Vision-largest-face",
                "review_status": "crop-and-subject-review-required"}
    # Retain real partial detections for human repair. A missing point is not a
    # center crop; preview compilation still validates coverage/cut boundaries.
    issues = tracking_issues(rows, {"total_frames": total, "edit_map": normalized["edit_map"]})
    tracking_path = attempt / "tracking.json"
    write_json(tracking_path, tracking)
    tracking_hash = file_sha256(tracking_path)
    master_id, tracking_id = "ma_" + normalized["sha256"][:24], "ma_" + tracking_hash[:24]
    preview = attempt / "tracking-preview.mp4"
    run("tracking-preview", [ffmpeg, "-n", "-v", "error", "-i", normalized["path"], "-map", "0:v:0", "-an",
                             "-c:v", "copy", "-movflags", "+faststart", str(preview)])
    preview_probe = run("probe-tracking-preview", [ffprobe, "-v", "error", "-count_frames", "-show_streams",
                          "-show_frames", "-show_entries", "frame=best_effort_timestamp_time:stream=codec_type,width,height,nb_read_frames,avg_frame_rate",
                          "-of", "json", str(preview)])
    preview_data = json.loads(preview_probe.read_text())
    preview_streams, preview_frames = preview_data.get("streams", []), preview_data.get("frames", [])
    if (len(preview_streams) != 1 or preview_streams[0].get("codec_type") != "video"
            or int(preview_streams[0].get("nb_read_frames", 0)) != total
            or Fraction(preview_streams[0].get("avg_frame_rate", "0/1")) != 60
            or preview_streams[0].get("width") != normalized["width"] or preview_streams[0].get("height") != normalized["height"]
            or len(preview_frames) != total
            or any(not math.isfinite(float(frame.get("best_effort_timestamp_time", "nan")))
                   or abs(float(frame.get("best_effort_timestamp_time", "nan")) - i / 60) > 2e-6
                   for i, frame in enumerate(preview_frames))):
        unsupported("motion.tracking-preview-clock-invalid", "Person review must use the exact silent edited-master frame clock.")
    preview_hash = file_sha256(preview)
    preview_id = "ma_" + preview_hash[:24]
    assets = [_asset(master_id, normalized["path"], normalized["sha256"], "master", normalized),
              _asset(tracking_id, str(tracking_path), tracking_hash, "tracking", normalized),
              _asset(preview_id, str(preview), preview_hash, "tracking_preview", normalized)]
    master = _master_record(source, normalized, mapped_subtitles, cue_ranges, tracking={
        "asset_id": tracking_id, "sha256": tracking_hash, "path": str(tracking_path),
        "timebase": "output_frames", "coordinate_space": "normalized", "subject_id": subject,
        "total_frames": total, "review_status": "crop-and-subject-review-required"})
    master["tracking"].update(preview_asset_id=preview_id, issues=issues)
    return master, assets


def prepare(snapshot: dict[str, Any], attempt: Path, runtime: Path,
            cancel: threading.Event, *, toolchain: VerifiedToolchain | None = None) -> dict[str, Any]:
    if cancel.is_set():
        unsupported("motion.cancelled", "Master preparation was cancelled.")
    if snapshot.get("executable_trust") != "local" or not snapshot.get("source"):
        unsupported("motion.source-required", "Select a trusted local primary video first.")
    if attempt.is_symlink() or not attempt.is_dir() or attempt.parent.parent.name != "builds":
        unsupported("motion.attempt-layout-invalid", "Master preparation needs a handler-created isolated build attempt.")
    persisted = attempt / "snapshot.json"
    if not persisted.is_file() or persisted.is_symlink() or json.loads(persisted.read_text()) != snapshot:
        unsupported("motion.snapshot-mismatch", "Master preparation requires the exact persisted snapshot.")
    try:
        profile = snapshot_profile(snapshot)
        if snapshot.get("template_selection") is not None:
            validate_selection(snapshot["template_selection"])
        lock = verify_frozen_runtime(runtime, engine_version=profile.version)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.project-engine-mismatch", "主轨快照与已核验引擎不一致，未读取原视频或创建制备输入。") from exc
    source = snapshot["source"]
    subtitle = snapshot.get("subtitle") or {}
    if (not subtitle.get("confirmed") or not subtitle.get("valid") or subtitle.get("timebase") != "source"
            or subtitle.get("source_asset_id") != source["asset_id"] or not subtitle.get("cues")):
        unsupported("motion.master-subtitles-required", "Confirm source-clock subtitles associated with this primary video before freezing its narration master.")
    project_root = attempt.parents[2]
    source_path = Path(source["path"])
    try:
        relative = source_path.relative_to(project_root).as_posix() if source_path.is_absolute() else source_path.as_posix()
    except ValueError as exc:
        raise MotionRuntimeError("motion.source-outside-project", "Primary media is outside this project.") from exc
    dependencies = [{"id": source["asset_id"], "role": "master", "path": relative, "sha256": source["sha256"]}]
    budget = StorageBudget(attempt, cancel)
    budget.checkpoint("freeze-master-source", {"sealed_source": input_copy_bytes(project_root, dependencies)})
    frozen = seal_dependencies(project_root, dependencies, attempt / "inputs", engine_version=profile.version)
    write_json(attempt / "input-manifest.json", frozen)
    media = attempt / "inputs" / frozen["dependencies"][0]["path"]
    ffmpeg = str(toolchain.tools["ffmpeg"]) if toolchain else shutil.which("ffmpeg")
    ffprobe = str(toolchain.tools["ffprobe"]) if toolchain else shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        unsupported("motion.ffmpeg-required", "Install FFmpeg and ffprobe explicitly before preparing a narration master.")
    normalized = normalize_media(media, attempt, cancel, ffmpeg=Path(ffmpeg), ffprobe=Path(ffprobe), runtime=runtime,
                                 edit_map=snapshot.get("edit_map"), storage_budget=budget)
    mapped_subtitles = remap_subtitles(subtitle["cues"], normalized["edit_map"], normalized["source_total_frames"])
    cue_ranges = mapped_subtitles["cue_ranges"]
    write_json(attempt / "normalization-report.json", normalized)
    tracker_kind = person_tracker()
    if tracker_kind is None:
        # 总指挥 11-15: the original sound does not need Vision. Where there is no Vision (Windows) the narration master is
        # published without person tracking: no center crop or fake tracking is substituted, and every step that needs the
        # tracking says plainly that this computer does not support it (motion/tracking_review.py).
        master = _master_record(source, normalized, mapped_subtitles, cue_ranges, tracking=None)
        master["tracking_status"] = TRACKING_PLATFORM_UNSUPPORTED
        assets = [_asset(master["asset_id"], normalized["path"], normalized["sha256"], "master", normalized)]
    else:
        master, assets = _track_person(snapshot, attempt, runtime, cancel, toolchain=toolchain, lock=lock, budget=budget,
                                       source=source, normalized=normalized, mapped_subtitles=mapped_subtitles, cue_ranges=cue_ranges,
                                       tracker_kind=tracker_kind)
    master["engine_baseline"] = profile.baseline()
    verify_sealed_dependencies(attempt / "inputs", frozen)
    try:
        verify_frozen_runtime(runtime, engine_version=profile.version)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise MotionRuntimeError("motion.runtime-integrity", "主轨制备期间冻结引擎改变，未发布本次主轨。") from exc
    if cancel.is_set():
        unsupported("motion.cancelled", "Master preparation was cancelled before publication.")
    budget.checkpoint("publication")
    result = {"master": master, "assets": assets, "artifacts": assets,
              "normalization_report_path": str(attempt / "normalization-report.json"),
              "storage_budget": budget.receipt(), "storage_budget_sha256": file_sha256(attempt / "storage-budget.json"),
              "quality_status": "prepared-not-visually-accepted"}
    result["engine_baseline"] = profile.baseline()
    write_json(attempt / "master-result.json", result)
    return result
