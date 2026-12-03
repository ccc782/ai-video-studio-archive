"""Long-audio chunked ASR — VAD-guided.

Why chunking: Gemini's output token cap (~65 K for Flash) silently
truncates word-level transcripts of long files, and timestamp accuracy
degrades as audio length grows. Chunking sidesteps both: each chunk is
short enough that the model stays anchored.

Why VAD-guided (not fixed time slices): cutting through the middle of a
sentence destroys context for both halves. Even a 5 s overlap can't
reliably stitch a half-cut Russian sentence with its second half — the
model interprets each half as a fresh utterance and may transcribe them
inconsistently. ``audio_vad.find_speech_chunks`` uses ffmpeg's
``silencedetect`` to locate natural pauses, then packs speech regions into
chunks that always start and end at silence. This means:

  • No mid-sentence cuts → no boundary stitching/dedup needed
  • Chunk lengths are variable (10-40 s) but each is naturally bounded
  • Cost is identical to time-based (audio-token billing)
  • Wall-clock similar (a few extra silencedetect ms/file is trivial)

Pure-silence audio falls back to a single full-length chunk so the
pipeline never deadlocks; truly continuous speech (no detectable silence)
falls back to forced cuts at ``max_chunk_s`` inside the VAD packer.
"""

from __future__ import annotations

import logging
import shutil
import subprocess
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Literal, Protocol

from services.subtitle_service.audio_compression import probe_duration_s
from services.subtitle_service.asr_timing import (
    TimingAdjustment,
    normalize_segments_to_window,
)
from services.subtitle_service.audio_vad import SpeechChunk, find_speech_chunks
from services.subtitle_service.multilang_asr_service import (
    MultilangAsrError,
    MultilangAsrResult,
    MultilangAsrSegment,
)


# ── Progress events ───────────────────────────────────────────────────────

TranscribeEventPhase = Literal["vad", "chunk_done", "chunk_failed", "finalizing"]
TranscribeChunkStatus = Literal["success", "failed", "skipped"]


@dataclass(frozen=True)
class VadChunkSnapshot:
    index: int
    start_ms: int
    end_ms: int
    speech_ranges_ms: list[tuple[int, int]] = field(
        default_factory=list[tuple[int, int]],
    )


@dataclass(frozen=True)
class TranscribeEvent:
    """One milestone in the chunked ASR pipeline. Fed to ``progress_cb``.

    Phases:
      • ``vad``         — VAD scan finished; ``chunks_total`` is known and
                          ``chunks_done == 0``. ``segments`` is empty.
      • ``chunk_done``  — One chunk's ASR finished. ``segments`` carries the
                          chunk's segments with absolute-time offsets already
                          applied so consumers can append them directly to
                          a project-level segments list (streaming UX).
      • ``chunk_failed`` — One chunk's extract or ASR failed permanently
                          (after retries). ``failed_start_ms``/``failed_end_ms``
                          give the audio range with no coverage and
                          ``failure_reason`` the short cause. A ``chunk_done``
                          event follows immediately so progress still ticks.
      • ``finalizing``  — All chunks done; the post-merge dedup/overlap-snap
                          pass is about to run. ``segments`` is empty.

    Consumers should treat this as advisory; failure to update local state
    is non-fatal — the function still returns the full ``MultilangAsrResult``.
    """
    phase: TranscribeEventPhase
    chunks_done: int
    chunks_total: int
    last_chunk_end_ms: int = 0
    chunk_elapsed_ms: int = 0
    segments: list[MultilangAsrSegment] = field(default_factory=list[MultilangAsrSegment])
    # chunk_failed only:
    failed_start_ms: int = 0
    failed_end_ms: int = 0
    failure_reason: str = ""
    # Rich local diagnostics / resumability metadata. Additive fields keep
    # older callbacks source-compatible.
    chunk_index: int = -1
    chunk_start_ms: int = 0
    chunk_end_ms: int = 0
    chunk_status: TranscribeChunkStatus | None = None
    speech_ranges_ms: list[tuple[int, int]] = field(
        default_factory=list[tuple[int, int]],
    )
    raw_segments: list[MultilangAsrSegment] = field(
        default_factory=list[MultilangAsrSegment],
    )
    timing_adjustments: list[TimingAdjustment] = field(
        default_factory=list[TimingAdjustment],
    )
    vad_chunks: list[VadChunkSnapshot] = field(
        default_factory=list[VadChunkSnapshot],
    )


ProgressCallback = Callable[[TranscribeEvent], None]

_logger = logging.getLogger(__name__)

# Threshold above which chunking activates. Below this, single-call ASR is
# fine — even Gemini Flash handles ~40-second clips with low drift.
DEFAULT_CHUNKING_THRESHOLD_S = 40

# How many chunks to ASR concurrently. Each chunk is an independent
# extract + relay call, so they parallelize cleanly. Capped modestly:
# the Gemini relay rate-limits aggressively and a 10-chunk file fanned out
# all at once trips 429s that then burn the retry budget. 3 keeps long
# files ~3× faster than serial without hammering the relay.
_DEFAULT_ASR_CONCURRENCY = 3


class _Transcriber(Protocol):
    def transcribe_multilang(
        self,
        media_path: Path,
        *,
        language_hints: list[str] | None = None,
        billing_ref_id: str | None = None,
    ) -> MultilangAsrResult: ...


def transcribe_chunked(
    media_path: Path,
    *,
    asr: _Transcriber,
    threshold_s: int = DEFAULT_CHUNKING_THRESHOLD_S,
    progress_cb: "ProgressCallback | None" = None,
    skip_chunk: "Callable[[SpeechChunk], bool] | None" = None,
    should_cancel: "Callable[[], bool] | None" = None,
    language_hints: list[str] | None = None,
    billing_ref_id: str | None = None,
    retry_backoff_s: "tuple[float, ...]" = (2.0, 5.0),
    max_workers: int | None = None,
) -> MultilangAsrResult:
    """ASR ``media_path`` using VAD-guided chunking when it's long enough.

    Short files (≤ ``threshold_s``) pass through to ``asr.transcribe_multilang``
    unchanged. Long files go through ``find_speech_chunks`` to discover
    silence-bounded speech regions, get ASR'd chunk-by-chunk, then merged
    with chunk-time offsets so segment timestamps live in the original
    audio's coordinate basis.

    ``progress_cb`` receives ``TranscribeEvent`` instances at each milestone
    — see the dataclass for phase semantics. Used by handler.transcribe to
    update ``project.transcribe_progress`` for live UI feedback.

    ``language_hints`` is a narrow, source-specific language inventory (for
    example ``["zh-CN", "ru", "en"]``). It is forwarded unchanged to every
    chunk so a multilingual model does not mislabel nearby scripts.

    ``skip_chunk`` lets the caller filter the chunk list — chunks for which
    it returns True are skipped (no extract, no ASR call, no segments
    emitted). Used by the resume path in handler.transcribe to skip chunks
    whose time range is already covered by previously-saved segments. The
    progress event for skipped chunks still fires so the UI's chunks_done
    counter ticks correctly (and so ETA reflects the actual remaining
    work, which is smaller than total_chunks).

    Chunks are ASR'd concurrently (``max_workers``, default
    ``_DEFAULT_ASR_CONCURRENCY``) — each is an independent extract+relay
    call. Output is deterministic regardless of completion order: per-chunk
    segments are merged in chunk-index order, then sorted + deduped.

    ``should_cancel`` is checked at each chunk's entry; when it returns True
    a not-yet-started chunk is skipped while in-flight chunks finish, and
    the segments collected so far are merged + returned (partial result —
    caller decides how to label it). Never raises on cancel, even when zero
    segments were collected.

    Failure semantics: a chunk whose extract or ASR fails permanently is
    reported via a ``chunk_failed`` event (audio range + reason) and the
    run continues — the caller records the gap so the user can retry it
    via resume. Transient-looking ASR errors (timeout / connection / 5xx
    / rate limit) are retried ``len(retry_backoff_s)`` times with the
    given backoff before being declared failed. Auth errors abort the
    whole run immediately — every later chunk would hit the same wall.
    """
    duration_s = probe_duration_s(media_path)
    if duration_s <= 0:
        # Probe failed — can't chunk safely. Pass through; the upstream
        # token cap will at worst truncate a long transcript.
        _logger.warning("[audio-chunk] could not probe duration, falling back to single-call ASR")
        return _transcribe_once(asr, media_path, language_hints, billing_ref_id)

    if duration_s <= threshold_s:
        _logger.info(
            "[audio-chunk] duration %.1fs ≤ threshold %ds, single-call ASR",
            duration_s, threshold_s,
        )
        return _transcribe_once(asr, media_path, language_hints, billing_ref_id)

    # VAD discovers silence-bounded speech regions and packs them into
    # chunks. Each chunk is a self-contained sequence of utterances, so
    # there are NO chunk boundaries that cut through speech and NO need
    # for overlap regions / dedup logic.
    chunks: list[SpeechChunk] = find_speech_chunks(
        media_path, total_duration_s=duration_s,
    )
    if not chunks:
        _logger.warning("[audio-chunk] VAD returned zero chunks, falling back to single-call ASR")
        return _transcribe_once(asr, media_path, language_hints, billing_ref_id)

    _logger.info(
        "[audio-chunk] %d VAD chunks: %s",
        len(chunks),
        ", ".join(f"{c.start_s:.1f}-{c.end_s:.1f}s" for c in chunks),
    )

    # Emit vad-done event up front so the UI flips from "分析音频结构…" to
    # "0/N 块" the instant chunk count is known (before the first chunk's
    # 30-60s Gemini call hides progress).
    if progress_cb is not None:
        progress_cb(TranscribeEvent(
            phase="vad",
            chunks_done=0,
            chunks_total=len(chunks),
            vad_chunks=[
                VadChunkSnapshot(
                    index=index,
                    start_ms=int(chunk.start_s * 1000),
                    end_ms=int(chunk.end_s * 1000),
                    speech_ranges_ms=_speech_ranges_ms(chunk),
                )
                for index, chunk in enumerate(chunks)
            ],
        ))

    detected_counts: dict[str, int] = {}
    primary_lang_votes: dict[str, int] = {}

    # ── Parallel chunk ASR ───────────────────────────────────────────────
    # Each chunk is independent (extract → ASR → offset), so we fan them out
    # across a bounded pool. Correctness invariants preserved from the old
    # serial loop:
    #   • Per-chunk offset binding — the worker closes over its own ``chunk``.
    #   • Deterministic output — outcomes are collected per chunk_idx and
    #     merged in index order, then the existing sort+dedup runs. Completion
    #     order never affects the result.
    #   • Monotonic progress — ``_done`` is a shared counter bumped under a
    #     lock, so chunks_done ticks 1,2,3… regardless of which chunk lands
    #     first (the old chunk_idx+1 would jitter under out-of-order finish).
    #   • Auth abort — first auth error sets ``_abort``; not-yet-started
    #     workers see it and skip, then the saved exc is re-raised after the
    #     pool drains (one clear login prompt, every chunk would hit the same
    #     wall).
    #   • Cancel — workers check should_cancel/_abort at entry, so chunks not
    #     yet started are skipped; in-flight chunks finish and their segments
    #     are kept (partial result).
    #   • chunk_failed→chunk_done event pairing per chunk is unchanged; the
    #     handler still records the gap + ticks progress.
    _emit_lock = threading.Lock()
    _done = 0  # chunks finished (done/failed/skipped) — bumped under lock
    _abort = threading.Event()
    _auth_exc: list[MultilangAsrError] = []
    # A relay/DNS/proxy outage is independent of the audio chunk. Continuing
    # through a 30-minute file only creates dozens of identical gaps, so keep
    # one tail-range failure that resume can retry once connectivity returns.
    _service_failure: tuple[int, MultilangAsrError, int] | None = None
    _service_failure_lock = threading.Lock()
    _outcomes: dict[int, list[MultilangAsrSegment]] = {}
    _outcome_lock = threading.Lock()
    cancelled = False

    def _cancel_or_abort() -> bool:
        return _abort.is_set() or (should_cancel is not None and should_cancel())

    def _tick(
        *,
        chunk_idx: int,
        chunk: SpeechChunk,
        status: TranscribeChunkStatus,
        elapsed_ms: int,
        segments: list[MultilangAsrSegment],
        raw_segments: list[MultilangAsrSegment] | None = None,
        timing_adjustments: list[TimingAdjustment] | None = None,
    ) -> None:
        """Emit a chunk_done with the next monotonic done count."""
        nonlocal _done
        with _emit_lock:
            _done += 1
            if progress_cb is not None:
                progress_cb(TranscribeEvent(
                    phase="chunk_done",
                    chunks_done=_done,
                    chunks_total=len(chunks),
                    last_chunk_end_ms=int(chunk.end_s * 1000),
                    chunk_elapsed_ms=elapsed_ms,
                    segments=segments,
                    chunk_index=chunk_idx,
                    chunk_start_ms=int(chunk.start_s * 1000),
                    chunk_end_ms=int(chunk.end_s * 1000),
                    chunk_status=status,
                    speech_ranges_ms=_speech_ranges_ms(chunk),
                    raw_segments=list(raw_segments or []),
                    timing_adjustments=list(timing_adjustments or []),
                ))

    def _report_failed(
        chunk_idx: int,
        chunk: SpeechChunk,
        reason: str,
        elapsed_ms: int,
    ) -> None:
        """Emit chunk_failed (range + cause) then chunk_done (tick)."""
        if progress_cb is not None:
            with _emit_lock:
                progress_cb(TranscribeEvent(
                    phase="chunk_failed",
                    chunks_done=_done,
                    chunks_total=len(chunks),
                    failed_start_ms=int(chunk.start_s * 1000),
                    failed_end_ms=int(chunk.end_s * 1000),
                    failure_reason=reason[:300],
                    chunk_index=chunk_idx,
                    chunk_start_ms=int(chunk.start_s * 1000),
                    chunk_end_ms=int(chunk.end_s * 1000),
                    chunk_status="failed",
                    speech_ranges_ms=_speech_ranges_ms(chunk),
                ))
        _tick(
            chunk_idx=chunk_idx,
            chunk=chunk,
            status="failed",
            elapsed_ms=elapsed_ms,
            segments=[],
        )

    def _run_chunk(chunk_idx: int, chunk: SpeechChunk, tmp_root: Path) -> None:
        nonlocal _service_failure
        # Cancel/abort gate at entry — a chunk that hasn't started yet when
        # the user cancels (or another chunk hit auth) does no work.
        if _cancel_or_abort():
            return
        # Resume: skip chunks already covered by an existing transcript, but
        # still tick so the UI's done counter reflects skipped work.
        if skip_chunk is not None and skip_chunk(chunk):
            _tick(
                chunk_idx=chunk_idx,
                chunk=chunk,
                status="skipped",
                elapsed_ms=0,
                segments=[],
            )
            return

        chunk_path = tmp_root / f"chunk_{chunk_idx:02d}.m4a"
        try:
            _extract_chunk(media_path, chunk_path, chunk.start_s, chunk.duration_s)
        except RuntimeError as exc:
            _logger.warning("[audio-chunk] failed to extract chunk %d: %s", chunk_idx, exc)
            _report_failed(chunk_idx, chunk, f"音频切片失败：{exc}", 0)
            return

        chunk_started = time.time()
        try:
            chunk_result = _asr_with_retry(
                asr, chunk_path, chunk_idx,
                retry_backoff_s=retry_backoff_s,
                should_cancel=_cancel_or_abort,
                language_hints=language_hints,
                billing_ref_id=billing_ref_id,
            )
        except MultilangAsrError as exc:
            if _is_auth_error(exc):
                # Signal every other worker to stop; the run re-raises this
                # after draining so the user gets one clear login prompt.
                _abort.set()
                _auth_exc.append(exc)
                return
            if _is_service_unavailable_error(exc):
                # Let in-flight lower-index workers finish so we can record
                # the earliest untranscribed point after the pool drains.
                # Every not-yet-started worker sees _abort and does no more
                # doomed relay requests.
                elapsed_ms = int((time.time() - chunk_started) * 1000)
                with _service_failure_lock:
                    if _service_failure is None or chunk_idx < _service_failure[0]:
                        _service_failure = (chunk_idx, exc, elapsed_ms)
                _abort.set()
                _logger.warning(
                    "[audio-chunk] service unavailable at chunk %d; stopping remaining chunks: %s",
                    chunk_idx, exc,
                )
                return
            _logger.warning("[audio-chunk] ASR failed for chunk %d: %s", chunk_idx, exc)
            _report_failed(
                chunk_idx, chunk, f"识别失败：{exc}",
                int((time.time() - chunk_started) * 1000),
            )
            return

        offset_ms = int(chunk.start_s * 1000)
        timing = normalize_segments_to_window(
            chunk_result.segments,
            window_duration_ms=max(1, int(round(chunk.duration_s * 1000))),
            absolute_offset_ms=offset_ms,
        )
        chunk_segments = timing.segments
        with _outcome_lock:
            _outcomes[chunk_idx] = chunk_segments
            for lang in chunk_result.detected_languages:
                detected_counts[lang] = detected_counts.get(lang, 0) + 1
            primary_lang_votes[chunk_result.primary_language] = (
                primary_lang_votes.get(chunk_result.primary_language, 0) + 1
            )
        _tick(
            chunk_idx=chunk_idx,
            chunk=chunk,
            status="success",
            elapsed_ms=int((time.time() - chunk_started) * 1000),
            segments=chunk_segments,
            raw_segments=chunk_result.segments,
            timing_adjustments=timing.adjustments,
        )

    with tempfile.TemporaryDirectory(prefix="adudir-asr-chunks-") as tmpdir:
        tmp_root = Path(tmpdir)
        # Read the module constant at call time when unset so the
        # concurrency stays a runtime knob (handler / tests can tune it).
        workers = max(1, min(max_workers or _DEFAULT_ASR_CONCURRENCY, len(chunks)))
        with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="asr-chunk") as pool:
            futures = [
                pool.submit(_run_chunk, idx, chunk, tmp_root)
                for idx, chunk in enumerate(chunks)
            ]
            for fut in futures:
                fut.result()  # re-raise any non-MultilangAsrError defect

    if _auth_exc:
        raise _auth_exc[0]
    if _service_failure is not None:
        failed_idx, failure_exc, elapsed_ms = _service_failure
        _report_failed(
            failed_idx,
            SpeechChunk(
                start_s=chunks[failed_idx].start_s,
                end_s=chunks[-1].end_s,
                speech_ranges_s=tuple(
                    speech_range
                    for chunk in chunks[failed_idx:]
                    for speech_range in (
                        chunk.speech_ranges_s
                        or ((chunk.start_s, chunk.end_s),)
                    )
                ),
            ),
            f"识别服务不可达，已停止剩余音频：{failure_exc}",
            elapsed_ms,
        )
    if _cancel_or_abort():
        cancelled = True

    # Merge in chunk-index order for a deterministic pre-sort sequence.
    all_segments: list[MultilangAsrSegment] = []
    for idx in range(len(chunks)):
        all_segments.extend(_outcomes.get(idx, []))

    if not all_segments:
        # Resume mode: ``skip_chunk`` may have filtered every chunk because
        # the caller's existing transcript already covers the whole audio.
        # That's a legitimate "nothing to do" — return empty result instead
        # of raising. Same for a cancel before the first chunk landed.
        # Non-resume, non-cancelled callers still see the original error so
        # they catch ASR-side failures.
        if skip_chunk is not None or cancelled:
            return MultilangAsrResult(
                detected_languages=[],
                primary_language="",
                segments=[],
            )
        raise MultilangAsrError("chunked ASR produced zero segments — every chunk failed")

    # Signal the dedup/calibration pass — UI shows "整理结果中…" briefly.
    if progress_cb is not None:
        progress_cb(TranscribeEvent(
            phase="finalizing",
            chunks_done=len(chunks),
            chunks_total=len(chunks),
            last_chunk_end_ms=int(chunks[-1].end_s * 1000) if chunks else 0,
        ))

    # Aggregate across chunks: detected_languages by frequency, primary by majority vote.
    detected = sorted(detected_counts.keys(), key=lambda k: -detected_counts[k])
    primary = max(primary_lang_votes.items(), key=lambda kv: kv[1])[0] if primary_lang_votes else (
        detected[0] if detected else "")

    # Sort by start_ms so overlapping segments sit next to each other.
    all_segments.sort(key=lambda s: (s.start_ms, s.end_ms))

    # Dedup pass — TEXT-AWARE. Two voices speaking at the same time (e.g. a
    # conversation under a looping PA announcement) legitimately produce
    # segments with overlapping time ranges but DIFFERENT text. Those are
    # kept as-is — overlapping subtitles are allowed so the user sees every
    # voice and decides which matters. We only drop a segment when it
    # exactly repeats the text of an already-kept segment it overlaps —
    # that's Gemini intra-call drift re-emitting the same words, not real
    # simultaneous speech. Timestamps are never snapped/trimmed: overlap is
    # preserved verbatim.
    cleaned: list[MultilangAsrSegment] = []
    for seg in all_segments:
        seg_norm = _norm_text(seg.text)
        is_dup = False
        # Compare against recent kept segments that still overlap this one.
        # Bounded window (duplicates are always near-adjacent) keeps it O(n).
        for prev in reversed(cleaned[-6:]):
            if prev.end_ms <= seg.start_ms:
                continue  # no time overlap with this earlier segment
            if _norm_text(prev.text) == seg_norm:
                is_dup = True
                break
        if is_dup:
            _logger.info(
                "[audio-chunk] drop exact-duplicate overlapping seg %d-%dms: %s",
                seg.start_ms, seg.end_ms, seg.text[:30],
            )
            continue
        cleaned.append(seg)

    return MultilangAsrResult(
        detected_languages=detected,
        primary_language=primary,
        segments=cleaned,
    )


def _asr_with_retry(
    asr: _Transcriber,
    chunk_path: Path,
    chunk_idx: int,
    *,
    retry_backoff_s: "tuple[float, ...]",
    should_cancel: "Callable[[], bool] | None",
    language_hints: list[str] | None,
    billing_ref_id: str | None,
) -> MultilangAsrResult:
    """Call ASR with retries for transient-looking failures.

    Retry only when the error smells like a network/availability blip
    (timeout, connection reset, 5xx, rate limit) — those genuinely recover
    on a second attempt. Parse-class errors and anything else fail
    straight through: re-sending the same audio rarely changes a
    deterministic failure and the resume path is the user's retry button.
    Auth errors never retry (caller aborts the whole run on them).
    """
    attempt = 0
    while True:
        try:
            return _transcribe_once(
                asr,
                chunk_path,
                language_hints,
                billing_ref_id,
            )
        except MultilangAsrError as exc:
            if (
                attempt >= len(retry_backoff_s)
                or _is_auth_error(exc)
                or not _is_transient_error(exc)
                or (should_cancel is not None and should_cancel())
            ):
                raise
            delay = retry_backoff_s[attempt]
            attempt += 1
            _logger.warning(
                "[audio-chunk] transient ASR error on chunk %d (attempt %d/%d, retrying in %.1fs): %s",
                chunk_idx, attempt, len(retry_backoff_s), delay, exc,
            )
            if delay > 0:
                time.sleep(delay)


def _is_auth_error(exc: BaseException) -> bool:
    """Token-expiry / auth-class failure — mirrors the classifier in
    ``translation_pipeline`` (duplicated to keep modules decoupled)."""
    s = str(exc).lower()
    return (
        "需要登录" in str(exc)
        or "401" in s
        or "invalid or expired user token" in s
        or "permission_denied" in s
        or "permissiondenied" in s
        or "unauthenticated" in s
    )


def _is_transient_error(exc: BaseException) -> bool:
    """Network/availability blips worth one or two more attempts."""
    s = str(exc).lower()
    return any(marker in s for marker in (
        "timeout", "timed out", "connection", "disconnect", "network", "网络",
        "temporarily", "unavailable", "rate limit", "ratelimit",
        "429", "500", "502", "503", "504",
    ))


def _is_service_unavailable_error(exc: BaseException) -> bool:
    """Whether every later chunk would hit the same transport failure.

    The ASR service has already exhausted its own per-call retries before an
    exception reaches this layer. At that point a DNS, proxy, TLS, or socket
    failure is infrastructure-wide rather than a property of one audio clip;
    stop and leave one resumable tail range instead of manufacturing dozens
    of identical failures.
    """
    s = str(exc).lower()
    return any(marker in s for marker in (
        "dns", "解析失败", "proxy", "代理连接",
        "ssl", "tls", "certificate", "证书",
        "connection", "disconnect", "网络连接中断",
    ))


def _norm_text(t: str) -> str:
    """Normalize for duplicate detection: drop all whitespace + lowercase.
    Two segments count as the "same" line only when their text matches after
    this. Conservative on purpose — anything that isn't a verbatim repeat is
    treated as distinct speech and kept (overlaps allowed)."""
    return "".join(t.split()).lower()


def _speech_ranges_ms(chunk: SpeechChunk) -> list[tuple[int, int]]:
    ranges = chunk.speech_ranges_s or ((chunk.start_s, chunk.end_s),)
    return [
        (int(start_s * 1000), int(end_s * 1000))
        for start_s, end_s in ranges
        if end_s > start_s
    ]


def _transcribe_once(
    asr: _Transcriber,
    media_path: Path,
    language_hints: list[str] | None,
    billing_ref_id: str | None,
) -> MultilangAsrResult:
    """Call legacy fakes without kwargs while preserving real ASR hints."""
    if billing_ref_id:
        return asr.transcribe_multilang(
            media_path,
            language_hints=language_hints,
            billing_ref_id=billing_ref_id,
        )
    if language_hints:
        return asr.transcribe_multilang(media_path, language_hints=language_hints)
    return asr.transcribe_multilang(media_path)


def _extract_chunk(src: Path, dst: Path, start_s: float, duration_s: float) -> None:
    """Extract a high-fidelity mono AAC slice that still fits inline ASR.

    A 40-second 44.1 kHz / 128 kbps mono chunk is only about 0.7 MB, far
    under Gemini's 18 MB inline ceiling. Keeping the source bandwidth here
    matters for mixed-language dialogue and quiet consonants; shrinking the
    whole hour-long recording before chunking irreversibly damaged them.
    """
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("ffmpeg not on PATH")
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg,
        "-y",
        "-ss", f"{start_s:.3f}",
        "-i", str(src),
        "-t", f"{duration_s:.3f}",
        "-vn",
        "-c:a", "aac",
        "-b:a", "128k",
        "-ac", "1",
        "-ar", "44100",
        str(dst),
    ]
    try:
        subprocess.run(cmd, capture_output=True, text=True, timeout=120, check=True)
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"ffmpeg chunk extract failed: {(exc.stderr or '').strip()[:300]}") from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("ffmpeg chunk extract timed out") from exc
    if not dst.is_file():
        raise RuntimeError(f"ffmpeg exited 0 but {dst} missing")
