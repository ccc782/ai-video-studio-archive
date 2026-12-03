"""Subtitle Studio (翻译助手) handler — owns ``SubtitleProject`` state.

Pipeline:
  1. ``upload_source``  — write file to disk, probe metadata, demux audio
                          for video sources; status: empty → transcribed-ready.
  2. ``transcribe``      — run multilang ASR, fill ``segments`` + detected
                          languages. Preserves the user's target language;
                          defaults to the most-spoken language only if unset.
  3. ``set_primary_language`` — user picks which language to translate INTO.
  4. ``translate``       — fill ``segments[*].translations[primary_language]``
                          via LLM batch (skips ``edited`` / ``locked``).
  5. ``update_segment`` / ``split_segment`` / ``merge_with_next``
                          / ``lock_segment`` / ``set_segment_text`` — editing.
  6. ``export``          — serialize SRT/VTT/TXT/JSON; returns the file path.

Concurrency: classic voiceover pattern — ``with self._lock`` for
read/validate/write, heavy work (ASR/LLM) released outside the lock so the
status polling endpoint can read ``running`` while it's underway.

``transcribe`` and ``translate`` run as BACKGROUND tasks by default: the
POST validates + flips status under the lock, spawns a worker thread, and
returns a snapshot immediately. The FE polls ``/get`` (2 s) and reads
``status`` + ``transcribe_progress`` / ``progress``. ``wait=True`` runs the
same worker inline (blocking) — used by tests and CLI callers that want
synchronous semantics and propagated exceptions. ``cancel_task`` sets a
per-project event that the workers poll between chunks / batches; partial
results are kept (transcribe leaves uncovered ranges for resume, translate
leaves untranslated slots for the next only-missing run).

Persistence: ``<data_root>/<project_id>/subtitle/project.json`` via
``json.dumps(asdict(project))``. Source media goes to
``<project_dir>/source/<original_name>`` and demuxed audio to a sibling
``.m4a`` so short ASR calls avoid uploading the full source; long media is
cut from its original audio track before each ASR request.
"""

from __future__ import annotations

import copy
import json
import logging
import os
import re
import shutil
import threading
import time
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Any, Callable, TypedDict, cast

from handlers.subtitle_cover import render_audio_cover

from services.billing_client import (
    BillingClient,
    HoldHandle,
    InsufficientCreditsError,
    rmb_to_credits,
)
from services.pricing_client import get_pricing_client
from services.llm_service.llm_service import LLMService
from services.subtitle_service import (
    AudioCompressionError,
    DEFAULT_CHUNKING_THRESHOLD_S,
    MultilangAsrError,
    MultilangAsrSegment,
    MultilangAsrService,
    SOURCE_LANG_SENTINEL,
    TranscribeEvent,
    probe_duration_s,
    serialize_json,
    serialize_srt,
    serialize_txt,
    serialize_vtt,
    shrink_audio_for_asr,
    transcribe_chunked,
    translate_segments_to_lang,
)
from services.subtitle_service.asr_diagnostics import (
    ASR_ALGORITHM_VERSION,
    transcribe_event_payload,
    write_asr_diagnostics,
)
from services.subtitle_service.asr_timing import (
    interval_overlap_ms,
    normalize_segments_to_window,
    speech_coverage_ratio,
    uncovered_speech_ranges,
)
from services.subtitle_service.audio_vad import SpeechChunk
from services.subtitle_service.translation_pipeline import SUPPORTED_LANGS
from state.subtitle_state import (
    SubtitleExportFormat,
    SubtitleExportRecord,
    SubtitleProject,
    SubtitleSegment,
    SubtitleSourceKind,
    SubtitleStyle,
    SubtitleWord,
    TranscribeChunkReceipt,
    TranscribeFailure,
    TranscribeProgress,
)
from vendor_wording import plain_vendor_text

_logger = logging.getLogger(__name__)

_DEFAULT_TRANSLATION_MODEL = "gemini-flash-latest"
_QUALITY_REVIEW_BATCH_SIZE = 12
_QUALITY_REVIEW_PARALLEL_WORKERS = 1
_LONG_FORM_ASR_STABILITY_THRESHOLD_MS = 20 * 60 * 1000
_LONG_FORM_ASR_WORKERS = 1


def _transcribe_estimated_credits(source_duration_ms: int) -> int:
    if source_duration_ms <= 0:
        return 0
    duration_min = max(1.0, source_duration_ms / 60_000.0)
    return max(
        1,
        rmb_to_credits(
            duration_min * get_pricing_client().per_min_rmb("asr", "gemini")
        ),
    )


class SubtitleBadgePayload(TypedDict):
    """Home 卡片进度徽章(S1):/api/project-status/batch 的 translation 条目。"""

    status: str
    segments: int
    translated: int


class SubtitleTranscribeEstimatePayload(TypedDict):
    source_duration_ms: int
    range_start_ms: int
    range_end_ms: int
    estimated_credits: int
    pricing_available: bool


class SubtitleTranslateEstimatePayload(TypedDict):
    target_lang: str
    only_missing: bool
    source_languages: list[str]
    eligible_segment_count: int
    source_character_count: int
    range_start_ms: int
    range_end_ms: int
    estimated_credits: int
    pricing_available: bool


def _translation_eligible_segments(
    segments: list[SubtitleSegment],
    *,
    target_lang: str,
    only_missing: bool,
    source_languages: list[str] | None = None,
) -> list[SubtitleSegment]:
    """Mirror the translation pipeline's paid LLM input selection.

    Same-language passthrough is intentionally excluded: it is populated by
    the pipeline without an LLM request and therefore must not be billed.
    """
    source_language_set = set(source_languages or [])
    return [
        segment
        for segment in segments
        if not source_language_set or segment.source_lang in source_language_set
        if not segment.locked
        and not segment.source_low_confidence
        and segment.source_lang != target_lang
        and not (
            segment.edited
            and bool(segment.translations.get(target_lang, ""))
        )
        and not (
            only_missing
            and bool(segment.translations.get(target_lang, "").strip())
        )
    ]


def _translation_estimated_credits(source_character_count: int) -> int:
    if source_character_count <= 0:
        return 0
    return max(
        1,
        rmb_to_credits(
            (source_character_count / 1000.0)
            * get_pricing_client().per_1k_chars_rmb(
                "translate", "gemini", _DEFAULT_TRANSLATION_MODEL
            )
        ),
    )


# ── Injected service callables (matches voiceover handler shape) ──────────

VideoProbeFn = Callable[[Path], dict[str, object]]
"""ffprobe-style probe: returns dict with width/height/duration_ms/has_audio."""

AudioExtractFn = Callable[[Path, Path], Path]
"""(source_video, target_audio) → demuxed audio path. Reuses the same
extractor wired for voiceover so we don't duplicate ffmpeg invocation logic.
"""

PreviewFrameExtractFn = Callable[[Path, Path, int], Path]
"""Render a compact, tone-mapped cover image for a video source."""

ProjectPersistedFn = Callable[[SubtitleProject], None]
"""Best-effort observer invoked after the authoritative project snapshot."""


class SubtitleHandler:
    """Handler for the Subtitle Studio (translation_assistant) project type."""

    def __init__(
        self,
        *,
        data_root: Path,
        multilang_asr: MultilangAsrService,
        llm: LLMService,
        video_prober: VideoProbeFn | None = None,
        audio_extractor: AudioExtractFn | None = None,
        preview_frame_extractor: PreviewFrameExtractFn | None = None,
        billing_client: "BillingClient | None" = None,
        project_persisted: ProjectPersistedFn | None = None,
    ) -> None:
        self._lock = threading.RLock()
        self._projects: dict[str, SubtitleProject] = {}
        self._data_root = data_root
        self._asr = multilang_asr
        self._llm = llm
        self._video_prober = video_prober
        self._audio_extractor = audio_extractor
        self._preview_frame_extractor = preview_frame_extractor
        # None = 旧免费态 / 测试(无 admin-panel)。字幕 ASR 走 Gemini relay，
        # 按音频时长扣费(service_kind=asr, provider=gemini)。
        self._billing = billing_client
        self._project_persisted = project_persisted
        # Per-project cancel flags for the in-flight transcribe/translate
        # worker. Created when a task starts, set by ``cancel_task``,
        # removed when the worker finishes (any outcome).
        self._cancel_events: dict[str, threading.Event] = {}

    # ── Paths ─────────────────────────────────────────────────────────────

    def data_root(self) -> Path:
        """Public accessor for the projects root — used by the export-file
        route to validate that download paths stay inside our sandbox."""
        return self._data_root

    def _project_dir(self, project_id: str) -> Path:
        return self._data_root / project_id / "subtitle"

    def _project_json(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "project.json"

    def _source_dir(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "source"

    def _exports_dir(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "exports"

    def _diagnostics_dir(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "diagnostics"

    # ── Project CRUD ──────────────────────────────────────────────────────

    def get_or_create(self, project_id: str) -> SubtitleProject:
        """Return an existing project (in-memory or disk-backed) or create
        a fresh empty one. Used as the entry point right after the user
        opens a translation_assistant project — guarantees handler state
        and on-disk shell exist before they upload a file.
        """
        with self._lock:
            project = self._projects.get(project_id) or self._load_from_disk(project_id)
            if project is None:
                now = time.time()
                project = SubtitleProject(
                    project_id=project_id,
                    created_at=now,
                    updated_at=now,
                )
                self._projects[project_id] = project
                self._persist(project)
            else:
                self._projects[project_id] = project
            return project

    def get(self, project_id: str) -> SubtitleProject | None:
        with self._lock:
            return self._projects.get(project_id) or self._load_from_disk(project_id)

    def project_badge(self, project_id: str) -> "SubtitleBadgePayload | None":
        """Home 卡片进度徽章(S1)— 锁内计数(后台 translate 会改 segments)。"""
        with self._lock:
            project = self._projects.get(project_id) or self._load_from_disk(project_id)
            if project is None:
                return None
            primary = project.primary_language
            segments = project.segments
            translated = (
                sum(1 for s in segments if primary in s.translations) if primary else 0
            )
            return {
                "status": project.status,
                "segments": len(segments),
                "translated": translated,
            }

    def snapshot_dict(self, project_id: str) -> dict[str, Any] | None:
        """asdict() the project UNDER the lock. Routes must serialize via
        this (not ``asdict(handler.op(...))``) — a background transcribe /
        translate worker mutates segments under the lock, and asdict-ing
        the live object outside it can hit "dict changed size during
        iteration" mid-poll."""
        with self._lock:
            project = self._projects.get(project_id) or self._load_from_disk(project_id)
            if project is None:
                return None
            return asdict(project)

    def estimate_transcribe(self, project_id: str) -> SubtitleTranscribeEstimatePayload:
        """Quote a fresh full-source ASR run without reserving credits.

        The worker and this preview share ``_transcribe_estimated_credits``
        so the confirmation card cannot drift from the actual hold amount.
        """
        with self._lock:
            project = self._require(project_id)
            if project.source_path is None:
                raise ValueError("no source uploaded yet")
            duration_ms = max(0, int(project.source_duration_ms))
        return {
            "source_duration_ms": duration_ms,
            "range_start_ms": 0,
            "range_end_ms": duration_ms,
            "estimated_credits": _transcribe_estimated_credits(duration_ms),
            "pricing_available": duration_ms > 0,
        }

    def estimate_translate(
        self,
        project_id: str,
        *,
        target_lang: str | None = None,
        only_missing: bool = False,
        source_languages: list[str] | None = None,
        model: str | None = None,
    ) -> SubtitleTranslateEstimatePayload:
        """Quote exactly the source text that the next translate run sends."""
        with self._lock:
            project = self._require(project_id)
            lang = target_lang or project.primary_language
            model_name = (model or _DEFAULT_TRANSLATION_MODEL).strip()
            if not lang:
                raise ValueError("no target language — set primary_language first")
            if not model_name.startswith("gemini-"):
                raise ValueError("字幕翻译当前不支持所选模型")
            if not project.segments:
                raise ValueError("no segments — run transcribe first")
            eligible = _translation_eligible_segments(
                project.segments,
                target_lang=lang,
                only_missing=only_missing,
                source_languages=source_languages,
            )
            character_count = sum(len(segment.source_text or "") for segment in eligible)
            range_start_ms = min((segment.start_ms for segment in eligible), default=0)
            range_end_ms = max((segment.end_ms for segment in eligible), default=0)
        return {
            "target_lang": lang,
            "only_missing": only_missing,
            "source_languages": list(source_languages or []),
            "eligible_segment_count": len(eligible),
            "source_character_count": character_count,
            "range_start_ms": range_start_ms,
            "range_end_ms": range_end_ms,
            "estimated_credits": _translation_estimated_credits(character_count),
            "pricing_available": bool(eligible),
        }

    # ── Cancel ────────────────────────────────────────────────────────────

    def cancel_task(self, project_id: str) -> SubtitleProject:
        """Request cancellation of the in-flight transcribe/translate.

        Sets the worker's cancel flag — the worker stops at the next chunk
        / batch boundary, keeps everything completed so far, and resets
        status to the matching idle state. The UI keeps polling and sees
        the status flip within one chunk's duration (in-flight model calls
        can't be interrupted mid-HTTP)."""
        with self._lock:
            project = self._require(project_id)
            ev = self._cancel_events.get(project_id)
            followup_active = project.translation_followup_state in ("recognizing", "translating")
            if followup_active:
                project.translation_followup_state = "cancelled"
                project.translation_followup_reason = "已停止识别后的自动翻译"
            if project.status not in ("transcribing", "translating") or ev is None:
                if followup_active:
                    self._persist(project)
                    return project
                raise ValueError("当前没有进行中的任务")
            ev.set()
            if project.transcribe_progress is not None:
                project.transcribe_progress.cancel_requested = True
            self._persist(project)
            return project

    def _require(self, project_id: str) -> SubtitleProject:
        project = self._projects.get(project_id) or self._load_from_disk(project_id)
        if project is None:
            raise KeyError(f"subtitle project not found: {project_id}")
        self._projects[project_id] = project
        return project

    # ── Upload ────────────────────────────────────────────────────────────

    def upload_source(
        self,
        *,
        project_id: str,
        file_bytes: bytes,
        filename_hint: str,
        source_kind: SubtitleSourceKind,
    ) -> SubtitleProject:
        """Persist the uploaded video/audio, probe metadata, demux audio
        for video sources. Replaces the previous source if any (segments
        cleared — they don't apply to a new file).
        """
        if not file_bytes:
            raise ValueError("uploaded file is empty")
        target = self._begin_source_import(
            project_id=project_id,
            filename_hint=filename_hint,
            source_kind=source_kind,
        )
        try:
            target.write_bytes(file_bytes)
        except OSError as exc:
            self._record_source_import_error(project_id, f"写入文件失败：{exc}")
            raise
        return self._finish_source_import(
            project_id=project_id,
            target=target,
            source_kind=source_kind,
        )

    def import_source_path(
        self,
        *,
        project_id: str,
        source_path: Path,
        filename_hint: str,
        source_kind: SubtitleSourceKind,
    ) -> SubtitleProject:
        """Import a trusted, already-staged local file without buffering it.

        The CreationSession runtime stages user-selected media under its own
        app-data directory first. This path entry preserves upload_source's
        exact project semantics while copying multi-GB media as a file stream
        instead of reading the whole payload into Python memory.
        """
        if not source_path.is_file():
            raise ValueError(f"staged source file not found: {source_path.name}")
        if source_path.stat().st_size <= 0:
            raise ValueError("uploaded file is empty")
        target = self._begin_source_import(
            project_id=project_id,
            filename_hint=filename_hint,
            source_kind=source_kind,
        )
        try:
            if source_path.resolve() != target.resolve():
                shutil.copyfile(source_path, target)
        except OSError as exc:
            self._record_source_import_error(project_id, f"写入文件失败：{exc}")
            raise
        return self._finish_source_import(
            project_id=project_id,
            target=target,
            source_kind=source_kind,
        )

    def _begin_source_import(
        self,
        *,
        project_id: str,
        filename_hint: str,
        source_kind: SubtitleSourceKind,
    ) -> Path:
        if source_kind == "video" and self._video_prober is None:
            raise RuntimeError("video probe service not wired — re-run with ffprobe configured")
        if source_kind == "video" and self._audio_extractor is None:
            raise RuntimeError("audio extractor not wired — re-run with ffmpeg configured")
        safe_name = _sanitize_filename(filename_hint) or (
            "source.mp4" if source_kind == "video" else "source.m4a"
        )
        with self._lock:
            project = self.get_or_create(project_id)
            if project.status in ("transcribing", "translating") or project.translation_followup_state in ("recognizing", "translating"):
                raise ValueError("任务进行中 — 请先停止识别/翻译再更换源文件")
            project.status = "uploading"
            project.error_message = None
            self._persist(project)
        src_dir = self._source_dir(project_id)
        src_dir.mkdir(parents=True, exist_ok=True)
        return src_dir / safe_name

    def _record_source_import_error(self, project_id: str, message: str) -> None:
        with self._lock:
            project = self._require(project_id)
            project.status = "error"
            project.error_message = message
            self._persist(project)

    def _finish_source_import(
        self,
        *,
        project_id: str,
        target: Path,
        source_kind: SubtitleSourceKind,
    ) -> SubtitleProject:
        """Probe and publish an already-written source file."""

        duration_ms = 0
        width = height = 0
        audio_path: Path | None = None
        if source_kind == "video":
            assert self._video_prober is not None
            assert self._audio_extractor is not None
            probed = self._video_prober(target)
            duration_ms = _as_int(probed.get("duration_ms"), 0)
            width = _as_int(probed.get("width"), 0)
            height = _as_int(probed.get("height"), 0)
            if not bool(probed.get("has_audio", True)):
                with self._lock:
                    p = self._require(project_id)
                    p.status = "error"
                    p.error_message = "视频无音轨 — 字幕识别需要语音"
                    self._persist(p)
                raise ValueError("视频无音轨 — 字幕识别需要语音")
            audio_target = target.parent / f"{target.stem}.m4a"
            try:
                audio_path = self._audio_extractor(target, audio_target)
            except Exception as exc:
                with self._lock:
                    p = self._require(project_id)
                    p.status = "error"
                    p.error_message = f"音轨提取失败：{exc}"
                    self._persist(p)
                raise
        else:
            # Audio source: use as-is. Probe duration via ffprobe directly
            # (NOT through video_prober — that path raises on audio-only
            # files because it requires a video stream). The duration is
            # critical: without it, the timestamp-overshoot rescaler can't
            # trigger and the chunking heuristic can't activate either.
            try:
                duration_ms = int(probe_duration_s(target) * 1000)
            except Exception as exc:
                _logger.warning("[subtitle] audio duration probe failed: %s", exc)
                duration_ms = 0
            audio_path = target

        with self._lock:
            project = self._require(project_id)
            project.source_kind = source_kind
            project.source_path = str(target)
            project.source_filename = target.name
            project.source_duration_ms = duration_ms
            project.source_video_width = width
            project.source_video_height = height
            project.source_audio_path = str(audio_path) if audio_path else None
            # Reset downstream fields — new source means stale segments.
            project.segments = []
            project.detected_languages = []
            project.primary_language = None
            # status stays "empty" until ASR runs; UI distinguishes
            # "uploaded but not transcribed" via status="empty" + source_path != None.
            project.status = "empty"
            project.error_message = None
            project.progress = None
            project.task_started_at = None
            project.transcribe_progress = None
            project.transcribe_complete_verified = False
            project.transcribe_failures = []
            project.transcribe_chunk_receipts = []
            project.asr_language_hints = []
            project.translation_followup_key = None
            project.translation_followup_target = None
            project.translation_followup_state = None
            project.translation_followup_reason = None
            project.updated_at = time.time()
            self._persist(project)
            return project

    # ── ASR ───────────────────────────────────────────────────────────────

    def transcribe(
        self,
        project_id: str,
        *,
        resume: bool = False,
        wait: bool = False,
        language_hints: list[str] | None = None,
        translation_target: str | None = None,
        idempotency_key: str | None = None,
    ) -> SubtitleProject:
        """Run multilingual ASR on the uploaded source.

        Default is ASYNC: validates + flips status under the lock, spawns a
        worker thread and returns the in-flight snapshot immediately — the
        FE polls ``/get`` for ``transcribe_progress``. ``wait=True`` runs
        the worker inline instead (blocking; exceptions propagate) — used
        by tests / CLI callers that want synchronous semantics.

        Short media uses the demuxed audio path and fits Gemini's inline limit.
        Long media is VAD-cut from the original video/audio before upload —
        never whole-file-shrunk first, because that destroys multilingual
        consonants and cannot help a per-chunk upload. ``language_hints`` can
        pin a known source inventory such as ``["zh-CN", "ru", "en"]``.
        ``primary_language`` defaults to the most-spoken detected language;
        the user can override it via ``set_primary_language``.

        ``resume=True`` enters resume mode: existing segments are KEPT,
        VAD is re-run on the source audio (chunk boundaries are
        deterministic given the same audio + same VAD thresholds), and
        only chunks whose time range has no existing segment coverage
        get ASR'd. New segments are merged with the old; final dedup +
        sort cleans up any minor boundary overlaps. Used when the
        previous transcribe was cut short (backend killed mid-run, network
        glitch, user cancel) or when the user spots gaps / failed chunks
        and wants to fill them.
        """
        followup_key = idempotency_key.strip() if idempotency_key else None
        if translation_target is not None and (
            translation_target not in SUPPORTED_LANGS or not followup_key or len(followup_key) > 200
        ):
            raise ValueError("连续识别翻译需要有效目标语言和请求标识")
        with self._lock:
            project = self._require(project_id)
            if translation_target and project.translation_followup_key == followup_key:
                if project.translation_followup_target != translation_target:
                    raise ValueError("同一请求标识不能更换目标语言")
                return project
            if project.status in ("transcribing", "translating") or project.translation_followup_state in ("recognizing", "translating"):
                raise ValueError("已有任务进行中 — 请等待完成或先停止")
            if project.source_path is None:
                raise ValueError("no source uploaded yet")
            project.translation_followup_key = followup_key if translation_target else None
            project.translation_followup_target = translation_target
            project.translation_followup_state = "recognizing" if translation_target else None
            project.translation_followup_reason = None
            if translation_target:
                project.primary_language = translation_target
            if resume and not project.segments:
                # Resume on an empty project is meaningless — treat as a
                # fresh transcribe so the caller doesn't have to special-case.
                resume = False
            source_duration_ms = project.source_duration_ms
            source_path = Path(project.source_path)
            audio_path = Path(project.source_audio_path or project.source_path)
            if (
                project.source_kind == "video"
                and source_duration_ms > DEFAULT_CHUNKING_THRESHOLD_S * 1000
            ):
                # Each long-form chunk is safely below the inline cap, so
                # use the original video track instead of the 16 kHz preview
                # audio generated at upload time.
                audio_path = source_path
            if language_hints is not None:
                project.asr_language_hints = list(dict.fromkeys(
                    hint.strip() for hint in language_hints if hint.strip()
                ))
            asr_language_hints = list(project.asr_language_hints)
            # Snapshot existing segments BEFORE we (potentially) clear them.
            # Resume merges new ASR output into this list; fresh runs throw
            # it away. Snapshot is taken inside the lock to avoid racing
            # with concurrent edits, then we work on the copy outside.
            existing_segments = list(project.segments) if resume else []
            existing_detected = list(project.detected_languages) if resume else []
            existing_primary = project.primary_language
            existing_failures = list(project.transcribe_failures) if resume else []
            existing_receipts = list(project.transcribe_chunk_receipts) if resume else []
            project.status = "transcribing"
            project.error_message = None
            project.progress = 0.0
            now = time.time()
            project.task_started_at = now
            project.transcribe_failures = []
            # Initialise the rich progress block — phase=vad until VAD
            # scan completes (~1 s) and reports chunks_total. UI reads this
            # and renders a banner with phase + bar + ETA + audio coverage.
            # Fresh runs clear segments up front so the streaming write
            # below doesn't accumulate on top of stale ones. Resume keeps
            # them so the editor stays usable while ASR runs.
            if not resume:
                project.segments = []
                project.transcribe_chunk_receipts = []
            project.transcribe_progress = TranscribeProgress(
                phase="vad",
                chunks_done=0,
                chunks_total=0,
                last_chunk_end_ms=0,
                total_audio_ms=source_duration_ms,
                eta_sec=None,
                recent_chunk_ms=[],
                started_at=now,
            )
            self._persist(project)
            cancel_ev = threading.Event()
            self._cancel_events[project_id] = cancel_ev

        if wait:
            try:
                self._transcribe_worker(
                    project_id, audio_path=audio_path, resume=resume,
                    existing_segments=existing_segments,
                    existing_detected=existing_detected,
                    existing_primary=existing_primary,
                    existing_failures=existing_failures,
                    existing_receipts=existing_receipts,
                    source_duration_ms=source_duration_ms,
                    language_hints=asr_language_hints,
                    cancel_ev=cancel_ev,
                )
            finally:
                self._finish_transcribe_followup(project_id, followup_key, cancel_ev)
            with self._lock:
                return self._require(project_id)

        def _run_async() -> None:
            try:
                self._transcribe_worker(
                    project_id, audio_path=audio_path, resume=resume,
                    existing_segments=existing_segments,
                    existing_detected=existing_detected,
                    existing_primary=existing_primary,
                    existing_failures=existing_failures,
                    existing_receipts=existing_receipts,
                    source_duration_ms=source_duration_ms,
                    language_hints=asr_language_hints,
                    cancel_ev=cancel_ev,
                )
            except Exception:
                # Worker already wrote status=error + error_message before
                # raising; in async mode there's no HTTP response to carry
                # the exception, so the log line is the only trace.
                _logger.exception("[subtitle] async transcribe failed for %s", project_id)
            finally:
                self._finish_transcribe_followup(project_id, followup_key, cancel_ev)

        threading.Thread(
            target=_run_async,
            name=f"subtitle-asr-{project_id}",
            daemon=True,
        ).start()
        with self._lock:
            return self._require(project_id)

    def _finish_transcribe_followup(
        self, project_id: str, key: str | None, cancel_ev: threading.Event,
    ) -> None:
        with self._lock:
            if self._cancel_events.get(project_id) is cancel_ev:
                self._cancel_events.pop(project_id, None)
            project = self._require(project_id)
            if not key or project.translation_followup_key != key or project.translation_followup_state != "recognizing":
                return
            reason = None
            if cancel_ev.is_set():
                project.translation_followup_state = "cancelled"
                reason = "识别已停止，未启动翻译"
            elif project.status == "error":
                project.translation_followup_state = "failed"
                reason = "识别失败，未启动翻译"
            elif not project.transcribe_complete_verified or not project.segments or any(
                segment.source_low_confidence or segment.legacy_low_confidence for segment in project.segments
            ):
                project.translation_followup_state = "awaiting_review"
                reason = "请先补齐识别缺口并核对原文，再继续翻译"
            elif project.primary_language != project.translation_followup_target:
                project.translation_followup_state = "cancelled"
                reason = "目标语言已改变，未启动旧目标翻译"
            if reason:
                project.translation_followup_reason = reason
                self._persist(project)
                return
            project.translation_followup_state = "translating"
            target = project.translation_followup_target
            self._persist(project)
        try:
            self.translate(project_id, target_lang=target, only_missing=True, wait=True,
                           idempotency_key=f"followup:{uuid.uuid5(uuid.NAMESPACE_URL, key).hex}", _followup_key=key)
        except Exception as exc:
            with self._lock:
                project = self._require(project_id)
                if project.translation_followup_key == key and project.translation_followup_state != "cancelled":
                    project.translation_followup_state = "failed"
                    project.translation_followup_reason = str(exc)
                    if project.status == "translating":
                        project.status = "error"
                        project.error_message = plain_vendor_text(str(exc))
                        project.progress = None
                        project.task_started_at = None
                        self._cancel_events.pop(project_id, None)
                    self._persist(project)

    def _transcribe_worker(
        self,
        project_id: str,
        *,
        audio_path: Path,
        resume: bool,
        existing_segments: list[SubtitleSegment],
        existing_detected: list[str],
        existing_primary: str | None,
        existing_failures: list[TranscribeFailure],
        existing_receipts: list[TranscribeChunkReceipt],
        source_duration_ms: int,
        language_hints: list[str],
        cancel_ev: threading.Event,
    ) -> None:
        """Heavy half of ``transcribe`` — runs outside the lock (inline for
        ``wait=True`` callers, on a daemon thread otherwise). On failure
        writes status=error and re-raises."""
        diagnostics_started_at = time.time()
        diagnostic_events: list[dict[str, object]] = []
        resume_decisions: list[dict[str, object]] = []
        diagnostic_vad_speech_ranges: list[tuple[int, int]] = []
        diagnostic_lock = threading.Lock()

        def _write_run_diagnostics(
            *,
            outcome: str,
            final_segments: list[SubtitleSegment],
            detected_languages: list[str],
            primary_language: str | None,
            final_timing_adjustments: list[object] | None = None,
            error: str | None = None,
        ) -> None:
            """Best-effort local artifact; diagnostics never fail the job."""
            try:
                subtitle_ranges = [
                    (segment.start_ms, segment.end_ms)
                    for segment in final_segments
                    if segment.end_ms > segment.start_ms
                ]
                with diagnostic_lock:
                    events_snapshot = copy.deepcopy(diagnostic_events)
                    decisions_snapshot = copy.deepcopy(resume_decisions)
                    vad_ranges_snapshot = list(diagnostic_vad_speech_ranges)
                with self._lock:
                    current = self._projects.get(project_id)
                    failures = list(current.transcribe_failures) if current else []
                    receipts = list(current.transcribe_chunk_receipts) if current else []
                metrics: dict[str, object] = {
                    "source_duration_ms": source_duration_ms,
                    "final_segment_count": len(final_segments),
                    "final_max_end_ms": max(
                        (segment.end_ms for segment in final_segments),
                        default=0,
                    ),
                }
                if vad_ranges_snapshot:
                    metrics["vad_speech_coverage_ratio"] = speech_coverage_ratio(
                        vad_ranges_snapshot,
                        subtitle_ranges,
                    )
                    metrics["uncovered_vad_speech_ranges_ms"] = uncovered_speech_ranges(
                        vad_ranges_snapshot,
                        subtitle_ranges,
                    )
                write_asr_diagnostics(
                    self._diagnostics_dir(project_id),
                    project_id=project_id,
                    started_at=diagnostics_started_at,
                    payload={
                        "outcome": outcome,
                        "error": error,
                        "resume": resume,
                        "source_path": str(audio_path),
                        "language_hints": list(language_hints),
                        "events": events_snapshot,
                        "resume_decisions": decisions_snapshot,
                        "final_timing_adjustments": list(final_timing_adjustments or []),
                        "detected_languages": list(detected_languages),
                        "primary_language": primary_language,
                        "final_segments": [asdict(segment) for segment in final_segments],
                        "final_srt": serialize_srt(
                            final_segments,
                            target_lang=SOURCE_LANG_SENTINEL,
                        ),
                        "failures": [asdict(failure) for failure in failures],
                        "successful_chunk_receipts": [
                            asdict(receipt) for receipt in receipts
                        ],
                        "metrics": metrics,
                    },
                )
            except Exception as diagnostics_exc:  # noqa: BLE001
                _logger.warning(
                    "[subtitle] failed to write ASR diagnostics for %s: %s",
                    project_id,
                    diagnostics_exc,
                )

        if source_duration_ms > DEFAULT_CHUNKING_THRESHOLD_S * 1000:
            # Chunking extracts 10–40 s clips, each well under the 18 MB
            # inline limit. Do not pre-compress an hour of speech just to fit
            # a limit that no individual request will approach.
            asr_input = audio_path
            _logger.info(
                "[subtitle] long-form ASR uses original chunk source %s; skipping whole-file shrink",
                audio_path.name,
            )
        else:
            try:
                shrunk_path = audio_path.parent / f"{audio_path.stem}.asr.m4a"
                asr_input = shrink_audio_for_asr(audio_path, shrunk_path)
            except AudioCompressionError as exc:
                with self._lock:
                    p = self._require(project_id)
                    p.status = "error"
                    p.error_message = plain_vendor_text(str(exc))
                    p.progress = None
                    p.task_started_at = None
                    p.transcribe_progress = None
                    self._persist(p)
                _write_run_diagnostics(
                    outcome="error",
                    final_segments=existing_segments,
                    detected_languages=existing_detected,
                    primary_language=existing_primary,
                    error=plain_vendor_text(str(exc)),
                )
                raise

        # Heavy work outside the lock. Use chunked ASR so long audio
        # (>9 min) doesn't get truncated by Gemini's output token cap.
        # Short audio passes through to single-call transcribe — same as
        # before chunking existed.
        def _on_event(ev: TranscribeEvent) -> None:
            """Receives milestones from transcribe_chunked. Updates rich
            progress state + (on chunk_done) streams the chunk's segments
            into project.segments so the UI can render content while ASR
            is still running. Final dedup/calibration replaces these with
            the clean list after all chunks complete.
            """
            with diagnostic_lock:
                diagnostic_events.append(transcribe_event_payload(ev))
                if ev.phase == "vad":
                    diagnostic_vad_speech_ranges.clear()
                    for chunk in ev.vad_chunks:
                        diagnostic_vad_speech_ranges.extend(chunk.speech_ranges_ms)

            with self._lock:
                p = self._projects.get(project_id)
                if p is None:
                    return
                tp = p.transcribe_progress
                if tp is None:
                    return
                # chunk_failed is a side-channel: record the uncovered
                # audio range + reason for the UI ("第 X–Y 分钟识别失败")
                # and bail — the paired chunk_done event right behind it
                # carries the progress tick.
                if ev.phase == "chunk_failed":
                    p.transcribe_failures.append(TranscribeFailure(
                        start_ms=ev.failed_start_ms,
                        end_ms=ev.failed_end_ms,
                        reason=ev.failure_reason,
                    ))
                    failed_range = (ev.failed_start_ms, ev.failed_end_ms)
                    p.transcribe_chunk_receipts = [
                        receipt
                        for receipt in p.transcribe_chunk_receipts
                        if interval_overlap_ms(
                            (receipt.start_ms, receipt.end_ms),
                            failed_range,
                        ) * 2 < max(1, receipt.end_ms - receipt.start_ms)
                    ]
                    self._persist(p)
                    return
                # Map event phase → UI phase. chunk_done is a milestone
                # signal; the user-visible phase stays "asr" until the
                # finalizing pass runs.
                tp.phase = (
                    "asr" if ev.phase == "chunk_done"
                    else "finalizing" if ev.phase == "finalizing"
                    else "vad"
                )
                tp.chunks_done = ev.chunks_done
                tp.chunks_total = ev.chunks_total
                if ev.last_chunk_end_ms:
                    tp.last_chunk_end_ms = ev.last_chunk_end_ms
                if ev.chunk_elapsed_ms:
                    tp.recent_chunk_ms.append(ev.chunk_elapsed_ms)
                    # Rolling window of 5 keeps ETA responsive to
                    # mid-run latency drift without overshooting on a
                    # single slow chunk.
                    if len(tp.recent_chunk_ms) > 5:
                        tp.recent_chunk_ms = tp.recent_chunk_ms[-5:]
                # ETA: avg of recent × remaining. Need ≥ 1 sample to
                # avoid showing "0 秒" before the first chunk lands.
                if tp.recent_chunk_ms and ev.chunks_total > ev.chunks_done:
                    avg_ms = sum(tp.recent_chunk_ms) / len(tp.recent_chunk_ms)
                    remaining = ev.chunks_total - ev.chunks_done
                    tp.eta_sec = (avg_ms * remaining) / 1000.0
                elif ev.chunks_done >= ev.chunks_total:
                    tp.eta_sec = 0.0

                # Stream segments — append this chunk's segments to the
                # project list with fresh IDs so the user sees content
                # appearing as ASR progresses. After all chunks the
                # handler below replaces project.segments with the final
                # dedup'd + calibrated list (existing logic), so any
                # intra-chunk duplicate from this streaming pass gets
                # cleaned up at the end.
                if ev.phase == "chunk_done" and ev.segments:
                    for ms in ev.segments:
                        p.segments.append(SubtitleSegment(
                            id=_new_segment_id(),
                            start_ms=ms.start_ms,
                            end_ms=ms.end_ms,
                            source_lang=ms.lang,
                            source_text=ms.text,
                            source_low_confidence=ms.needs_review,
                            words=[
                                SubtitleWord(text=w.text, start_ms=w.start_ms, end_ms=w.end_ms)
                                for w in ms.words
                            ],
                        ))

                if (
                    ev.phase == "chunk_done"
                    and ev.chunk_status == "success"
                    and ev.chunk_end_ms > ev.chunk_start_ms
                ):
                    p.transcribe_chunk_receipts = [
                        receipt
                        for receipt in p.transcribe_chunk_receipts
                        if not (
                            abs(receipt.start_ms - ev.chunk_start_ms) <= 2
                            and abs(receipt.end_ms - ev.chunk_end_ms) <= 2
                        )
                    ]
                    p.transcribe_chunk_receipts.append(TranscribeChunkReceipt(
                        start_ms=ev.chunk_start_ms,
                        end_ms=ev.chunk_end_ms,
                        speech_ranges_ms=list(ev.speech_ranges_ms),
                        algorithm_version=ASR_ALGORITHM_VERSION,
                    ))

                # Legacy scalar — kept so any existing reader that reads
                # ``progress`` keeps working without a deploy ordering.
                if ev.chunks_total > 0:
                    p.progress = ev.chunks_done / ev.chunks_total

                self._persist(p)

        # Resume first trusts persisted successful-chunk receipts. Legacy
        # projects without receipts use VAD-speech coverage; a lone boundary
        # cue can no longer hide tens of seconds of missing dialogue.
        skip_chunk_fn = None
        if resume and existing_segments:
            subtitle_ranges_ms = [
                (segment.start_ms, segment.end_ms)
                for segment in existing_segments
                if segment.end_ms > segment.start_ms
            ]
            failed_ranges_ms = [
                (failure.start_ms, failure.end_ms)
                for failure in existing_failures
                if failure.end_ms > failure.start_ms
            ]

            def _chunk_already_covered(c: SpeechChunk) -> bool:
                chunk_start_ms = int(c.start_s * 1000)
                chunk_end_ms = int(c.end_s * 1000)
                chunk_duration_ms = chunk_end_ms - chunk_start_ms
                for failed_start_ms, failed_end_ms in failed_ranges_ms:
                    overlap_ms = interval_overlap_ms(
                        (chunk_start_ms, chunk_end_ms),
                        (failed_start_ms, failed_end_ms),
                    )
                    if overlap_ms > 0 and overlap_ms * 2 >= chunk_duration_ms:
                        with diagnostic_lock:
                            resume_decisions.append({
                                "chunk_start_ms": chunk_start_ms,
                                "chunk_end_ms": chunk_end_ms,
                                "skip": False,
                                "reason": "persisted_failure",
                            })
                        return False

                receipt_match = any(
                    abs(receipt.start_ms - chunk_start_ms) <= 2
                    and abs(receipt.end_ms - chunk_end_ms) <= 2
                    and receipt.algorithm_version == ASR_ALGORITHM_VERSION
                    for receipt in existing_receipts
                )
                if receipt_match:
                    with diagnostic_lock:
                        resume_decisions.append({
                            "chunk_start_ms": chunk_start_ms,
                            "chunk_end_ms": chunk_end_ms,
                            "skip": True,
                            "reason": "successful_chunk_receipt",
                        })
                    return True

                speech_ranges_ms = [
                    (int(start_s * 1000), int(end_s * 1000))
                    for start_s, end_s in (
                        c.speech_ranges_s or ((c.start_s, c.end_s),)
                    )
                ]
                coverage = speech_coverage_ratio(
                    speech_ranges_ms,
                    subtitle_ranges_ms,
                )
                skip = coverage >= 0.72
                with diagnostic_lock:
                    resume_decisions.append({
                        "chunk_start_ms": chunk_start_ms,
                        "chunk_end_ms": chunk_end_ms,
                        "skip": skip,
                        "reason": "legacy_vad_speech_coverage",
                        "coverage_ratio": coverage,
                    })
                return skip

            skip_chunk_fn = _chunk_already_covered

        # ── BILLING (字幕 ASR — Gemini relay，按音频分钟数) ────────────────
        # 仅对全新转写计费；resume(补缺失分块)不再计费——首次若失败已 release
        # (免费)，若成功的补缺也按"已付分钟"的修补处理，避免对同一段音频重复扣。
        import time as _bill_time
        bill = self._billing
        duration_min = max(1.0, source_duration_ms / 60000.0)
        estimated_credits = _transcribe_estimated_credits(source_duration_ms)
        _bill_handle = None
        if bill is not None and not resume and source_duration_ms > 0:
            try:
                _bill_handle = bill.hold(
                    ref_id=f"subtitle_asr:{project_id}:{int(_bill_time.time())}",
                    estimated_credits=estimated_credits,
                    meta={
                        "service_kind": "asr", "provider": "gemini",
                        "module": "subtitle", "model": "gemini-multilang-asr",
                        "duration_min": round(duration_min, 2), "project_id": project_id,
                    },
                    reason=f"字幕识别 (≈ {duration_min:.1f} min)",
                )
            except InsufficientCreditsError as exc:
                with self._lock:
                    p = self._require(project_id)
                    p.status = "error"
                    p.error_message = plain_vendor_text(str(exc))
                    p.progress = None
                    p.task_started_at = None
                    p.transcribe_progress = None
                    self._persist(p)
                raise MultilangAsrError(str(exc)) from exc

        try:
            result = transcribe_chunked(
                asr_input, asr=self._asr,
                progress_cb=_on_event,
                skip_chunk=skip_chunk_fn,
                should_cancel=cancel_ev.is_set,
                language_hints=language_hints,
                max_workers=(
                    _LONG_FORM_ASR_WORKERS
                    if source_duration_ms >= _LONG_FORM_ASR_STABILITY_THRESHOLD_MS
                    else None
                ),
            )
        except Exception as exc:
            if _bill_handle is not None and bill is not None:
                try:
                    bill.release(_bill_handle, reason=f"字幕 ASR 失败: {exc}"[:200])
                except Exception as rel_exc:  # noqa: BLE001
                    _logger.warning("[billing] subtitle ASR release failed: %s", rel_exc)
            with self._lock:
                p = self._require(project_id)
                p.status = "error"
                p.error_message = plain_vendor_text(str(exc))
                p.progress = None
                p.task_started_at = None
                p.transcribe_progress = None
                self._persist(p)
                diagnostic_partial_segments = copy.deepcopy(p.segments)
                diagnostic_detected = list(p.detected_languages)
                diagnostic_primary = p.primary_language
            _write_run_diagnostics(
                outcome="error",
                final_segments=diagnostic_partial_segments,
                detected_languages=diagnostic_detected,
                primary_language=diagnostic_primary,
                error=plain_vendor_text(str(exc)),
            )
            if isinstance(exc, MultilangAsrError):
                raise
            raise MultilangAsrError(f"字幕音频前处理失败: {exc}") from exc
        else:
            if _bill_handle is not None and bill is not None:
                try:
                    bill.settle(
                        _bill_handle,
                        actual_credits=estimated_credits,
                        meta={
                            "service_kind": "asr", "provider": "gemini",
                            "module": "subtitle", "model": "gemini-multilang-asr",
                            "duration_min": round(duration_min, 2), "outcome": "done",
                        },
                    )
                except Exception as set_exc:  # noqa: BLE001 — 已出结果，settle 失败留兜底清扫
                    _logger.error("[billing] subtitle ASR settle failed: %s", set_exc)

        # Final source-window guard. Chunked results were already validated
        # against each 10–40 s provider window; this second pass only clamps a
        # source-tail edge (and handles short single-call audio). Crucially it
        # never rescales earlier cues because one later timestamp is malformed.
        final_timing = normalize_segments_to_window(
            list(result.segments),
            window_duration_ms=source_duration_ms,
        )
        normalized_segments = final_timing.segments
        if resume and existing_segments:
            normalized_segments = _select_resume_segments(
                normalized_segments,
                existing_segments=existing_segments,
                failed_ranges=[
                    (failure.start_ms, failure.end_ms)
                    for failure in existing_failures
                    if failure.end_ms > failure.start_ms
                ],
            )

        # Build fresh SubtitleSegments from the validated ASR output. These
        # represent ONLY the missing ranges for this turn. Long media gets
        # that scope from skip_chunk; short media is transcribed in one call,
        # so _select_resume_segments narrows its full-file result here.
        new_subsegs = [
            SubtitleSegment(
                id=_new_segment_id(),
                start_ms=s.start_ms,
                end_ms=s.end_ms,
                source_lang=s.lang,
                source_text=s.text,
                source_low_confidence=s.needs_review,
                words=[
                    SubtitleWord(text=w.text, start_ms=w.start_ms, end_ms=w.end_ms)
                    for w in s.words
                ],
            )
            for s in normalized_segments
        ]

        cancelled = cancel_ev.is_set()
        with self._lock:
            project = self._require(project_id)
            if resume:
                # Merge existing + new, sort, dedup adjacent overlaps. We
                # preserve detected_languages / primary_language from the
                # pre-resume state, only extending with newly-discovered
                # langs (small audio gaps don't usually contain a new
                # language, but if they do we want to surface it).
                lang_set = set(existing_detected)
                merged_detected = list(existing_detected)
                for lang in result.detected_languages:
                    if lang and lang not in lang_set:
                        merged_detected.append(lang)
                        lang_set.add(lang)
                project.detected_languages = merged_detected
                project.primary_language = project.primary_language or existing_primary or result.primary_language
                project.segments = _merge_and_dedup_segments(
                    existing_segments + new_subsegs,
                )
            else:
                # Fresh transcribe: replace the streamed-in segments with
                # the final scaled list. Fresh IDs so anything referencing
                # the ephemeral streaming IDs gracefully no-ops.
                project.detected_languages = list(result.detected_languages)
                project.primary_language = project.primary_language or existing_primary or result.primary_language
                project.segments = new_subsegs
            # A service-wide interruption can leave zero recognized lines but
            # still has a persisted resumable failure range. Keep the project
            # in the transcript view so the user sees the retry action rather
            # than falling back to the blank upload state.
            project.status = (
                "transcribed"
                if project.segments or project.transcribe_failures
                else "empty"
            )
            project.progress = None
            project.task_started_at = None
            project.transcribe_progress = None
            # Mark "we've seen every VAD-detected speech region". Suppresses
            # the FE's coverage-incomplete warning — remaining gaps in the
            # segment timeline are real audio silence, not missing ASR.
            # NOT set when the run was cancelled or chunks failed: in both
            # cases real speech ranges are missing and the FE should offer
            # the resume CTA.
            project.transcribe_complete_verified = (
                not cancelled and not project.transcribe_failures
            )
            project.updated_at = time.time()
            self._persist(project)
            diagnostic_final_segments = copy.deepcopy(project.segments)
            diagnostic_final_detected = list(project.detected_languages)
            diagnostic_final_primary = project.primary_language
            diagnostic_has_failures = bool(project.transcribe_failures)

        _write_run_diagnostics(
            outcome="cancelled" if cancelled else (
                "partial" if diagnostic_has_failures else "success"
            ),
            final_segments=diagnostic_final_segments,
            detected_languages=diagnostic_final_detected,
            primary_language=diagnostic_final_primary,
            final_timing_adjustments=[
                asdict(adjustment) for adjustment in final_timing.adjustments
            ],
        )

    # ── Primary language pick ─────────────────────────────────────────────

    def set_primary_language(self, project_id: str, lang: str) -> SubtitleProject:
        with self._lock:
            project = self._require(project_id)
            if project.translation_followup_state in ("recognizing", "translating", "awaiting_review", "awaiting_confirmation", "interrupted", "failed") and lang != project.translation_followup_target:
                project.translation_followup_state = "cancelled"
                project.translation_followup_reason = "目标语言已改变，不再接续旧目标任务"
            if lang not in project.detected_languages:
                # Allow setting to a non-detected language — the user might
                # want to translate INTO a language not present in the source.
                # Just append it so the UI knows.
                project.detected_languages.append(lang)
            project.primary_language = lang
            project.updated_at = time.time()
            self._persist(project)
            return project

    # ── Translation ───────────────────────────────────────────────────────

    def translate(
        self,
        project_id: str,
        *,
        target_lang: str | None = None,
        only_missing: bool = False,
        source_languages: list[str] | None = None,
        model: str | None = None,
        quality_review: bool = False,
        wait: bool = False,
        idempotency_key: str | None = None,
        _followup_key: str | None = None,
    ) -> SubtitleProject:
        """Fill ``segments[*].translations[target_lang]`` for every non-locked,
        non-edited segment whose source_lang differs. Skips segments that
        already have a translation in ``target_lang`` if they're marked
        ``edited`` (preserves user fixes).

        ``target_lang`` defaults to the project's ``primary_language``.

        ``only_missing=True`` additionally skips segments that already
        carry a non-empty translation in ``target_lang`` — the "补译缺失/
        低置信" path (failed slots were popped by the pipeline, so they
        count as missing and get retried). Default False = the user's
        translate button, which re-attempts everything not edited/locked.

        ``quality_review=True`` makes the chosen Gemini model compare the
        existing translation against source text and replace it with a fresh,
        corrected translation. This path uses smaller, single-file batches to
        favor dialogue context and relay stability over throughput.

        Default is ASYNC (worker thread + FE polls ``progress``);
        ``wait=True`` runs inline with propagated exceptions.
        """
        request_key = idempotency_key.strip() if idempotency_key else None
        from services.creation_runtime.execution_policy import AUTO_RUN_CREDIT_LIMIT
        if request_key is not None and len(request_key) > 200:
            raise ValueError("idempotency_key must be at most 200 characters")
        with self._lock:
            project = self._require(project_id)
            if request_key is not None and project.last_translation_idempotency_key == request_key:
                return project
            if _followup_key is not None:
                if project.translation_followup_key != _followup_key or project.translation_followup_state != "translating":
                    return project
                if not project.transcribe_complete_verified or any(s.source_low_confidence or s.legacy_low_confidence for s in project.segments):
                    project.translation_followup_state = "awaiting_review"
                    project.translation_followup_reason = "原文状态已变化，请先核对后继续翻译"
                    self._persist(project)
                    return project
            elif project.translation_followup_state in ("recognizing", "translating"):
                raise ValueError("连续识别翻译任务进行中，请等待完成或先停止")
            if project.status in ("transcribing", "translating"):
                raise ValueError("已有任务进行中 — 请等待完成或先停止")
            lang = target_lang or project.primary_language
            model_name = (model or _DEFAULT_TRANSLATION_MODEL).strip()
            if not lang:
                raise ValueError("no target language — set primary_language first")
            if not model_name.startswith("gemini-"):
                raise ValueError("字幕翻译当前不支持所选模型")
            if not project.segments:
                raise ValueError("no segments — run transcribe first")
            if project.translation_followup_state in ("awaiting_review", "awaiting_confirmation", "interrupted", "failed"):
                project.translation_followup_state = "translating" if lang == project.translation_followup_target else "cancelled"
                project.translation_followup_reason = None
            project.status = "translating"
            project.error_message = None
            project.progress = 0.0
            project.task_started_at = time.time()
            project.last_translation_idempotency_key = request_key
            # Deep-copy snapshot for the worker. The pipeline mutates its
            # input segments OUTSIDE the lock; handing it the live objects
            # would race the /get poll's asdict. Results are merged back
            # under the lock when the run finishes.
            segments_snapshot = copy.deepcopy(project.segments)
            glossary_snapshot = dict(project.glossary.get(lang, {}))
            self._persist(project)
            cancel_ev = threading.Event()
            self._cancel_events[project_id] = cancel_ev

        eligible = _translation_eligible_segments(
            segments_snapshot,
            target_lang=lang,
            only_missing=only_missing,
            source_languages=source_languages,
        )
        selected_source_languages = set(source_languages or [])
        translation_snapshot = [
            segment for segment in segments_snapshot
            if not selected_source_languages or segment.source_lang in selected_source_languages
        ]
        source_character_count = sum(len(segment.source_text or "") for segment in eligible)
        estimated_credits = _translation_estimated_credits(source_character_count)
        if _followup_key is not None and estimated_credits >= AUTO_RUN_CREDIT_LIMIT:
            with self._lock:
                project = self._require(project_id)
                project.status = "transcribed"
                project.progress = None
                project.task_started_at = None
                project.last_translation_idempotency_key = None
                if project.translation_followup_state != "cancelled":
                    project.translation_followup_state = "awaiting_confirmation"
                    project.translation_followup_reason = f"翻译预计 {estimated_credits} 积分，请确认后继续"
                if self._cancel_events.get(project_id) is cancel_ev:
                    self._cancel_events.pop(project_id, None)
                self._persist(project)
                return project
        billing_meta: dict[str, object] = {
            "service_kind": "translate",
            "provider": "gemini",
            "module": "subtitle",
            "model": model_name,
            "project_id": project_id,
            "target_lang": lang,
            "only_missing": only_missing,
            "source_languages": list(source_languages or []),
            "quality_review": quality_review,
            "segments": len(eligible),
            "chars": source_character_count,
        }
        billing_handle: HoldHandle | None = None
        if self._billing is not None and source_character_count > 0:
            try:
                ref_suffix = (
                    uuid.uuid5(uuid.NAMESPACE_URL, request_key).hex
                    if request_key is not None
                    else str(time.time_ns())
                )
                billing_handle = self._billing.hold(
                    ref_id=f"subtitle_translate:{project_id}:{ref_suffix}",
                    estimated_credits=estimated_credits,
                    meta=billing_meta,
                    reason=f"字幕翻译 · {len(eligible)} 段 → {lang}",
                )
            except Exception as exc:
                with self._lock:
                    p = self._require(project_id)
                    p.status = "error"
                    p.error_message = plain_vendor_text(str(exc))
                    if p.translation_followup_state == "translating":
                        p.translation_followup_state = "failed"
                        p.translation_followup_reason = str(exc)
                    p.progress = None
                    p.task_started_at = None
                    self._persist(p)
                    self._cancel_events.pop(project_id, None)
                raise

        if wait:
            try:
                self._translate_worker(
                    project_id, lang=lang, only_missing=only_missing,
                    model=model_name, quality_review=quality_review,
                    segments_snapshot=translation_snapshot, cancel_ev=cancel_ev,
                    glossary=glossary_snapshot,
                    billing_handle=billing_handle,
                    billing_meta=billing_meta,
                    estimated_credits=estimated_credits,
                )
            finally:
                with self._lock:
                    if self._cancel_events.get(project_id) is cancel_ev:
                        self._cancel_events.pop(project_id, None)
            with self._lock:
                return self._require(project_id)

        def _run_async() -> None:
            try:
                self._translate_worker(
                    project_id, lang=lang, only_missing=only_missing,
                    model=model_name, quality_review=quality_review,
                    segments_snapshot=translation_snapshot, cancel_ev=cancel_ev,
                    glossary=glossary_snapshot,
                    billing_handle=billing_handle,
                    billing_meta=billing_meta,
                    estimated_credits=estimated_credits,
                )
            except Exception:
                _logger.exception("[subtitle] async translate failed for %s", project_id)
            finally:
                with self._lock:
                    if self._cancel_events.get(project_id) is cancel_ev:
                        self._cancel_events.pop(project_id, None)

        threading.Thread(
            target=_run_async,
            name=f"subtitle-translate-{project_id}",
            daemon=True,
        ).start()
        with self._lock:
            return self._require(project_id)

    def _translate_worker(
        self,
        project_id: str,
        *,
        lang: str,
        only_missing: bool,
        model: str,
        quality_review: bool,
        segments_snapshot: list[SubtitleSegment],
        cancel_ev: threading.Event,
        billing_handle: HoldHandle | None,
        billing_meta: dict[str, object],
        estimated_credits: int,
        glossary: dict[str, str],
    ) -> None:
        """Heavy half of ``translate``. Mutates the snapshot copies, then
        merges translation results back into the live segments under the
        lock (by id — segments deleted mid-run are skipped, user edits made
        mid-run survive)."""
        # The pipeline mutates snapshots; retain the original target slot
        # to distinguish earlier edits in other languages from edits in flight.
        original_targets = {
            s.id: (s.translations.get(lang), s.edited, s.source_text, s.source_lang)
            for s in segments_snapshot
        }

        def _on_progress(done: int, total: int) -> None:
            with self._lock:
                p = self._projects.get(project_id)
                if p is None:
                    return
                p.progress = done / total if total else 1.0
                self._persist(p)

        try:
            translated_count = translate_segments_to_lang(
                segments_snapshot,
                target_lang=lang,
                llm=self._llm,
                model=model,
                skip_existing=only_missing,
                progress_cb=_on_progress,
                should_cancel=cancel_ev.is_set,
                quality_review=quality_review,
                glossary=glossary,
                batch_size=(
                    _QUALITY_REVIEW_BATCH_SIZE if quality_review else 30
                ),
                parallel_workers=(
                    _QUALITY_REVIEW_PARALLEL_WORKERS if quality_review else 2
                ),
            )
        except Exception as exc:
            if billing_handle is not None and self._billing is not None:
                try:
                    self._billing.release(
                        billing_handle,
                        reason=f"字幕翻译失败: {exc}"[:200],
                    )
                except Exception as release_exc:  # noqa: BLE001
                    _logger.warning(
                        "[billing] subtitle translate release failed: %s",
                        release_exc,
                    )
            with self._lock:
                p = self._require(project_id)
                p.status = "error"
                p.error_message = f"翻译失败：{exc}"
                if p.translation_followup_state == "translating":
                    p.translation_followup_state = "failed"
                    p.translation_followup_reason = p.error_message
                p.progress = None
                p.task_started_at = None
                self._persist(p)
            raise
        else:
            if billing_handle is not None and self._billing is not None:
                try:
                    if cancel_ev.is_set() and translated_count == 0:
                        self._billing.release(
                            billing_handle,
                            reason="字幕翻译在模型产出前取消",
                        )
                    else:
                        self._billing.settle(
                            billing_handle,
                            actual_credits=estimated_credits,
                            meta={
                                **billing_meta,
                                "outcome": "cancelled" if cancel_ev.is_set() else "done",
                                "translated_segments": translated_count,
                            },
                        )
                except Exception as billing_exc:  # noqa: BLE001
                    _logger.error(
                        "[billing] subtitle translate finalize failed: %s",
                        billing_exc,
                    )

        with self._lock:
            project = self._require(project_id)
            live_by_id = {s.id: s for s in project.segments}
            for snap in segments_snapshot:
                live = live_by_id.get(snap.id)
                if live is None:
                    continue  # deleted while we were translating
                original_target, originally_edited, source_text, source_lang = original_targets[snap.id]
                if (
                    live.locked
                    or live.source_low_confidence
                    or (live.edited and bool(live.translations.get(lang)))
                    or live.edited != originally_edited
                    or live.translations.get(lang) != original_target
                    or live.source_text != source_text
                    or live.source_lang != source_lang
                ):
                    continue  # user took ownership mid-run — don't clobber
                if lang in snap.translations:
                    live.translations[lang] = snap.translations[lang]
                    live.set_translation_confidence(lang, lang in snap.translation_low_confidence)
                elif lang in snap.translation_low_confidence:
                    # Pipeline popped the slot (echo / empty result) — make
                    # the live segment reflect the failure too.
                    live.translations.pop(lang, None)
                    live.set_translation_confidence(lang, True)
            has_any = any(
                s.translations.get(lang, "").strip() for s in project.segments
            )
            project.status = "ready" if has_any else "transcribed"
            if project.translation_followup_state == "translating" and lang == project.translation_followup_target:
                needs_review = any(
                    not segment.translations.get(lang, "").strip()
                    or segment.source_low_confidence or segment.legacy_low_confidence
                    or lang in segment.translation_low_confidence
                    for segment in project.segments
                )
                project.translation_followup_state = "cancelled" if cancel_ev.is_set() else "awaiting_review" if needs_review else "complete"
                project.translation_followup_reason = "请核对未完成或低置信字幕" if needs_review else None
            project.progress = None
            project.task_started_at = None
            project.updated_at = time.time()
            self._persist(project)

        # Refresh the cover now that we have translated text — audio
        # projects switch from "源音频" placeholder to the actual first
        # sentence. Force-regenerate (overwrite any prior cover). Run on
        # a background thread so the translate response doesn't wait on
        # PIL rendering.
        threading.Thread(
            target=self._regenerate_cover_safe,
            args=(project_id,),
            name=f"subtitle-cover-{project_id}",
            daemon=True,
        ).start()

    # ── Editing ───────────────────────────────────────────────────────────

    def review_source(
        self, project_id: str, segment_id: str, *, source_text: str,
        source_lang: str, needs_review: bool, legacy: bool = False,
        corrected_text: str | None = None,
    ) -> SubtitleProject:
        if corrected_text is not None:
            corrected_text = corrected_text.strip()
            if not corrected_text or len(corrected_text) > 10_000 or legacy:
                raise ValueError("corrected source must contain 1-10000 characters and use source review")
        with self._lock:
            project = self._require(project_id)
            segment = _find_segment(project, segment_id)
            if segment.source_text != source_text or segment.source_lang != source_lang:
                raise ValueError("原文已变化，请重新核对当前内容")
            if project.status == "transcribing":
                raise ValueError("请等待识别完成后核对原文")
            if legacy:
                segment.legacy_low_confidence = needs_review
            else:
                segment.source_low_confidence = needs_review
                if corrected_text is not None and corrected_text != segment.source_text:
                    segment.source_text = corrected_text
                    segment.words = []
                    for lang in segment.translations:
                        segment.set_translation_confidence(lang, True)
            segment.refresh_confidence()
            project.updated_at = time.time()
            self._persist(project)
            return project

    def update_glossary(
        self, project_id: str, *, target_lang: str,
        source_term: str, target_term: str | None,
        check_expected: bool = False, expected_target_term: str | None = None,
    ) -> SubtitleProject:
        source_term = source_term.strip()
        target_term = target_term.strip() if target_term is not None else None
        if target_lang not in SUPPORTED_LANGS:
            raise ValueError("unsupported target language")
        if not source_term or len(source_term) > 120:
            raise ValueError("source term must contain 1-120 characters")
        if target_term is not None and (not target_term or len(target_term) > 120):
            raise ValueError("target term must contain 1-120 characters")
        with self._lock:
            project = self._require(project_id)
            if project.status == "translating":
                raise ValueError("请等待当前翻译完成后修改术语表")
            entries = dict(project.glossary.get(target_lang, {}))
            if check_expected and entries.get(source_term) != expected_target_term:
                raise ValueError("名称规则已改变，请刷新词表后重新提交")
            if target_term is None:
                entries.pop(source_term, None)
            else:
                if source_term not in entries and sum(len(v) for v in project.glossary.values()) >= 100:
                    raise ValueError("project glossary is limited to 100 terms")
                entries[source_term] = target_term
            if entries:
                project.glossary[target_lang] = entries
            else:
                project.glossary.pop(target_lang, None)
            project.updated_at = time.time()
            self._persist(project)
            return project

    def update_segment(
        self,
        project_id: str,
        segment_id: str,
        *,
        text: str | None = None,
        target_lang: str | None = None,
        start_ms: int | None = None,
        end_ms: int | None = None,
    ) -> SubtitleProject:
        """Edit a segment in-place.

        ``text`` updates the translation text in ``target_lang`` (defaults to
        the project's primary_language) and flips ``edited=True`` so a
        future ``translate`` re-run won't overwrite the user's fix.

        Time edits move the segment boundaries (the user is fine-tuning
        when subtitles appear on screen).
        """
        with self._lock:
            project = self._require(project_id)
            seg = _find_segment(project, segment_id)
            timing_changed = start_ms is not None or end_ms is not None
            if start_ms is not None:
                next_start = max(0, int(start_ms))
                if end_ms is None and next_start >= seg.end_ms:
                    raise ValueError("subtitle start must be earlier than its end; provide both bounds to move the cue")
                seg.start_ms = next_start
            if end_ms is not None:
                # enforce end > start (min 1ms) — an inverted/equal end would
                # make a zero/negative-length cue that breaks SRT/VTT players.
                seg.end_ms = max(seg.start_ms + 1, int(end_ms))
            if text is not None:
                lang = target_lang or project.primary_language or seg.source_lang
                seg.translations[lang] = text
                seg.edited = True
                seg.set_translation_confidence(lang, not bool(text.strip()))
            if timing_changed:
                # A moved cue can cross one or more neighbours. Keep the
                # persisted project ordered so SRT/VTT cue numbering and the
                # timeline both follow actual playback time.
                project.segments.sort(key=lambda s: (s.start_ms, s.end_ms, s.id))
            project.updated_at = time.time()
            self._persist(project)
            return project

    def lock_segment(
        self, project_id: str, segment_id: str, locked: bool,
    ) -> SubtitleProject:
        with self._lock:
            project = self._require(project_id)
            seg = _find_segment(project, segment_id)
            seg.locked = bool(locked)
            project.updated_at = time.time()
            self._persist(project)
            return project

    def shift_segment_timing(
        self, project_id: str, offset_ms: int,
    ) -> tuple[SubtitleProject, int, int]:
        """Shift every unlocked cue by one exact offset.

        Locked segments are preserved. Reject offsets that would move any
        editable cue outside the source instead of silently clamping and
        distorting a user-confirmed global correction.
        """
        if offset_ms == 0:
            raise ValueError("offset_ms must not be zero")
        with self._lock:
            project = self._require(project_id)
            editable = [segment for segment in project.segments if not segment.locked]
            if not editable:
                raise ValueError("no unlocked subtitle segments to shift")
            shifted_start = min(segment.start_ms for segment in editable) + offset_ms
            shifted_end = max(segment.end_ms for segment in editable) + offset_ms
            if shifted_start < 0:
                raise ValueError("timing shift would move subtitles before 00:00")
            if project.source_duration_ms > 0 and shifted_end > project.source_duration_ms:
                raise ValueError("timing shift would move subtitles past source duration")
            for segment in editable:
                segment.start_ms += offset_ms
                segment.end_ms += offset_ms
                for word in segment.words:
                    word.start_ms += offset_ms
                    word.end_ms += offset_ms
            project.segments.sort(key=lambda item: (item.start_ms, item.end_ms, item.id))
            project.updated_at = time.time()
            self._persist(project)
            return project, len(editable), len(project.segments) - len(editable)

    def split_segment(
        self, project_id: str, segment_id: str, at_ms: int,
    ) -> SubtitleProject:
        """Split one segment into two at the given absolute ms.

        ``at_ms`` must lie inside ``(seg.start_ms, seg.end_ms)``. Both
        halves carry a copy of source_text + translations (user manually
        adjusts each half's text afterwards) and get fresh ids. Words are
        partitioned by start_ms.
        """
        with self._lock:
            project = self._require(project_id)
            idx = _find_segment_index(project, segment_id)
            seg = project.segments[idx]
            if not (seg.start_ms < at_ms < seg.end_ms):
                raise ValueError(
                    f"split point {at_ms}ms must lie inside segment {seg.start_ms}-{seg.end_ms}"
                )
            left_words = [w for w in seg.words if w.start_ms < at_ms]
            right_words = [w for w in seg.words if w.start_ms >= at_ms]
            left = SubtitleSegment(
                id=_new_segment_id(),
                start_ms=seg.start_ms,
                end_ms=at_ms,
                source_lang=seg.source_lang,
                source_text=seg.source_text,
                translations=dict(seg.translations),
                words=left_words,
                speaker=seg.speaker,
                edited=seg.edited,
                locked=seg.locked,
                low_confidence=seg.low_confidence,
                source_low_confidence=seg.source_low_confidence,
                translation_low_confidence=list(seg.translation_low_confidence),
                legacy_low_confidence=seg.legacy_low_confidence,
            )
            right = SubtitleSegment(
                id=_new_segment_id(),
                start_ms=at_ms,
                end_ms=seg.end_ms,
                source_lang=seg.source_lang,
                source_text=seg.source_text,
                translations=dict(seg.translations),
                words=right_words,
                speaker=seg.speaker,
                edited=seg.edited,
                locked=seg.locked,
                low_confidence=seg.low_confidence,
                source_low_confidence=seg.source_low_confidence,
                translation_low_confidence=list(seg.translation_low_confidence),
                legacy_low_confidence=seg.legacy_low_confidence,
            )
            project.segments[idx:idx + 1] = [left, right]
            project.updated_at = time.time()
            self._persist(project)
            return project

    def merge_with_next(
        self, project_id: str, segment_id: str,
    ) -> SubtitleProject:
        """Merge a segment with the one after it. The merged segment keeps
        the first segment's id and source_lang; texts are joined with a
        space (or no separator for languages with no word spaces).
        """
        with self._lock:
            project = self._require(project_id)
            idx = _find_segment_index(project, segment_id)
            if idx + 1 >= len(project.segments):
                raise ValueError("cannot merge — segment is last in list")
            a = project.segments[idx]
            b = project.segments[idx + 1]
            def _sep(lang_code: str) -> str:
                # 分隔符按【该语言】定:中日无空格,其余加空格。修复:此前对所有译文
                # 语言都套用源语言的 sep,导致中英混排错(zh 源 + en 译 → "Helloworld")。
                return "" if lang_code.startswith("zh") or lang_code == "ja" else " "
            merged = SubtitleSegment(
                id=a.id,
                start_ms=a.start_ms,
                end_ms=b.end_ms,
                source_lang=a.source_lang,
                source_text=f"{a.source_text}{_sep(a.source_lang)}{b.source_text}",
                translations={
                    lang: f"{a.translations.get(lang, '')}{_sep(lang)}{b.translations.get(lang, '')}".strip()
                    for lang in set(a.translations) | set(b.translations)
                },
                words=a.words + b.words,
                speaker=a.speaker,
                edited=a.edited or b.edited,
                locked=a.locked or b.locked,
                low_confidence=a.low_confidence or b.low_confidence,
                source_low_confidence=a.source_low_confidence or b.source_low_confidence,
                translation_low_confidence=sorted(set(a.translation_low_confidence) | set(b.translation_low_confidence)),
                legacy_low_confidence=a.legacy_low_confidence or b.legacy_low_confidence,
            )
            project.segments[idx:idx + 2] = [merged]
            project.updated_at = time.time()
            self._persist(project)
            return project

    def delete_segment(
        self, project_id: str, segment_id: str,
    ) -> SubtitleProject:
        with self._lock:
            project = self._require(project_id)
            idx = _find_segment_index(project, segment_id)
            del project.segments[idx]
            project.updated_at = time.time()
            self._persist(project)
            return project

    def restore_segments(
        self,
        project_id: str,
        *,
        segments_payload: list[dict[str, Any]],
        remove_ids: list[str] | None = None,
    ) -> SubtitleProject:
        """Undo support for destructive edits. Re-inserts full segment
        payloads (the FE snapshots ``asdict``-shaped segments before a
        delete/merge and sends them back verbatim on undo) and optionally
        removes segments first (undoing a merge = remove the merged
        segment, restore the two originals). Inserted ids that already
        exist are skipped — undo after a re-sync can't duplicate. List is
        re-sorted by time so order stays consistent."""
        with self._lock:
            project = self._require(project_id)
            if remove_ids:
                rm = set(remove_ids)
                project.segments = [s for s in project.segments if s.id not in rm]
            existing_ids = {s.id for s in project.segments}
            for raw in segments_payload:
                seg = _segment_from_dict(raw)
                if seg is None or seg.id in existing_ids:
                    continue
                project.segments.append(seg)
                existing_ids.add(seg.id)
            project.segments.sort(key=lambda s: (s.start_ms, s.end_ms))
            project.updated_at = time.time()
            self._persist(project)
            return project

    # ── Style ─────────────────────────────────────────────────────────────

    def update_style(
        self, project_id: str, *, style_patch: dict[str, object],
    ) -> SubtitleProject:
        """Patch ``project.style`` fields. Caller passes a dict of fields
        from SubtitleStyle to update; unknown keys are ignored."""
        with self._lock:
            project = self._require(project_id)
            current = asdict(project.style)
            for k, v in style_patch.items():
                if k in current:
                    current[k] = v
            project.style = SubtitleStyle(**current)
            project.updated_at = time.time()
            self._persist(project)
            return project

    # ── Export ────────────────────────────────────────────────────────────

    def export(
        self,
        project_id: str,
        *,
        format: SubtitleExportFormat,
        target_lang: str | None = None,
        additional_langs: list[str] | None = None,
    ) -> tuple[Path, SubtitleExportRecord]:
        """Serialize segments to a file under ``<project_dir>/exports/``.

        ``target_lang`` defaults to the project's ``primary_language`` and
        is the first line of every cue. ``additional_langs`` stacks more
        lines under it — pass ``["en", "ja"]`` for trilingual zh+en+ja
        output. Duplicates and the target lang itself are de-duped silently
        so the UI can pass loose state without checking. Order is preserved.

        Returns the file path + the record (also appended to project.exports).
        """
        with self._lock:
            project = self._require(project_id)
            lang = target_lang or project.primary_language
            if format != "json" and not lang:
                raise ValueError("target_lang required (or set primary_language first)")

        # Cleanup pass: remove stale "translations[lang] == source_text"
        # entries that the old buggy translate path wrote when Gemini's
        # no-op failure mode echoed source text back as a "translation".
        # Without this, the next auto-fill would skip these segments thinking
        # they were already translated, and the export would silently render
        # the source language where the user expected the target. Edited
        # segments are preserved (user may have legitimately set the
        # translation equal to the source).
        with self._lock:
            p = self._require(project_id)
            cleaned = 0
            for s in p.segments:
                if s.edited:
                    continue
                for lang_key in list(s.translations.keys()):
                    if (lang_key != s.source_lang
                        and s.translations[lang_key].strip() == s.source_text.strip()):
                        del s.translations[lang_key]
                        s.set_translation_confidence(lang_key, True)
                        cleaned += 1
            if cleaned:
                _logger.info(
                    "[subtitle] cleaned %d stale 'echo' translations before export of %s",
                    cleaned, project_id,
                )
                self._persist(p)

        # NOTE: export does NOT auto-fill missing translations any more.
        # The old behaviour silently ran LLM batches inside the export
        # request — the user pressed "导出 SRT" and unknowingly waited on
        # (and paid for) minutes of translation. The FE now detects
        # missing translations per stacked language up front and offers an
        # explicit "先补译" (translate with only_missing=True) before
        # exporting; exporting anyway falls back to source text per cue,
        # same as the serializers always did.

        with self._lock:
            project = self._require(project_id)
            segments = list(project.segments)

        body = _serialize(
            segments, format=format,
            target_lang=lang, additional_langs=additional_langs,
        )
        out_dir = self._exports_dir(project_id)
        out_dir.mkdir(parents=True, exist_ok=True)
        ts = time.strftime("%Y%m%d-%H%M%S")
        # Filename encodes every language stacked, joined by "+", e.g.
        # ``subtitles_20260504-203100_zh_CN+en+ja.srt``. The source-lang
        # sentinel renders as "src" so the filename stays readable without
        # the underscore-noisy ``__source__``. Single-language files retain
        # the simpler ``_zh_CN`` suffix for back-compat with any FE
        # expectations / user file-listing.
        def _normalize_tag(t: str) -> str:
            return "src" if t == SOURCE_LANG_SENTINEL else t.replace("-", "_")
        all_tags = [_normalize_tag(t) for t in [lang or "", *(additional_langs or [])] if t]
        # de-dup while preserving order
        seen: set[str] = set()
        ordered_tags = [t for t in all_tags if not (t in seen or seen.add(t))]
        suffix_lang = ("_" + "+".join(ordered_tags)) if ordered_tags else ""
        filename = f"subtitles_{ts}{suffix_lang}.{format}"
        out_path = out_dir / filename
        out_path.write_text(body, encoding="utf-8")

        record = SubtitleExportRecord(
            id=f"exp_{int(time.time())}_{uuid.uuid4().hex[:6]}",
            format=format,
            lang=lang,
            bilingual=bool(additional_langs),
            file_path=str(out_path),
            created_at=time.time(),
        )
        with self._lock:
            project = self._require(project_id)
            project.exports.append(record)
            project.updated_at = time.time()
            self._persist(project)
        return out_path, record

    # ── Cover (Home tile thumbnail) ───────────────────────────────────────

    def project_cover_path(self, project_id: str) -> str | None:
        """Return absolute path to the project's cover JPEG, lazy-generating
        it on first call.

        Audio sources → PIL-rendered tile (gradient + first translated
        sentence). Video sources → ffmpeg first-frame extract.

        Idempotent: re-uses the cached JPEG when it's already on disk.
        Returns None when there's no source uploaded yet — FE shows the
        Folder fallback.

        ── FAST PATH (no lock) ────────────────────────────────────────────
        Home loads N translation cards in parallel; the lock was
        serializing them all. Check ``<project_dir>/cover.jpg`` on disk
        before grabbing the lock — when fresh, return immediately.
        """
        try:
            cover_path = self._project_dir(project_id) / "cover.jpg"
            if cover_path.is_file():
                project_json = self._project_dir(project_id) / "project.json"
                try:
                    pj_mtime = project_json.stat().st_mtime
                except OSError:
                    pj_mtime = 0.0
                if cover_path.stat().st_mtime + 0.001 >= pj_mtime:
                    return str(cover_path.resolve())
        except Exception:
            pass  # fall through to the slow lock-acquiring path
        with self._lock:
            project = self.get(project_id)
            if project is None:
                return None
            if project.cover_path:
                cached = Path(project.cover_path)
                if cached.is_file():
                    return str(cached.resolve())
            if project.source_path is None:
                return None

        return self._generate_cover(project_id, force=False)

    def _regenerate_cover_safe(self, project_id: str) -> None:
        """Background-thread entry point — never raises (logs only). Used
        by the translate hook so a cover failure can't surface as a
        user-visible error after a successful translation."""
        try:
            self._generate_cover(project_id, force=True)
        except Exception:
            _logger.exception("[subtitle] background cover regen failed for %s", project_id)

    def _generate_cover(self, project_id: str, *, force: bool) -> str | None:
        """Render or refresh the cover. ``force=True`` overwrites any
        existing JPEG (used after translation completes); ``force=False``
        re-uses the cached file when present.
        """
        # Snapshot what we need under the lock so the heavy work below
        # stays out of the critical section.
        with self._lock:
            project = self.get(project_id)
            if project is None or project.source_path is None:
                return None
            cover_path = self._project_dir(project_id) / "cover.jpg"
            if not force and cover_path.is_file():
                return str(cover_path.resolve())
            kind = project.source_kind
            source_path_str = project.source_path
            source_filename = project.source_filename
            duration_ms = project.source_duration_ms
            primary_lang = project.primary_language
            # Concatenate the first ~10 translated segments so the cover
            # shows a meaningful preview of the project's content, not
            # just one ASR-chunked fragment. The cover renderer wraps to
            # 3 lines + ellipsis, so this is plenty of material — extra
            # text is naturally truncated.
            collected: list[str] = []
            if project.segments and primary_lang:
                for seg in project.segments:
                    translated = seg.translations.get(primary_lang, "").strip()
                    if translated:
                        collected.append(translated)
                    if len(collected) >= 10:
                        break
            if not collected and project.segments:
                # No translation yet — fall back to the source
                # transcription so the cover still says something
                # specific. Better than the generic placeholder.
                for seg in project.segments[:10]:
                    src = (seg.source_text or "").strip()
                    if src:
                        collected.append(src)
            primary_text = " ".join(collected)

        cover_path.parent.mkdir(parents=True, exist_ok=True)

        try:
            if kind == "audio":
                render_audio_cover(
                    project_id=project_id,
                    out_path=cover_path,
                    primary_text=primary_text,
                    source_filename=source_filename,
                    duration_ms=duration_ms,
                )
            else:
                video_path = Path(source_path_str)
                if not video_path.is_file():
                    return None
                if self._preview_frame_extractor is None:
                    return None
                self._preview_frame_extractor(video_path, cover_path, 480)
        except Exception as exc:
            _logger.warning("[subtitle] cover generation failed for %s: %s", project_id, exc)
            return None

        if not cover_path.is_file():
            return None

        with self._lock:
            try:
                p = self._require(project_id)
                p.cover_path = str(cover_path.resolve())
                self._persist(p)
            except KeyError:
                pass
        return str(cover_path.resolve())

    # ── Persistence ───────────────────────────────────────────────────────

    def _persist(self, project: SubtitleProject) -> None:
        """Atomic write: serialize to a sibling tmp file then os.replace.
        A direct write_text could be cut mid-stream by a crash/kill and
        corrupt project.json — losing hours of transcribed segments."""
        path = self._project_json(project.project_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(
            json.dumps(asdict(project), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        os.replace(tmp, path)
        if self._project_persisted is not None:
            try:
                self._project_persisted(copy.deepcopy(project))
            except Exception as exc:  # noqa: BLE001
                _logger.warning(
                    "[subtitle] production projection skipped for %s: %s",
                    project.project_id,
                    exc,
                )

    def _load_from_disk(self, project_id: str) -> SubtitleProject | None:
        path = self._project_json(project_id)
        if not path.exists():
            return None
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            _logger.exception("[subtitle] failed to load project.json for %s", project_id)
            return None
        if not isinstance(raw, dict):
            return None
        raw_d = cast("dict[str, Any]", raw)
        glossary_raw: Any = raw_d.pop("glossary", {})
        glossary: dict[str, dict[str, str]] = {}
        if isinstance(glossary_raw, dict):
            for lang, terms in cast("dict[Any, Any]", glossary_raw).items():
                if not isinstance(lang, str) or lang not in SUPPORTED_LANGS or not isinstance(terms, dict):
                    continue
                valid_terms = {
                    source: target
                    for source, target in cast("dict[Any, Any]", terms).items()
                    if isinstance(source, str) and isinstance(target, str)
                    and 0 < len(source.strip()) <= 120 and 0 < len(target.strip()) <= 120
                }
                if valid_terms:
                    glossary[lang] = valid_terms
        # Manual rehydrate of nested dataclasses (asdict round-trips them
        # to plain dicts; the dataclass(**raw) call would otherwise pass
        # the dicts through unchanged and break downstream type checks).
        segments_raw: list[Any] = cast("list[Any]", raw_d.pop("segments", []) or [])
        style_raw = raw_d.pop("style", None)
        exports_raw: list[Any] = cast("list[Any]", raw_d.pop("exports", []) or [])
        failures_raw: list[Any] = cast("list[Any]", raw_d.pop("transcribe_failures", []) or [])
        receipts_raw: list[Any] = cast(
            "list[Any]",
            raw_d.pop("transcribe_chunk_receipts", []) or [],
        )
        # transcribe_progress is ephemeral — if the backend crashed mid-ASR
        # the persisted block is stale. Pop + discard so the project loads
        # in idle state; the orphaned ``status=transcribing`` is a known
        # pre-existing issue tracked separately.
        raw_d.pop("transcribe_progress", None)

        segments: list[SubtitleSegment] = []
        for s_any in segments_raw:
            if not isinstance(s_any, dict):
                continue
            seg = _segment_from_dict(cast("dict[str, Any]", s_any))
            if seg is not None:
                segments.append(seg)

        failures: list[TranscribeFailure] = []
        for f_any in failures_raw:
            if not isinstance(f_any, dict):
                continue
            f = cast("dict[str, Any]", f_any)
            failures.append(TranscribeFailure(
                start_ms=_as_int(f.get("start_ms"), 0),
                end_ms=_as_int(f.get("end_ms"), 0),
                reason=str(f.get("reason", "")),
            ))

        receipts: list[TranscribeChunkReceipt] = []
        for receipt_any in receipts_raw:
            if not isinstance(receipt_any, dict):
                continue
            receipt = cast("dict[str, Any]", receipt_any)
            speech_ranges_raw = receipt.get("speech_ranges_ms")
            speech_ranges: list[tuple[int, int]] = []
            if isinstance(speech_ranges_raw, list):
                for range_any in cast("list[Any]", speech_ranges_raw):
                    if not isinstance(range_any, list):
                        continue
                    range_values = cast("list[Any]", range_any)
                    if len(range_values) != 2:
                        continue
                    speech_ranges.append((
                        _as_int(range_values[0], 0),
                        _as_int(range_values[1], 0),
                    ))
            receipts.append(TranscribeChunkReceipt(
                start_ms=_as_int(receipt.get("start_ms"), 0),
                end_ms=_as_int(receipt.get("end_ms"), 0),
                speech_ranges_ms=speech_ranges,
                algorithm_version=str(
                    receipt.get("algorithm_version") or ASR_ALGORITHM_VERSION
                ),
            ))

        style = SubtitleStyle()
        if isinstance(style_raw, dict):
            try:
                style = SubtitleStyle(**cast("dict[str, Any]", style_raw))
            except TypeError:
                style = SubtitleStyle()  # forward-compat: ignore unknown fields

        exports: list[SubtitleExportRecord] = []
        for e_any in exports_raw:
            if not isinstance(e_any, dict):
                continue
            e = cast("dict[str, Any]", e_any)
            try:
                exports.append(SubtitleExportRecord(**e))
            except TypeError:
                continue  # forward-compat

        try:
            project = SubtitleProject(
                segments=segments,
                style=style,
                exports=exports,
                glossary=glossary,
                transcribe_failures=failures,
                transcribe_chunk_receipts=receipts,
                **{k: v for k, v in raw_d.items() if k in SubtitleProject.__annotations__},
            )
        except TypeError as exc:
            _logger.warning("[subtitle] failed to reconstruct project %s: %s", project_id, exc)
            return None

        # Stale in-flight status sanitisation. _load_from_disk only runs when
        # the project is NOT in our in-memory dict — which means there is by
        # definition no live worker for it. If disk says we were mid-task,
        # that's left over from a previous backend session that died (Cmd-Q,
        # crash, hot reload) and the UI would otherwise show a phantom
        # "正在识别 66%" banner indefinitely. Reset to the closest terminal
        # state so the next /get tells the FE the task is over.
        if project.translation_followup_state in ("recognizing", "translating"):
            project.translation_followup_state = "interrupted"
            project.translation_followup_reason = "上次连续任务中断，请核对已完成内容后继续；不会自动重启模型"
        if project.status in ("transcribing", "translating", "uploading", "exporting"):
            _logger.info(
                "[subtitle] %s loaded with stale in-flight status=%s — resetting",
                project_id, project.status,
            )
            if project.status == "transcribing":
                # If P2 streaming wrote partial segments before the kill,
                # keep them — user can review and decide to re-run. Else
                # drop back to empty so the UI shows the upload/transcribe
                # CTA again.
                project.status = "transcribed" if project.segments else (
                    "empty" if not project.source_path else "empty"
                )
                project.error_message = (
                    "上次识别未完成（已保留 %d 段，可继续编辑或重新识别）"
                    % len(project.segments)
                ) if project.segments else "上次识别未完成，请重新开始"
            elif project.status == "translating":
                project.status = "transcribed"
                project.error_message = "上次翻译未完成，请重新发起"
            elif project.status == "uploading":
                project.status = "empty"
                project.error_message = "上次上传未完成，请重新上传"
            elif project.status == "exporting":
                project.status = "ready" if (
                    project.segments and project.primary_language
                ) else "transcribed"
            project.progress = None
            project.task_started_at = None
            project.transcribe_progress = None

        return project


# ── Module-private helpers ────────────────────────────────────────────────


_FILENAME_SAFE_RE = re.compile(r"[^\w一-鿿.\-]+")


def _sanitize_filename(name: str) -> str:
    """Strip path separators / special chars; keep CJK + alphanumerics +
    dot + hyphen + underscore. Fallback to hash when the result would be
    empty (caller supplies the suffix)."""
    base = name.rsplit("/", 1)[-1].rsplit("\\", 1)[-1].strip()
    cleaned = _FILENAME_SAFE_RE.sub("_", base)
    return cleaned[:120]  # filesystem limit safety


def _as_int(v: object, fallback: int) -> int:
    try:
        return int(v) if v is not None else fallback  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return fallback


def _new_segment_id() -> str:
    return f"seg_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}"


def _segment_from_dict(raw: dict[str, Any]) -> SubtitleSegment | None:
    """Rebuild a SubtitleSegment from its asdict shape. Tolerant of missing
    fields (forward/backward compat) — returns None only when the payload
    isn't segment-shaped at all. Shared by disk rehydrate + the undo
    restore endpoint (FE sends back the asdict snapshot it took before a
    destructive edit)."""
    words_raw: Any = raw.get("words") or []
    words: list[SubtitleWord] = []
    if isinstance(words_raw, list):
        for w_any in cast("list[Any]", words_raw):
            if not isinstance(w_any, dict):
                continue
            w = cast("dict[str, Any]", w_any)
            words.append(SubtitleWord(
                text=str(w.get("text", "")),
                start_ms=_as_int(w.get("start_ms"), 0),
                end_ms=_as_int(w.get("end_ms"), 0),
            ))
    translations_raw = raw.get("translations")
    translations: dict[str, str] = {}
    if isinstance(translations_raw, dict):
        translations = {
            str(k): str(v)
            for k, v in cast("dict[Any, Any]", translations_raw).items()
        }
    speaker_raw = raw.get("speaker")
    return SubtitleSegment(
        id=str(raw.get("id") or _new_segment_id()),
        start_ms=_as_int(raw.get("start_ms"), 0),
        end_ms=_as_int(raw.get("end_ms"), 0),
        source_lang=str(raw.get("source_lang", "")),
        source_text=str(raw.get("source_text", "")),
        translations=translations,
        words=words,
        speaker=str(speaker_raw) if isinstance(speaker_raw, str) else None,
        edited=bool(raw.get("edited", False)),
        locked=bool(raw.get("locked", False)),
        low_confidence=bool(raw.get("low_confidence", False)),
        source_low_confidence=raw.get("source_low_confidence") is True,
        translation_low_confidence=[
            lang for lang in cast("list[Any]", raw.get("translation_low_confidence", []))
            if isinstance(lang, str) and lang in SUPPORTED_LANGS
        ] if isinstance(raw.get("translation_low_confidence"), list) else [],
        legacy_low_confidence=raw.get("legacy_low_confidence") is True,
    )


def _find_segment(project: SubtitleProject, segment_id: str) -> SubtitleSegment:
    for s in project.segments:
        if s.id == segment_id:
            return s
    raise KeyError(f"segment not found: {segment_id}")


def _find_segment_index(project: SubtitleProject, segment_id: str) -> int:
    for i, s in enumerate(project.segments):
        if s.id == segment_id:
            return i
    raise KeyError(f"segment not found: {segment_id}")


def _merge_and_dedup_segments(
    segments: list[SubtitleSegment],
) -> list[SubtitleSegment]:
    """Sort by start_ms and drop only verbatim-repeat overlaps. Mirrors the
    text-aware cleanup in ``audio_chunking.transcribe_chunked`` but operates
    on ``SubtitleSegment`` objects (already-IDed, with translations dict) so
    we can apply it after merging existing-on-disk segments with newly
    transcribed ones in resume mode.

    Overlapping segments with DIFFERENT text are kept verbatim — they're
    simultaneous speech (two people, or a voice over a PA announcement) and
    the product intentionally shows overlapping subtitles for the user to
    pick from. Only a segment whose text exactly repeats an already-kept
    overlapping segment is dropped (ASR drift re-emitting the same words).
    Timestamps are never snapped — overlap is preserved.
    """
    if not segments:
        return []
    def _norm(t: str) -> str:
        return "".join(t.split()).lower()
    ordered = sorted(segments, key=lambda s: (s.start_ms, s.end_ms))
    cleaned: list[SubtitleSegment] = []
    for seg in ordered:
        seg_norm = _norm(seg.source_text)
        is_dup = False
        for prev in reversed(cleaned[-6:]):
            if prev.end_ms <= seg.start_ms:
                continue
            if _norm(prev.source_text) == seg_norm:
                is_dup = True
                break
        if is_dup:
            continue
        cleaned.append(seg)
    return cleaned


def _select_resume_segments(
    segments: list[MultilangAsrSegment],
    *,
    existing_segments: list[SubtitleSegment],
    failed_ranges: list[tuple[int, int]],
) -> list[MultilangAsrSegment]:
    """Keep only genuinely missing ASR output during a resume run.

    Files at or below the chunking threshold are necessarily sent to ASR as
    one complete file. Without this guard, every slightly reworded line from
    that full-file response is appended beside the saved transcript. An
    explicit failure range is authoritative; otherwise retain only candidates
    whose timeline is not already mostly covered by saved subtitles.
    """
    if failed_ranges:
        return [
            segment
            for segment in segments
            if any(
                interval_overlap_ms(
                    (segment.start_ms, segment.end_ms),
                    failed_range,
                ) > 0
                for failed_range in failed_ranges
            )
        ]

    existing_ranges = [
        (segment.start_ms, segment.end_ms)
        for segment in existing_segments
        if segment.end_ms > segment.start_ms
    ]
    selected: list[MultilangAsrSegment] = []
    for segment in segments:
        coverage = speech_coverage_ratio(
            [(segment.start_ms, segment.end_ms)],
            existing_ranges,
        )
        if coverage < 0.5:
            selected.append(segment)
    return selected


def _serialize(
    segments: list[SubtitleSegment],
    *,
    format: SubtitleExportFormat,
    target_lang: str | None,
    additional_langs: list[str] | None,
) -> str:
    if format == "srt":
        assert target_lang is not None
        return serialize_srt(segments, target_lang=target_lang, additional_langs=additional_langs)
    if format == "vtt":
        assert target_lang is not None
        return serialize_vtt(segments, target_lang=target_lang, additional_langs=additional_langs)
    if format == "txt":
        assert target_lang is not None
        return serialize_txt(segments, target_lang=target_lang, additional_langs=additional_langs)
    if format == "json":
        return serialize_json(segments)
    raise ValueError(f"unknown subtitle export format: {format}")
