"""Official choreography preflight before sealing media or preparing frames."""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
import threading
from typing import Any

from motion.catalog_labels import catalog_slot_labels
from motion.contracts import canonical_digest, cues_to_upstream, plan_engine_profile, resolve_group
from motion.runtime_identity import verify_frozen_runtime
from .longpath import io_path
from .process import child_environment, run_command
from .process_lease import quiescent_work
from .service import MotionRuntimeError


def _explanation(message: str) -> str:
    tail = re.search(r"preserve at least (\d+) following output frames", message)
    if tail:
        frames = int(tail[1])
        return f"这组音效尾音需要后续画面至少保留 {frames} 帧（{frames / 60:.2f} 秒）。请接续完整兼容镜头组或经审阅的收尾，再检查编排。"
    difference = re.search(r"bound spoken cues are (\d+) frames apart", message)
    if difference:
        return f"动作锚与模板原编舞相差 {difference[1]} 帧，无法保持动作原速。请调整动作锚、延长分镜或换用完整镜头组。"
    if "order" in message or "two target times" in message:
        return "动作锚顺序或间隔与模板编舞冲突。请核对落点和顺序，或换用完整镜头组。"
    if "hold frames" in message:
        return "当前分镜超过模板允许的停留时长。请在完整台词之间拆为多个镜头组。"
    return "模板的完整动作窗口无法放入当前分镜。请调整动作锚、延长分镜或换用更短的完整镜头组。"


def check(plan: dict[str, Any], runtime: Path, lock: dict[str, Any], python: Path,
          cancel: threading.Event, *, media_slots: list[dict[str, dict[str, float]]] | None = None) -> dict[str, Any]:
    # Generated request contains no paths, media bytes, copy, transcript or code.
    # Capacity checks add only durations/offsets from registered server metadata.
    profile = plan_engine_profile(plan)
    if lock.get("engineVersion") != profile.version:
        raise MotionRuntimeError("motion.project-engine-mismatch", "工程引擎与动作检查版本不一致，不能回退到其它模板版本。")
    declared = plan.get("package_lock")
    if declared is not None and declared.get("engine_commit") != profile.commit:
        raise MotionRuntimeError("motion.engine-lock-invalid", "动作检查需要所选引擎的固定源码提交。")
    verified = verify_frozen_runtime(runtime, engine_version=profile.version)
    if lock != verified:
        raise MotionRuntimeError("motion.runtime-integrity", "动作检查的源码记录与已核验版本不一致。")
    groups: list[dict[str, Any]] = []
    labels: list[dict[str, str]] = []
    if media_slots is not None and len(media_slots) != len(plan["groups"]):
        raise ValueError("展示视频检查与分镜数量不一致")
    for index, group in enumerate(plan["groups"]):
        definition = resolve_group(group["package_id"], group["package_version"], group["group_id"], engine_version=profile.version)
        labels.append(catalog_slot_labels(definition["slots"]))
        groups.append({key: group[key] for key in ("id", "package_id", "package_version", "group_id", "start_frame", "end_frame")}
                      | {"cues": cues_to_upstream(group)})
        if media_slots is not None:
            groups[-1]["media"] = media_slots[index]
    if not python.is_absolute() or not python.is_file() or not os.access(python, os.X_OK):
        raise MotionRuntimeError("motion.timing-unavailable", "模板动作检查需要已配置的本机 Python。")
    work = Path(tempfile.mkdtemp(prefix="adudir-motion-timing-"))
    try:
        frozen = work / "runtime"
        for relative, expected in lock["files"].items():
            if cancel.is_set():
                raise MotionRuntimeError("motion.cancelled", "模板动作检查已取消。")
            # 临时目录加 packs/ 下的长相对路径在 Windows 上可能超过 MAX_PATH，读写走扩展路径。
            target = io_path(frozen / relative)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(io_path(runtime / relative), target)
            if hashlib.sha256(target.read_bytes()).hexdigest() != expected["sha256"]:
                raise MotionRuntimeError("motion.runtime-copy-changed", "模板源码在检查过程中变化，请重新核验。")
        tree = (runtime / "source-tree.json").read_bytes()
        if hashlib.sha256(tree).hexdigest() != profile.source_tree_sha256:
            raise MotionRuntimeError("motion.runtime-copy-changed", "模板源树在检查过程中变化，请重新核验。")
        (frozen / "source-tree.json").write_bytes(tree)
        (frozen / "baseline.lock.json").write_text(json.dumps(lock))
        (work / "request.json").write_text(json.dumps({"groups": groups}, ensure_ascii=False, allow_nan=False))
        env = child_environment(work=work, executables=[python], runtime=frozen)
        run_command([str(python), "-I", "-B", str(Path(__file__).with_name("timing_worker.py")), str(work)],
                    cwd=work, env=env, cancel_event=cancel, log_path=work / "timing.log",
                    stdout_path=work / "timing.json", timeout=20)
        result = json.loads((work / "timing.json").read_text())
    finally:
        # TemporaryDirectory would reclaim files even if a crashed supervisor
        # cannot prove that its native children stopped. Keep that evidence.
        with quiescent_work(work):
            shutil.rmtree(io_path(work))
    issues: list[dict[str, Any]] = []
    for item in result["issues"]:
        index = item["group_index"]
        if item.get("kind") == "display_video":
            identity = item["slot_id"]
            shortage = re.search(r"needs ([\d.]+)s of media after offset; has ([\d.]+)s", item["official_message"])
            reason = (f"模板需读取 {shortage[1]} 秒视频，当前区间只有 {shortage[2]} 秒，超出模板允许的末帧停留。"
                      if shortage else "视频起点偏移超出素材可用区间。")
            issues.append({**item, "code": "motion.display-video-too-short", "severity": "error",
                "path": f"groups[{index}].slots.{identity}",
                "message": f"分镜 {index + 1} · {labels[index][identity]}：{reason}请扩大取用区间、换用更长视频或调整完整镜头组后再检查。"})
            continue
        tail = item.get("kind") == "sound_tail"
        issues.append({**item, "code": "motion.sound-tail-coverage" if tail else "motion.choreography-conflict",
                       "path": f"groups[{index}]" if tail else f"groups[{index}].cues",
                       "severity": "error", "message": f"分镜 {index + 1}：" + _explanation(item["official_message"])})
    scope = "official-timing-and-sound-tail"
    return {"valid": not issues, "issues": issues, "engine_commit": profile.commit,
            "timing_fingerprint": canonical_digest(groups),
            "scope": scope + ("-and-display-video-capacity" if media_slots is not None else ""),
            "groups": result["accepted"]}
