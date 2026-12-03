"""Presenter candidates on Motion's existing task, account and adoption ledger."""
# This helper shares its owner's private lock and persistence.
# pyright: reportPrivateUsage=false
from __future__ import annotations

import copy
from dataclasses import asdict
import hashlib
import json
from pathlib import Path
import threading
import time
from typing import TYPE_CHECKING, Any

from services.fs_utils import atomic_write_text
from motion.build import file_sha256
from services.motion_presenter_service import PresenterOptions
from state.motion_state import MotionAsset, MotionProject, content_fingerprint
from state.production_run_state import register_artifact, register_run, register_step, update_step_status
from vendor_wording import plain_vendor_text

if TYPE_CHECKING:
    from handlers.motion_handler import MotionHandler


def verified_asset(owner: MotionHandler, p: MotionProject, asset_id: str, kinds: tuple[str, ...]) -> MotionAsset:
    asset = next((a for a in p.assets if a.asset_id == asset_id and a.kind in kinds), None)
    if asset is None:
        raise ValueError("请选用当前工程已登记的参考和配音素材")
    path = Path(asset.path)
    if (path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(owner._dir(p.project_id).resolve())
            or path.stat().st_size != asset.size_bytes or file_sha256(path) != asset.sha256):
        raise ValueError("输入素材与工程登记不一致，请重新核对")
    return asset


def inputs(owner: MotionHandler, p: MotionProject, choice: PresenterOptions) -> tuple[MotionAsset, MotionAsset]:
    script, speech = p.script_preparation, p.speech_preparation
    if (p.executable_trust != "local" or p.entry_mode == "recorded_video" or not script or not script["confirmed"]
            or not speech or speech["script_sha256"] != script["content_sha256"]):
        raise ValueError("请先确认文案并采用对应的完整配音，再准备人物视频")
    return (verified_asset(owner, p, choice.reference_asset_id, ("image",) if choice.mode == "photo" else ("video",)),
            verified_asset(owner, p, speech["audio_asset_id"], ("tts_audio",)))


def quote(owner: MotionHandler, project_id: str, base_revision: int, options: dict[str, Any]) -> dict[str, Any]:
    p = owner.get(project_id); owner._check_revision(p, base_revision)
    choice = PresenterOptions.model_validate(options)
    reference, audio = inputs(owner, p, choice)
    assert p.speech_preparation is not None and p.script_preparation is not None
    if owner._presenter is None:
        raise RuntimeError("人物视频准备服务尚未就绪")
    result = owner._presenter.quote(choice, p.speech_preparation["duration_ms"])
    return {**result, "options": choice.model_dump(), "observed_revision": p.revision,
            "reference_sha256": reference.sha256, "audio_sha256": audio.sha256,
            "script_sha256": p.script_preparation["content_sha256"]}


def start(owner: MotionHandler, project_id: str, base_revision: int, source_action_id: str,
          options: dict[str, Any], approved_credits: int) -> dict[str, Any]:
    from handlers.motion_handler import MotionConflictError
    choice = PresenterOptions.model_validate(options)
    if type(approved_credits) is not int or approved_credits < 0 or not 0 < len(source_action_id) <= 200:
        raise ValueError("请提供有效人物制作操作与已确认报价")
    with owner._lock:
        p = owner._require(project_id)
        old = next((b for b in p.builds if b.get("source_action_id") == source_action_id), None)
        if old:
            if (old.get("operation") != "prepare-presenter" or old.get("options") != choice.model_dump()
                    or old.get("approved_credits") != approved_credits
                    or content_fingerprint(p) not in (old.get("input_fingerprint"), old.get("output_fingerprint"))):
                raise MotionConflictError("同一人物制作操作不能重复用于不同输入")
            return copy.deepcopy(old)
    pricing = quote(owner, project_id, base_revision, options)
    if pricing["estimated_credits"] > approved_credits:
        raise MotionConflictError("人物渠道报价已增加，请重新核对；尚未预扣或调用")
    if owner._billing is None or owner._presenter is None:
        raise RuntimeError("人物制作或计费服务尚未就绪")
    lease = owner._presenter.lease(choice, generation=pricing["generation"])
    # Capture the ledger account alongside the by-value provider lease, not
    # after a potentially hours-long remote call or account switch.
    billing = owner._billing_account_factory() if owner._billing_account_factory else owner._billing
    snapshot = owner.get(project_id)
    reference, audio = inputs(owner, snapshot, choice)
    with owner._lock:
        p = owner._require(project_id); owner._check_revision(p, base_revision)
        if any(b.get("source_action_id") == source_action_id for b in p.builds):
            raise MotionConflictError("人物任务已登记，请读取当前任务")
        if any(b["status"] in ("pending", "running") for b in p.builds):
            raise MotionConflictError("Motion 已有进行中的任务")
        fingerprint = content_fingerprint(p)
        if fingerprint != content_fingerprint(snapshot):
            raise MotionConflictError("人物制作输入已变化")
        run = register_run(project_id=project_id, project_type="motion")
        register_step(run, step_id="motion.prepare-presenter", label="准备人物口播视频", produces=["resources"])
        update_step_status(run, step_id="motion.prepare-presenter", status="running")
        directory = owner._dir(project_id) / "builds" / run.id / "attempt-1"
        directory.mkdir(parents=True, exist_ok=False)
        record = {"run_id": run.id, "operation": "prepare-presenter", "source_action_id": source_action_id,
                  "base_revision": p.revision, "input_fingerprint": fingerprint, "options": choice.model_dump(),
                  "quote": pricing, "approved_credits": approved_credits, "status": "running", "applied": False,
                  "started_at": time.time(), "attempt_path": str(directory)}
        p.builds.append(record); owner._runs[run.id] = run
        register_artifact(run, artifact_type="memo", title="人物视频任务", producer="motion.prepare-presenter",
                          provenance=copy.deepcopy(record), artifact_id="motion.presenter-task")
        owner._save(p, content_changed=False); owner._persist_run(run)
        cancel = threading.Event(); owner._cancel[run.id] = cancel

    def work() -> None:
        error, result = None, None
        meta = {key: pricing[key] for key in ("service_kind", "provider", "model", "duration_ms", "reference_sha256", "audio_sha256", "script_sha256")}
        meta.update(module="voiceover", project_type="motion", project_id=project_id, run_id=run.id,
                    operation="prepare-presenter", source_action_id=source_action_id, attempt=1,
                    reference_asset_id=reference.asset_id, audio_asset_id=audio.asset_id)
        try:
            owner._presenter.ensure_current(lease)
            if cancel.is_set():
                raise RuntimeError("人物视频准备已取消")
            with billing.billed(ref_id=f"{pricing['service_kind']}:motion:{project_id}:{run.id}:attempt-1",
                    estimated_credits=pricing["estimated_credits"], meta=meta, reason="Motion 人物视频准备") as bill:
                result = owner._presenter.prepare(lease=lease, reference=reference, audio=audio,
                    speech=snapshot.speech_preparation, directory=directory, cancel=cancel)
                if cancel.is_set():
                    raise RuntimeError("人物视频已取消，未采用返回产物")
                bill.meta_settle = {**meta, "output_asset_id": result["output_asset_id"],
                    "provider_job_id": result["provider_job_id"], "consume_coins": result["consume_coins"],
                    "actual_video_duration_ms": result["video_duration_ms"], "decoded_video_frames": result["decoded_video_frames"],
                    "audio_samples": result["audio_samples"]}
            receipt = directory / "presenter-result.json"
            atomic_write_text(receipt, json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))
            digest = hashlib.sha256(receipt.read_bytes()).hexdigest()
            asset = MotionAsset("mtp_" + run.id + "_" + digest[:16], str(receipt), receipt.name, digest,
                                receipt.stat().st_size, "presenter_receipt")
            result["assets"].append(asdict(asset)); result["receipt_asset_id"] = asset.asset_id
        except Exception as exc:
            error = plain_vendor_text(str(exc))
        with owner._lock:
            current = owner._require(project_id)
            entry = next(b for b in current.builds if b["run_id"] == run.id)
            entry.update(status="cancelled" if cancel.is_set() else "failed" if error else "done", error=error,
                         finished_at=time.time(), stale=content_fingerprint(current) != fingerprint)
            if result:
                entry["result"] = result
                for encoded in result["assets"]:
                    if not any(a.asset_id == encoded["asset_id"] for a in current.assets):
                        current.assets.append(MotionAsset(**encoded))
                register_artifact(run, artifact_type="memo", title="人物视频候选", producer="motion.prepare-presenter",
                    artifact_id="motion.presenter-result", provenance={"output_asset_id": result["output_asset_id"],
                        "quality_review": "required", "stale": entry["stale"], "applied": False})
            update_step_status(run, step_id="motion.prepare-presenter", status="failed" if error or cancel.is_set() else "done", error_message=error)
            run.artifacts[0].provenance.update(copy.deepcopy(entry))
            owner._save(current, content_changed=False); owner._persist_run(run); owner._cancel.pop(run.id, None)
    try:
        owner._runner.run_background(work, task_name=f"motion-presenter:{project_id}:{run.id}")
    except Exception as exc:
        with owner._lock:
            p = owner._require(project_id)
            entry = next(b for b in p.builds if b["run_id"] == run.id)
            entry.update(status="failed", error=plain_vendor_text(str(exc)), finished_at=time.time())
            update_step_status(run, step_id="motion.prepare-presenter", status="failed", error_message=plain_vendor_text(str(exc)))
            run.artifacts[0].provenance.update(copy.deepcopy(entry))
            owner._save(p, content_changed=False); owner._persist_run(run); owner._cancel.pop(run.id, None)
        raise
    return copy.deepcopy(record)


def adopt(owner: MotionHandler, project_id: str, base_revision: int, run_id: str) -> MotionProject:
    from handlers.motion_handler import MotionConflictError
    snapshot = owner.get(project_id)
    entry = next((b for b in snapshot.builds if b["run_id"] == run_id), None)
    if (not entry or entry.get("operation") != "prepare-presenter" or entry["status"] != "done" or entry.get("imported_history")
            or entry.get("cancel_requested") or snapshot.executable_trust != "local"):
        raise ValueError("没有可采用的本机人物候选")
    result = entry["result"]
    for encoded in result["assets"]:
        asset = verified_asset(owner, snapshot, encoded["asset_id"], (encoded["kind"],))
        if asdict(asset) != encoded:
            raise MotionConflictError("人物候选证据已变化")
    receipt = next(a for a in result["assets"] if a["asset_id"] == result["receipt_asset_id"])
    expected = {k: v for k, v in result.items() if k != "receipt_asset_id"}
    expected["assets"] = [a for a in result["assets"] if a["asset_id"] != result["receipt_asset_id"]]
    if json.loads(Path(receipt["path"]).read_text()) != expected:
        raise MotionConflictError("人物任务回执不一致")
    reference, audio = inputs(owner, snapshot, PresenterOptions.model_validate(entry["options"]))
    if (reference.sha256, audio.sha256) != (result["reference_sha256"], result["audio_sha256"]):
        raise MotionConflictError("人物输入证据已变化")
    with owner._lock:
        p = copy.deepcopy(owner._require(project_id))
        current = next(b for b in p.builds if b["run_id"] == run_id)
        fingerprint = content_fingerprint(p)
        if current.get("applied") and current.get("output_fingerprint") == fingerprint:
            return p
        owner._check_revision(p, base_revision)
        if fingerprint != entry["input_fingerprint"] or fingerprint != content_fingerprint(snapshot) or current.get("result") != result:
            raise MotionConflictError("工程已更新，未替换当前主视频")
        current["previous_source"] = asdict(p.source) if p.source else None
        p.source = next(a for a in p.assets if a.asset_id == result["output_asset_id"] and a.kind == "video")
        p.edit_map = []; owner._invalidate_content_dependents(p)
        if p.subtitle:
            p.subtitle.update(confirmed=False, valid=False, issues=[{"code": "subtitle.source-changed",
                "message": "人物视频已采用，请重新核对字幕关联", "severity": "error"}])
        current.update(applied=True, adopted_at=time.time(), output_fingerprint=content_fingerprint(p))
        owner._save(p); owner._projects[project_id] = p
        run = owner._runs.get(run_id)
        if run:
            approved = register_artifact(run, artifact_type="memo", title="采用人物主视频", producer="motion.prepare-presenter", source="user",
                artifact_id="motion.presenter-adoption", provenance={"input_fingerprint": fingerprint,
                    "output_fingerprint": content_fingerprint(p), "source_asset_id": p.source.asset_id, "revision": p.revision,
                    "quality_review": "user-adopted", "word_timing_source": "none"})
            approved.status = "approved"; owner._persist_run(run)
        return copy.deepcopy(p)
