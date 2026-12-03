"""State model for the 翻译助手 (Translation Assistant / Subtitle Studio) module.

Each ``SubtitleProject`` lives inside its parent Project's on-disk directory
(``$ADUDIR_APP_DATA_DIR/projects/<project_id>/subtitle/``). The handler owns
an in-memory dict of these projects and persists ``project.json`` on every
mutation, so they survive backend restart.

Pipeline shape (single source video/audio → multi-language subtitles):
  1. upload  → ``source_kind`` + ``source_path`` set, audio demuxed for video.
  2. ASR     → ``segments`` populated, each with per-segment ``source_lang``.
              ``detected_languages`` enumerates every language found.
  3. user picks ``primary_language`` from detected (defaults to most-spoken).
  4. translate → fills ``segments[*].translations[primary_lang]`` for every
              non-primary segment. Primary-lang segments mirror source_text.
  5. user reviews / edits in the SubtitleStudio. Edited segments get
              ``edited=True`` so re-translate skips them.
  6. export  → SRT / VTT / TXT serialization, optionally burnt into video.

Cross-module contract (kept stable so voiceover / screenplay / video-editing
can consume the same shape):
  • ``SubtitleSegment.id`` is stable across edits; never reused.
  • ``translations`` is keyed by BCP-47 lang code; ``segments[*].source_text``
    is verbatim ASR output, never overwritten by edits (edited content lives
    in ``translations[primary_lang]`` or a fresh ``edits`` slot).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

# ── Status enums (Literal discriminated unions, mirrors voiceover) ────────

SubtitleSourceKind = Literal["video", "audio"]

SubtitleStatus = Literal[
    "empty",          # no source uploaded yet
    "uploading",      # in-flight (held briefly during upload)
    "transcribing",   # ASR running
    "transcribed",    # ASR done, awaiting primary-lang pick or translate
    "translating",    # translation batch in flight
    "ready",          # segments + translations both populated; user editing
    "exporting",      # serializing SRT/VTT or running ffmpeg burn-in
    "error",          # see ``error_message``
]

# Subtitle export format. SRT / VTT for players; TXT plain transcript;
# JSON for downstream apps that want to consume our segment data directly.
SubtitleExportFormat = Literal["srt", "vtt", "txt", "json"]


# ── Live transcribe progress (rich, UI-facing) ────────────────────────────

# Phase of the chunked ASR pipeline. Short audio (<40s threshold in
# audio_chunking) bypasses chunking and TranscribeProgress stays None.
TranscribePhase = Literal["vad", "asr", "finalizing"]


@dataclass
class TranscribeProgress:
    """Live progress block for the chunked ASR pipeline.

    None when idle. Populated at the start of ``handler.transcribe`` and
    updated by ``audio_chunking.transcribe_chunked``'s progress callback on
    every chunk completion. The UI polls ``/api/subtitle/get`` every 2 s
    while ``status == 'transcribing'`` and renders a progress bar from
    this block.

    ``recent_chunk_ms`` is a rolling buffer (last 5) of per-chunk
    wall-clock ms — the handler averages them to compute ``eta_sec``. The
    short rolling window keeps the ETA responsive to mid-run latency
    swings (network gets slower, chunks get bigger near the end).
    """
    phase: TranscribePhase
    chunks_done: int = 0
    chunks_total: int = 0
    # Audio time (ms) covered up through the latest completed chunk.
    # 0 during the ``vad`` phase before any chunk finishes.
    last_chunk_end_ms: int = 0
    # Source audio total duration (ms) — mirrors source_duration_ms but
    # carried here so the UI doesn't need to cross-reference.
    total_audio_ms: int = 0
    # Estimated seconds remaining. None during ``vad`` and the first
    # chunk (not enough samples for a stable average).
    eta_sec: float | None = None
    # Last 5 per-chunk elapsed times (ms). Trimmed by the handler.
    recent_chunk_ms: list[int] = field(default_factory=list[int])
    # POSIX-seconds timestamp when ``transcribe`` started.
    started_at: float = 0.0
    # True once the user requested cancellation — the worker stops at the
    # next chunk boundary. UI flips the banner to "正在停止…".
    cancel_requested: bool = False


@dataclass
class TranscribeFailure:
    """One audio range whose ASR chunk failed (extract error, network
    error after retries, …). Persisted on the project so the UI can tell
    the user exactly which minutes are missing and offer the resume
    button to retry them — failed ranges have no segment coverage, so
    ``transcribe(resume=True)`` re-attempts them by construction.

    Cleared at the start of every transcribe run (fresh or resume) and
    repopulated with that run's failures only.
    """
    start_ms: int
    end_ms: int
    reason: str


@dataclass
class TranscribeChunkReceipt:
    """Proof that one deterministic VAD chunk completed successfully.

    Resume uses exact receipts before falling back to subtitle-coverage
    analysis.  This avoids both duplicate model calls and the old false
    positive where one boundary cue caused an otherwise-empty chunk to be
    skipped.
    """

    start_ms: int
    end_ms: int
    speech_ranges_ms: list[tuple[int, int]] = field(
        default_factory=list[tuple[int, int]],
    )
    algorithm_version: str = "vad-local-timing-v2"


# ── Word-level (optional, for karaoke-style downstream) ───────────────────

@dataclass
class SubtitleWord:
    """Word-level timestamp inside a segment. Populated by Gemini ASR's
    word_level output. Translation pipelines do NOT propagate word-level
    timing to the translated text (translations have different word count
    and order); they live only on ``source_text``.
    """
    text: str
    start_ms: int
    end_ms: int


# ── Segment (the core unit) ───────────────────────────────────────────────

@dataclass
class SubtitleSegment:
    """One subtitle line.

    Identity: ``id`` is stable across the segment's lifetime (split / merge
    create new ids; ``edits`` to text don't). Other modules referencing a
    subtitle segment by id stay valid until the segment itself is removed.

    Time: ``start_ms`` / ``end_ms`` measured in source media coordinates
    (0 = first sample). User can adjust manually; ASR-supplied timing is
    a starting point.

    Languages:
      • ``source_lang``: BCP-47, e.g. "zh-CN", "en", "ja", "ru". Filled
        by multilang ASR per segment. May differ from project's primary
        (that's the whole point — multi-lingual sources).
      • ``source_text``: verbatim ASR output in source language. NEVER
        edited — keeps a clean record of what the model heard.
      • ``translations``: BCP-47 → translated text. Always contains an
        entry for the project's ``primary_language`` once translate runs.
        Other entries are added on demand if the user requests extra
        target languages.

    State flags:
      • ``edited``: user manually changed ``translations[primary]``.
        Re-translate skips this segment so user work isn't overwritten.
      • ``locked``: user pinned this segment — translate skips entirely;
        also a hint to render that this segment shouldn't be auto-modified.
      • ``low_confidence``: compatibility aggregate of source, per-target,
        and legacy unknown-stage review flags; never a probability.
    """
    id: str
    start_ms: int
    end_ms: int
    source_lang: str
    source_text: str
    translations: dict[str, str] = field(default_factory=dict[str, str])
    words: list[SubtitleWord] = field(default_factory=list[SubtitleWord])
    speaker: str | None = None      # reserved for V2 multi-speaker
    edited: bool = False
    locked: bool = False
    low_confidence: bool = False
    source_low_confidence: bool = False
    translation_low_confidence: list[str] = field(default_factory=list[str])
    legacy_low_confidence: bool = False

    def __post_init__(self) -> None:
        if self.low_confidence and not (self.source_low_confidence or self.translation_low_confidence):
            self.legacy_low_confidence = True
        self.refresh_confidence()

    def refresh_confidence(self) -> None:
        self.low_confidence = bool(
            self.source_low_confidence or self.translation_low_confidence or self.legacy_low_confidence
        )

    def set_translation_confidence(self, lang: str, needs_review: bool) -> None:
        languages = set(self.translation_low_confidence)
        if needs_review:
            languages.add(lang)
        else:
            languages.discard(lang)
        self.translation_low_confidence = sorted(languages)
        self.refresh_confidence()


# ── Project (the persistent root) ─────────────────────────────────────────

@dataclass
class SubtitleStyle:
    """Burn-in style preferences. Mirrors the frontend's SubtitleStyle but
    stays minimal; richer style options (font picker, animation presets)
    can extend this without breaking persistence."""
    font_family: str = "PingFang SC, Inter, sans-serif"
    font_size_px: int = 28
    text_color: str = "#FFFFFF"
    outline_color: str = "#000000"
    outline_width_px: int = 2
    background_color: str | None = None  # null = transparent
    position: Literal["bottom", "top", "center"] = "bottom"
    bilingual: bool = False              # if True, render source above primary
    bilingual_source_size_px: int = 20   # smaller source line in bilingual mode


@dataclass
class SubtitleExportRecord:
    """One successful export, kept on the project for "recent exports" UI
    and for the user to re-download without re-running the pipeline."""
    id: str
    format: SubtitleExportFormat
    lang: str | None             # null when bilingual / multi-lang export
    bilingual: bool = False
    burnt_in_video_path: str | None = None  # set when format pipeline burnt to video
    file_path: str = ""          # absolute path to the generated file
    created_at: float = 0.0      # POSIX seconds


@dataclass
class SubtitleProject:
    """Top-level translation-assistant project.

    Backed by ``<project_id>/subtitle/project.json`` (asdict-then-jsondump).
    Held in handler's in-memory dict; reloaded from disk on backend restart.
    """
    project_id: str
    # Schema version. Bump when adding fields that need a migration on load.
    version: int = 2

    # ── Source ────────────────────────────────────────────────────────────
    source_kind: SubtitleSourceKind = "video"
    source_path: str | None = None         # absolute on disk
    source_filename: str | None = None     # original name shown in UI
    source_duration_ms: int = 0
    source_audio_path: str | None = None   # demuxed m4a for video sources
    source_video_width: int = 0            # 0 for audio sources
    source_video_height: int = 0
    # Auto-generated cover JPEG for the Home tile. Video sources read from
    # ffmpeg first-frame (handler-side); audio sources get a PIL-rendered
    # tile derived from the first translated segment, so each mp3 project
    # is visually distinguishable in the Home list. Null until generated.
    cover_path: str | None = None

    # ── Pipeline status ───────────────────────────────────────────────────
    status: SubtitleStatus = "empty"
    error_message: str | None = None
    # Live progress 0..1 for transcribe / translate. None when idle.
    # Kept for back-compat; richer transcribe-specific progress (phase,
    # chunks fraction, ETA, audio coverage) lives in transcribe_progress.
    progress: float | None = None
    # Started-at epoch for the current long-running task; lets the UI show
    # "running for 47s" without needing a separate timer.
    task_started_at: float | None = None
    # Rich live state for the chunked ASR pipeline. None when not
    # transcribing; populated by handler.transcribe + audio_chunking's
    # progress callback. UI uses this to render the progress banner.
    transcribe_progress: TranscribeProgress | None = None
    # True once a transcribe (fresh or resume) has completed successfully.
    # Once this flips, the UI suppresses the "coverage incomplete" warning
    # — by definition the ASR pipeline already saw every VAD-detected
    # speech region, so any remaining "gaps" in the segment timeline are
    # genuine silence in the audio (long pauses, music interludes, etc.)
    # rather than missing transcription work. Reset to False on a fresh
    # source upload so a new file starts unverified.
    transcribe_complete_verified: bool = False
    # Audio ranges whose ASR chunk failed during the LAST transcribe run.
    # Empty when everything succeeded. UI surfaces these as "第 X–Y 分钟
    # 识别失败" with a retry CTA (resume transcribe re-attempts them).
    transcribe_failures: list[TranscribeFailure] = field(
        default_factory=list[TranscribeFailure])
    # Successful VAD chunks from the current source. Cleared on a new source
    # or fresh transcribe and retained across cancellation/failure so resume
    # can skip only work that definitely completed.
    transcribe_chunk_receipts: list[TranscribeChunkReceipt] = field(
        default_factory=list[TranscribeChunkReceipt],
    )
    # Optional source-specific language inventory supplied at ASR start.
    # Kept for resume/retry so every chunk of a long mixed-language source
    # uses the same recognition prior.
    asr_language_hints: list[str] = field(default_factory=list[str])

    # ── ASR result ────────────────────────────────────────────────────────
    detected_languages: list[str] = field(default_factory=list[str])
    primary_language: str | None = None    # user's pick, drives translation target
    # Stable key of the latest user-confirmed translation action. A repeated
    # HTTP delivery of the same confirmation returns the existing state
    # instead of starting the model and billing twice.
    last_translation_idempotency_key: str | None = None
    # Explicit single-source ASR -> translation request, never started by load.
    translation_followup_key: str | None = None
    translation_followup_target: str | None = None
    translation_followup_state: Literal["recognizing", "translating", "awaiting_review", "awaiting_confirmation", "complete", "cancelled", "failed", "interrupted"] | None = None
    translation_followup_reason: str | None = None

    # ── Segments (the core editable data) ─────────────────────────────────
    segments: list[SubtitleSegment] = field(default_factory=list[SubtitleSegment])
    # Target language -> source term -> user-confirmed target spelling.
    glossary: dict[str, dict[str, str]] = field(default_factory=dict[str, dict[str, str]])

    # ── Style + exports ───────────────────────────────────────────────────
    style: SubtitleStyle = field(default_factory=SubtitleStyle)
    exports: list[SubtitleExportRecord] = field(default_factory=list[SubtitleExportRecord])

    # ── Timestamps ────────────────────────────────────────────────────────
    created_at: float = 0.0
    updated_at: float = 0.0
