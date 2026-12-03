"""Thin authenticated HTTP boundary for independent Motion projects."""
from __future__ import annotations

from collections.abc import Iterator
from dataclasses import asdict
import json
import logging
from pathlib import Path
import time
from typing import Annotated, Any, Literal
import uuid

from fastapi import APIRouter, Depends
from fastapi import Request as HttpRequest
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from _routes._errors import HTTPError
from app_handler import AppHandler
from handlers.motion_handler import MotionConflictError, MotionHandler
from motion.media_edit import MediaBindingValue, SourceAudioOptions, VideoEdit
from motion.media_collections import CollectionBinding
from motion.fonts import FontBinding
from motion.runtime_identity import DEFAULT_ENGINE_VERSION
from motion.sfx import SfxOptions
from motion.script_preparation import ScriptEdit
from services.motion_speech_service import SpeechOptions
from services.motion_presenter_service import PresenterOptions
from services.motion_template_director_service import MotionTemplateDirectorService
from services.gating_client import FEATURE_DAILY_CHAT, GatingClient, QuotaExceededError
from services.motion_demo_service import MotionDemoService, get_motion_demo_service
from motion.tracking_review import TrackingPoint
from state import get_state_service
import user_token
from user_token import NotAuthenticatedError, SessionChangedError
from vendor_wording import plain_vendor_text

router = APIRouter(prefix="/api/motion", tags=["motion"])
_logger = logging.getLogger(__name__)


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid")
    project_id: str = Field(min_length=4, max_length=128)


class InitRequest(Request):
    title: str = Field(default="Motion", max_length=200)
    objective: str = Field(default="", max_length=100000)
    entry_mode: Literal["recorded_video", "script", "topic"] = "recorded_video"


class RevisionRequest(Request):
    base_revision: int = Field(ge=0)


class UpdateRequest(RevisionRequest):
    patch: dict[str, Any]


class PlanRequest(RevisionRequest):
    instructions: str = Field(default="", max_length=4000)


class ImportRequest(RevisionRequest):
    source_path: str = Field(min_length=1, max_length=8192)
    filename: str | None = None
    attachment_id: str | None = Field(default=None, max_length=200)


class BindingRequest(RevisionRequest):
    group_instance_id: str = Field(min_length=1, max_length=200)
    slot_id: str = Field(min_length=1, max_length=200)
    asset_id: str | None
    expected_binding_revision: int | None = Field(default=None, ge=0)
    restore_value: MediaBindingValue | None = None


class CollectionBindingRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    group_instance_id: str = Field(min_length=1, max_length=200)
    slot_id: str = Field(min_length=1, max_length=200)
    binding: CollectionBinding | None
    expected_binding_revision: int | None = Field(default=None, ge=0)


class FontBindingsRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    bindings: dict[str, FontBinding | None] = Field(min_length=1, max_length=32)


class VideoEditRequest(RevisionRequest):
    group_instance_id: str = Field(min_length=1, max_length=200)
    slot_id: str = Field(min_length=1, max_length=200)
    expected_asset_id: str = Field(min_length=1, max_length=200)
    media_edit: VideoEdit | None


class VideoInfoRequest(Request):
    asset_id: str = Field(min_length=1, max_length=200)


class SourceAudioRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    group_instance_id: str = Field(min_length=1, max_length=200)
    slot_id: str = Field(min_length=1, max_length=200)
    expected_asset_id: str = Field(min_length=1, max_length=200)
    options: SourceAudioOptions | None


class SfxRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    event_id: str = Field(min_length=1, max_length=300)
    expected_catalog_sha256: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")
    options: SfxOptions | None


@router.post("/audio/sfx-review")
def sfx_review(req: RevisionRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).sfx_review, **req.model_dump())


@router.post("/audio/asset-info")
def sound_asset_info(req: VideoInfoRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).sound_asset_info, **req.model_dump())


@router.post("/audio/sfx")
def set_sfx(req: SfxRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_sfx_override, **req.model_dump()))}


class TrackingSaveRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    expected_master_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    expected_tracking_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    samples: list[TrackingPoint] = Field(max_length=10000)
    confirmed: bool


class TrackingUndoRequest(RevisionRequest):
    expected_receipt_asset_id: str = Field(min_length=1, max_length=200)


class BuildRequest(RevisionRequest):
    source_action_id: str = Field(min_length=1, max_length=200)


class DirectorRequest(BuildRequest):
    instructions: str = Field(min_length=1, max_length=4000)
    phase: Literal["film", "script"] = "film"
    scope: Literal["film", "display_text"] = "film"


class ScriptRequest(RevisionRequest, ScriptEdit):
    pass


@router.post("/script")
def save_script(req: ScriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).save_script, **req.model_dump()))}


class SpeechQuoteRequest(RevisionRequest):
    options: SpeechOptions


class SpeechRequest(SpeechQuoteRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    source_action_id: str = Field(min_length=1, max_length=200)
    approved_credits: int = Field(ge=0)
    approved_quote_sha256: str | None = Field(default=None, pattern=r"^[0-9a-f]{64}$")


@router.post("/speech/quote")
def speech_quote(req: SpeechQuoteRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).speech_quote, **req.model_dump())


@router.get("/speech/voices")
def speech_voices(handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"voices": _call(_motion(handler).speech_voices)}


@router.post("/speech/prepare")
def prepare_speech(req: SpeechRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_speech, **req.model_dump())


class PresenterQuoteRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    options: PresenterOptions


class PresenterRequest(PresenterQuoteRequest):
    source_action_id: str = Field(min_length=1, max_length=200)
    approved_credits: int = Field(ge=0)


@router.get("/presenter/providers")
def presenter_providers(handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"providers": _call(_motion(handler).presenter_catalog)}


@router.post("/presenter/quote")
def presenter_quote(req: PresenterQuoteRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).presenter_quote, **req.model_dump())


@router.post("/presenter/prepare")
def prepare_presenter(req: PresenterRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_presenter, **req.model_dump())


class TranscribeRequest(BuildRequest):
    provider: Literal["gemini", "volcengine"] | None = None
    language_hint: str | None = Field(default=None, max_length=50)


class CancelRequest(Request):
    run_id: str = Field(min_length=1, max_length=200)


class AdoptTranscriptRequest(RevisionRequest):
    run_id: str = Field(min_length=1, max_length=200)


class AdoptWordAlignmentRequest(AdoptTranscriptRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    retime_cue_ids: list[str] = Field(default_factory=list, max_length=5000)


@router.post("/speech/adopt")
def adopt_speech(req: AdoptTranscriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_speech, **req.model_dump()))}


@router.post("/presenter/adopt")
def adopt_presenter(req: AdoptTranscriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_presenter, **req.model_dump()))}


class PreviewRequest(AdoptTranscriptRequest):
    pass


class DuplicateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source_project_id: str
    target_project_id: str
    title: str | None = Field(default=None, max_length=200)


def _motion(handler: AppHandler) -> MotionHandler:
    domain = getattr(handler, "motion", None)
    if domain is None:
        raise HTTPError(503, "Motion 服务仍在启动")
    return domain


def _call(fn: Any, *args: Any, **kwargs: Any) -> Any:
    try:
        return fn(*args, **kwargs)
    except NotAuthenticatedError as exc:
        raise HTTPError(401, str(exc), quiet=True) from exc
    except SessionChangedError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except MotionConflictError as exc:
        extra = ({"asset_id": exc.asset_id, "retained_as_asset": True, "current_revision": exc.current_revision}
                 if exc.asset_id is not None else None)
        raise HTTPError(409, str(exc), extra=extra, quiet=True) from exc
    except (KeyError, FileNotFoundError) as exc:
        raise HTTPError(404, str(exc), quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(400, str(exc), quiet=True) from exc
    except RuntimeError as exc:
        raise HTTPError(503, str(exc), quiet=True) from exc


@router.get("/catalog")
def catalog(handler: AppHandler = Depends(get_state_service),
            demos: MotionDemoService = Depends(get_motion_demo_service),
            engine_version: str = DEFAULT_ENGINE_VERSION, layout: str = "landscape") -> dict[str, Any]:
    from motion.contracts import get_template_catalog
    result = _call(get_template_catalog, engine_version=engine_version, layout=layout)
    domain = getattr(handler, "motion", None)
    runtime = _call(domain.runtime_for_engine, engine_version).availability() if domain else {"available": False, "blockers": ["Motion 服务仍在启动"]}
    result["runtime"] = runtime
    viewing = _call(demos.for_engine, engine_version)
    for template in result["templates"]:
        for style in template["styles"]:
            style.update(viewing.describe(style["source_demo_id"]))
    return result


@router.api_route("/demos/{demo_id}/{kind}", methods=["GET", "HEAD"])
def demo(demo_id: str, kind: Literal["video", "poster"], request: HttpRequest,
         demos: MotionDemoService = Depends(get_motion_demo_service),
         engine_version: str = DEFAULT_ENGINE_VERSION) -> Response:
    from motion.demo_response import demo_response
    # The App authentication middleware covers GET, HEAD and Range requests.
    viewing = _call(demos.for_engine, engine_version)
    return demo_response(_call(viewing.media, demo_id, kind),
                         range_header=request.headers.get("range"),
                         if_range=request.headers.get("if-range"), head=request.method == "HEAD")


@router.post("/init-empty")
def init(req: InitRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).init_empty, **req.model_dump()))}


@router.get("/project/{project_id}")
def get_project(project_id: str, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).get, project_id))}


@router.post("/project/update")
def update(req: UpdateRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).update, req.project_id, req.base_revision, req.patch))}


@router.post("/edit-map/review")
def review_edit_map(req: RevisionRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).review_edit_map, req.project_id, req.base_revision))}


@router.post("/plan-draft")
def propose_plan(req: PlanRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).propose_plan, **req.model_dump())


@router.post("/director")
def start_director(req: DirectorRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_director, **req.model_dump())


@router.post("/director/adopt")
def adopt_director(req: AdoptTranscriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_director, **req.model_dump()))}


@router.post("/director/undo")
def undo_director(req: AdoptTranscriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_director, **req.model_dump(), undo=True))}


@router.post("/director/conversation/retry")
def retry_director_conversation(req: CancelRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).retry_director_conversation, **req.model_dump()))}


def _import(req: ImportRequest, handler: AppHandler, role: str) -> dict[str, Any]:
    project, asset_id = _call(_motion(handler).import_asset_receipt, req.project_id, req.base_revision, req.source_path,
                    attachment_id=req.attachment_id, role=role, filename=req.filename)
    return {"project": asdict(project), "asset_id": asset_id}


@router.post("/source/import")
def import_source(req: ImportRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _import(req, handler, "source")


@router.post("/subtitles/import")
def import_subtitle(req: ImportRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _import(req, handler, "subtitle")


@router.post("/assets/import")
def import_asset(req: ImportRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _import(req, handler, "asset")


class LibrarySfxImportRequest(RevisionRequest):
    entry_id: str = Field(min_length=1, max_length=200)


@router.post("/assets/import-library-sfx")
def import_library_sfx(req: LibrarySfxImportRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    """把共享音效库（含内置库）里的一条音效登记为工程素材，供「替换此音效」使用。

    文件由后端按 entry_id 自行解析（不接受前端路径），先放进应用自己的 uploads 受控目录，
    再走与普通导入相同的 import_asset_receipt（同样的版本校验、类型检查与去重）。
    """
    import re
    import shutil

    from services.app_paths import app_data_root
    from services.sfx_library_service import SfxLibraryError

    lib = getattr(handler, "sfx_library", None)
    if lib is None:
        raise HTTPError(503, "音效库服务未初始化")
    try:
        source = lib.ensure_local(req.entry_id)
        entry = lib.get_entry(req.entry_id)
    except SfxLibraryError as exc:
        raise HTTPError(404, f"音效不可用: {exc}") from exc
    if entry is None:
        raise HTTPError(404, f"音效不存在: {req.entry_id}")
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", req.entry_id)[:120]
    staged = app_data_root() / "uploads" / "sfx-library" / f"{safe}{source.suffix.lower()}"
    if not staged.is_file() or staged.stat().st_size != source.stat().st_size:
        staged.parent.mkdir(parents=True, exist_ok=True)
        tmp = staged.with_suffix(staged.suffix + ".part")
        try:
            shutil.copyfile(source, tmp)
            tmp.replace(staged)
        except OSError as exc:
            tmp.unlink(missing_ok=True)
            raise HTTPError(500, f"音效复制失败: {exc}") from exc
    title = re.sub(r'[\\/:*?"<>|]+', "_", entry.title).strip() or safe
    project, asset_id = _call(_motion(handler).import_asset_receipt, req.project_id, req.base_revision, str(staged),
                              role="asset", filename=f"{title}{source.suffix.lower()}")
    return {"project": asdict(project), "asset_id": asset_id}


@router.post("/bindings/set")
def bind(req: BindingRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    payload = req.model_dump()
    if req.restore_value is not None:
        payload["restore_value"] = req.restore_value.model_dump(exclude_none=True)
    return {"project": asdict(_call(_motion(handler).set_binding, **payload))}


@router.post("/bindings/video-edit")
def set_video_edit(req: VideoEditRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_video_edit, **req.model_dump()))}


@router.post("/bindings/collection")
def set_collection(req: CollectionBindingRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_collection_binding, **req.model_dump()))}


@router.post("/media/video-info")
def video_info(req: VideoInfoRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).display_video_info, **req.model_dump())


@router.post("/bindings/fonts")
def set_fonts(req: FontBindingsRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_font_bindings, **req.model_dump()))}


@router.post("/bindings/source-audio")
def source_audio(req: SourceAudioRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_source_audio, **req.model_dump()))}


@router.post("/tracking/review")
def tracking_review(req: RevisionRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).tracking_review, **req.model_dump())


@router.post("/tracking/save")
def save_tracking_review(req: TrackingSaveRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    payload = req.model_dump()
    payload["samples"] = [row.model_dump(exclude_none=True) for row in req.samples]
    return {"project": asdict(_call(_motion(handler).save_tracking_review, **payload))}


@router.post("/tracking/undo")
def undo_tracking_review(req: TrackingUndoRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).undo_tracking_review, **req.model_dump()))}


@router.get("/media/{project_id}/{asset_id}")
def media(project_id: str, asset_id: str, handler: AppHandler = Depends(get_state_service)) -> FileResponse:
    return FileResponse(_call(_motion(handler).media_path, project_id, asset_id))


@router.get("/validate/{project_id}")
def validate(project_id: str, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).validate, project_id)


@router.post("/validate")
def validate_revision(req: RevisionRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    domain = _motion(handler)
    report = _call(domain.validate, req.project_id, req.base_revision)
    return {**report["plan"], "runtime": report["runtime"]}


@router.post("/build")
def build(req: BuildRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_build, **req.model_dump())


@router.post("/prepare-master")
def prepare_master(req: BuildRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_build, **req.model_dump(), operation="prepare-master")


@router.post("/prepare-preview")
def prepare_preview(req: BuildRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_build, **req.model_dump(), operation="prepare-preview")


@router.post("/preview/open")
def open_preview(req: PreviewRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).open_preview, **req.model_dump())


@router.get("/preview/{ticket}/{relative:path}", response_model=None)
def preview_resource(ticket: str, relative: str, handler: AppHandler = Depends(get_state_service)) -> Response:
    from motion.preview import preview_html, preview_css
    path, lease = _call(_motion(handler).preview_resource, ticket, relative)
    headers = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
               "Access-Control-Allow-Origin": "*"}  # opaque sandbox needs CORS for attested fonts
    if relative == "index.html":
        headers["Content-Security-Policy"] = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'none'; base-uri 'none'; form-action 'none'"
        return HTMLResponse(preview_html(path, build_id=lease["run_id"], total_frames=lease["total_frames"], files=lease["files"]), headers=headers)
    if relative.endswith(".css"):
        return Response(_call(preview_css, path.read_text(), lease["fonts"]), media_type="text/css", headers=headers)
    return FileResponse(path, headers=headers)


@router.post("/transcribe")
def transcribe(req: TranscribeRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    values = req.model_dump()
    values["provider"] = req.provider or handler.state.app_settings.voiceover_asr_provider
    return _call(_motion(handler).start_transcription, **values)


@router.post("/align-words")
def align_words(req: TranscribeRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    values = req.model_dump()
    values["provider"] = req.provider or handler.state.app_settings.voiceover_asr_provider
    return _call(_motion(handler).start_transcription, **values, operation="align-words")


@router.post("/word-alignments/adopt")
def adopt_word_alignment(req: AdoptWordAlignmentRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_word_alignment, **req.model_dump()))}


@router.post("/cancel")
def cancel(req: CancelRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).cancel, req.project_id, req.run_id)


@router.post("/transcripts/adopt")
def adopt_transcript(req: AdoptTranscriptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_transcript, **req.model_dump()))}


@router.post("/duplicate")
def duplicate(req: DuplicateRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).duplicate_project, **req.model_dump()))}


# Reference reads share ProductionRun/cancellation, and never call a model.
from motion.references import ReferenceInput


class ReferenceReadRequest(BuildRequest):
    reference: ReferenceInput
    intent_index: int | None = Field(default=None, ge=0, le=7)


class ReferenceEditRequest(RevisionRequest):
    model_config = ConfigDict(extra="forbid", strict=True)
    reference_id: str = Field(min_length=1, max_length=200)
    selected: bool = False
    scope_start: int = Field(default=0, ge=0)
    scope_end: int | None = Field(default=None, ge=1)
    remove: bool = False


class ReferenceAdoptRequest(RevisionRequest):
    run_id: str = Field(min_length=1, max_length=200)


class ReferenceIntentRequest(RevisionRequest):
    intents: list[ReferenceInput] = Field(max_length=8)


@router.post("/references/read")
def read_reference(req: ReferenceReadRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).start_reference, **req.model_dump())


@router.post("/references/edit")
def edit_reference(req: ReferenceEditRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).edit_reference, **req.model_dump()))}


@router.post("/references/adopt")
def adopt_reference(req: ReferenceAdoptRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).adopt_reference, **req.model_dump()))}


@router.post("/references/intents")
def reference_intents(req: ReferenceIntentRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).set_reference_intents, **req.model_dump()))}


class TakeCompareRequest(RevisionRequest):
    left_run_id: str = Field(min_length=1, max_length=160)
    right_run_id: str = Field(min_length=1, max_length=160)


class TakeRestoreRequest(BuildRequest):
    mode: Literal["full", "group-text", "full-content"]
    run_id: str = Field(min_length=1, max_length=160)
    group_id: str | None = Field(default=None, min_length=1, max_length=200)


@router.post("/takes/compare")
def compare_takes(req: TakeCompareRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return _call(_motion(handler).compare_takes, **req.model_dump())


@router.post("/takes/restore")
def restore_take(req: TakeRestoreRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    return {"project": asdict(_call(_motion(handler).restore_take, **req.model_dump()))}


@router.get("/takes/{project_id}/{run_id}/media")
def take_media(project_id: str, run_id: str, handler: AppHandler = Depends(get_state_service)) -> FileResponse:
    path = _call(_motion(handler).take_media, project_id, run_id)
    return FileResponse(path, media_type="video/mp4", headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


# ── AI director for protected Motion templates ───────────────────────────────
# Same daily_chat allowance as the other conversations; fail-open when the quota service is unreachable.
_template_director_gating = GatingClient()


class TemplateDirectorBrief(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template: dict[str, Any]
    catalog: str = Field(min_length=1, max_length=80_000)
    cues: list[list[Any]] = Field(min_length=1, max_length=4000)
    duration: float = Field(gt=0, le=3600)
    materials: list[dict[str, Any]] = Field(default_factory=list, max_length=64)
    objective: str = Field(default="", max_length=4000)
    copy_text: str = Field(default="", max_length=20_000)
    previous_error: str = Field(default="", max_length=2000)
    previous_errors: list[Annotated[str, Field(max_length=2000)]] = Field(default_factory=list, max_length=3)
    previous_plan: dict[str, Any] | None = None
    repair_instructions: str = Field(default="", max_length=2000)
    repair_context: dict[str, Any] | None = None
    plan_diagnostics: dict[str, Any] | None = None

    @field_validator("plan_diagnostics")
    @classmethod
    def bounded_plan_diagnostics(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        from services.motion_template_director_service import validate_plan_diagnostics
        validate_plan_diagnostics(value)
        return value

    @field_validator("repair_context")
    @classmethod
    def bounded_repair_context(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is not None:
            from services.motion_template_director_service import TemplateDirectorRepairContext
            TemplateDirectorRepairContext.model_validate(value)
        return value

    @field_validator("previous_plan")
    @classmethod
    def bounded_previous_plan(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is not None and len(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":"))) > 180_000:
            raise ValueError("上一版方案超过单次修复容量")
        return value

    # The template's own directing rules (q2-director/1), as the desktop app read them from the signed catalog.
    director: dict[str, Any] | None = None
    # A narrated-story template (creationProfile narrated-story/1): its four expression groups and limits, read from the
    # template's own schema; the reply is scenes the template lays out itself.
    story: dict[str, Any] | None = None


class TemplateDirectorPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    brief: TemplateDirectorBrief
    model: str = Field(default="", max_length=120)


@router.post("/template-director/plan")
def template_director_plan(req: TemplateDirectorPlanRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    from services.llm_service.model_policy import EXECUTION_MODEL
    try:
        _template_director_gating.check(feature_key=FEATURE_DAILY_CHAT, fail_open=True)
    except QuotaExceededError as exc:
        raise HTTPError(402, str(exc) or "今日免费对话次数已用完 — 升级 PRO 解锁无限对话，或明日再来。") from exc
    service = MotionTemplateDirectorService(handler.llm_router)
    result = _call(service.plan, req.brief.model_dump(), model=req.model or EXECUTION_MODEL)
    _template_director_gating.consume(feature_key=FEATURE_DAILY_CHAT)
    return result


class TemplateDirectorMaterial(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=80, pattern=r"^(?:tm|att)_[a-f0-9]{32,64}$")
    kind: Literal["image", "video"]
    name: str = Field(min_length=1, max_length=250)
    frame: str = Field(min_length=100, max_length=2_800_000, pattern=r"^[A-Za-z0-9+/=]+$")


class TemplateDirectorLookRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    materials: list[TemplateDirectorMaterial] = Field(min_length=1, max_length=12)
    model: str = Field(default="", max_length=120)


@router.post("/template-director/look")
def template_director_look(req: TemplateDirectorLookRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    """Material cards for the AI director: one picture request for every frame, counted like one planning call."""
    from services.llm_service.model_policy import EXECUTION_MODEL
    if sum(len(item.frame) for item in req.materials) > 20_000_000:
        raise HTTPError(413, "素材帧总大小超过 15 MiB，请减少素材后重试")
    try:
        _template_director_gating.check(feature_key=FEATURE_DAILY_CHAT, fail_open=True)
    except QuotaExceededError as exc:
        raise HTTPError(402, str(exc) or "今日免费对话次数已用完 — 升级 PRO 解锁无限对话，或明日再来。") from exc
    service = MotionTemplateDirectorService(handler.llm_router)
    result = _call(service.look, [item.model_dump() for item in req.materials], model=req.model or EXECUTION_MODEL)
    _template_director_gating.consume(feature_key=FEATURE_DAILY_CHAT)
    return result


from services.motion_visual_review_service import VisualReviewRequest, review_generated_frames


@router.post("/template-director/visual-review")
def template_director_visual_review(req: VisualReviewRequest, handler: AppHandler = Depends(get_state_service)) -> dict[str, Any]:
    from services.llm_service.model_policy import EXECUTION_MODEL
    try:
        _template_director_gating.check(feature_key=FEATURE_DAILY_CHAT, fail_open=True)
    except QuotaExceededError as exc:
        raise HTTPError(402, str(exc) or "今日免费对话次数已用完") from exc
    result = _call(review_generated_frames, handler.llm_router, req, model=req.model or EXECUTION_MODEL)
    _template_director_gating.consume(feature_key=FEATURE_DAILY_CHAT)
    return result


@router.get("/template-director/rules")
def template_director_rules() -> dict[str, str]:
    """Read-only public authoring rules. The application's director prompts remain the only source."""
    from services.motion_template_director_service import public_director_rules
    return {"markdown": public_director_rules()}


@router.get("/template-director/prompts")
def template_director_prompts() -> dict[str, Any]:
    """The director's instructions and reply shapes, for a person's own local assistant to plan with (no model call here)."""
    from services.motion_template_director_service import LOOK_PROMPT, SYSTEM_PROMPT, REPAIR_SYSTEM_PROMPT, STORY_SYSTEM_PROMPT, MaterialCards, TemplateDirectorReply, TemplateDirectorPatch, TemplateStoryReply
    from services.motion_visual_review_service import VISUAL_REVIEW_PROMPT, VisualReviewReply
    repair_schema = TemplateDirectorPatch.model_json_schema()
    return {"plan_system": SYSTEM_PROMPT, "plan_schema": TemplateDirectorReply.model_json_schema(),
            "repair_system": REPAIR_SYSTEM_PROMPT, "repair_schema": repair_schema, "patch_schema": repair_schema,
            "story_system": STORY_SYSTEM_PROMPT, "story_schema": TemplateStoryReply.model_json_schema(),
            "look_system": LOOK_PROMPT, "look_schema": MaterialCards.model_json_schema(),
            "visual_review_system": VISUAL_REVIEW_PROMPT, "visual_review_schema": VisualReviewReply.model_json_schema()}


# ── AI director voiceover: copy text → one narration file, when the timeline has no voice ────────────────────────
class TemplateDirectorCopy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=20_000)


class TemplateDirectorVoiceoverRequest(TemplateDirectorCopy):
    voice: str = Field(default="zh_female_warm", min_length=1, max_length=120)
    provider: Literal["volcengine", "gemini"] | None = None
    custom_speaker_id: str | None = Field(default=None, max_length=120, pattern=r"^[A-Za-z0-9_.-]+$")
    speech_rate: int | None = Field(default=None, ge=-50, le=100)
    pitch_rate: int | None = Field(default=None, ge=-12, le=12)


def _voiceover_chunks(text: str) -> list[str]:
    from services.motion_director_voiceover_service import split_copy
    chunks = split_copy(text)
    if not chunks:
        raise HTTPError(400, "文案里没有可朗读的文字", quiet=True)
    return chunks


@router.post("/template-director/voiceover/quote")
def template_director_voiceover_quote(req: TemplateDirectorCopy) -> dict[str, Any]:
    """The credits the voiceover would hold, request by request, with the same rate the TTS preview path bills."""
    from services.motion_director_voiceover_service import chunk_credits
    from services.pricing_client import get_pricing_client
    chunks = _voiceover_chunks(req.text)
    rate = get_pricing_client().per_1k_chars_rmb("tts", "volcengine", "volcengine-tts-v3")
    return {"chunks": len(chunks), "chars": sum(len(chunk) for chunk in chunks), "estimated_credits": chunk_credits(chunks, rate)}


@router.post("/template-director/voiceover")
def template_director_voiceover(req: TemplateDirectorVoiceoverRequest, handler: AppHandler = Depends(get_state_service)) -> StreamingResponse:
    """Voice the copy as one WAV: one billed TTS preview request per sentence chunk, progress streamed as JSON lines."""
    from handlers.speech_tools_handler import SpeechToolsHandler
    from services.ai_lab_library import ai_lab_dir
    from services.motion_director_voiceover_service import synthesize_copy
    try:
        user_token.require()
    except NotAuthenticatedError as exc:
        raise HTTPError(401, "需要登录 — AI 配音需要登录阿杜账号", quiet=True) from exc
    speech_tools = getattr(handler, "speech_tools", None)
    if not isinstance(speech_tools, SpeechToolsHandler):
        raise HTTPError(503, "配音服务仍在启动，请稍后重试")
    chunks = _voiceover_chunks(req.text)
    output = ai_lab_dir("audio") / f"AI配音-{time.strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:4]}.wav"

    def synthesize(chunk: str) -> str:
        return speech_tools.synthesize_preview(text=chunk, voice=req.voice, provider_override=req.provider, custom_speaker_id=req.custom_speaker_id,
                                            speech_rate=req.speech_rate, pitch_rate=req.pitch_rate, reason="AI 导演配音")[0]

    def discard(path: Path) -> None:
        # Each part is a one-off preview file (and its caption); only the joined voice is kept.
        for item in (path, path.with_suffix(".srt")):
            item.unlink(missing_ok=True)

    def events() -> Iterator[str]:
        try:
            for event in synthesize_copy(chunks, output, synthesize=synthesize, discard=discard):
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except NotAuthenticatedError:
            yield json.dumps({"type": "error", "message": "登录已过期，请重新登录后再生成配音"}, ensure_ascii=False) + "\n"
        except Exception as exc:  # noqa: BLE001 — the response has started; the failure travels as the last line
            _logger.warning("[motion] director voiceover failed", exc_info=True)
            message = plain_vendor_text(str(exc)) if isinstance(exc, (ValueError, RuntimeError)) and plain_vendor_text(str(exc)) else "配音没有完成，请重试"
            yield json.dumps({"type": "error", "message": message[:300]}, ensure_ascii=False) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store"})
