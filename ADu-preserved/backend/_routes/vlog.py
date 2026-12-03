"""VLOG 工坊 API routes — thin plumbing over ``VlogHandler``.

Endpoint shape mirrors ``_routes/subtitle.py``: every mutation returns the
full ``VlogProject`` as a dict (asdict) so the frontend has one
authoritative snapshot per response and never needs to merge partial
patches client-side.
"""

from __future__ import annotations

import logging
import time
from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from handlers.vlog_handler import VlogHandler
from services.creation_runtime.vlog_planning_projector import (
    vlog_planning_project_signature,
)
from state import get_state_service

from _routes._tier1_gate import require_tier1_ready
from fastapi import Depends as _Depends
from vendor_wording import plain_vendor_text

_logger = logging.getLogger(__name__)

# Tier-1 gate — see _routes/_tier1_gate.py
router = APIRouter(
    prefix="/api/vlog", tags=["vlog"],
    dependencies=[_Depends(require_tier1_ready)],
)


SourceKindLiteral = Literal["main", "bcam", "dji", "screen", "broll", "archive"]
PlatformLiteral = Literal["douyin", "wechat", "youtube", "bilibili", "xiaohongshu", "reels"]
AspectLiteral = Literal["16:9", "9:16", "1:1", "4:5"]


# ── Request models ───────────────────────────────────────────────────────


class VlogProjectIdRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # LLM routing: empty fields → backend default (Gemini Flash). Set
    # ``llm_provider`` to ``chatgpt`` / ``anthropic`` to use GPT / Claude
    # for analyze / plan / audit / alt-cuts.
    llm_provider: str = ""
    model: str = ""
    # Additive migration switch: legacy callers keep plan+critic semantics;
    # the desktop opts into one backend-owned plan→critic→audit→alt chain.
    full_chain: bool = False
    # Present only for a confirmed workspace conversation action. Legacy
    # toolbar calls omit both fields and retain their existing behavior.
    source_action_id: str | None = None
    base_revision: str | None = None


class VlogRegisterClipRequest(BaseModel):
    """Register an existing on-disk file as a clip — no upload, no copy.

    Big VLOG source files stay where the user shot them. The Electron
    renderer obtains the absolute path via ``showOpenFileDialog`` and
    passes it here.
    """
    project_id: str = Field(min_length=1)
    path: str = Field(min_length=1)
    kind: Literal["main", "bcam", "dji", "screen", "broll", "archive"]
    label: str | None = None


class VlogRegisterDirectoryRequest(BaseModel):
    """Batch-register every video file inside a directory."""
    project_id: str = Field(min_length=1)
    directory: str = Field(min_length=1)
    kind: Literal["main", "bcam", "dji", "screen", "broll", "archive"]
    recursive: bool = True


class VlogRemoveClipRequest(BaseModel):
    project_id: str = Field(min_length=1)
    clip_id: str = Field(min_length=1)


class VlogGoalUpdateRequest(BaseModel):
    project_id: str = Field(min_length=1)
    theme: str | None = None
    tone: str | None = None
    platform: PlatformLiteral | None = None
    aspect: AspectLiteral | None = None
    target_length_s_min: int | None = Field(default=None, ge=10, le=3600)
    target_length_s_max: int | None = Field(default=None, ge=10, le=3600)
    cast: list[dict[str, str]] | None = None
    must_keep: list[str] | None = None
    must_cut: list[str] | None = None
    # BCP-47. Determines what phrases get translated INTO (the rest is
    # treated as already-primary) and which language the LLM uses for
    # editorial copy. Optional — handler keeps existing value if omitted.
    primary_language: str | None = Field(default=None, max_length=10)
    # ASR engine key — "whisper" (local) / "gemini" / "elevenlabs" / "fake". Optional.
    asr_engine: Literal["whisper", "gemini", "elevenlabs", "fake"] | None = None
    # F06 — editor's structural preferences (technique selector +
    # narrative agent inputs). Previously the frontend sent these but
    # Pydantic silently dropped them; now they reach the handler.
    pinned_techniques: list[str] | None = None
    banned_techniques: list[str] | None = None
    target_scene_count: int | None = Field(default=None, ge=0, le=40)
    scene_length_hint: Literal["short", "medium", "long", ""] | None = None
    shoot_date: str | None = Field(default=None, max_length=40)
    # V3 — VlogTemplate lock-in (the "VLOG craft package" the project
    # was built against). Empty/None means "no template, generic 5-act".
    # When set, the template's narrative_mode is applied as default
    # unless narrative_mode is also explicitly set.
    template_id: str | None = Field(default=None, max_length=80)
    narrative_mode: Literal["chronological", "story_arc"] | None = None


class VlogAltCutsRequest(BaseModel):
    project_id: str = Field(min_length=1)
    presets: list[dict[str, Any]] | None = None
    llm_provider: str = ""
    model: str = ""


class VlogPlanningCancelRequest(BaseModel):
    project_id: str = Field(min_length=1)
    run_id: str | None = None
    attempt_id: str | None = None


class VlogUpdateSceneRequest(BaseModel):
    """Patch select fields on ONE scene of the current EDL.

    Backend whitelist enforces which fields can be patched (scene_goal /
    narration_suggestion / music_note / subtitle_design_note /
    voiceover_line / editor_note). Other fields are silently dropped.
    """
    project_id: str = Field(min_length=1)
    scene_id: str = Field(min_length=1)
    scene_goal: str | None = None
    narration_suggestion: str | None = None
    music_note: str | None = None
    subtitle_design_note: str | None = None
    voiceover_line: str | None = None
    editor_note: str | None = None


# ── Helpers ──────────────────────────────────────────────────────────────


def _require_vlog(handler: AppHandler) -> VlogHandler:
    sh = getattr(handler, "vlog", None)
    if not isinstance(sh, VlogHandler):
        raise HTTPError(status_code=503, detail="vlog module not initialized")
    return sh


# ── Routes ───────────────────────────────────────────────────────────────


@router.post("/get-or-create")
def get_or_create_project(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Idempotent project shell — FE calls on tab open to seed the empty UI."""
    sh = _require_vlog(handler)
    return asdict(sh.get_or_create(req.project_id))


@router.post("/get")
def get_project(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    project = sh.get(req.project_id)
    if project is None:
        raise HTTPError(status_code=404, detail=f"vlog project not found: {req.project_id}")
    return asdict(project)


@router.get("/disk-projects")
def list_disk_projects(
    handler: AppHandler = Depends(get_state_service),
) -> list[dict[str, object]]:
    """Every project with VLOG state on disk — id + card summary.

    Home polls this once per mount to ADOPT CLI-created projects the GUI
    has never seen (the project list lives in renderer localStorage; the
    backend data root is the source of truth for what actually exists).
    Registered before ``/{project_id}/cover`` so the literal path wins.
    """
    sh = _require_vlog(handler)
    return sh.list_disk_projects()


@router.post("/register-clip")
def register_clip(
    req: VlogRegisterClipRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Register an existing on-disk file as a source clip. NO file copy.

    Big VLOG sources stay in place — we only persist the absolute path
    + probed metadata. Re-registering the same path is a no-op (dedupe).
    """
    sh = _require_vlog(handler)
    try:
        project = sh.register_clip(
            req.project_id,
            source_path=Path(req.path),
            kind=req.kind,
            label=req.label,
        )
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return asdict(project)


@router.post("/register-directory")
def register_directory(
    req: VlogRegisterDirectoryRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Batch-register all video files under a directory. Returns the
    updated project plus a ``report`` summarizing added / skipped / failed.

    Walks recursively by default (typical SD-card / DCIM dumps nest clips).
    """
    sh = _require_vlog(handler)
    try:
        project, report = sh.register_directory(
            req.project_id,
            directory=Path(req.directory),
            kind=req.kind,
            recursive=req.recursive,
        )
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return {"project": asdict(project), "report": report}


@router.post("/remove-clip")
def remove_clip(
    req: VlogRemoveClipRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        project = sh.remove_clip(req.project_id, req.clip_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return asdict(project)


@router.post("/set-goal")
def set_goal(
    req: VlogGoalUpdateRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    patch = req.model_dump(exclude_none=True, exclude={"project_id"})
    try:
        project = sh.set_goal(req.project_id, patch)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return asdict(project)


@router.post("/transcribe-all")
def transcribe_all(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Kick off ASR on all not-yet-transcribed clips — returns immediately
    with pipeline_stage=transcribing. Caller polls /api/vlog/get to track
    per-clip status updates."""
    sh = _require_vlog(handler)
    try:
        project = sh.transcribe_all(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=503, detail=str(exc)) from exc
    return asdict(project)


@router.post("/share-script")
def share_script(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """分享剪辑脚本：render the plan → HTML → upload to adudir.com → return
    the project (with share_url/share_token/shared_at filled). The link is
    PUBLIC; the frontend warns the user before/after sharing."""
    from services.share_service import ShareError
    sh = _require_vlog(handler)
    try:
        project = sh.share_script(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=503, detail=str(exc)) from exc
    except ShareError as exc:
        raise HTTPError(status_code=502, detail=str(exc)) from exc
    return asdict(project)


@router.post("/revoke-share")
def revoke_share(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """撤销分享链接（链接随即失效）。"""
    sh = _require_vlog(handler)
    try:
        project = sh.revoke_script_share(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return asdict(project)


@router.post("/triage/run")
def triage_run(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """素材筛选 — kick off the screening pass (near-duplicate frames /
    repeated speech / quality flags / ASR-skip marks). Returns immediately
    with pipeline_stage=triaging; suggestions land on clip.triage and the
    Materials tab's review panel asks the user to confirm."""
    sh = _require_vlog(handler)
    try:
        project = sh.run_triage(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=503, detail=str(exc)) from exc
    return asdict(project)


class VlogTriageDecisionItem(BaseModel):
    clip_id: str = Field(min_length=1)
    decision: Literal["keep", "exclude"]


class VlogTriageDecideRequest(BaseModel):
    project_id: str = Field(min_length=1)
    decisions: list[VlogTriageDecisionItem]


@router.post("/triage/decide")
def triage_decide(
    req: VlogTriageDecideRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Apply the user's review-panel verdicts. Marks them user-owned so a
    triage re-run never flips them back."""
    sh = _require_vlog(handler)
    try:
        project = sh.decide_triage(
            req.project_id,
            [(d.clip_id, d.decision) for d in req.decisions],
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


class VlogRetryTranscribeRequest(BaseModel):
    project_id: str = Field(min_length=1)
    clip_id: str = Field(min_length=1)


@router.post("/retry-transcribe-clip")
def retry_transcribe_clip(
    req: VlogRetryTranscribeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Retry ASR for a single failed clip. Returns immediately;
    the materials tab polls for status."""
    sh = _require_vlog(handler)
    try:
        project = sh.retry_transcribe_clip(req.project_id, req.clip_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return asdict(project)


@router.post("/analyze")
def analyze(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        project = sh.analyze(
            req.project_id,
            llm_provider=req.llm_provider, model=req.model,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        # 管线忙(已有分析/转写在跑)→ 409,与 transcribe_all/replan 一致,不误报 500
        raise HTTPError(status_code=409, detail=str(exc)) from exc
    return asdict(project)


@router.post("/plan")
def plan(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    source_action_id = (req.source_action_id or "").strip()
    if source_action_id:
        projector = getattr(handler, "vlog_planning_production_projector", None)
        if projector is None:
            raise HTTPError(status_code=503, detail="VLOG 方案任务追踪服务仍在启动")
        project = sh.get(req.project_id)
        if project is None:
            raise HTTPError(
                status_code=404,
                detail=f"vlog project {req.project_id!r} not found",
            )
        if (
            project.planning_attempt_status == "running"
            and project.planning_run_id
            and projector.get(project.planning_run_id) is None
        ):
            raise HTTPError(
                status_code=409,
                detail="当前已有从专业工作台启动的 VLOG 方案任务，请等待或先取消",
            )
        base_signature = vlog_planning_project_signature(project)
        try:
            start = projector.start_plan(
                req.project_id,
                source_action_id=source_action_id,
                llm_provider=req.llm_provider,
                model=req.model,
                full_chain=req.full_chain,
                base_revision=req.base_revision,
                base_project_signature=base_signature,
                clip_count=len(project.clips),
                existing_scene_count=len(project.edl.scenes) if project.edl else 0,
            )
        except ValueError as exc:
            raise HTTPError(status_code=400, detail=str(exc)) from exc
        if start.conflict_reason == "input_fingerprint_mismatch":
            raise HTTPError(
                status_code=409,
                detail="同一 VLOG action 已绑定另一组方案参数，请重新发起",
            )
        if start.conflict_reason == "project_single_flight":
            raise HTTPError(
                status_code=409,
                detail=f"该工程已有 VLOG 方案任务正在运行（run_id={start.run_id}）",
            )
        if start.conflict_reason == "project_changed":
            raise HTTPError(
                status_code=409,
                detail="VLOG 素材、目标或已有方案已变化，请按当前工程重新发起",
            )
        if start.replayed:
            if not projector.replay_is_current(start.run_id, project):
                raise HTTPError(
                    status_code=409,
                    detail="原 VLOG 方案完成后工程内容已变化，请按当前状态重新发起",
                )
            payload = asdict(project)
            payload.update({
                "production_run_id": start.run_id,
                "production_attempt_id": start.attempt_id,
                "replayed": True,
                "already_running": False,
            })
            return payload
        if start.already_running:
            payload = asdict(project)
            payload.update({
                "production_run_id": start.run_id,
                "production_attempt_id": start.attempt_id,
                "replayed": False,
                "already_running": True,
            })
            return payload
        try:
            project = sh.plan(
                req.project_id,
                llm_provider=req.llm_provider,
                model=req.model,
                full_chain=req.full_chain,
                run_id=start.run_id,
                attempt_id=start.attempt_id,
            )
        except (KeyError, ValueError, RuntimeError) as exc:
            try:
                projector.record_launch_failed(start.run_id, error=plain_vendor_text(str(exc)))
            except Exception as projector_exc:  # noqa: BLE001 - preserve business error
                _logger.warning("[production-run] VLOG launch failure projection failed: %s", projector_exc)
            status_code = 404 if isinstance(exc, KeyError) else 409 if isinstance(exc, RuntimeError) else 400
            raise HTTPError(status_code=status_code, detail=str(exc)) from exc
        payload = asdict(project)
        payload.update({
            "production_run_id": start.run_id,
            "production_attempt_id": start.attempt_id,
            "replayed": False,
            "already_running": False,
        })
        return payload
    try:
        project = sh.plan(
            req.project_id,
            llm_provider=req.llm_provider, model=req.model,
            full_chain=req.full_chain,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=409, detail=str(exc)) from exc
    return asdict(project)


@router.post("/replan-with-audit-feedback")
def replan_with_audit_feedback(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """V3.5 — re-run /plan with the latest audit revision threaded as
    feedback to narrative + edl agents. Frontend wires this to a "按上
    一轮审计意见重新生成" button below the rubric badges."""
    sh = _require_vlog(handler)
    try:
        project = sh.replan_with_audit_feedback(
            req.project_id,
            llm_provider=req.llm_provider, model=req.model,
            full_chain=req.full_chain,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=409, detail=str(exc)) from exc
    return asdict(project)


@router.post("/cancel-planning")
def cancel_planning(
    req: VlogPlanningCancelRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Cooperatively revoke one planning attempt's write ownership."""
    sh = _require_vlog(handler)
    try:
        project = sh.cancel_planning(
            req.project_id, run_id=req.run_id, attempt_id=req.attempt_id,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=409, detail=str(exc)) from exc
    return asdict(project)


@router.post("/audit")
def audit(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        project = sh.audit(
            req.project_id,
            llm_provider=req.llm_provider, model=req.model,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


@router.post("/alt-cuts")
def alt_cuts(
    req: VlogAltCutsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        # Handler's ``alt_cuts`` declares ``presets: list[dict]`` (bare), which
        # pyright widens to ``list[dict[Unknown, Unknown]]`` and flags the whole
        # bound method as partially unknown. Suppress at the call boundary; the
        # request payload (``req.presets``) is fully typed.
        project = sh.alt_cuts(  # pyright: ignore[reportUnknownMemberType]
            req.project_id, presets=req.presets,
            llm_provider=req.llm_provider, model=req.model,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


@router.get("/{project_id}/cover")
def get_project_cover(
    project_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Return the VLOG project's cover image path for the Home tile.

    Picks the first usable source (main → bcam → dji → any clip) and
    lazy-extracts a 480-wide JPEG into ``<project_dir>/cover.jpg``.
    ``cover_path`` is null when the project has no clips yet — FE shows
    the Folder fallback.
    """
    sh = _require_vlog(handler)
    try:
        cover = sh.project_cover_path(project_id)
    except KeyError:
        return {"cover_path": None}
    return {"cover_path": cover}


class VlogFilmRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # 空 = 方案里专家定的风格(没有就旅行)
    style_id: str = Field(default="", max_length=60)
    aspect: AspectLiteral | None = None
    # 片头 / 结尾的字:方案里没有,由人或阿杜给;空的不放组件
    title: str = Field(default="", max_length=40)
    kicker: str = Field(default="", max_length=40)
    sub: str = Field(default="", max_length=60)
    ending_kicker: str = Field(default="", max_length=40)
    ending_title: str = Field(default="", max_length=40)


@router.get("/styles")
def list_vlog_styles() -> dict[str, object]:
    """VLOG 风格模板:id、名字、适合什么、支持的画幅。"""
    from vlog.film_compiler import list_styles, load_style

    out = []
    for sid in list_styles():
        spec = load_style(sid).spec
        out.append({"id": sid, "name": spec.get("name", sid), "for": spec.get("for", ""), "aspects": spec.get("aspects", [])})
    return {"styles": out}


@router.post("/film")
def compile_vlog_film(
    req: VlogFilmRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """剪辑方案按风格模板编译成片子(``adudir.vlog-film/1``);桌面端用引擎写成 Motion 工程。只读、不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.compile_film(
            req.project_id, req.style_id, aspect=req.aspect,
            titles={"title": req.title, "kicker": req.kicker, "sub": req.sub, "ending_kicker": req.ending_kicker, "ending_title": req.ending_title},
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


class VlogExpertDigestRequest(BaseModel):
    project_id: str = Field(min_length=1)
    style_id: str = Field(default="hustle", min_length=1, max_length=60)


class VlogExpertPlanRequest(BaseModel):
    project_id: str = Field(min_length=1)
    plan: dict[str, Any]
    style_id: str = Field(default="hustle", min_length=1, max_length=60)
    apply: bool = True
    revision: float | None = None


@router.post("/expert/digest")
def vlog_expert_digest(
    req: VlogExpertDigestRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """专家剪 VLOG 第一步:素材逐句稿(每句带行号)+ 风格模板说明 + 方案格式样例。只读、不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.expert_digest(req.project_id, style_id=req.style_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


class VlogExpertVisualsRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # clip id → {summary, shot, subjects, flags, appeal 1–5, best_t}
    visuals: dict[str, dict[str, Any]]


@router.post("/expert/visuals")
def vlog_expert_visuals(
    req: VlogExpertVisualsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """「看画面」的结果写回素材(画面摘要 / 镜头类型 / 好看程度),逐句稿据此给专家挑空镜。不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.apply_visuals(req.project_id, req.visuals)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


class VlogSeePlanRequest(BaseModel):
    project_id: str = Field(min_length=1)


@router.post("/expert/see-plan")
def vlog_expert_see_plan(
    req: VlogSeePlanRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """「看画面」要看哪些素材:还没看过的排成「单 → 张 → [{id, frames}]」,报价只发这个结构。只读,不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.expert_see_plan(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


class VlogSeeSheetsRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # [{clips:[{id, frames}]}],1–16 张,结构来自 /expert/see-plan
    sheets: list[dict[str, Any]] = Field(min_length=1, max_length=16)


@router.post("/expert/see-sheets")
def vlog_expert_see_sheets(
    req: VlogSeeSheetsRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """按结构本机抽帧拼图(HDR 转 SDR),返回 JPEG base64。不上传:上传由用户在应用里确认后,主进程发给 MotionGit。"""
    sh = _require_vlog(handler)
    try:
        return sh.expert_see_sheets(req.project_id, req.sheets)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


class VlogMusicImportRequest(BaseModel):
    project_id: str = Field(min_length=1)
    path: str = Field(min_length=1, max_length=4096)


@router.post("/music/import")
def vlog_music_import(
    req: VlogMusicImportRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """换成用户自己的一首歌当配乐:复制进用户曲库、本机算拍点,之后出片整片卡这首歌的拍。不联网、不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.import_music(req.project_id, Path(req.path))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


@router.post("/music/clear")
def vlog_music_clear(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """换回风格模板自带的配乐。"""
    sh = _require_vlog(handler)
    try:
        return asdict(sh.clear_music(req.project_id))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


@router.post("/expert/plan")
def vlog_expert_plan(
    req: VlogExpertPlanRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """专家剪 VLOG 第二步:交意图层方案(vlogplan/1)。先校验;``apply`` 时写进筛选结论和剪辑方案。不扣费。"""
    sh = _require_vlog(handler)
    try:
        return sh.expert_apply_plan(req.project_id, req.plan, style_id=req.style_id, apply=req.apply, revision=req.revision)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=409 if "改过" in str(exc) or "又变了" in str(exc) else 400, detail=str(exc)) from exc


class VlogExpertUndoRequest(BaseModel):
    project_id: str = Field(min_length=1)
    token: str = Field(min_length=16, max_length=16)


@router.post("/expert/plan-undo")
def vlog_expert_plan_undo(
    req: VlogExpertUndoRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """撤销专家方案的一次写入(AR-11 方案 A 的 apply)。写入之后工程又被改过就拒绝,不覆盖之后的修改。"""
    sh = _require_vlog(handler)
    try:
        return sh.expert_undo_plan(req.project_id, req.token)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=409, detail=str(exc)) from exc


@router.post("/export-markdown")
def export_markdown(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        md = sh.export_markdown(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return {"markdown": md}


@router.get("/asr-engines")
def asr_engines(
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """List ASR engines wired into the running backend. The UI uses this
    to render the engine picker — only configured engines (those whose
    API key / credentials are actually available) appear."""
    sh = _require_vlog(handler)
    return {"engines": sh.available_asr_engines()}


@router.get("/technique-library")
def technique_library() -> dict[str, object]:
    """Return the bundled VLOG editing technique catalog so the frontend
    can render technique chips (with label + section + when_to_use + how)
    next to the plan output. Static — no per-project state."""
    from dataclasses import asdict
    from vlog import all_techniques
    return {"techniques": [asdict(t) for t in all_techniques()]}


@router.get("/template-library")
def template_library() -> dict[str, object]:
    """V3 — return the bundled VLOG craft templates (family reunion,
    food 探店, kid growth, city walk, tutorial...). Static — no per-project
    state. The frontend renders these as the "what kind of vlog are you
    making" picker on the Analysis tab; picking a template writes
    ``goal.template_id`` which the 4-agent pipeline then honors."""
    from dataclasses import asdict
    from vlog.template_library import all_templates
    return {"templates": [asdict(t) for t in all_templates()]}


@router.post("/update-scene")
def update_scene(
    req: VlogUpdateSceneRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Patch a single scene's editor-editable fields. Used by the script
    sidebar inside FinishingStudio so the editor can refine narration /
    music notes / scene goal on the fly without re-running /plan."""
    sh = _require_vlog(handler)
    from dataclasses import asdict
    patch_data = req.model_dump(exclude={"project_id", "scene_id"}, exclude_none=False)
    patch: dict[str, object] = {k: v for k, v in patch_data.items() if v is not None}
    try:
        project = sh.update_scene_fields(req.project_id, req.scene_id, patch)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        # 无 EDL / scene_id 不存在 → 400,不误报 500
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


class VlogOverridePhraseRequest(BaseModel):
    project_id: str = Field(min_length=1)
    clip_id: str = Field(min_length=1)
    phrase_index: int = Field(ge=0)
    gem_score: int | None = None
    narrative_role: str | None = None
    cleanup_directive: str | None = None
    note: str | None = None
    clear: bool = False


@router.post("/override-phrase")
def override_phrase(
    req: VlogOverridePhraseRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Record an editor's correction on one phrase. Stored on the phrase
    itself; honored by future analyze/plan runs via prompt injection."""
    sh = _require_vlog(handler)
    try:
        project = sh.override_phrase(
            req.project_id, req.clip_id, req.phrase_index,
            gem_score=req.gem_score,
            narrative_role=req.narrative_role,
            cleanup_directive=req.cleanup_directive,
            note=req.note,
            clear=req.clear,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


class VlogRegenerateSceneRequest(BaseModel):
    project_id: str = Field(min_length=1)
    scene_id: str = Field(min_length=1)
    llm_provider: str = ""
    model: str = ""


@router.post("/regenerate-scene")
def regenerate_scene(
    req: VlogRegenerateSceneRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Re-run EDLAgent for ONE scene only — keeps insight / techniques /
    skeleton + other scenes intact. Used by the plan tab's per-scene 🔄."""
    sh = _require_vlog(handler)
    try:
        project = sh.regenerate_scene(
            req.project_id, req.scene_id,
            llm_provider=req.llm_provider, model=req.model,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return asdict(project)


class VlogSubmitEvaluationRequest(BaseModel):
    project_id: str = Field(min_length=1)
    plan_version_n: int = Field(ge=0)
    rating: int = Field(ge=1, le=5)
    feedback_text: str = ""
    model_used: str = ""


@router.post("/evaluation")
def submit_evaluation(
    req: VlogSubmitEvaluationRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Record a user evaluation of an AI plan (F17). Plan retention is
    computed server-side from plan_history."""
    from state.vlog_state import VlogEvaluation
    sh = _require_vlog(handler)
    retention = sh.compute_plan_retention(req.project_id)
    ev = VlogEvaluation(
        project_id=req.project_id,
        plan_version_n=req.plan_version_n,
        submitted_at=time.time(),
        rating=req.rating,
        feedback_text=req.feedback_text,
        plan_retention=retention,
        model_used=req.model_used,
    )
    sh.submit_evaluation(ev)
    return {"ok": True, "plan_retention": retention}


@router.get("/evaluations")
def list_evaluations(
    project_id: str | None = None,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Read all evaluations, optionally filtered to one project (F17
    evaluation page)."""
    sh = _require_vlog(handler)
    return {"evaluations": sh.list_evaluations(project_id)}


class VlogCreateSeriesRequest(BaseModel):
    name: str = Field(min_length=1)
    description: str = ""


class VlogUpdateSeriesRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    shared_tone: str | None = None
    shared_platform: str | None = None
    shared_aspect: str | None = None
    shared_primary_language: str | None = None
    shared_cast: list[dict[str, str]] | None = None


class VlogAttachProjectRequest(BaseModel):
    project_id: str = Field(min_length=1)


@router.get("/series")
def list_series(handler: AppHandler = Depends(get_state_service)) -> dict[str, object]:
    """List all VLOG series (F15)."""
    from dataclasses import asdict
    sh = _require_vlog(handler)
    return {"series": [asdict(s) for s in sh.list_series()]}


@router.post("/series")
def create_series(
    req: VlogCreateSeriesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    from dataclasses import asdict
    sh = _require_vlog(handler)
    return asdict(sh.create_series(name=req.name, description=req.description))


@router.post("/series/{series_id}")
def update_series(
    series_id: str,
    req: VlogUpdateSeriesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    from dataclasses import asdict
    sh = _require_vlog(handler)
    patch = req.model_dump(exclude_none=True)
    try:
        return asdict(sh.update_series(series_id, patch))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


@router.post("/series/{series_id}/attach")
def attach_to_series(
    series_id: str,
    req: VlogAttachProjectRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    from dataclasses import asdict
    sh = _require_vlog(handler)
    try:
        return asdict(sh.attach_project_to_series(series_id, req.project_id))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


@router.post("/series/{series_id}/detach")
def detach_from_series(
    series_id: str,
    req: VlogAttachProjectRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    from dataclasses import asdict
    sh = _require_vlog(handler)
    try:
        return asdict(sh.detach_project_from_series(series_id, req.project_id))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc


@router.delete("/series/{series_id}")
def delete_series(
    series_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    try:
        sh.delete_series(series_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return {"ok": True}


@router.get("/{project_id}/plan-history")
def list_plan_history(
    project_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """List saved plan versions (no full EDL — just metadata)."""
    sh = _require_vlog(handler)
    try:
        items = sh.list_plan_history(project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return {"versions": items}


@router.get("/{project_id}/plan-history/{version_n}")
def get_plan_history_version(
    project_id: str,
    version_n: int,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Fetch one saved plan snapshot (full EDL + markdown)."""
    sh = _require_vlog(handler)
    blob = sh.get_plan_history_version(project_id, version_n)
    if blob is None:
        raise HTTPError(status_code=404, detail=f"version {version_n} not found")
    return blob


@router.post("/cleanup")
def cleanup(
    req: VlogProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_vlog(handler)
    sh.cleanup(req.project_id)
    return {"ok": True}
