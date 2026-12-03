"""Subtitle Studio (翻译助手) API routes — upload / transcribe / translate /
edit / export."""

from __future__ import annotations

import logging
from dataclasses import asdict
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator

from services.subtitle_service.subtitle_export import SOURCE_LANG_SENTINEL
from services.subtitle_service.translation_pipeline import SUPPORTED_LANGS
from services.billing_client import InsufficientCreditsError


def _check_lang(v: str | None, *, allow_sentinel: bool = False) -> str | None:
    """Reject unknown language codes at the request boundary. ``None`` is
    allowed (means "use project.primary_language" for translate/export)."""
    if v is None:
        return v
    if v in SUPPORTED_LANGS or (allow_sentinel and v == SOURCE_LANG_SENTINEL):
        return v
    raise ValueError(f"unsupported language code: {v!r}")

from _routes._errors import HTTPError
from app_handler import AppHandler
from handlers.subtitle_handler import SubtitleHandler
from state import get_state_service

from _routes._tier1_gate import require_tier1_ready
from fastapi import Depends as _Depends

_logger = logging.getLogger(__name__)

# Tier-1 gate — see _routes/_tier1_gate.py
router = APIRouter(
    prefix="/api/subtitle", tags=["subtitle"],
    dependencies=[_Depends(require_tier1_ready)],
)


SourceKindLiteral = Literal["video", "audio"]
ExportFormatLiteral = Literal["srt", "vtt", "txt", "json"]


# ── Request models ───────────────────────────────────────────────────────


class SubtitleProjectIdRequest(BaseModel):
    project_id: str = Field(min_length=1)


class SubtitleGlossaryRequest(BaseModel):
    project_id: str = Field(min_length=1)
    target_lang: str = Field(min_length=1, max_length=20)
    source_term: str = Field(min_length=1, max_length=120)
    target_term: str | None = Field(max_length=120)
    expected_target_term: str | None = Field(default=None, max_length=120)

    @field_validator("target_lang")
    @classmethod
    def _v_lang(cls, v: str) -> str:
        return _check_lang(v) or v


class SubtitleTranscribeRequest(BaseModel):
    """Transcribe request — ``resume=True`` keeps existing segments and only
    ASRs chunks whose time range has no current coverage. ``wait=True``
    blocks until done (tests/CLI); default is async + poll /get.

    ``translation_target`` with an idempotency key explicitly requests
    ASR then missing-only translation. Source review/cost confirmation can
    pause that continuation; inspect ``translation_followup_state``.
    """
    project_id: str = Field(min_length=1)
    resume: bool = False
    # Optional source-language inventory for mixed-language material. It is
    # a recognition hint, not a translation target list.
    language_hints: list[str] | None = Field(default=None, max_length=8)
    wait: bool = False
    translation_target: str | None = Field(default=None, max_length=20)
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=200)

    @field_validator("translation_target")
    @classmethod
    def _v_translation_target(cls, v: str | None) -> str | None:
        return _check_lang(v) if v is not None else None

    @field_validator("language_hints")
    @classmethod
    def _v_language_hints(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return list(dict.fromkeys((_check_lang(lang) or lang) for lang in v))


class SubtitleSetPrimaryRequest(BaseModel):
    project_id: str = Field(min_length=1)
    primary_language: str = Field(min_length=1, max_length=20)

    @field_validator("primary_language")
    @classmethod
    def _v_primary(cls, v: str) -> str:
        return _check_lang(v) or v


class SubtitleTranslateRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # Optional override; defaults to project.primary_language.
    target_lang: str | None = Field(default=None, max_length=20)
    # True = only fill segments missing a translation in target_lang (the
    # "补译缺失/低置信" path). False = full re-attempt (translate button).
    only_missing: bool = False
    # Restrict this run to selected source languages in mixed-language media.
    # Example: ["ru"] re-translates only Russian dialogue into target_lang.
    source_languages: list[str] | None = Field(default=None, max_length=8)
    # Optional Gemini model override. Used by quality review to select a
    # higher-accuracy model without changing the regular translate default.
    model: str | None = Field(default=None, min_length=1, max_length=100)
    # Compare the existing translation with source text and write a fresh
    # corrected translation. The handler uses a smaller, steadier batch mode.
    quality_review: bool = False
    # True blocks until done (tests/CLI); default is async + poll /get.
    wait: bool = False
    idempotency_key: str | None = Field(default=None, min_length=1, max_length=200)

    @field_validator("target_lang")
    @classmethod
    def _v_target(cls, v: str | None) -> str | None:
        return _check_lang(v)

    @field_validator("source_languages")
    @classmethod
    def _v_source_languages(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return list(dict.fromkeys((_check_lang(lang) or lang) for lang in v))


class SubtitleTranslateEstimateRequest(BaseModel):
    project_id: str = Field(min_length=1)
    target_lang: str | None = Field(default=None, max_length=20)
    only_missing: bool = False
    source_languages: list[str] | None = Field(default=None, max_length=8)
    model: str | None = Field(default=None, min_length=1, max_length=100)

    @field_validator("target_lang")
    @classmethod
    def _v_target(cls, v: str | None) -> str | None:
        return _check_lang(v)

    @field_validator("source_languages")
    @classmethod
    def _v_source_languages(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return list(dict.fromkeys((_check_lang(lang) or lang) for lang in v))


class SubtitleSegmentRestoreRequest(BaseModel):
    """Undo support: re-insert previously deleted/merged segments. The FE
    snapshots the asdict-shaped segments before a destructive edit and
    sends them back verbatim; ``remove_ids`` first removes segments that
    the destructive edit created (e.g. the merged segment)."""
    project_id: str = Field(min_length=1)
    segments: list[dict[str, object]] = Field(min_length=1, max_length=50)
    remove_ids: list[str] | None = Field(default=None, max_length=50)


class SubtitleSegmentEditRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)
    # Editable fields — all optional; only present ones get applied.
    text: str | None = Field(default=None, max_length=2000)
    target_lang: str | None = Field(default=None, max_length=20)
    start_ms: int | None = Field(default=None, ge=0)
    end_ms: int | None = Field(default=None, ge=0)


class SubtitleSourceReviewRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)
    source_text: str
    source_lang: str
    needs_review: bool
    legacy: bool = False
    corrected_text: str | None = Field(default=None, min_length=1, max_length=10_000)


class SubtitleSegmentLockRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)
    locked: bool


class SubtitleTimingShiftRequest(BaseModel):
    project_id: str = Field(min_length=1)
    offset_ms: int = Field(ge=-600_000, le=600_000)


class SubtitleSegmentSplitRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)
    at_ms: int = Field(ge=0)


class SubtitleSegmentMergeRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)


class SubtitleSegmentDeleteRequest(BaseModel):
    project_id: str = Field(min_length=1)
    segment_id: str = Field(min_length=1)


class SubtitleStyleUpdateRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # Free-form patch — handler ignores unknown keys, types preserved.
    style: dict[str, object]


class SubtitleExportRequest(BaseModel):
    project_id: str = Field(min_length=1)
    format: ExportFormatLiteral
    # Defaults to project.primary_language for srt/vtt/txt; ignored for json.
    target_lang: str | None = Field(default=None, max_length=20)
    # Extra languages stacked under target_lang (in order). Empty/None →
    # single-language export. ``["en"]`` → bilingual. ``["en", "ja"]`` →
    # trilingual. Duplicates and target_lang itself are de-duped backend-side.
    additional_langs: list[str] | None = Field(default=None, max_length=10)

    @field_validator("target_lang")
    @classmethod
    def _v_export_target(cls, v: str | None) -> str | None:
        return _check_lang(v, allow_sentinel=True)

    @field_validator("additional_langs")
    @classmethod
    def _v_additional(cls, v: list[str] | None) -> list[str] | None:
        for lang in v or []:
            _check_lang(lang, allow_sentinel=True)
        return v


# ── Helpers ──────────────────────────────────────────────────────────────


def _require_subtitle(handler: AppHandler) -> SubtitleHandler:
    sh = getattr(handler, "subtitle", None)
    if not isinstance(sh, SubtitleHandler):
        raise HTTPError(status_code=503, detail="subtitle module not initialized")
    return sh


def _snapshot(sh: SubtitleHandler, project_id: str) -> dict[str, object]:
    """Serialize the project under the handler lock. Routes must NOT
    ``asdict()`` the live project themselves — a background transcribe /
    translate worker mutates it under the lock, and asdict outside the
    lock can hit "dict changed size during iteration" mid-poll."""
    snap = sh.snapshot_dict(project_id)
    if snap is None:
        raise HTTPError(status_code=404, detail=f"project not found: {project_id}")
    return snap


# ── Routes ───────────────────────────────────────────────────────────────


@router.post("/get-or-create")
def get_or_create_project(
    req: SubtitleProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Idempotent — opens the project shell so the FE can immediately render
    the SubtitleStudio empty state."""
    sh = _require_subtitle(handler)
    sh.get_or_create(req.project_id)
    return _snapshot(sh, req.project_id)


@router.post("/glossary/update")
def update_glossary(
    req: SubtitleGlossaryRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.update_glossary(req.project_id, target_lang=req.target_lang,
                           source_term=req.source_term, target_term=req.target_term,
                           check_expected="expected_target_term" in req.model_fields_set,
                           expected_target_term=req.expected_target_term)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/get")
def get_project(
    req: SubtitleProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    return _snapshot(sh, req.project_id)


@router.post("/upload-source")
async def upload_source(
    project_id: str = Form(..., min_length=1),
    source_kind: str = Form(...),
    file: UploadFile = File(...),
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Upload a video or audio file. ``source_kind`` is 'video' or 'audio'."""
    sh = _require_subtitle(handler)
    if source_kind not in ("video", "audio"):
        raise HTTPError(status_code=400, detail=f"source_kind must be 'video' or 'audio', got {source_kind!r}")
    data = await file.read()
    if not data:
        raise HTTPError(status_code=400, detail="uploaded file is empty")
    filename = file.filename or ("source.mp4" if source_kind == "video" else "source.m4a")
    try:
        sh.upload_source(
            project_id=project_id,
            file_bytes=data,
            filename_hint=filename,
            source_kind=source_kind,  # type: ignore[arg-type]
        )
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=503, detail=str(exc)) from exc
    return _snapshot(sh, project_id)


def _maybe_auth_error(exc: BaseException) -> HTTPError | None:
    """Return a 401 HTTPError when the underlying failure was an expired /
    invalid user JWT, otherwise None.

    Frontend ``backendFetch`` silent-refreshes the access token on HTTP
    401, so route layers MUST surface auth failures as 401 rather than
    500. The message must start with "需要登录" — backendFetch keys off
    that exact substring as a second guard against false-positive 401s
    from unrelated failures.
    """
    msg = str(exc)
    if msg.startswith("需要登录") or "需要登录" in msg:
        return HTTPError(status_code=401, detail="需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。")
    return None


@router.post("/transcribe")
def transcribe(
    req: SubtitleTranscribeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Run multilingual ASR on the uploaded source. ASYNC by default: the
    response carries ``status="transcribing"`` immediately; poll ``/get``
    for ``transcribe_progress`` until status settles. ``wait=true`` blocks
    until done (tests/CLI).

    ``resume=True`` keeps existing segments and only transcribes audio
    ranges that have no coverage — used to fill gaps left by a previous
    transcribe that didn't finish (crash, cancel, failed chunks).
    """
    sh = _require_subtitle(handler)
    try:
        sh.transcribe(
            req.project_id,
            resume=req.resume,
            wait=req.wait,
            language_hints=req.language_hints,
            translation_target=req.translation_target,
            idempotency_key=req.idempotency_key,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPError(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        if (auth_err := _maybe_auth_error(exc)) is not None:
            raise auth_err from exc
        raise HTTPError(status_code=500, detail=f"transcribe failed: {exc}") from exc
    return _snapshot(sh, req.project_id)


@router.post("/transcribe/estimate")
def estimate_transcribe(
    req: SubtitleProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Return the exact full-source ASR hold estimate without charging."""
    sh = _require_subtitle(handler)
    try:
        return dict(sh.estimate_transcribe(req.project_id))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


@router.post("/cancel")
def cancel_task(
    req: SubtitleProjectIdRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Request cancellation of the in-flight transcribe/translate. The
    worker stops at the next chunk/batch boundary and keeps completed
    work; poll ``/get`` until status leaves transcribing/translating."""
    sh = _require_subtitle(handler)
    try:
        sh.cancel_task(req.project_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/set-primary-language")
def set_primary_language(
    req: SubtitleSetPrimaryRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.set_primary_language(req.project_id, req.primary_language)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/translate")
def translate(
    req: SubtitleTranslateRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Fill ``segments[*].translations[primary_language]`` (or override
    target via ``target_lang``). ASYNC by default — poll ``/get`` for
    ``progress``; ``wait=true`` blocks. ``only_missing=true`` fills only
    untranslated/failed slots (补译) instead of a full re-attempt.
    ``quality_review=true`` audits existing text against the source before
    replacing it, optionally with a higher-accuracy Gemini model."""
    sh = _require_subtitle(handler)
    try:
        sh.translate(
            req.project_id, target_lang=req.target_lang,
            only_missing=req.only_missing, model=req.model,
            source_languages=req.source_languages,
            quality_review=req.quality_review, wait=req.wait,
            idempotency_key=req.idempotency_key,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except InsufficientCreditsError as exc:
        raise HTTPError(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        if (auth_err := _maybe_auth_error(exc)) is not None:
            raise auth_err from exc
        raise HTTPError(status_code=500, detail=f"translate failed: {exc}") from exc
    return _snapshot(sh, req.project_id)


@router.post("/translate/estimate")
def estimate_translate(
    req: SubtitleTranslateEstimateRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Return the exact next-run translation scope and credit hold."""
    sh = _require_subtitle(handler)
    try:
        return dict(sh.estimate_translate(
            req.project_id,
            target_lang=req.target_lang,
            only_missing=req.only_missing,
            source_languages=req.source_languages,
            model=req.model,
        ))
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc


@router.post("/segment/update")
def segment_update(
    req: SubtitleSegmentEditRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.update_segment(
            req.project_id, req.segment_id,
            text=req.text, target_lang=req.target_lang,
            start_ms=req.start_ms, end_ms=req.end_ms,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/segment/source-review")
def review_source(
    req: SubtitleSourceReviewRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.review_source(req.project_id, req.segment_id, source_text=req.source_text,
                         source_lang=req.source_lang, needs_review=req.needs_review, legacy=req.legacy,
                         corrected_text=req.corrected_text)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/segment/lock")
def segment_lock(
    req: SubtitleSegmentLockRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.lock_segment(req.project_id, req.segment_id, req.locked)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/timing/shift")
def shift_timing(
    req: SubtitleTimingShiftRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        project, shifted_count, locked_count = sh.shift_segment_timing(
            req.project_id, req.offset_ms,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return {
        "project": asdict(project),
        "offset_ms": req.offset_ms,
        "shifted_count": shifted_count,
        "locked_count": locked_count,
    }


@router.post("/segment/split")
def segment_split(
    req: SubtitleSegmentSplitRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.split_segment(req.project_id, req.segment_id, req.at_ms)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/segment/merge")
def segment_merge(
    req: SubtitleSegmentMergeRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.merge_with_next(req.project_id, req.segment_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/segment/delete")
def segment_delete(
    req: SubtitleSegmentDeleteRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.delete_segment(req.project_id, req.segment_id)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/segment/restore")
def segment_restore(
    req: SubtitleSegmentRestoreRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Undo a destructive edit: re-insert snapshot segments (optionally
    removing the segments the edit created first — merge undo)."""
    sh = _require_subtitle(handler)
    try:
        sh.restore_segments(
            req.project_id,
            segments_payload=[dict(s) for s in req.segments],
            remove_ids=req.remove_ids,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/style/update")
def style_update(
    req: SubtitleStyleUpdateRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    sh = _require_subtitle(handler)
    try:
        sh.update_style(req.project_id, style_patch=req.style)
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    return _snapshot(sh, req.project_id)


@router.post("/export")
def export_subtitles(
    req: SubtitleExportRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Serialize segments to disk + return the file path. Frontend can then
    GET /export/file?path=... to download (or read directly via electron)."""
    sh = _require_subtitle(handler)
    try:
        out_path, record = sh.export(
            req.project_id,
            format=req.format,
            target_lang=req.target_lang,
            additional_langs=req.additional_langs,
        )
    except KeyError as exc:
        raise HTTPError(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPError(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        # Auto-fill translation step inside export() may raise auth errors
        # when the user JWT expired; route them as 401 so the frontend
        # silent-refreshes rather than failing the whole export with 500.
        if (auth_err := _maybe_auth_error(exc)) is not None:
            raise auth_err from exc
        raise HTTPError(status_code=500, detail=f"export failed: {exc}") from exc
    return {
        "file_path": str(out_path),
        "file_url": Path(out_path).as_uri(),
        "record": asdict(record),
    }


@router.get("/export/file")
def export_file(
    path: str,
    handler: AppHandler = Depends(get_state_service),
) -> FileResponse:
    """Stream an exported file by absolute path. Path must live under the
    handler's data_root to prevent arbitrary disk reads."""
    sh = _require_subtitle(handler)
    p = Path(path)
    # Defensive: confirm the requested path is inside our data root.
    try:
        p.resolve().relative_to(sh.data_root().resolve())
    except (ValueError, OSError):
        raise HTTPError(status_code=403, detail="path outside data root")
    if not p.is_file():
        raise HTTPError(status_code=404, detail="file not found")
    return FileResponse(p, filename=p.name)


@router.get("/{project_id}/cover")
def get_project_cover(
    project_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Return the project's cover image path for the Home tile.

    Audio sources get a PIL-rendered tile derived from the first
    translated sentence (gradient background + text). Video sources get
    an ffmpeg first-frame extract. Returns ``cover_path: null`` when no
    source has been uploaded yet — FE shows the Folder fallback.
    """
    sh = _require_subtitle(handler)
    try:
        cover = sh.project_cover_path(project_id)
    except KeyError:
        return {"cover_path": None}
    return {"cover_path": cover}
