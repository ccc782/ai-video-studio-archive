"""Motion speech preparation on the shared ProductionRun and billing lifecycle."""
# Handler implementation helper: it shares the owner's private lock/ledger.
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
import user_token

from services.fs_utils import atomic_write_text
from services.motion_speech_service import SpeechOptions
from state.motion_state import MotionAsset, MotionProject, content_fingerprint
from state.production_run_state import register_artifact, register_run, register_step, update_step_status
from vendor_wording import plain_vendor_text

if TYPE_CHECKING:
    from handlers.motion_handler import MotionHandler


def quote(owner: MotionHandler, project_id: str, base_revision: int, options: dict[str, Any]) -> dict[str, Any]:
    choice = SpeechOptions.model_validate(options)
    snapshot = owner.get(project_id)
    owner._check_revision(snapshot, base_revision)
    script = snapshot.script_preparation
    if snapshot.executable_trust != "local" or snapshot.entry_mode == "recorded_video" or not script or not script["confirmed"]:
        raise ValueError("请先保存并确认本机工程文案，再准备配音")
    if len(script["text"]) > 24000:
        raise ValueError("本次配音支持完整正文至 24000 字符，请保留长稿并手动确定要制作的版本")
    if owner._speech is None:
        raise RuntimeError("配音准备服务尚未就绪")
    if choice.reference_asset_id is not None:
        from handlers.motion_presenter_jobs import verified_asset
        reference = verified_asset(owner, snapshot, choice.reference_asset_id, ("audio", "video"))
    else:
        reference = None
    result = owner._speech.quote_selection(choice, script["text"])
    quoted = {**result, "options": choice.selection(), "script_sha256": script["content_sha256"],
            "reference_sha256": reference.sha256 if reference else None,
            "observed_revision": snapshot.revision}
    quoted["quote_sha256"] = hashlib.sha256(json.dumps(quoted, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()).hexdigest()
    return quoted


def start(owner: MotionHandler, project_id: str, base_revision: int, source_action_id: str,
          options: dict[str, Any], approved_credits: int, approved_quote_sha256: str | None = None) -> dict[str, Any]:
    from handlers.motion_handler import MotionConflictError
    choice = SpeechOptions.model_validate(options)
    if type(approved_credits) is not int or approved_credits < 0 or not 0 < len(source_action_id) <= 200:
        raise ValueError("请提供有效的配音操作与已确认报价")
    # Lost acknowledgements must never repeat an executed vendor request.
    with owner._lock:
        p = owner._require(project_id)
        previous = next((b for b in p.builds if b.get("source_action_id") == source_action_id), None)
        if previous:
            if (previous.get("operation") != "prepare-speech" or previous.get("options") != choice.selection()
                    or previous.get("approved_credits") != approved_credits
                    or previous.get("approved_quote_sha256") != approved_quote_sha256
                    or content_fingerprint(p) not in (previous.get("input_fingerprint"), previous.get("output_fingerprint"))):
                raise MotionConflictError("同一配音操作不能用于不同输入或已变化的工程")
            return copy.deepcopy(previous)
    pricing = quote(owner, project_id, base_revision, options)
    if choice.voice == "clone" and approved_quote_sha256 != pricing["quote_sha256"]:
        raise MotionConflictError("克隆音色、参考、文案或报价已变化，请重新核对；尚未预扣或调用")
    if pricing["estimated_credits"] > approved_credits:
        raise MotionConflictError("配音报价已增加，请重新核对；尚未预扣或调用服务")
    if pricing["provider"] != "local_say" and owner._billing is None:
        raise RuntimeError("付费配音的计费服务尚未就绪")
    speech_service = owner._speech
    assert speech_service is not None
    lease = speech_service.lease(choice, generation=pricing["generation"], identity=pricing["voice_identity"])
    # Freeze both credentials and ledger account before the worker is queued.
    if pricing["provider"] != "local_say" and owner._billing_account_factory and lease.actor:
        with user_token.unchanged(lease.actor or ""):
            billing = owner._billing_account_factory()
    else:
        billing = (owner._billing_account_factory() if pricing["provider"] != "local_say" and owner._billing_account_factory else owner._billing)
    speech_service.ensure_current(lease)
    reference = None
    if choice.reference_asset_id is not None:
        from handlers.motion_presenter_jobs import verified_asset
        reference = verified_asset(owner, owner.get(project_id), choice.reference_asset_id, ("audio", "video"))
        if reference.sha256 != pricing["reference_sha256"]:
            raise MotionConflictError("克隆参考素材已变化，请重新核对")
    with owner._lock:
        p = owner._require(project_id)
        owner._check_revision(p, base_revision)
        # Another request may have reserved this ID while pricing performed IO.
        if any(b.get("source_action_id") == source_action_id for b in p.builds):
            raise MotionConflictError("配音操作已经登记，请读取当前任务")
        if any(b["status"] in ("pending", "running") for b in p.builds):
            raise MotionConflictError("Motion 已有进行中的任务")
        snapshot = copy.deepcopy(p); fingerprint = content_fingerprint(p)
        if snapshot.script_preparation is None:
            raise MotionConflictError("配音文案已变化，请重新核对")
        script_text = snapshot.script_preparation["text"]
        run = register_run(project_id=project_id, project_type="motion")
        register_step(run, step_id="motion.prepare-speech", label="准备文案配音", produces=["memo"])
        update_step_status(run, step_id="motion.prepare-speech", status="running")
        directory = owner._dir(project_id) / "builds" / run.id / "attempt-1"
        directory.mkdir(parents=True, exist_ok=False)
        record = {"run_id": run.id, "operation": "prepare-speech", "source_action_id": source_action_id,
                  "base_revision": p.revision, "input_fingerprint": fingerprint, "options": choice.selection(),
                  "quote": pricing, "approved_credits": approved_credits, "approved_quote_sha256": approved_quote_sha256,
                  "status": "running", "applied": False,
                  "started_at": time.time(), "attempt_path": str(directory)}
        p.builds.append(record); owner._runs[run.id] = run
        register_artifact(run, artifact_type="memo", title="文案配音任务", producer="motion.prepare-speech",
                          provenance=copy.deepcopy(record), artifact_id="motion.speech-task")
        owner._save(p, content_changed=False); owner._persist_run(run)
        cancel = threading.Event(); owner._cancel[run.id] = cancel

    def work() -> None:
        error, result = None, None
        meta = {"service_kind": pricing["service_kind"], "provider": pricing["provider"], "model": pricing["pricing_model"],
                "actual_model": pricing["model"], "chars": pricing["chars"], "module": "voiceover", "project_type": "motion",
                "project_id": project_id, "run_id": run.id, "operation": "prepare-speech", "voice": choice.voice,
                "script_sha256": pricing["script_sha256"], "source_action_id": source_action_id, "attempt": 1,
                "voice_identity": pricing["voice_identity"], "pricing_unit": pricing["pricing_unit"],
                "request_count": pricing["request_count"], "reference_sha256": pricing["reference_sha256"]}
        try:
            if cancel.is_set():
                raise RuntimeError("配音准备已取消")
            speech_service.verify_owned_voice(lease)
            clipped = speech_service.prepare_reference(reference, choice, directory, cancel) if reference else None
            speech_service.ensure_current(lease)
            from contextlib import nullcontext
            billed = (billing.billed(ref_id=f"{pricing['service_kind']}:motion:{project_id}:{run.id}:attempt-1",
                estimated_credits=pricing["estimated_credits"], meta=meta, reason="Motion 文案配音")
                if pricing["provider"] != "local_say" else nullcontext(None))
            with billed as bill:
                result = speech_service.prepare(script_text, choice, directory, cancel, lease=lease,
                    reference=clipped, reference_sha256=pricing["reference_sha256"])
                if cancel.is_set():
                    raise RuntimeError("配音准备已取消，产物保留供核对")
                speech_service.ensure_current(lease)
                if (result["script_sha256"] != pricing["script_sha256"] or result["provider"] != choice.provider
                        or result["voice"] != choice.voice or result["voice_identity"] != pricing["voice_identity"]
                        or len(result["vendor_calls"]) != pricing["request_count"]):
                    raise ValueError("配音产物与已确认文案或服务不一致")
                if bill is not None:
                    bill.meta_settle = {**meta, "duration_ms": result["duration_ms"], "samples": result["samples"],
                                        "audio_asset_id": result["audio_asset_id"], "vendor_calls": result["vendor_calls"]}
            receipt = directory / "speech-result.json"
            atomic_write_text(receipt, json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False))
            digest = hashlib.sha256(receipt.read_bytes()).hexdigest()
            receipt_id = "mts_" + run.id + "_" + digest[:16]
            result["assets"].append(asdict(MotionAsset(receipt_id, str(receipt), receipt.name,
                digest, receipt.stat().st_size, "tts_receipt")))
            result["receipt_asset_id"] = receipt_id
        except Exception as exc:
            error = plain_vendor_text(str(exc))
        with owner._lock:
            current = owner._require(project_id)
            entry = next(b for b in current.builds if b["run_id"] == run.id)
            entry.update(status="cancelled" if cancel.is_set() else "failed" if error else "done", error=error,
                finished_at=time.time(), stale=content_fingerprint(current) != fingerprint)
            if result:
                entry["result"] = result
                for asset in result.get("assets", []):
                    if not any(a.asset_id == asset["asset_id"] for a in current.assets):
                        current.assets.append(MotionAsset(**asset))
                register_artifact(run, artifact_type="memo", title="配音准备产物", producer="motion.prepare-speech",
                    artifact_id="motion.speech-result", provenance={"audio_asset_id": result["audio_asset_id"],
                        "script_sha256": pricing["script_sha256"], "stale": entry["stale"], "applied": False})
            update_step_status(run, step_id="motion.prepare-speech", status="failed" if error or cancel.is_set() else "done", error_message=error)
            run.artifacts[0].provenance.update(copy.deepcopy(entry))
            owner._save(current, content_changed=False); owner._persist_run(run); owner._cancel.pop(run.id, None)
    try:
        owner._runner.run_background(work, task_name=f"motion-speech:{project_id}:{run.id}")
    except Exception as exc:
        with owner._lock:
            current = owner._require(project_id)
            record = next(b for b in current.builds if b["run_id"] == run.id)
            record.update(status="failed", error=plain_vendor_text(str(exc)), finished_at=time.time())
            update_step_status(run, step_id="motion.prepare-speech", status="failed", error_message=plain_vendor_text(str(exc)))
            run.artifacts[0].provenance.update(copy.deepcopy(record))
            owner._save(current, content_changed=False); owner._persist_run(run); owner._cancel.pop(run.id, None)
        raise
    return copy.deepcopy(record)


def adopt(owner: MotionHandler, project_id: str, base_revision: int, run_id: str) -> MotionProject:
    from handlers.motion_handler import MotionConflictError
    snapshot = owner.get(project_id)
    entry = next((b for b in snapshot.builds if b["run_id"] == run_id), None)
    if (not entry or entry.get("operation") != "prepare-speech" or entry["status"] != "done"
            or entry.get("imported_history") or entry.get("cancel_requested") or snapshot.executable_trust != "local"):
        raise ValueError("没有可采用的本机文案配音")
    result = entry["result"]
    for encoded in result["assets"]:
        asset = next((a for a in snapshot.assets if a.asset_id == encoded["asset_id"]), None)
        path = Path(encoded["path"])
        if (not asset or asdict(asset) != encoded or path.is_symlink() or not path.resolve().is_relative_to(owner._dir(project_id).resolve())
                or hashlib.sha256(path.read_bytes()).hexdigest() != asset.sha256):
            raise MotionConflictError("配音证据已改变，请保留产物并重新核对")
    receipt = next(a for a in result["assets"] if a["asset_id"] == result["receipt_asset_id"])
    original = json.loads(Path(receipt["path"]).read_text())
    expected = {key: value for key, value in result.items() if key != "receipt_asset_id"}
    expected["assets"] = [a for a in result["assets"] if a["asset_id"] != result["receipt_asset_id"]]
    if original != expected:
        raise MotionConflictError("配音任务回执不一致")
    with owner._lock:
        p = copy.deepcopy(owner._require(project_id))
        current = next(b for b in p.builds if b["run_id"] == run_id)
        fingerprint = content_fingerprint(p)
        if current.get("applied") and current.get("output_fingerprint") == fingerprint:
            return p
        owner._check_revision(p, base_revision)
        if fingerprint != entry["input_fingerprint"] or content_fingerprint(snapshot) != fingerprint or current.get("result") != result:
            raise MotionConflictError("文案或工程已变化，未替换当前配音")
        if not p.script_preparation or not p.script_preparation["confirmed"] or p.script_preparation["content_sha256"] != result["script_sha256"]:
            raise MotionConflictError("配音对应的文案已变化或尚未确认")
        p.speech_preparation = {key: result[key] for key in ("audio_asset_id", "evidence_asset_id", "script_sha256", "duration_ms", "samples", "sample_rate", "provider", "voice", "model")}
        for key in ("voice_identity", "reference_sha256", "vendor_calls"):
            if key in result:
                p.speech_preparation[key] = copy.deepcopy(result[key])
        p.speech_preparation["run_id"] = run_id
        p.current_build_id = None
        current.update(applied=True, adopted_at=time.time(), output_fingerprint=content_fingerprint(p))
        owner._save(p); owner._projects[project_id] = p
        run = owner._runs.get(run_id)
        if run:
            receipt = register_artifact(run, artifact_type="memo", title="采用文案配音", producer="motion.prepare-speech", source="user",
                artifact_id="motion.speech-adoption", provenance={"project_id": project_id, "run_id": run_id,
                    "input_fingerprint": fingerprint, "output_fingerprint": content_fingerprint(p), "revision": p.revision})
            receipt.status = "approved"; owner._persist_run(run)
        return copy.deepcopy(p)
