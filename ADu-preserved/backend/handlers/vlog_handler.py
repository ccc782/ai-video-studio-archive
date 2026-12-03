"""VLOG 工坊 handler — owns ``VlogProject`` state + agent orchestration.

State machine (see docs/VLOG_ASSISTANT_PLAN.md):

  idle → transcribing → analyzing → planning → ready
                                  ↘ auditing → ready (re-entrant)
                                  ↘ alt_cutting → ready
  any → error

Concurrency: classic lock-aware pattern. Read/validate inside ``with self._lock``,
release before heavy LLM/ASR work, re-acquire to persist results. Pipeline
stages run synchronously inside an HTTP request — UX is "you click, you wait,
you see results"; we don't try to be clever with background tasks. The
``pipeline_started_at`` timestamp lets the FE show a running clock.

Persistence: ``<projects_root>/<project_id>/vlog/project.json`` (asdict-dump)
+ ``<project_dir>/transcripts/<clip_id>.json`` for raw ASR caches.
"""

from __future__ import annotations

import functools
import hashlib
import json
import logging
import re
import shutil
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Any, Callable, ClassVar, Literal, TypedDict

from services.billing_client import BillingClient, InsufficientCreditsError, rmb_to_credits
from services.fs_utils import atomic_write_text
from services.pricing_client import get_pricing_client
from services.elevenlabs_scribe_service import (
    ScribeService,
)
from services.llm_service.llm_service import LLMService
from services.llm_service.llm_router import LLMRouter
from state.vlog_state import (
    VlogAuditRevision, VlogCharacterArc, VlogCleanupEntry,
    VlogClip, VlogEDL, VlogEvaluation, VlogGoal, VlogLlmCallRecord,
    VlogPhraseRef, VlogProject, VlogScene, VlogSelectedTechnique,
    VlogSeries, VlogSourceSummary, VlogTriage, VlogVisualProfile, VlogWord,
)
from vlog.material_triage import (
    build_triage, dhash_file, is_excluded, merge_triage, should_skip_asr,
)
from services.share_service import ShareError, ShareService
from vlog import (
    edl_to_markdown,
    edl_to_share_html,
    load_profile,
    pack_phrases_from_scribe,
    record_override,
    record_technique_ban,
    record_technique_pin,
    render_profile_for_prompt,
    run_alt_cuts,
    run_audit,
    run_clip_analysis,
    run_edl,
    run_editorial_blueprint,
    run_narrative,
    run_narrative_insight,
    run_select_techniques,
    run_take_detection,
    save_profile,
)
from vlog.narrative_insight_agent import (
    VlogKeyThread as _AgentKeyThread,
    VlogPhraseRef as _AgentPhraseRef,
)
from vlog._llm_utils import as_obj, as_list, as_str, as_int
from vlog.demo_preview import is_demo_project, resolve_vlog_demo, checked_demo_child

_logger = logging.getLogger(__name__)


# Injected probe callable. We accept whatever ``video_probe_service`` returns
# (dict with width/height/duration_s/fps/has_audio). Kept Callable rather
# than Protocol-typed to avoid a circular service import here.
from vlog.visual_analysis_agent import (
    VisionChatFn, run_visual_analysis,
)
from vendor_wording import plain_vendor_text

# A2 · 文本 agent(打分/洞察/选技法/骨架/逐场EDL)的默认模型。从前各 agent
# 写死 "gemini-pro-latest"——pro 贵(≈flash 10–20×)且配额易耗尽。改为默认
# flash;analyze()/plan() 的调用方可显式传 model(如 "gpt-5.6-terra")覆盖,并据此解析
# 对应 provider。视觉 pass 走独立 _vision_chat,不受此默认影响。
_VLOG_TEXT_MODEL_DEFAULT = "gemini-flash-latest"

VideoProbeFn = Callable[[Path], dict[str, object]]
AudioExtractFn = Callable[[Path, Path], Path]
SceneDetectFn = Callable[[Path], list[float]]
"""(src_video) → shot-boundary timestamps (seconds). Routed to
VideoProbeService.detect_scenes so handlers don't shell out to ffmpeg."""
FrameExtractFn = Callable[[Path, int, Path], Path]
"""(src_video, timestamp_ms, out_jpg) → out path. HDR→SDR tonemapped frame
for the vision model; routed to VideoProbeService.extract_frame_tonemapped."""
"""(src_video, dest_audio) → dest_audio path. Mirrors the subtitle handler's
ffmpeg extractor — we upload audio to Scribe instead of the full video file
(typically 1/20 the bytes), cutting per-clip ASR latency dramatically."""


@functools.lru_cache(maxsize=1)
def _ffmpeg_has_zscale() -> bool:
    """Homebrew ffmpeg has no ``zscale``: a tonemap chain using it fails the whole extraction (no thumbnail at
    all), so without it HDR frames are taken as is."""
    import subprocess
    try:
        out = subprocess.run(["ffmpeg", "-hide_banner", "-filters"], capture_output=True, text=True, timeout=10).stdout
    except Exception:  # noqa: BLE001
        return False
    return any(len(parts := line.split()) >= 2 and parts[1] == "zscale" for line in out.splitlines())


class VlogBadgePayload(TypedDict):
    """Home 卡片进度徽章(S1):/api/project-status/batch 的 vlog 条目。"""

    clips: int
    stage: str
    has_plan: bool


class VlogHandler:
    """Handler for the VLOG 工坊 project type.

    Wired up in ``app_handler._init_vlog_handler``. The handler is the ONLY
    place that mutates ``VlogProject``; everywhere else reads.
    """

    def __init__(
        self,
        *,
        data_root: Path,
        scribe: ScribeService,
        llm: LLMService,
        # Optional LLMRouter — when present, all LLM calls go through it so
        # users can pick Gemini / GPT / Claude per call via the frontend.
        # When ``None`` (legacy tests passing only ``llm``), we wrap that
        # single service into a router internally so handler code can
        # speak only one shape.
        llm_router: "LLMRouter | None" = None,
        video_prober: VideoProbeFn | None = None,
        audio_extractor: AudioExtractFn | None = None,
        scene_detector: "SceneDetectFn | None" = None,
        frame_extractor: "FrameExtractFn | None" = None,
        scribes: dict[str, ScribeService] | None = None,
        # P0-V — vision-model entry point (frames + system + user → reply).
        # None = visual analysis silently skipped (legacy tests / CLI without
        # a vision credential). The app wires Gemini vision through the same
        # relay/JWT path as all other Gemini calls (see app_handler).
        vision_chat: VisionChatFn | None = None,
        billing_client: "BillingClient | None" = None,
        # 分享剪辑脚本链接 — uploads HTML to adudir.com, returns a public URL.
        # None = sharing disabled (tests without a share host / offline).
        share_service: ShareService | None = None,
        # Optional projection hook. Called only after project.json commits so
        # ProductionRun/WorkEvent can never get ahead of the VLOG truth file.
        project_persisted: Callable[[VlogProject], None] | None = None,
        # 风格模板自带的固定配乐(曲库 id):编译片子前确保已下载到本机曲库(免费,archive.org)。None = 只用已缓存的。
        music_fetch: Callable[[str], Path] | None = None,
    ) -> None:
        """``scribe`` is the default ASR engine. ``scribes`` is a lookup
        table by engine key (``gemini``/``elevenlabs``/``fake``) so each
        VLOG project can request its own engine via ``goal.asr_engine`` —
        the handler picks per-project at transcribe time. Engines whose
        key/credentials aren't available are simply omitted from this
        dict by the wiring layer; selection falls back to ``scribe``."""
        self._lock = threading.RLock()
        self._projects: dict[str, VlogProject] = {}
        self._demo_locations: dict[str, Path] = {}
        # 缩略图补图：``<pid>:<clip_id>`` → 上次尝试的 monotonic 时间戳。
        # 补图(ffmpeg)只在工程被**真正打开**时按需做(绝不在 Home 列表/徽章
        # 为每个盘上工程加载时触发)；按 clip 退避重试，让失败的封面(如外接盘
        # 拔了)在下次打开时自愈，又不会每次 1.5s 轮询都重刷。
        self._thumb_attempts: dict[str, float] = {}
        self._data_root = data_root
        self._scribe = scribe
        self._scribes: dict[str, ScribeService] = scribes or {"default": scribe}
        self._llm_router: LLMRouter = (
            llm_router if llm_router is not None
            else LLMRouter(default=llm, providers={})
        )
        self._video_prober = video_prober
        self._audio_extractor = audio_extractor
        self._scene_detector = scene_detector
        self._frame_extractor = frame_extractor
        self._vision_chat = vision_chat
        # None = 旧免费态 / 测试。VLOG 听写按 clip 时长扣费(service_kind=asr)；
        # 命中转录缓存(file_hash 未变)的 clip 走旁路、不经此扣费。
        self._billing = billing_client
        self._share_service = share_service
        self._music_fetch = music_fetch
        self._project_persisted = project_persisted

    def _resolved_engine_key(self, project: VlogProject) -> str:
        """The engine key actually used for this project (after fallback).

        Mirrors :meth:`_resolve_scribe` but returns the *key* — billing and
        the free-engine check key off this, NOT ``goal.asr_engine`` (which
        may be empty / point at an unwired engine, in which case the real
        engine is the handler default, e.g. local ``whisper``)."""
        requested = (project.goal.asr_engine or "").strip().lower()
        if requested and requested in self._scribes:
            return requested
        # Default engine — find the key whose service IS self._scribe.
        for k, v in self._scribes.items():
            if v is self._scribe and k != "default":
                return k
        return "default"

    def _resolve_scribe(self, project: VlogProject) -> ScribeService:
        """Pick the ASR engine for this project. Falls back to the default
        when the requested engine isn't wired (key missing / disabled)."""
        return self._scribes.get(self._resolved_engine_key(project), self._scribe)

    def available_asr_engines(self) -> list[str]:
        """Return the list of wired engine keys (skipping the synthetic
        ``"default"`` sentinel we use when no map was supplied). The UI
        renders only these in the engine picker so users don't get stuck
        on an unconfigured engine."""
        # "fake" is a test double — never surface it in the user-facing
        # picker even if a wiring layer registered it (degraded no-cred
        # boot does; the picker hiding it nudges users to log in instead
        # of transcribing a real project into demo gibberish).
        return sorted(
            k for k in self._scribes.keys() if k not in ("default", "fake")
        )

    @property
    def _llm(self) -> LLMService:
        """Back-compat: returns the router's default LLM. Internal call
        sites prefer ``_resolve_llm()`` so the user's per-call model
        choice propagates through. Tests setting ``handler._llm = stub``
        still work via the setter."""
        return self._llm_router.default

    @_llm.setter
    def _llm(self, svc: LLMService) -> None:
        existing = {
            p: self._llm_router.resolve(provider=p)
            for p in self._llm_router.registered_providers()
        }
        self._llm_router = LLMRouter(default=svc, providers=existing)

    def _resolve_llm(self, llm_provider: str = "", model: str = "") -> LLMService:
        return self._llm_router.resolve(provider=llm_provider, model=model)

    def _tracking_llm(self, project_id: str, inner: LLMService) -> LLMService:
        """Wrap an LLMService so every chat() call appends a spend record
        to ``project.llm_calls``. F16 budget visibility.
        """
        return _SpendTrackingLLM(inner=inner, project_id=project_id, handler=self)

    # Rough cost-per-char table — ¥/1k chars for input + output combined.
    # These are deliberately approximate (3-decimal-digit precision) — the
    # F16 UI shows "¥1.85" style figures, not invoice-accurate amounts. If
    # a model id isn't matched, we use ``_LLM_DEFAULT_RATE_CNY_PER_K_CHAR``
    # so unknown models still get a non-zero (and likely conservative)
    # cost so the user notices.
    _LLM_RATE_CNY_PER_K_CHAR: dict[str, float] = {
        # Gemini family
        "gemini-pro-latest": 0.012,
        "gemini-2.5-pro": 0.012,
        "gemini-flash-latest": 0.002,
        "gemini-2.5-flash": 0.002,
        # Claude family
        "claude-opus-4-7": 0.060,
        "claude-opus-4-6": 0.060,
        "claude-sonnet-4-6": 0.018,
        "claude-haiku-4-5-20251001": 0.004,
        "claude-haiku-4-5": 0.004,
        # GPT family
        "gpt-5.6-sol": 0.040,
        "gpt-5.6-terra": 0.020,
        "gpt-5.6-luna": 0.010,
        "gpt-5.4": 0.020,
        "gpt-5.4-mini": 0.010,
        }
    _LLM_DEFAULT_RATE_CNY_PER_K_CHAR: float = 0.020
    _LLM_CALLS_CAP: int = 1000

    def _record_llm_spend(
        self, project_id: str, *, model: str, prompt_chars: int, reply_chars: int,
    ) -> None:
        """Append one LLM call to ``project.llm_calls``. Estimated cost is
        a coarse char-based proxy (good enough to show "this brief cost
        ¥1.85 / 23 calls" — not an invoice). Called from
        ``_SpendTrackingLLM.chat`` after every successful call.
        """
        rate = self._LLM_RATE_CNY_PER_K_CHAR.get(
            model, self._LLM_DEFAULT_RATE_CNY_PER_K_CHAR,
        )
        cost = (prompt_chars + reply_chars) / 1000.0 * rate
        record = VlogLlmCallRecord(
            when=time.time(), model=model,
            prompt_chars=prompt_chars, reply_chars=reply_chars,
            estimated_cny=round(cost, 4),
        )
        with self._lock:
            proj = self._projects.get(project_id)
            if proj is None:
                return
            proj.llm_calls.append(record)
            # Cap the log so old projects don't bloat the JSON blob.
            if len(proj.llm_calls) > self._LLM_CALLS_CAP:
                proj.llm_calls = proj.llm_calls[-self._LLM_CALLS_CAP:]
            proj.llm_spend_cny = round(proj.llm_spend_cny + cost, 4)
            # Don't persist on every single call — too noisy. Persist on
            # the next pipeline-stage transition or on /plan finalize.

    # ── Project cover (for Home tile) ─────────────────────────────────────

    def _refresh_cover_sidecar_async(self, project_id: str) -> None:
        """Fire-and-forget cover regen on a background thread.

        Called after the first clip registers so the Home tile is warm
        on the user's next visit (the lock-free fast path picks up the
        sidecar without touching ffmpeg or the lock). Best-effort —
        any exception is logged and swallowed, never disrupting the
        triggering write."""
        def _bg() -> None:
            try:
                self.project_cover_path(project_id)
            except Exception:
                _logger.exception("[vlog] background cover regen failed for %s", project_id)
        try:
            threading.Thread(
                target=_bg, name=f"vlog-cover-{project_id}",
                daemon=True,
            ).start()
        except Exception:
            pass

    def project_cover_path(self, project_id: str) -> str | None:
        """Return absolute path to the VLOG project's cover JPEG.

        Source-priority: ``main`` clip first (typical A-cam), then ``bcam``
        / ``dji``, finally any remaining clip. Extracts a first-frame JPEG
        via ffmpeg into ``<project_dir>/cover.jpg`` and caches it; the file
        gets re-used on subsequent calls when still fresh.

        Returns ``None`` when the project has no clips yet — FE shows the
        Folder fallback.

        Fast path: when ``cover.jpg`` already exists AND its mtime is at
        least as recent as ``project.json``, skip both the lock and ffmpeg
        and return the cached path. Home loads many cards in parallel, so
        this lock-free path is what keeps it snappy.
        """
        demo = resolve_vlog_demo(project_id, self._data_root)
        if demo is not None and demo[1] == "preview":
            cover = checked_demo_child(demo[0], "vlog/cover.jpg")
            return str(cover) if cover.is_file() else None
        # Fast path — best-effort, exceptions fall through to slow path.
        try:
            cover_path = self._project_dir(project_id) / "cover.jpg"
            if cover_path.is_file():
                try:
                    pj_mtime = self._project_json(project_id).stat().st_mtime
                except OSError:
                    pj_mtime = 0.0
                if cover_path.stat().st_mtime + 0.001 >= pj_mtime:
                    return str(cover_path.resolve())
        except Exception:
            pass

        with self._lock:
            try:
                project = self._require(project_id)
            except KeyError:
                return None
            # Pick the best source — main > bcam > dji > anything else.
            # Stay within the lock for the read; release before ffmpeg.
            kind_priority = {"main": 0, "bcam": 1, "dji": 2}
            ordered = sorted(
                [c for c in project.clips if c.path],
                key=lambda c: kind_priority.get(c.kind, 99),
            )
            source: Path | None = None
            for clip in ordered:
                p = Path(clip.path)
                if p.is_file():
                    source = p
                    break
            project_dir = self._project_dir(project_id)
            project_dir.mkdir(parents=True, exist_ok=True)

        if source is None:
            return None

        cover_path = project_dir / "cover.jpg"
        # If cached and still fresh relative to source, re-use.
        try:
            if cover_path.is_file() and cover_path.stat().st_mtime >= source.stat().st_mtime:
                return str(cover_path.resolve())
        except OSError:
            pass

        import subprocess
        cover_vf = self._tonemap_vf_prefix(source) + "scale=480:-2"
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-ss", "1.5", "-i", str(source),
            "-frames:v", "1",
            "-vf", cover_vf,
            "-q:v", "4",
            str(cover_path),
        ]
        if not (self._extract_still(source, 1.5, cover_path) or self._extract_still(source, 0.0, cover_path)):
            try:
                subprocess.run(cmd, check=True, timeout=15, capture_output=True)
            except Exception:
                # Retry at t=0 for very short clips.
                try:
                    subprocess.run(
                        ["ffmpeg", "-y", "-v", "error", "-i", str(source),
                         "-frames:v", "1", "-vf", cover_vf, "-q:v", "4", str(cover_path)],
                        check=True, timeout=15, capture_output=True,
                    )
                except Exception:
                    return None
        if not cover_path.is_file():
            return None
        return str(cover_path.resolve())

    # ── Paths ─────────────────────────────────────────────────────────────

    def data_root(self) -> Path:
        return self._data_root

    def _project_dir(self, project_id: str) -> Path:
        demo = resolve_vlog_demo(project_id, self._data_root)
        if demo is not None:
            return demo[0] / "vlog"
        return self._data_root / project_id / "vlog"

    def _refresh_demo_cache(self, project_id: str) -> tuple[Path, str] | None:
        """Caller holds the project lock; promotion changes the disk authority."""
        demo = resolve_vlog_demo(project_id, self._data_root)
        if demo is not None:
            if self._demo_locations.get(project_id) != demo[0]:
                self._projects.pop(project_id, None)
                self._demo_locations[project_id] = demo[0]
        return demo

    def _project_json(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "project.json"

    def _transcripts_dir(self, project_id: str) -> Path:
        return self._project_dir(project_id) / "transcripts"

    # ── CRUD ─────────────────────────────────────────────────────────────

    def get_or_create(self, project_id: str) -> VlogProject:
        """Idempotent — return the project (loading from disk if needed) or
        create an empty one.

        This is the "user opened the VLOG workspace" entry point (frontend
        ``getOrCreateVlogProject``), so it's where lazy per-project work
        (thumbnail backfill) belongs — NOT in ``_load_from_disk`` which Home
        runs for every disk project. The backfill is gated once-per-process
        so polling this endpoint doesn't re-trigger it."""
        with self._lock:
            demo = self._refresh_demo_cache(project_id)
            cached = self._projects.get(project_id)
            if cached is not None:
                project = cached
            else:
                disk = self._load_from_disk(project_id)
                if disk is not None:
                    self._projects[project_id] = disk
                    project = disk
                else:
                    now = time.time()
                    project = VlogProject(
                        project_id=project_id, created_at=now, updated_at=now,
                    )
                    self._projects[project_id] = project
                    self._persist_locked(project)
        # Lazy thumbnail backfill — outside the lock (submits async jobs),
        # once per process. Only reached because the user opened this project.
        if demo is None or demo[1] != "preview":
            self._ensure_thumbnails_backfill(project)
        return project

    def get(self, project_id: str) -> VlogProject | None:
        with self._lock:
            self._refresh_demo_cache(project_id)
            if project_id in self._projects:
                return self._projects[project_id]
            disk = self._load_from_disk(project_id)
            if disk is not None:
                self._projects[project_id] = disk
            return disk

    def project_badge(self, project_id: str) -> "VlogBadgePayload | None":
        """Home 卡片进度徽章(S1)— 锁内读(pipeline 线程会改 stage/edl)。"""
        with self._lock:
            self._refresh_demo_cache(project_id)
            project = self._projects.get(project_id) or self._load_from_disk(project_id)
            if project is None:
                return None
            self._projects.setdefault(project_id, project)
            return {
                "clips": len(project.clips),
                "stage": project.pipeline_stage,
                "has_plan": project.edl is not None,
            }

    def _disk_project_summary(self, project_id: str, pj: Path) -> dict[str, object] | None:
        """``list_disk_projects`` 的轻量取数 —— 只拿卡片摘要字段,**不做全量
        ``_hydrate_project``**(重建所有 clips / EDL 嵌套 dataclass)+ 缓存塞入。

        冷缓存首屏对每个磁盘工程都走完整 ``get()`` 很贵,而首页列表只用到这几个
        字段。已缓存 → 读权威态(零 I/O);未缓存 → 只 ``json.loads`` 顶层字段。
        真正打开工程仍走 ``get()`` 懒加载全量。

        ``stage`` 复用 ``_hydrate_project`` 同一套崩溃恢复(``_VLOG_STALE_ASYNC_
        STAGES`` → 'idle'),使列表与徽章 / 详情报同一个 stage;``has_plan`` 与
        ``hydrate_edl`` 同口径(edl 是 dict 才算有 plan);其余字段 hydrate 不改。
        返回 None = 跳过(文件不可读),一个坏工程不挡住其余的。"""
        with self._lock:
            cached = self._projects.get(project_id)
        if cached is not None:
            return {
                "theme": cached.goal.theme,
                "clips": len(cached.clips),
                "stage": cached.pipeline_stage,
                "has_plan": cached.edl is not None,
                "created_at": cached.created_at,
                "updated_at": cached.updated_at,
            }
        try:
            raw = json.loads(pj.read_text(encoding="utf-8"))
            goal = as_obj(raw.get("goal"))
            raw_stage = str(raw.get("pipeline_stage", "idle"))
            return {
                "theme": as_str(goal.get("theme")),
                "clips": len(as_list(raw.get("clips"))),
                "stage": "idle" if raw_stage in _VLOG_STALE_ASYNC_STAGES else raw_stage,
                "has_plan": isinstance(raw.get("edl"), dict),
                "created_at": float(raw.get("created_at", 0.0) or 0.0),
                "updated_at": float(raw.get("updated_at", 0.0) or 0.0),
            }
        except Exception as exc:  # noqa: BLE001 — one corrupt project must not hide the rest
            _logger.warning("vlog disk summary read failed for %s: %s", project_id, exc)
            return None

    def list_disk_projects(self) -> list[dict[str, object]]:
        """Every project with VLOG state on disk — id + card summary.

        The CLI (``scripts/vlog_real_e2e.py`` etc.) creates projects the
        GUI has never seen; Home calls this to adopt those orphans into
        its project list. Read-only and lightweight — each project goes
        through ``_disk_project_summary`` (top-level fields only, no full
        hydrate / cache insert) instead of the full ``get`` path.
        """
        if not self._data_root.is_dir():
            return []
        out: list[dict[str, object]] = []
        for pj in sorted(self._data_root.glob("*/vlog/project.json")):
            project_id = pj.parent.parent.name
            # Underscore prefix = internal/test fixture (e.g.
            # _vlog_quality_synthetic) — never surface on the user's Home.
            if project_id.startswith("_"):
                continue
            summary = self._disk_project_summary(project_id, pj)
            if summary is None:
                continue
            out.append({"project_id": project_id, **summary})
        return out

    # Recognized video extensions for directory walks. Case-insensitive.
    _VIDEO_EXTS: tuple[str, ...] = (
        ".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi",
        ".mts", ".m2ts", ".ts", ".mxf", ".prores", ".braw",
    )
    # Image extensions — auto-registered as ``kind=broll`` static stills.
    # Skip ASR queue (no audio). Default duration 5s on the timeline.
    _IMAGE_EXTS: tuple[str, ...] = (
        ".jpg", ".jpeg", ".png", ".heic", ".webp", ".tif", ".tiff",
    )

    def register_directory(
        self,
        project_id: str,
        *,
        directory: Path,
        kind: str,
        recursive: bool = True,
    ) -> tuple[VlogProject, dict[str, list[str]]]:
        """Walk a directory and register every video file as a clip.

        Returns ``(project, report)`` where ``report`` has three lists:
          • ``added``    — paths newly registered
          • ``skipped``  — paths already registered (dedupe hit)
          • ``failed``   — paths the probe rejected, with reasons

        ``recursive`` walks subdirectories too (typical SD-card layout dumps
        clips into ``DCIM/100MEDIA/`` etc.). ``kind`` is applied uniformly —
        if the user has mixed-machine source dirs they can re-import each
        with the matching kind.
        """
        if not directory.is_dir():
            raise ValueError(f"directory not found: {directory}")

        candidates: list[Path] = []
        iterator = directory.rglob("*") if recursive else directory.iterdir()
        for entry in iterator:
            try:
                if not entry.is_file():
                    continue
            except OSError:
                continue
            # Skip macOS resource forks / Spotlight metadata files
            name = entry.name
            if name.startswith("._") or name == ".DS_Store":
                continue
            suffix = entry.suffix.lower()
            if suffix in self._VIDEO_EXTS or suffix in self._IMAGE_EXTS:
                candidates.append(entry)

        # Apple Photos "edited twin" dedupe: exporting both IMG_1234.MOV and
        # IMG_E1234.MOV is common when a clip was trimmed/adjusted on-device.
        # The E-file is the version the shooter intended — keep it, drop the
        # untouched original (registering both doubles ASR cost and feeds the
        # planner duplicate content). E-files without a sibling stay as-is.
        edited_twins = {
            (entry.parent, "IMG_" + entry.stem[5:] + entry.suffix.lower())
            for entry in candidates
            if entry.stem.upper().startswith("IMG_E") and entry.stem[5:].isdigit()
        }
        candidates = [
            entry for entry in candidates
            if (entry.parent, entry.stem + entry.suffix.lower()) not in edited_twins
        ]

        # Sort by mtime ascending — temporal order beats alphabetical for
        # vlog editors who think "what did we shoot when". The frontend can
        # re-sort by name if the user wants.
        candidates.sort(key=lambda p: (p.stat().st_mtime, p.name))

        report: dict[str, list[str]] = {"added": [], "skipped": [], "failed": []}
        if not candidates:
            return self._require(project_id), report

        # Pre-resolve existing clip paths to avoid lock thrash on every entry.
        with self._lock:
            project = self.get_or_create(project_id)
            existing_paths = {
                Path(c.path).resolve() for c in project.clips
            }

        for entry in candidates:
            abs_path = entry.resolve()
            if abs_path in existing_paths:
                report["skipped"].append(str(abs_path))
                continue
            try:
                # probe_now=False keeps the folder-pick UI snappy. ffprobe
                # would spawn 1 subprocess per file at ~0.5-1s each — for a
                # 50-clip SD card dump that's 25-50s of dead UI. Metadata
                # gets filled on the transcribe pass instead.
                # Auto-override kind for images — they're always B-roll stills
                # regardless of what the caller passed for the video bulk.
                effective_kind = "broll" if abs_path.suffix.lower() in self._IMAGE_EXTS else kind
                self.register_clip(
                    project_id, source_path=abs_path, kind=effective_kind,
                    probe_now=False, _defer_cover_refresh=True,
                )
                existing_paths.add(abs_path)
                report["added"].append(str(abs_path))
            except ValueError as exc:
                report["failed"].append(f"{abs_path}: {exc}")
                _logger.warning("vlog batch register failed for %s: %s", abs_path, exc)

        # One cover refresh for the whole batch — not one per file.
        # Without this gate a 200-file import would fork 200 daemon
        # threads each running ffmpeg in parallel and saturate the OS
        # process table (that crash mode is what motivated this rewrite).
        self._refresh_cover_sidecar_async(project_id)
        return self._require(project_id), report

    def register_clip(
        self,
        project_id: str,
        *,
        source_path: Path,
        kind: str,
        label: str | None = None,
        probe_now: bool = True,
        _defer_cover_refresh: bool = False,
    ) -> VlogProject:
        """Register an existing on-disk file as a clip — **no copy**.

        Big VLOG sources (often multi-GB per take) stay where the user shot
        them. We only record the absolute path + (optionally) probe metadata.
        ASR cache still lives under ``<project>/vlog/transcripts/<clip_id>.json``;
        the source itself is never duplicated.

        Re-registering the same path is a no-op — we dedupe on ``path`` so
        clicking "添加" twice on the same file doesn't create ghosts.

        ``probe_now=False`` skips ffprobe on the hot path — used by
        ``register_directory`` to keep the "select folder" UI snappy. Metadata
        gets filled lazily on the first ``transcribe_all`` pass (which has to
        read the file anyway).
        """
        if not source_path.is_file():
            raise ValueError(f"source file not found: {source_path}")
        abs_path = source_path.resolve()
        with self._lock:
            project = self.get_or_create(project_id)
            # Dedupe: skip if any existing clip already points at this path.
            for existing in project.clips:
                if Path(existing.path).resolve() == abs_path:
                    _logger.info("vlog register: already registered %s", abs_path)
                    return project
            clip_id = self._allocate_clip_id(project)
            duration_s = 0.0
            fps = 0.0
            width = height = 0
            has_audio = True
            rotation = 0
            if probe_now and self._video_prober is not None:
                try:
                    meta = self._video_prober(abs_path)
                    duration_s = float(meta.get("duration_s") or meta.get("duration") or 0.0)  # type: ignore[arg-type]
                    fps_v = meta.get("fps")
                    fps = float(fps_v) if isinstance(fps_v, (int, float)) else 0.0
                    width = int(meta.get("width") or 0)  # type: ignore[arg-type]
                    height = int(meta.get("height") or 0)  # type: ignore[arg-type]
                    has_audio = bool(meta.get("has_audio", True))
                    rot_raw = meta.get("rotation")
                    if isinstance(rot_raw, int):
                        rotation = rot_raw % 360
                except Exception as exc:  # noqa: BLE001
                    _logger.warning("vlog probe failed for %s: %s", abs_path, exc)
            # Source mtime — basis for the materials tab's default sort.
            # Falls back to current time if stat fails (very rare; volume
            # removed mid-walk).
            mtime = 0.0
            try:
                mtime = float(abs_path.stat().st_mtime)
            except OSError:
                mtime = time.time()
            is_image = abs_path.suffix.lower() in self._IMAGE_EXTS
            # For images use the file itself as its own thumbnail — no
            # ffmpeg pass needed and the frontend can directly reference
            # the file:// URL. Videos get thumbnail_path filled in by
            # the background task below.
            initial_thumb = str(abs_path) if is_image else None
            # Images don't have audio and aren't subject to ASR — clip is
            # immediately "ready" in materials tab without needing a transcribe.
            initial_status = "ready" if is_image else "pending"
            clip = VlogClip(
                id=clip_id,
                path=str(abs_path),
                label=label or abs_path.name or clip_id,
                kind=kind,
                duration_s=5.0 if is_image else duration_s,  # default still duration
                fps=fps,
                width=width,
                height=height,
                has_audio=False if is_image else has_audio,
                rotation=rotation,
                added_at=int(time.time() * 1000),
                status=initial_status,
                thumbnail_path=initial_thumb,
                source_mtime=mtime,
            )
            project.clips.append(clip)
            project.updated_at = time.time()
            self._persist_locked(project)
        # Background — generate a thumbnail for videos. ffmpeg seeks to
        # the source's mid-point so we get a representative frame, not
        # the first-frame slate. ~150ms per file; runs after the lock
        # so the UI gets the register response immediately.
        if not is_image:
            self._generate_thumbnail_async(project_id, clip_id, abs_path)
        # First clip registered → prime the cover sidecar so the next
        # Home visit hits the lock-free fast path with a real thumbnail.
        # Background; never blocks the register response.
        # Suppressed inside batch register_directory — that path does ONE
        # refresh at the end instead of N daemon-thread ffmpegs in flight.
        if not _defer_cover_refresh:
            self._refresh_cover_sidecar_async(project_id)
        return project

    # Lazy-initialized shared thumbnail pool. Bounded so a 200-video
    # import doesn't spawn 200 concurrent ffmpeg processes (macOS
    # process scheduler caves at ~50, each call then times out at 15s
    # and almost nothing finishes). 6 parallel ffmpeg seek-decode jobs
    # finishes a 225-video pack in ~75-80s on an M-series mac while
    # staying well under the saturation cliff.
    _thumb_pool: ClassVar["ThreadPoolExecutor | None"] = None

    @classmethod
    def _get_thumb_pool(cls) -> "ThreadPoolExecutor":
        if cls._thumb_pool is None:
            cls._thumb_pool = ThreadPoolExecutor(
                max_workers=6, thread_name_prefix="vlog-thumb",
            )
        return cls._thumb_pool

    def _extract_still(self, source: Path, seek_s: float, out: Path) -> bool:
        """One frame through the probe service (HDR: VideoToolbox → zscale → as is; upright). False when no service
        is wired or it failed — the caller then runs its own ffmpeg command."""
        if self._frame_extractor is None:
            return False
        try:
            self._frame_extractor(source, int(round(max(0.0, seek_s) * 1000)), out)
        except Exception as exc:  # noqa: BLE001 — caller falls back
            _logger.debug("[vlog] frame via probe service failed for %s @%.2fs: %s", source, seek_s, exc)
            return False
        return out.is_file() and out.stat().st_size > 0

    @staticmethod
    def _tonemap_vf_prefix(source: Path) -> str:
        """ffmpeg -vf prefix that tonemaps HDR sources to BT.709 ('' for SDR).

        iPhone footage is HLG/BT.2020 (and Dolby Vision PQ); naive frame
        extraction interprets it as BT.709 → washed-out grey covers and
        thumbnails that look nothing like the actual video (2026-06-12
        user report). One ffprobe (~50ms, background pool) gates the
        chain so SDR sources stay bit-identical to before."""
        import subprocess
        try:
            out = subprocess.run(
                ["ffprobe", "-v", "error", "-select_streams", "v:0",
                 "-show_entries", "stream=color_transfer", "-of", "csv=p=0",
                 str(source)],
                capture_output=True, text=True, timeout=5,
            ).stdout.strip().lower()
        except Exception:  # noqa: BLE001 — probe failure → assume SDR
            return ""
        # ``-of csv=p=0`` appends a trailing field separator → "arib-std-b67,"
        # — an exact-equality check silently misses it (the 2026-06-12 bug:
        # every HDR clip fell through to the no-tonemap path and stayed
        # washed out). Substring match is robust to the comma + any future
        # extra fields.
        if ("smpte2084" in out or "arib-std-b67" in out) and _ffmpeg_has_zscale():
            return (
                "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
                "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,"
                "format=yuv420p,"
            )
        return ""

    # ── P0-V · Visual analysis (frames → vision model → VlogVisualProfile) ──

    _VISUAL_MAX_FRAMES = 8          # even-sample cap per clip
    _VISUAL_SCENE_DETECT_MIN_S = 20.0   # run scene detection only on long clips

    def _detect_scene_changes(self, media: Path) -> list[float]:
        """Shot-boundary timestamps via the unified VideoProbeService scene
        detector (ffmpeg lives in services/, not handlers — tech-debt ratchet).
        Returns [] when no detector is wired or on any failure (quality
        booster, not load-bearing)."""
        if self._scene_detector is None:
            return []
        try:
            return self._scene_detector(media)
        except Exception as exc:  # noqa: BLE001
            _logger.debug("[vlog-visual] scene detect failed for %s: %s", media, exc)
            return []

    def _extract_visual_frames(
        self, media: Path, duration_s: float, work_dir: Path,
    ) -> tuple[list[tuple[float, Path]], list[float]]:
        """Sample representative frames for the vision model.

        Even 1-per-second-ish sampling capped at ``_VISUAL_MAX_FRAMES``,
        plus one frame right after each detected shot boundary on long
        clips. Frames are 480px JPEGs with the same HDR→SDR tonemap the
        thumbnails use (washed-out HDR frames would poison the vision
        model's light/mood judgement the same way they poisoned covers).

        Image stills short-circuit: the file itself is the only frame.
        """
        if media.suffix.lower() in self._IMAGE_EXTS:
            return [(0.0, media)], []
        if self._frame_extractor is None:
            return [], []

        work_dir.mkdir(parents=True, exist_ok=True)
        scene_changes: list[float] = []
        if duration_s >= self._VISUAL_SCENE_DETECT_MIN_S:
            scene_changes = self._detect_scene_changes(media)

        dur = max(duration_s, 0.4)
        n = min(self._VISUAL_MAX_FRAMES, max(2, int(dur)))
        ts: list[float] = [
            round(dur * (i + 0.5) / n, 2) for i in range(n)
        ]
        # One frame just after each boundary (new shot content).
        for sc in scene_changes:
            t = round(min(dur - 0.05, sc + 0.3), 2)
            if all(abs(t - x) > 0.5 for x in ts):
                ts.append(t)
        ts = sorted(t for t in ts if 0 <= t < dur)[:12]

        frames: list[tuple[float, Path]] = []
        for i, t in enumerate(ts):
            out = work_dir / f"f{i:02d}.jpg"
            try:
                self._frame_extractor(media, int(round(t * 1000)), out)
            except Exception as exc:  # noqa: BLE001
                _logger.debug("[vlog-visual] frame @%ss failed: %s", t, exc)
                continue
            if out.is_file() and out.stat().st_size > 0:
                frames.append((t, out))
        return frames, scene_changes

    def _ensure_visual_profile(self, project_id: str, clip: VlogClip) -> None:
        """Analyze ``clip``'s frames once per (file content) — cached on the
        clip itself via ``visual.file_hash``. No-op without a vision_chat
        wiring or when the cached profile is current. Never raises: visual
        analysis failing must not block the text-analysis pass."""
        if self._vision_chat is None:
            return
        media = Path(clip.path)
        if not media.is_file():
            return
        try:
            file_hash = _hash_file(media)
        except OSError:
            return
        if clip.visual is not None and clip.visual.file_hash == file_hash:
            return  # cache hit
        work_dir = self._project_dir(project_id) / "visual_frames" / clip.id
        try:
            frames, scene_changes = self._extract_visual_frames(
                media, clip.duration_s, work_dir,
            )
            if not frames:
                return
            with self._lock:
                goal = self._require(project_id).goal
            profile = run_visual_analysis(
                vision_chat=self._vision_chat,
                clip=clip, goal=goal,
                frames=frames, scene_changes=scene_changes,
                file_hash=file_hash,
            )
            profile.scene_changes = scene_changes
            with self._lock:
                clip.visual = profile
                self._persist_locked(self._projects[project_id])
        except Exception as exc:  # noqa: BLE001 — non-fatal by design
            _logger.warning("[vlog-visual] %s failed: %s", clip.id, exc)
        finally:
            # Frames are an intermediate — don't accumulate per analyze run.
            shutil.rmtree(work_dir, ignore_errors=True)

    # ── 素材筛选 (material triage) ─────────────────────────────────────────

    # Only videos this short can be iPhone Live-Photo companions — gates
    # the per-clip ffprobe so a 486-clip pass probes ~1/3 of the pool.
    _LIVE_PHOTO_MAX_S = 6.5

    @staticmethod
    def _probe_live_photo(media: Path) -> bool:
        """True when the video is the motion half of an iPhone Live Photo.

        Apple stamps these with ``com.apple.quicktime.live-photo.auto`` /
        ``.vitality-score`` format tags; the paired still shares
        ``com.apple.quicktime.content.identifier``. One ffprobe (~50ms)."""
        import subprocess
        try:
            out = subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries", "format_tags",
                 "-of", "default=noprint_wrappers=1", str(media)],
                capture_output=True, text=True, timeout=10,
            ).stdout.lower()
        except Exception:  # noqa: BLE001 — probe failure → not a live photo
            return False
        return "live-photo" in out

    def _clip_phash(self, clip: VlogClip) -> int | None:
        """64-bit dHash of the clip's representative frame.

        Videos hash their mid-point thumbnail (already extracted at
        register time). Images hash the file itself; HEIC falls back to a
        macOS ``sips`` JPEG conversion since Pillow can't decode it."""
        # Cached from a previous pass — hashing is deterministic per file.
        if clip.triage is not None and clip.triage.phash:
            try:
                return int(clip.triage.phash, 16)
            except ValueError:
                pass
        candidate: Path | None = None
        if clip.thumbnail_path and Path(clip.thumbnail_path).is_file():
            candidate = Path(clip.thumbnail_path)
        elif Path(clip.path).is_file():
            candidate = Path(clip.path)
        if candidate is None:
            return None
        h = dhash_file(candidate)
        if h is not None:
            return h
        # Pillow couldn't decode (typically .heic) — sips is ships-with-macOS.
        import subprocess
        import tempfile
        try:
            with tempfile.TemporaryDirectory(prefix="vlog-triage-") as td:
                out = Path(td) / "frame.jpg"
                subprocess.run(
                    ["sips", "-s", "format", "jpeg", "--resampleWidth", "320",
                     str(candidate), "--out", str(out)],
                    capture_output=True, timeout=20, check=True,
                )
                return dhash_file(out)
        except Exception:  # noqa: BLE001 — no hash → clip skips dup grouping
            return None

    def run_triage(self, project_id: str) -> VlogProject:
        """素材筛选 pass — **non-blocking** (stage ``triaging``).

        Hashes every clip's representative frame, probes short videos for
        Live-Photo tags, then runs the pure grouping logic in
        ``vlog/material_triage.py``. Results land as per-clip ``triage``
        suggestions (``decided_by="auto"``) which the Materials tab's
        review panel asks the user to confirm. User decisions from a
        previous pass survive verbatim.
        """
        with self._lock:
            project = self._require(project_id)
            if project.pipeline_stage in (
                "triaging", "transcribing", "analyzing", "planning",
                "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            clips = list(project.clips)
            if not clips:
                raise ValueError("no clips registered — add materials first")
            self._set_stage(project, "triaging")
            self._persist_locked(project)

        def _facts(clip: VlogClip) -> tuple[str, int | None, bool]:
            h = self._clip_phash(clip)
            live = False
            media = Path(clip.path)
            if (
                media.suffix.lower() not in self._IMAGE_EXTS
                and 0.0 < clip.duration_s <= self._LIVE_PHOTO_MAX_S
                and media.is_file()
            ):
                live = self._probe_live_photo(media)
            return clip.id, h, live

        def _worker() -> None:
            t0 = time.monotonic()
            try:
                hashes: dict[str, int] = {}
                live_ids: set[str] = set()
                with ThreadPoolExecutor(
                    max_workers=8, thread_name_prefix="vlog-triage",
                ) as pool:
                    for fut in as_completed(pool.submit(_facts, c) for c in clips):
                        cid, h, live = fut.result()
                        if h is not None:
                            hashes[cid] = h
                        if live:
                            live_ids.add(cid)
                verdicts = build_triage(
                    clips, hashes=hashes, live_photo_ids=live_ids,
                )
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is None:
                        return
                    for c in proj.clips:
                        fresh = verdicts.get(c.id)
                        if fresh is not None:
                            merge_triage(c, fresh)
                    proj.updated_at = time.time()
                    self._set_stage(proj, "idle")
                    self._persist_locked(proj)
                _logger.info(
                    "[vlog] triage done in %.1fs (%d clips, %d hashed, %d live)",
                    time.monotonic() - t0, len(clips), len(hashes), len(live_ids),
                )
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[vlog] triage failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None:
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        self._persist_locked(proj)

        threading.Thread(
            target=_worker, daemon=True, name=f"vlog-triage-{project_id}",
        ).start()
        return project

    def decide_triage(
        self, project_id: str, decisions: list[tuple[str, str]],
    ) -> VlogProject:
        """Apply the user's review-panel verdicts: ``(clip_id, decision)``
        pairs with decision ∈ {keep, exclude}. Marks them user-owned so
        re-running the pass never flips them back."""
        with self._lock:
            project = self._require(project_id)
            by_id = {c.id: c for c in project.clips}
            for clip_id, decision in decisions:
                if decision not in ("keep", "exclude"):
                    raise ValueError(f"bad decision {decision!r} for {clip_id}")
                clip = by_id.get(clip_id)
                if clip is None:
                    raise ValueError(f"unknown clip {clip_id}")
                if clip.triage is None:
                    clip.triage = VlogTriage()
                clip.triage.decision = decision
                clip.triage.decided_by = "user"
            project.updated_at = time.time()
            self._persist_locked(project)
            return project

    def _generate_thumbnail_async(
        self, project_id: str, clip_id: str, source_path: Path,
    ) -> None:
        """Submit one ffmpeg thumbnail extraction onto a SHARED bounded
        pool. Writes to ``<project>/vlog/thumbnails/<clip_id>.jpg`` and
        patches ``clip.thumbnail_path`` once done. Failures are logged
        and swallowed — the UI tolerates missing thumbnails."""
        def _run() -> None:
            try:
                import subprocess
                # Source unreachable (external drive unmounted / file moved)
                # → skip silently instead of an ffmpeg "No such file" error.
                if not source_path.is_file():
                    return
                thumb_dir = self._project_dir(project_id) / "thumbnails"
                thumb_dir.mkdir(parents=True, exist_ok=True)
                out_path = thumb_dir / f"{clip_id}.jpg"
                # Seek target — half the clip if we know duration, else 2s
                # (probe_now=False path; metadata fills lazily during transcribe).
                with self._lock:
                    proj = self._projects.get(project_id)
                    duration = 0.0
                    if proj is not None:
                        for c in proj.clips:
                            if c.id == clip_id:
                                duration = c.duration_s
                                break
                # When register_directory deferred ffprobe, duration is
                # still 0 here. Picking 2.0s blindly overshoots EOF for
                # short clips (a 1.5s HEVC selfie is common from iPhones)
                # → ffmpeg exits 0 with no output frame. Fall back to a
                # near-first-frame seek so short clips still get a thumb.
                if duration > 4.0:
                    seek_s = duration / 2.0
                elif duration > 0.5:
                    seek_s = duration / 2.0
                else:
                    seek_s = 0.1
                # -ss BEFORE -i = fast seek (keyframe-accurate, good enough
                # for a thumbnail). 320px wide preserves aspect.
                vf = self._tonemap_vf_prefix(source_path) + "scale=320:-2"
                def _grab(seek: float) -> bool:
                    if self._extract_still(source_path, seek, out_path):
                        return True
                    try:
                        subprocess.run([
                            "ffmpeg", "-y", "-loglevel", "error",
                            "-ss", str(seek), "-i", str(source_path),
                            "-frames:v", "1", "-vf", vf,
                            str(out_path),
                        ], check=True, timeout=30)
                    except Exception as exc:  # noqa: BLE001
                        _logger.debug("vlog thumb seek %.2fs failed for %s: %s", seek, clip_id, exc)
                        return False
                    return out_path.is_file() and out_path.stat().st_size > 0
                # Mid-point seek can fail on some HDR/4K sources (no keyframe
                # near the seek, decode error) — fall back to t=0 like the
                # cover path does, so the clip still gets a thumbnail.
                if not _grab(seek_s) and not _grab(0.0):
                    _logger.warning("vlog thumbnail failed for %s (mid + t=0)", clip_id)
                    return
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is None:
                        return
                    for c in proj.clips:
                        if c.id == clip_id:
                            c.thumbnail_path = str(out_path)
                            break
                    self._persist_locked(proj)
            except Exception as exc:  # noqa: BLE001
                _logger.warning("vlog thumbnail failed for %s: %s", clip_id, exc)
        self._get_thumb_pool().submit(_run)

    def remove_clip(self, project_id: str, clip_id: str) -> VlogProject:
        """Remove a clip from the project + drop its ASR cache.

        IMPORTANT: never deletes the user's original source file. The clip
        is a *reference* — losing the reference does not lose the file.
        """
        with self._lock:
            project = self._require(project_id)
            before = len(project.clips)
            project.clips = [c for c in project.clips if c.id != clip_id]
            if len(project.clips) == before:
                raise KeyError(f"clip not found: {clip_id}")
            # Only clean up the ASR cache — never touch the user's source.
            tp = self._transcripts_dir(project_id) / f"{clip_id}.json"
            if tp.exists():
                tp.unlink(missing_ok=True)
            project.updated_at = time.time()
            self._persist_locked(project)
            return project

    def set_goal(self, project_id: str, goal_patch: dict[str, object]) -> VlogProject:
        """Patch the goal (theme/length/platform/aspect/tone/cast/must_keep/must_cut)."""
        with self._lock:
            project = self._require(project_id)
            g = project.goal
            if "theme" in goal_patch:
                g.theme = str(goal_patch["theme"] or "")
            if "tone" in goal_patch:
                g.tone = str(goal_patch["tone"] or "")
            if "platform" in goal_patch and isinstance(goal_patch["platform"], str):
                g.platform = goal_patch["platform"]
            if "aspect" in goal_patch and isinstance(goal_patch["aspect"], str):
                g.aspect = goal_patch["aspect"]
            if "target_length_s_min" in goal_patch:
                g.target_length_s_min = int(goal_patch["target_length_s_min"] or 0)  # type: ignore[arg-type]
            if "target_length_s_max" in goal_patch:
                g.target_length_s_max = int(goal_patch["target_length_s_max"] or 0)  # type: ignore[arg-type]
            if "cast" in goal_patch and isinstance(goal_patch["cast"], list):
                g.cast = [c for c in goal_patch["cast"] if isinstance(c, dict)]  # type: ignore[arg-type]
            if "must_keep" in goal_patch and isinstance(goal_patch["must_keep"], list):
                g.must_keep = [str(s) for s in as_list(goal_patch["must_keep"])]
            if "must_cut" in goal_patch and isinstance(goal_patch["must_cut"], list):
                g.must_cut = [str(s) for s in as_list(goal_patch["must_cut"])]
            if "primary_language" in goal_patch and isinstance(goal_patch["primary_language"], str):
                primary = goal_patch["primary_language"].strip()
                if primary:
                    g.primary_language = primary
            if "asr_engine" in goal_patch and isinstance(goal_patch["asr_engine"], str):
                engine = goal_patch["asr_engine"].strip().lower()
                if engine:
                    g.asr_engine = engine
            if "shoot_date" in goal_patch:
                val = goal_patch["shoot_date"]
                g.shoot_date = val.strip() if isinstance(val, str) and val.strip() else None
            if "pinned_techniques" in goal_patch and isinstance(goal_patch["pinned_techniques"], list):
                new_pinned = [str(t) for t in as_list(goal_patch["pinned_techniques"]) if isinstance(t, str)]
                # F14 — record NEWLY pinned techniques (not just persisted)
                # to the cross-project profile. Diff against the previous set.
                profile = load_profile(self._data_root)
                for tid in set(new_pinned) - set(g.pinned_techniques):
                    record_technique_pin(profile, tid)
                save_profile(self._data_root, profile)
                g.pinned_techniques = new_pinned
            if "banned_techniques" in goal_patch and isinstance(goal_patch["banned_techniques"], list):
                new_banned = [str(t) for t in as_list(goal_patch["banned_techniques"]) if isinstance(t, str)]
                profile = load_profile(self._data_root)
                for tid in set(new_banned) - set(g.banned_techniques):
                    record_technique_ban(profile, tid)
                save_profile(self._data_root, profile)
                g.banned_techniques = new_banned
            if "target_scene_count" in goal_patch:
                try:
                    g.target_scene_count = int(goal_patch["target_scene_count"] or 0)  # type: ignore[arg-type]
                except (ValueError, TypeError):
                    pass
            if "scene_length_hint" in goal_patch and isinstance(goal_patch["scene_length_hint"], str):
                g.scene_length_hint = goal_patch["scene_length_hint"].strip()
            # V3 · Template lock-in. Setting template_id alone defaults the
            # narrative_mode to the template's mode; user can still override
            # narrative_mode separately on the same patch to opt out.
            if "template_id" in goal_patch and isinstance(goal_patch["template_id"], str):
                from vlog.template_library import get_template
                new_tpl_id = goal_patch["template_id"].strip()
                g.template_id = new_tpl_id
                tpl = get_template(new_tpl_id)
                if tpl is not None and "narrative_mode" not in goal_patch:
                    g.narrative_mode = tpl.narrative_mode
            if "narrative_mode" in goal_patch and isinstance(goal_patch["narrative_mode"], str):
                mode = goal_patch["narrative_mode"].strip()
                if mode in ("chronological", "story_arc"):
                    g.narrative_mode = mode
            project.updated_at = time.time()
            self._persist_locked(project)
            return project

    # ── Pipeline stages ───────────────────────────────────────────────────

    # Max concurrent ASR calls. ElevenLabs free tier handles 2-3 in parallel
    # without throttling; paid handles 8+. We default 4 as a safe middle —
    # bump via ``transcribe_all(..., concurrency=N)`` if you have a higher
    # tier and want more throughput.
    _DEFAULT_TRANSCRIBE_CONCURRENCY = 4

    def transcribe_all(self, project_id: str, *, concurrency: int | None = None) -> VlogProject:
        """Run ASR on all pending clips in parallel — **non-blocking**.

        Returns the project immediately with ``pipeline_stage=transcribing``.
        The actual ASR work runs on a background daemon thread; the
        frontend polls ``/api/vlog/get`` every 1-2s to track per-clip
        progress (clip.status flips pending→transcribing→ready/error).

        ASR is cached by source-file hash — if the file hasn't changed, we
        rehydrate from ``transcripts/<clip_id>.json`` rather than calling
        the provider again (immutable outputs of immutable inputs).
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            # Guard: refuse if already in a heavy stage — prevents a second rapid
            # transcribe_all from launching overlapping ASR on in-flight clips
            # (re-upload + double hold/settle = duplicate ASR billing).
            if project.pipeline_stage in (
                "transcribing", "analyzing", "planning", "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            self._set_stage(project, "transcribing")
            # 素材筛选 — excluded clips and ASR-skip marks (ultra-short /
            # Live-Photo / silent video) flip straight to ready with no
            # phrases. They never reach the provider; b-roll value comes
            # from the visual profile instead.
            skipped = 0
            for c in project.clips:
                if c.status != "ready" and should_skip_asr(c):
                    c.status = "ready"
                    c.error_message = None
                    skipped += 1
            if skipped:
                _logger.info("[vlog] transcribe: %d clip(s) skipped by triage", skipped)
                self._persist_locked(project)
            pending = [c for c in project.clips if c.status != "ready"]
            if not pending:
                self._set_stage(project, "ready")
                return project

        workers = max(1, concurrency or self._DEFAULT_TRANSCRIBE_CONCURRENCY)
        workers = min(workers, len(pending))
        _logger.info(
            "[vlog] transcribe_all start (async) — %d clips, %d worker(s)",
            len(pending), workers,
        )

        def _worker() -> None:
            t0 = time.monotonic()
            with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="vlog-asr") as pool:
                futures = {
                    pool.submit(self._transcribe_one, project_id, clip): clip
                    for clip in pending
                }
                for fut in as_completed(futures):
                    clip = futures[fut]
                    try:
                        fut.result()
                    except Exception as exc:  # noqa: BLE001
                        _logger.warning(
                            "[vlog] transcribe failed for %s: %s", clip.label, exc,
                        )
            dt = time.monotonic() - t0
            _logger.info("[vlog] transcribe_all done in %.1fs", dt)
            # Roll up final stage — partial-failure shows as a mix of
            # ready / error clip statuses, batch-level status reverts to
            # idle so the user can act (retry, move on, etc.).
            with self._lock:
                proj = self._projects.get(project_id)
                if proj is None:
                    return
                self._set_stage(proj, "idle")
                self._persist_locked(proj)

        threading.Thread(target=_worker, daemon=True,
                         name=f"vlog-transcribe-{project_id}").start()
        return project

    # ── F17 Evaluation loop ────────────────────────────────────────────────

    def _eval_path(self) -> Path:
        return self._data_root / "vlog_evaluations.jsonl"

    def submit_evaluation(self, ev: VlogEvaluation) -> None:
        """Append one evaluation entry to the JSONL log. We use JSONL (not
        a JSON array) so concurrent writes don't lose entries — each row
        is independent and append-only."""
        from dataclasses import asdict
        p = self._eval_path()
        try:
            p.parent.mkdir(parents=True, exist_ok=True)
            with p.open("a", encoding="utf-8") as f:
                f.write(json.dumps(asdict(ev), ensure_ascii=False) + "\n")
        except OSError as exc:
            _logger.warning("eval log append failed: %s", exc)

    def list_evaluations(self, project_id: str | None = None) -> list[dict[str, object]]:
        """Read back the eval log. Optionally filter to one project."""
        p = self._eval_path()
        if not p.is_file():
            return []
        out: list[dict[str, object]] = []
        try:
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if project_id and entry.get("project_id") != project_id:
                    continue
                out.append(entry)
        except OSError:
            return []
        return out

    def compute_plan_retention(self, project_id: str) -> float:
        """Estimate what fraction of the AI's last-plan ranges survived
        into the projected timeline. Heuristic — compares plan_history's
        latest version vs the current EDL ranges (which the snapshot_timeline
        flow keeps in sync with the editor's manual changes)."""
        with self._lock:
            project = self._projects.get(project_id)
            if project is None or project.edl is None:
                return 0.0
            current_ranges = sum(len(s.ranges) for s in project.edl.scenes)
        history = self.list_plan_history(project_id)
        if not history:
            return 1.0  # No prior version → assume identity.
        # Compare against the FIRST persisted version (the original AI plan
        # before any user-driven edits via snapshot_timeline).
        first = self.get_plan_history_version(project_id, as_int(history[0]["version_n"]))
        if not first:
            return 1.0
        edl0 = as_obj(first.get("edl"))
        scenes0 = as_list(edl0.get("scenes"))
        original_ranges = sum(len(as_list(as_obj(s).get("ranges"))) for s in scenes0 if isinstance(s, dict))
        if original_ranges == 0:
            return 0.0
        return min(1.0, current_ranges / original_ranges)

    # ── F15 Series management ──────────────────────────────────────────────

    def _series_path(self) -> Path:
        return self._data_root / "vlog_series.json"

    def _load_series_db(self) -> list[VlogSeries]:
        p = self._series_path()
        if not p.is_file():
            return []
        try:
            blob = json.loads(p.read_text(encoding="utf-8"))
            if not isinstance(blob, list):
                return []
            out: list[VlogSeries] = []
            for raw_entry in as_list(blob):
                if not isinstance(raw_entry, dict):
                    continue
                entry = as_obj(raw_entry)
                out.append(VlogSeries(
                    id=str(entry.get("id", "")),
                    name=str(entry.get("name", "")),
                    description=str(entry.get("description", "")),
                    created_at=float(entry.get("created_at", 0.0)),  # type: ignore[arg-type]
                    updated_at=float(entry.get("updated_at", 0.0)),  # type: ignore[arg-type]
                    project_ids=[str(p) for p in as_list(entry.get("project_ids")) if isinstance(p, str)],
                    shared_tone=str(entry.get("shared_tone", "")),
                    shared_platform=str(entry.get("shared_platform", "")),
                    shared_aspect=str(entry.get("shared_aspect", "")),
                    shared_cast=[c for c in as_list(entry.get("shared_cast")) if isinstance(c, dict)],
                    shared_primary_language=str(entry.get("shared_primary_language", "")),
                ))
            return out
        except (OSError, json.JSONDecodeError) as exc:
            _logger.warning("series db load failed: %s", exc)
            return []

    def _save_series_db(self, db: list[VlogSeries]) -> None:
        from dataclasses import asdict
        p = self._series_path()
        try:
            atomic_write_text(
                p, json.dumps([asdict(s) for s in db], ensure_ascii=False, indent=2),
            )
        except OSError as exc:
            _logger.warning("series db save failed: %s", exc)

    def list_series(self) -> list[VlogSeries]:
        return self._load_series_db()

    def create_series(self, *, name: str, description: str = "") -> VlogSeries:
        if not name.strip():
            raise ValueError("series name required")
        db = self._load_series_db()
        new = VlogSeries(
            id=uuid.uuid4().hex[:12],
            name=name.strip(),
            description=description.strip(),
            created_at=time.time(),
            updated_at=time.time(),
        )
        db.append(new)
        self._save_series_db(db)
        return new

    def update_series(self, series_id: str, patch: dict[str, object]) -> VlogSeries:
        db = self._load_series_db()
        target = next((s for s in db if s.id == series_id), None)
        if target is None:
            raise KeyError(f"series {series_id!r} not found")
        # Whitelist of editable fields. ``project_ids`` goes through
        # attach/detach methods, not direct patch.
        for k in ("name", "description", "shared_tone", "shared_platform",
                  "shared_aspect", "shared_primary_language"):
            if k in patch and isinstance(patch[k], str):
                setattr(target, k, patch[k])  # type: ignore[arg-type]
        if "shared_cast" in patch and isinstance(patch["shared_cast"], list):
            target.shared_cast = [c for c in patch["shared_cast"] if isinstance(c, dict)]  # type: ignore[arg-type]
        target.updated_at = time.time()
        self._save_series_db(db)
        return target

    def attach_project_to_series(self, series_id: str, project_id: str) -> VlogSeries:
        db = self._load_series_db()
        target = next((s for s in db if s.id == series_id), None)
        if target is None:
            raise KeyError(f"series {series_id!r} not found")
        if project_id not in target.project_ids:
            target.project_ids.append(project_id)
            target.updated_at = time.time()
            self._save_series_db(db)
        return target

    def detach_project_from_series(self, series_id: str, project_id: str) -> VlogSeries:
        db = self._load_series_db()
        target = next((s for s in db if s.id == series_id), None)
        if target is None:
            raise KeyError(f"series {series_id!r} not found")
        if project_id in target.project_ids:
            target.project_ids = [pid for pid in target.project_ids if pid != project_id]
            target.updated_at = time.time()
            self._save_series_db(db)
        return target

    def delete_series(self, series_id: str) -> None:
        db = self._load_series_db()
        new_db = [s for s in db if s.id != series_id]
        if len(new_db) == len(db):
            raise KeyError(f"series {series_id!r} not found")
        self._save_series_db(new_db)

    def wait_for_pipeline_idle(self, project_id: str, timeout_s: float = 30.0) -> VlogProject:
        """Block until the project's pipeline_stage is no longer one of
        the async-running states. Used by tests + any caller that needs
        a blocking finish to the otherwise-async transcribe/plan flows.
        """
        ASYNC_STAGES = {"triaging", "transcribing", "analyzing", "planning", "auditing", "alt_cutting"}
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            with self._lock:
                project = self._require(project_id)
                if project.pipeline_stage not in ASYNC_STAGES:
                    return project
            time.sleep(0.05)
        # Timed out — return whatever state we have. Caller decides what to do.
        with self._lock:
            return self._require(project_id)

    def retry_transcribe_clip(self, project_id: str, clip_id: str) -> VlogProject:
        """Retry ASR for a single failed clip — non-blocking. Resets the
        clip status to ``pending`` and kicks off ``_transcribe_one`` on a
        daemon thread. Sets pipeline_stage to ``transcribing`` for the
        duration so the frontend polling loop + wait_for_pipeline_idle
        both pick up the in-flight work."""
        import threading
        with self._lock:
            project = self._require(project_id)
            clip = next((c for c in project.clips if c.id == clip_id), None)
            if clip is None:
                raise KeyError(f"clip not found: {clip_id}")
            clip.status = "pending"
            clip.error_message = None
            self._set_stage(project, "transcribing")
            self._persist_locked(project)

        def _worker() -> None:
            try:
                self._transcribe_one(project_id, clip)
            except Exception as exc:  # noqa: BLE001
                _logger.warning(
                    "[vlog] retry transcribe failed for %s: %s", clip.label, exc,
                )
            with self._lock:
                proj = self._projects.get(project_id)
                if proj is None:
                    return
                # If any other clip is still actively transcribing (e.g. a
                # parallel batch is running), leave the stage alone. Otherwise
                # revert to idle so the polling UI knows we're done.
                any_running = any(c.status == "transcribing" for c in proj.clips)
                if not any_running:
                    self._set_stage(proj, "idle")
                    self._persist_locked(proj)
        threading.Thread(target=_worker, daemon=True,
                         name=f"vlog-retry-{clip_id}").start()
        return project

    def _transcribe_one(self, project_id: str, clip: VlogClip) -> None:
        """ASR for a single clip; updates ``clip`` in place. Acquires lock
        only when reading/writing state — the Scribe call itself runs
        outside the lock so other stages stay responsive."""
        cache_path = self._transcripts_dir(project_id) / f"{clip.id}.json"
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        media = Path(clip.path)
        if not media.is_file():
            with self._lock:
                clip.status = "error"
                clip.error_message = f"source file missing: {media}"
                self._persist_locked(self._projects[project_id])
            return

        # Lazy probe — register_directory skips ffprobe for snappy folder
        # picks; we backfill metadata here on the transcribe pass since we'd
        # be reading the file anyway. One ffprobe per source, only the first
        # transcribe pass pays it.
        if clip.duration_s == 0.0 and self._video_prober is not None:
            try:
                meta = self._video_prober(media)
                with self._lock:
                    clip.duration_s = float(meta.get("duration_s") or meta.get("duration") or 0.0)  # type: ignore[arg-type]
                    fps_v = meta.get("fps")
                    clip.fps = float(fps_v) if isinstance(fps_v, (int, float)) else 0.0
                    clip.width = int(meta.get("width") or 0)  # type: ignore[arg-type]
                    clip.height = int(meta.get("height") or 0)  # type: ignore[arg-type]
                    clip.has_audio = bool(meta.get("has_audio", True))
                    rot_raw = meta.get("rotation")
                    if isinstance(rot_raw, int):
                        clip.rotation = rot_raw % 360
                    self._persist_locked(self._projects[project_id])
            except Exception as exc:  # noqa: BLE001
                _logger.warning("vlog lazy probe failed for %s: %s", media, exc)

        # No audio stream → nothing to transcribe. Mark ready with zero
        # phrases instead of uploading a silent/video-only file to the ASR
        # vendor (ElevenLabs 400s with "invalid_audio" on streams it can't
        # decode — muted clips and Live-Photo videos are valid B-roll, not
        # errors).
        if not clip.has_audio:
            with self._lock:
                clip.status = "ready"
                clip.error_message = None
                clip.phrases = []
                self._persist_locked(self._projects[project_id])
            return

        # Cache hit? — keyed on file hash for safety
        try:
            file_hash = _hash_file(media)
        except OSError as exc:
            with self._lock:
                clip.status = "error"
                clip.error_message = f"hash failed: {exc}"
                self._persist_locked(self._projects[project_id])
            return

        cached: dict[str, object] | None = None
        if cache_path.is_file():
            try:
                cached = json.loads(cache_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                cached = None

        result_obj: dict[str, object] | None = None
        if isinstance(cached, dict) and cached.get("file_hash") == file_hash:
            result_obj = cached  # already-good cache
        else:
            with self._lock:
                clip.status = "transcribing"
                clip.error_message = None
                self._persist_locked(self._projects[project_id])
            # ── Heavy work outside the lock ──
            # Upload audio-only when an extractor is wired. Video files are
            # 20-50× larger than their audio track; uploading the full MOV
            # cost us 30-50s per short clip in production. Extracting to
            # a tiny m4a (a few hundred KB for typical voice) drops upload
            # time by an order of magnitude.
            asr_input: Path = media
            audio_tmp: Path | None = None
            if self._audio_extractor is not None and clip.has_audio:
                try:
                    audio_tmp = cache_path.with_suffix(".asr.m4a")
                    self._audio_extractor(media, audio_tmp)
                    if audio_tmp.is_file() and audio_tmp.stat().st_size > 0:
                        asr_input = audio_tmp
                        _logger.info(
                            "[vlog] extracted audio for %s (video=%d → audio=%d bytes)",
                            clip.label, media.stat().st_size, audio_tmp.stat().st_size,
                        )
                    else:
                        audio_tmp = None  # extraction silently failed
                except Exception as exc:  # noqa: BLE001
                    _logger.warning(
                        "[vlog] audio extract failed for %s, falling back to video: %s",
                        media, exc,
                    )
                    audio_tmp = None
            # ── BILLING (VLOG 听写 — 按 clip 时长) ─────────────────────────
            # 只在真正调 provider 时计费(缓存命中不进本分支)。provider 取
            # 项目选定的 ASR 引擎(elevenlabs / gemini)。hold→settle/release。
            with self._lock:
                _engine = self._resolved_engine_key(self._projects[project_id])
            # 本地 whisper / fake 是离线免费引擎 —— 整条 hold→settle 跳过。
            # 只有云端引擎(gemini / elevenlabs)才计费。
            _free_engine = _engine in ("whisper", "fake")
            _bill_provider = "gemini" if _engine == "gemini" else "elevenlabs"
            _clip_min = max(0.1, float(clip.duration_s or 0.0) / 60.0)
            _bill = None if _free_engine else self._billing
            _bill_handle = None
            _bill_meta = {
                "service_kind": "asr", "provider": _bill_provider, "module": "vlog",
                "model": "scribe-v1" if _bill_provider == "elevenlabs" else "gemini-asr",
                "duration_min": round(_clip_min, 2), "project_id": project_id,
                "clip_id": clip.id,
            }
            if _bill is not None and clip.duration_s and clip.duration_s > 0:
                try:
                    _bill_handle = _bill.hold(
                        ref_id=f"vlog_asr:{project_id}:{clip.id}:{int(time.time())}",
                        estimated_credits=max(1, rmb_to_credits(_clip_min * get_pricing_client().per_min_rmb("asr", _bill_provider))),
                        meta=_bill_meta,
                        reason=f"VLOG 听写 · {clip.label} (≈ {_clip_min:.1f} min)",
                    )
                except InsufficientCreditsError as exc:
                    with self._lock:
                        clip.status = "error"
                        clip.error_message = plain_vendor_text(str(exc))
                        self._persist_locked(self._projects[project_id])
                    if audio_tmp is not None and audio_tmp.is_file():
                        audio_tmp.unlink(missing_ok=True)
                    return
            try:
                # Look up the per-project engine; falls back to default
                # if the user hasn't picked one or that engine isn't wired.
                scribe = self._resolve_scribe(self._projects[project_id])
                scribe_result = scribe.transcribe(asr_input)
            except Exception as exc:  # noqa: BLE001
                # ASR failure — record the error on the clip so the UI
                # leaves "听写中…" and shows the actual reason. Without
                # this catch the clip would stay in `transcribing` state
                # forever (the pool's outer broad except just logs).
                if _bill_handle is not None and _bill is not None:
                    try:
                        _bill.release(_bill_handle, reason=f"VLOG ASR 失败: {exc}"[:200])
                    except Exception as rel_exc:  # noqa: BLE001
                        _logger.warning("[billing] vlog ASR release failed: %s", rel_exc)
                _logger.warning(
                    "[vlog] scribe.transcribe failed for %s: %s",
                    clip.label, exc,
                )
                with self._lock:
                    clip.status = "error"
                    clip.error_message = plain_vendor_text(str(exc))
                    self._persist_locked(self._projects[project_id])
                return
            finally:
                if audio_tmp is not None and audio_tmp.is_file():
                    audio_tmp.unlink(missing_ok=True)
            # 成功：用 ASR 实测时长结算(无 usage 漂移，actual≈est)。
            if _bill_handle is not None and _bill is not None:
                _actual_min = max(0.1, float(getattr(scribe_result, "duration_s", 0.0) or clip.duration_s or 0.0) / 60.0)
                try:
                    _bill.settle(
                        _bill_handle,
                        # 总指挥 11-22（billing-lifecycle-auditor）: with the markup the hold was worked out with, and never more
                        # than was held (the price table read again in between could have given another markup)
                        actual_credits=min(_bill_handle.held_credits, max(1, rmb_to_credits(
                            _actual_min * get_pricing_client().per_min_rmb("asr", _bill_provider),
                            markup_multiplier=(1.0 + _bill_handle.charged_markup_percent / 100.0)
                            if _bill_handle.charged_markup_percent is not None else None))),
                        meta={**_bill_meta, "duration_min": round(_actual_min, 2), "outcome": "done"},
                    )
                except Exception as set_exc:  # noqa: BLE001
                    _logger.error("[billing] vlog ASR settle failed: %s", set_exc)
            payload = {
                "file_hash": file_hash,
                "language": scribe_result.language,
                "duration_s": scribe_result.duration_s,
                "num_speakers": scribe_result.num_speakers,
                "full_text": scribe_result.full_text,
                "raw": scribe_result.raw_response,
                "phrases": [
                    {
                        "start": p.start,
                        "end": p.end,
                        "speaker": p.speaker,
                        "text": p.text,
                        "audio_event": p.audio_event,
                        # V3.5 — persist word-level timestamps in the
                        # transcript cache. Without this, cache hit on
                        # a re-transcribe would drop the word data even
                        # if the original ASR returned it.
                        "words": [
                            {
                                "start": w.start, "end": w.end,
                                "text": w.text, "speaker": w.speaker,
                            }
                            for w in (p.words or [])
                        ],
                    }
                    for p in scribe_result.phrases
                ],
            }
            # Atomic: a truncated ASR cache fails to parse on reload → the clip
            # re-transcribes → duplicate ASR billing. tmp→os.replace prevents it.
            atomic_write_text(cache_path, json.dumps(payload, ensure_ascii=False))
            phrases = pack_phrases_from_scribe(scribe_result)
            # 本地 whisper 无人声判定:纯音乐/静音段会幻听字幕水印/重复歌词
            # (实测云端同段也编歌词,升级无意义)。判为无人声 → 当 B-roll,
            # 清空 phrases,避免幻听台词污染 narrative/EDL。视觉价值靠 visual。
            _lw = as_obj(scribe_result.raw_response).get("local_whisper")
            if isinstance(_lw, dict) and as_obj(_lw).get("likely_no_speech"):
                _logger.info("[vlog] %s 判为无有效人声(本地 whisper)→ 作 B-roll", clip.label)
                phrases = []
            with self._lock:
                clip.phrases = phrases
                clip.num_speakers = scribe_result.num_speakers
                clip.transcript_cache_path = str(cache_path)
                clip.status = "ready"
                self._persist_locked(self._projects[project_id])
            return

        # Rehydrate VlogPhrase list from the cached payload (no provider call).
        from state.vlog_state import VlogPhrase
        rehydrated: list[VlogPhrase] = []
        for raw_p in as_list((result_obj or {}).get("phrases")):
            if not isinstance(raw_p, dict):
                continue
            p = as_obj(raw_p)
            # V3.5 — pull word-level timestamps from cache (legacy caches
            # have no "words" key → empty list, same fallback as fresh
            # ASR that didn't return words).
            words_raw = as_list(p.get("words"))
            words: list[VlogWord] = []
            for raw_w in words_raw:
                if not isinstance(raw_w, dict):
                    continue
                w = as_obj(raw_w)
                words.append(VlogWord(
                    start=float(w.get("start", 0.0)),  # type: ignore[arg-type]
                    end=float(w.get("end", 0.0)),  # type: ignore[arg-type]
                    text=str(w.get("text", "")),
                    speaker=as_str(w.get("speaker")) if isinstance(w.get("speaker"), str) else None,
                ))
            rehydrated.append(VlogPhrase(
                start=float(p.get("start", 0.0)),  # type: ignore[arg-type]
                end=float(p.get("end", 0.0)),  # type: ignore[arg-type]
                speaker=str(p.get("speaker", "S0")),
                text=str(p.get("text", "")),
                audio_event=as_str(p.get("audio_event")) if isinstance(p.get("audio_event"), str) else None,
                words=words,
            ))
        with self._lock:
            clip.phrases = rehydrated
            num = (result_obj or {}).get("num_speakers")
            clip.num_speakers = int(num) if isinstance(num, int) else None
            clip.transcript_cache_path = str(cache_path)
            clip.status = "ready"
            self._persist_locked(self._projects[project_id])

    def analyze(
        self,
        project_id: str,
        *,
        llm_provider: str = "",
        model: str = "",
    ) -> VlogProject:
        """Per-clip gem scoring + beat hints + pre-scan notes — **non-blocking**.

        Returns the project immediately with ``pipeline_stage=analyzing``.
        Heavy work runs on a daemon thread; frontend polls /api/vlog/get
        every 1.5s (see useVlogProject ASYNC_STAGES) and shows progress.

        Pre-requirements: all clips must be ``ready`` (transcribed). Updates
        each clip's ``phrases[]`` with gem_score / beat_hint and appends to
        ``pre_scan_notes``. On failure mid-run, sets stage='error' with
        the exception message in pipeline_error.

        Made async on 2026-05-26 — synchronous version held the HTTP
        request for 4-5 min on multi-clip projects, breaking Electron's
        renderer connection (the connection eventually closed but the
        backend silently finished; user saw "失败" but data was fine).
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            # Guard: refuse if already in a heavy stage (prevents double-run
            # corrupting clip state via concurrent writes).
            if project.pipeline_stage in (
                "analyzing", "planning", "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            # Triage-excluded clips skip BOTH passes (text + vision) —
            # that's the whole point: don't spend LLM money on discards.
            ready_clips = [
                c for c in project.clips
                if c.status == "ready" and not is_excluded(c)
            ]
            if not ready_clips:
                raise ValueError("no transcribed clips — run /transcribe-all first")
            goal = project.goal
            self._set_stage(project, "analyzing")
            self._persist_locked(project)

        # A2 · model 分级 + 穿透。默认走便宜的 flash（pro≈flash 的 10–20×，
        # 且 pro 配额易耗尽）；调用方显式传 model（如 "gpt-5.6-terra"）则覆盖，并据此
        # 解析对应 provider 的服务。把 effective_model 一路传给文本打分 agent，
        # 取代它写死的 "gemini-pro-latest"。视觉 pass 走独立的 self._vision_chat，
        # 不受此影响。
        effective_model = model or _VLOG_TEXT_MODEL_DEFAULT
        llm = self._tracking_llm(project_id, self._resolve_llm(llm_provider, effective_model))
        # Throttle disk writes: persisting the full project.json (≈1MB on a
        # 486-clip shoot) after EVERY clip would be ~530MB of writes per run.
        # The progress bar doesn't need it (the poll reads the in-memory
        # project, which IS updated per clip under the lock); persistence is
        # only for crash-resilience, so a checkpoint every N clips is plenty
        # (lose at most N clips' scoring on a crash). Final persist happens
        # in _worker regardless.
        _PERSIST_EVERY = 12
        done_counter = {"n": 0}

        def _analyze_one(clip: VlogClip) -> None:
            # P0-V — vision pass first (no-op without wiring / on cache hit).
            # Silent clips get ONLY this pass; it's what makes them visible
            # to the EDL agent at all (visual pool entries).
            self._ensure_visual_profile(project_id, clip)
            scored, notes = run_clip_analysis(
                llm=llm, clip=clip, phrases=clip.phrases, goal=goal,
                model=effective_model,
            )
            # F12 — surface near-identical take groups by marking all-
            # but-best with cleanup_directive=dedupe_repeat. Post-
            # processing so the LLM call stays the canonical scorer.
            scored = run_take_detection(scored)
            with self._lock:
                clip.phrases = scored
                if notes:
                    clip.pre_scan_notes = list({*clip.pre_scan_notes, *notes})
                done_counter["n"] += 1
                if done_counter["n"] % _PERSIST_EVERY == 0:
                    proj = self._projects.get(project_id)
                    if proj is not None:
                        self._persist_locked(proj)

        def _worker() -> None:
            t0 = time.monotonic()
            try:
                # Clips are independent — run a few LLM calls concurrently.
                # Sequential scoring was the slowest stage on real projects
                # (300-clip shoot ≈ 150 speech clips × 3-8s each). Pool size
                # mirrors _ASR_CONCURRENCY's reasoning: small enough to stay
                # under vendor rate limits, big enough to hide latency.
                from concurrent.futures import ThreadPoolExecutor
                with ThreadPoolExecutor(
                    max_workers=4, thread_name_prefix="vlog-analyze",
                ) as pool:
                    futures = [pool.submit(_analyze_one, c) for c in ready_clips]
                    for fut in futures:
                        fut.result()  # propagate the first failure
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is None:
                        return
                    proj.updated_at = time.time()
                    # C1 · 静默失败显性化。run_clip_analysis 在 LLM 失败时静默
                    # 回退成"未打分原文"(by design 的优雅降级),但若大面积回退,
                    # 整次 analyze 等于没打分——下游 plan 会拿到全是 "no gems"
                    # 而崩(2026-06 理小路 429 实证)。这里统计有台词却 0 gem 的
                    # 片段比例:超阈值则置 error 让前端可见、提示换模型/重试,
                    # 而不是假装 idle 成功。
                    speech_clips = [
                        c for c in ready_clips if c.phrases
                    ]
                    unscored = [
                        c for c in speech_clips
                        if not any(p.gem_score for p in c.phrases)
                    ]
                    n_speech, n_unscored = len(speech_clips), len(unscored)
                    if n_speech and n_unscored / n_speech >= 0.5:
                        msg = (
                            f"分析打分大面积失败:{n_unscored}/{n_speech} 个有台词片段未打分"
                            "(多为 LLM 配额/限流导致静默回退)。请稍后重试,或在分析设置里换模型"
                            "后重新分析。"
                        )
                        self._set_stage(proj, "error", error=msg)
                        _logger.warning("[vlog] analyze degraded: %s", msg)
                    else:
                        self._set_stage(proj, "idle")
                        if n_unscored:
                            _logger.info(
                                "[vlog] analyze: %d/%d speech clips unscored (within tolerance)",
                                n_unscored, n_speech,
                            )
                    self._persist_locked(proj)
                dt = time.monotonic() - t0
                _logger.info(
                    "[vlog] analyze done in %.1fs (%d clips)", dt, len(ready_clips),
                )
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[vlog] analyze failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None:
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        self._persist_locked(proj)

        threading.Thread(
            target=_worker, daemon=True, name=f"vlog-analyze-{project_id}",
        ).start()
        return project

    def plan(
        self,
        project_id: str,
        *,
        llm_provider: str = "",
        model: str = "",
        full_chain: bool = False,
        run_id: str | None = None,
        attempt_id: str | None = None,
    ) -> VlogProject:
        """Run NarrativeAgent → EDLAgent and optionally the full quality chain.

        ``full_chain=True`` continues through critic → audit → alt-cuts under
        the same ownership token. False preserves the legacy plan-only API.

        Pre-requirements: clips must be analyzed (phrases have gem_score).
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            clips = self._eligible_clips(project)
            if not clips:
                raise ValueError("no analyzed clips — run /analyze first")
            goal = project.goal
            run_id, attempt_id = self._start_planning_attempt_locked(
                project,
                stage="plan",
                run_id=run_id,
                attempt_id=attempt_id,
            )
            self._set_stage(project, "planning")
            project.plan_progress_stage = "queued"
            project.plan_progress_current = 0
            project.plan_progress_total = 0
            self._persist_locked(project)

        def _set_progress(stage: str, current: int = 0, total: int = 0) -> bool:
            """Stamp the project with the current /plan sub-stage so the
            frontend's polling loop can render fine-grained progress."""
            with self._lock:
                proj = self._projects.get(project_id)
                if proj is None or not self._planning_attempt_owned(
                    proj, run_id, attempt_id,
                ):
                    return False
                proj.plan_progress_stage = stage
                proj.plan_progress_current = current
                proj.plan_progress_total = total
                self._persist_locked(proj)
                return True

        def _worker() -> None:
            try:
                self._planning_chain_worker(
                    project_id=project_id,
                    clips=clips,
                    goal=goal,
                    llm_provider=llm_provider,
                    model=model,
                    set_progress=_set_progress,
                    run_id=run_id,
                    attempt_id=attempt_id,
                    full_chain=full_chain,
                )
            except Exception as exc:  # noqa: BLE001
                _logger.exception("[vlog] plan worker failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None and self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id, status="failed", error=plain_vendor_text(str(exc)),
                    ):
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        proj.plan_progress_stage = None
                        self._persist_locked(proj)
        threading.Thread(target=_worker, daemon=True,
                         name=f"vlog-plan-{project_id}").start()
        return project

    def replan_with_audit_feedback(
        self,
        project_id: str,
        *,
        llm_provider: str = "",
        model: str = "",
        full_chain: bool = False,
    ) -> VlogProject:
        """V3.5 · Re-run plan with the latest audit revision threaded as
        feedback. Like plan() but reads ``project.edl.audit_revision_log[-1]``
        and passes it through to narrative + edl agents so each LLM call
        sees "previous cut scored these 3-axis numbers, fix these issues".

        Pre-requirements:
          • EDL must exist (an audit ran at least once)
          • audit_revision_log must be non-empty

        Same async pattern as plan() — returns immediately, daemon does work.
        Costs roughly one extra plan cycle in LLM ($/¥). User-triggered;
        not auto-retried (we leave the loop to the user so they can stop
        after one fix or keep going if scores still low).
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            if not project.edl.audit_revision_log:
                raise ValueError(
                    "no audit revisions yet — run /audit first to get feedback"
                )
            clips = self._eligible_clips(project)
            if not clips:
                raise ValueError("no analyzed clips — run /analyze first")
            if project.pipeline_stage in (
                "analyzing", "planning", "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            # Snapshot the latest revision under the lock (audit could be
            # re-run concurrently otherwise; we want a stable feedback obj).
            feedback = project.edl.audit_revision_log[-1]
            goal = project.goal
            run_id, attempt_id = self._start_planning_attempt_locked(
                project, stage="plan",
            )
            self._set_stage(project, "planning")
            project.plan_progress_stage = "queued"
            project.plan_progress_current = 0
            project.plan_progress_total = 0
            self._persist_locked(project)

        def _set_progress(stage: str, current: int = 0, total: int = 0) -> bool:
            with self._lock:
                proj = self._projects.get(project_id)
                if proj is None or not self._planning_attempt_owned(
                    proj, run_id, attempt_id,
                ):
                    return False
                proj.plan_progress_stage = stage
                proj.plan_progress_current = current
                proj.plan_progress_total = total
                self._persist_locked(proj)
                return True

        def _worker() -> None:
            try:
                self._planning_chain_worker(
                    project_id=project_id,
                    clips=clips,
                    goal=goal,
                    llm_provider=llm_provider,
                    model=model,
                    set_progress=_set_progress,
                    audit_feedback=feedback,
                    run_id=run_id,
                    attempt_id=attempt_id,
                    full_chain=full_chain,
                )
                _logger.info(
                    "[vlog] replan_with_audit_feedback done (used revision v%d)",
                    feedback.version,
                )
            except Exception as exc:  # noqa: BLE001
                _logger.exception("[vlog] replan worker failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None and self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id, status="failed", error=plain_vendor_text(str(exc)),
                    ):
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        proj.plan_progress_stage = None
                        self._persist_locked(proj)

        threading.Thread(target=_worker, daemon=True,
                         name=f"vlog-replan-{project_id}").start()
        return project

    def _planning_chain_worker(
        self,
        *,
        project_id: str,
        clips: list[VlogClip],
        goal: VlogGoal,
        llm_provider: str,
        model: str,
        set_progress: Callable[..., bool],
        run_id: str,
        attempt_id: str,
        audit_feedback: "VlogAuditRevision | None" = None,
        full_chain: bool = False,
    ) -> None:
        """Own plan → critic, optionally continuing through audit → alt-cuts.

        The public ``/plan`` acknowledgement exposes ``run_id`` and
        ``attempt_id`` immediately, but ``pipeline_stage=ready`` is published
        only after every requested stage for that token has committed. This
        removes the old frontend-orchestrated gap where audit could start
        while a late critic was still replacing the EDL.
        """
        planned = self._plan_worker(
            project_id=project_id,
            clips=clips,
            goal=goal,
            llm_provider=llm_provider,
            model=model,
            set_progress=set_progress,
            audit_feedback=audit_feedback,
            run_id=run_id,
            attempt_id=attempt_id,
        )
        if not planned:
            return

        # Compatibility path for older API/CLI callers that asked only for
        # /plan. Their attempt is complete after plan+critic; the new desktop
        # explicitly opts into the full audit+alt-cuts orchestration below.
        if not full_chain:
            with self._lock:
                project = self._projects.get(project_id)
                if project is None or not self._finish_planning_attempt_locked(
                    project, run_id, attempt_id,
                    status="succeeded", completed="critic",
                ):
                    return
                project.planning_attempt_stage = "complete"
                self._set_stage(project, "ready")
                self._persist_locked(project)
                self._snapshot_plan_history(project)
            return

        with self._lock:
            project = self._projects.get(project_id)
            if project is None:
                return
            if project.edl is None:
                if self._finish_planning_attempt_locked(
                    project, run_id, attempt_id, status="failed",
                    error="EDL missing after plan",
                ):
                    self._set_stage(project, "error", error="EDL missing after plan")
                    self._persist_locked(project)
                return
            if not self._advance_planning_attempt_locked(
                project, run_id, attempt_id,
                stage="audit", completed="critic",
            ):
                return
            edl = project.edl
            self._set_stage(project, "auditing")
            project.plan_progress_stage = "audit"
            self._persist_locked(project)

        effective_model = model or _VLOG_TEXT_MODEL_DEFAULT
        audit_llm = self._tracking_llm(
            project_id, self._resolve_llm(llm_provider, effective_model),
        )
        cleanup, arcs, revision = run_audit(
            llm=audit_llm, edl=edl, clips=clips, goal=goal,
        )

        with self._lock:
            project = self._projects.get(project_id)
            if project is None or not self._planning_attempt_owned(
                project, run_id, attempt_id,
            ):
                return
            # A replacement EDL is another form of lost ownership. Never
            # apply an audit calculated from an older snapshot to it.
            if project.edl is not edl:
                self._finish_planning_attempt_locked(
                    project, run_id, attempt_id, status="failed",
                    error="EDL changed before audit callback",
                )
                self._set_stage(project, "error", error="EDL changed before audit callback")
                self._persist_locked(project)
                return
            edl.cleanup_log.extend(cleanup)
            edl.character_arcs = arcs or edl.character_arcs
            edl.audit_revision_log.append(revision)
            project.exported_markdown = edl_to_markdown(edl)
            project.exported_markdown_at = time.time()
            if not self._advance_planning_attempt_locked(
                project, run_id, attempt_id,
                stage="alt_cuts", completed="audit",
            ):
                return
            self._set_stage(project, "alt_cutting")
            project.plan_progress_stage = "alt-cuts"
            self._persist_locked(project)

        alt_llm = self._tracking_llm(
            project_id, self._resolve_llm(llm_provider, effective_model),
        )
        alts = run_alt_cuts(
            llm=alt_llm, clips=clips, goal=goal, presets=None,
        )

        with self._lock:
            project = self._projects.get(project_id)
            if project is None or not self._planning_attempt_owned(
                project, run_id, attempt_id,
            ):
                return
            if project.edl is not edl:
                self._finish_planning_attempt_locked(
                    project, run_id, attempt_id, status="failed",
                    error="EDL changed before alt-cuts callback",
                )
                self._set_stage(project, "error", error="EDL changed before alt-cuts callback")
                self._persist_locked(project)
                return
            edl.alt_cuts = alts
            project.exported_markdown = edl_to_markdown(edl)
            project.exported_markdown_at = time.time()
            if not self._finish_planning_attempt_locked(
                project, run_id, attempt_id,
                status="succeeded", completed="alt_cuts",
            ):
                return
            project.planning_attempt_stage = "complete"
            self._set_stage(project, "ready")
            project.updated_at = time.time()
            self._persist_locked(project)
            self._snapshot_plan_history(project)

    def _plan_worker(
        self,
        *,
        project_id: str,
        clips: list[VlogClip],
        goal: VlogGoal,
        llm_provider: str,
        model: str,
        set_progress: Callable[..., bool],
        run_id: str,
        attempt_id: str,
        audit_feedback: "VlogAuditRevision | None" = None,
        critic_passes: int = 1,
    ) -> bool:
        """Heavy 4-stage planning work. Runs on a daemon thread spawned
        by ``plan``. Writes progress + final EDL through the lock.

        B5 · ``critic_passes``: after the EDL is built, run ONE director-judge
        critic (Murch 情绪硬门). If the judge returns a REAL verdict whose
        emotion gate fails, auto-trigger ONE bounded revision (recurse with
        ``critic_passes=0``). Only spends the extra cycle when the cut is
        genuinely emotionally weak — a stub/failed judge (score 0) is ignored,
        so fake-LLM tests never recurse. Set 0 to disable.

        V3.5 · ``audit_feedback``: when set (re-plan triggered by user
        after seeing rubric scores), the prior revision threads through
        run_narrative + run_edl so each agent's prompt opens with
        "PREVIOUS REVIEW FEEDBACK" telling the LLM what to fix.
        """
        # A2 · model 分级 + 穿透（同 analyze）：默认 flash，调用方显式 model
        # （如 "gpt-5.6-terra"）覆盖，并据此解析对应 provider 的服务。
        effective_model = model or _VLOG_TEXT_MODEL_DEFAULT
        llm = self._tracking_llm(project_id, self._resolve_llm(llm_provider, effective_model))
        # F14 — pull the cross-project user profile so agents can bias
        # their picks toward the editor's historical preferences.
        profile = load_profile(self._data_root)
        profile_hint = render_profile_for_prompt(profile)
        # 1) Cross-scene narrative insight FIRST — cheapest signal of what
        #    the cut is "about". Its narrative_strategy paragraph then
        #    guides downstream steps (arXiv 2509.16811 coarse→fine pattern).
        if set_progress("insight", 0, 0) is False:
            return False
        insight = run_narrative_insight(
            llm=llm, clips=clips, goal=goal, user_profile_hint=profile_hint or None,
            model=effective_model,
        )
        # 1b) 先想后剪编导蓝图(P0-3):在选镜前跑一个"纯推理"的编导判断层——
        #     情绪曲线 / 节奏 / 旁白密度 / 冷开·收尾 / 静默重击位。研究(2026-06 OSS
        #     调研,Crayotter/2509.16811)一致:AI 剪辑不可用的根因是缺这层编导判断,
        #     不是管线。蓝图.to_hint_text() 合进 narrative_strategy_hint 喂给 5 幕骨架。
        #     **fail-soft**:蓝图这一步失败绝不拖垮整个 /plan,退回仅用 insight 的 hint。
        strategy_hint = insight.narrative_strategy or ""
        bp_narration_script: list[str] = []   # B1:蓝图旁白脊柱,存进 EDL 供 renderer
        bp_key_quotes: list[str] = []
        try:
            blueprint = run_editorial_blueprint(
                llm=llm, clips=clips, goal=goal, model=effective_model,
            )
            bp_hint = blueprint.to_hint_text()
            # B2 去冗余:蓝图的策略更全,**取代**(而非叠加)insight 的 strategy 段落——
            #   否则等于把"本集主线/情感落哪"对 narrative 讲两遍。insight 仍跑,但它的价值
            #   是结构化抽取(hooks/gems/payoffs 喂 techniques+UI),不是这段策略文字。
            strategy_hint = bp_hint
            bp_narration_script = list(blueprint.narration_script)
            bp_key_quotes = list(blueprint.key_quotes)
            # 蓝图质量观测:旁白字数预算 + 情绪弧 vs 该类型的弧形状(治愈不许暴峰、
            # 电影感须单一晚高潮…)。只记日志不阻断(空话闸门已在 agent 的 retry 环里)。
            from vlog.blueprint_quality import emotion_arc_issues, narration_issues
            from vlog.style_templates import get_template as _bq_style
            _bq = _bq_style(goal.template_id)
            _vid_s = (float(goal.target_length_s_min) + float(goal.target_length_s_max)) / 2.0
            _q = narration_issues(bp_narration_script, _vid_s, blueprint.narration_density)
            _q += emotion_arc_issues(
                [(b.position, b.intensity) for b in blueprint.emotion_curve], _bq.arc_shape)
            if _q:
                _logger.info("[vlog] 蓝图质量观测(%s/%s):%s",
                             _bq.name, _bq.arc_shape, " | ".join(_q[:4]))
        except Exception:  # noqa: BLE001 — 蓝图是增强项,失败降级不阻断
            _logger.warning("editorial blueprint failed; falling back to insight-only hint",
                            exc_info=True)
        # 2) Pick 4-7 named editing techniques from the bundled catalog.
        if set_progress("techniques", 0, 0) is False:
            return False
        techniques = run_select_techniques(
            llm=llm, clips=clips, goal=goal, insight=insight,
            user_profile_hint=profile_hint or None,
            model=effective_model,
        )
        # 3) 5-act skeleton + scene list. Pass strategy hint + selected
        #    techniques so global / act-scoped patterns shape scene goals.
        #    Plus prior audit feedback on retry runs (V3.5).
        if set_progress("skeleton", 0, 0) is False:
            return False
        skeleton, scenes = run_narrative(
            llm=llm, clips=clips, goal=goal,
            narrative_strategy_hint=strategy_hint or None,
            techniques=techniques,
            audit_feedback=audit_feedback,
            model=effective_model,
        )
        # 4) Per-scene EDL — pass act-and-global techniques + audit feedback
        #    so each scene re-cut addresses the auditor's specific complaints
        #    (e.g. "[s04 · temporal] mid-syllable cut" → EDL agent for s04
        #    snaps pad_in/pad_out to phrase edges this round).
        total_scenes = len(scenes)
        filled_scenes: list[VlogScene] = []
        # 跨场静默 b-roll 去重:累积已用空镜 clip id,逐场穿进 run_edl,让后续场
        # 的候选池剔除前场用过的同一空镜(治本"C0473 车载在 s01/s03/s10 复用"=填时长感)。
        _silent_ids = {c.id for c in clips if not c.phrases}
        _used_broll: set[str] = set()
        for i, scene in enumerate(scenes):
            if set_progress("scenes", i, total_scenes) is False:
                return False
            _filled = run_edl(
                llm=llm, scene=scene, clips=clips, goal=goal,
                techniques=techniques,
                audit_feedback=audit_feedback,
                used_broll_clips=_used_broll,
                model=effective_model,
            )
            filled_scenes.append(_filled)
            _used_broll.update(r.source for r in _filled.ranges if r.source in _silent_ids)
        # 跨场景台词去重(#2 治本):run_edl 是按场跑的,只保证场内 phrase_index
        # 不重复,但同一句话在两条 take(不同 clip/phrase)里说过会漏到不同场景
        # (用户实测:"出发去理小路"重复 2 次)。这里做确定性内容去重:同一句
        # 原声只留第一次出现的那条 range,后面的整段丢弃。
        n_dropped = _dedupe_scene_ranges(filled_scenes)
        if n_dropped:
            _logger.info("[vlog] EDL 跨场景台词去重:丢弃 %d 条重复 range", n_dropped)
        # B4 全局冲突消解:把装配好的时间线当整体把关(节奏振荡/开场钩子/收尾落点/
        #    慢场堆叠/时长预算/旁白钩子)。启发式、无 LLM。检出的冲突记日志,供后续
        #    critic/QC 消费(GLANCE:治逐场局部拼起来散架)。
        from vlog.conflict_check import conflict_issues
        from vlog.style_templates import get_template as _get_style
        _style = _get_style(goal.template_id)
        # 治愈/电影感刻意平缓/慢,不该被"节奏平/慢场堆叠"误报(按类型分化)。
        _expect_osc = _style.name not in ("healing", "cinematic")
        _conflicts = conflict_issues(
            filled_scenes, narration_script=bp_narration_script or None,
            key_quotes=bp_key_quotes or None,
            goal_len_min=float(goal.target_length_s_min),
            goal_len_max=float(goal.target_length_s_max),
            expect_oscillation=_expect_osc,
        )
        if _conflicts:
            _logger.info("[vlog] 全局冲突消解发现 %d 处:%s",
                         len(_conflicts), " | ".join(_conflicts[:5]))
        if set_progress("finalizing", total_scenes, total_scenes) is False:
            return False
        sources = {
            c.id: VlogSourceSummary(
                id=c.id, path=c.path, label=c.label, kind=c.kind,
                duration_s=c.duration_s, fps=c.fps, rotation=c.rotation,
            )
            for c in clips
        }
        # Hydrate the insight into state-layer types (the agent returns its
        # own dataclasses; persisted shape lives in state.vlog_state).
        from state.vlog_state import (
            VlogInsight, VlogKeyThread as _StKT, VlogPhraseRef as _StPR,
        )
        state_insight = VlogInsight(
            summary_zh=insight.summary_zh,
            narrative_strategy=insight.narrative_strategy,
            emotional_core_top3=[_to_state_ref(r) for r in insight.emotional_core_top3],
            hidden_punchlines=[_to_state_ref(r) for r in insight.hidden_punchlines],
            cleanup_concrete=list(insight.cleanup_concrete),
            character_arcs=insight.character_arcs,
            key_threads=[
                _StKT(label_zh=t.label_zh, summary_zh=t.summary_zh, phrase_refs=list(t.phrase_refs))
                for t in insight.key_threads
            ],
            delete_candidates=[_to_state_ref(r) for r in insight.delete_candidates],
            hidden_gems=[_to_state_ref(r) for r in insight.hidden_gems],
            hook_candidates=[_to_state_ref(r) for r in insight.hook_candidates],
            payoff_candidates=[_to_state_ref(r) for r in insight.payoff_candidates],
        )
        _ = (_StPR, _AgentKeyThread, _AgentPhraseRef)  # keep imports referenced

        with self._lock:
            proj = self._projects.get(project_id)
            if proj is None or not self._planning_attempt_owned(
                proj, run_id, attempt_id,
            ):
                return False
            proj.edl = VlogEDL(
                version=3,
                generated_at=int(time.time() * 1000),
                goal=goal,
                sources=sources,
                skeleton=skeleton,
                scenes=filled_scenes,
                insight=state_insight,
                # Seed character_arcs from insight so audit can extend them
                # rather than start from scratch.
                character_arcs=list(state_insight.character_arcs),
                techniques=list(techniques),
                narration_script=bp_narration_script,   # B1:蓝图旁白脊柱供 renderer
            )
            proj.exported_markdown = edl_to_markdown(proj.edl)
            proj.exported_markdown_at = time.time()
            self._advance_planning_attempt_locked(
                proj, run_id, attempt_id, stage="critic", completed="plan",
            )
            proj.plan_progress_stage = "critic"
            proj.updated_at = time.time()
            self._persist_locked(proj)

        # B5 默认 critic 闭环:判一次(Murch 情绪硬门),真实 verdict 且情绪不过 → bounded
        #   1 次自动修订。判官是重 LLM 调用,**在锁外跑**(concurrency 规则:别持锁做 IO)。
        if critic_passes > 0 and audit_feedback is None:
            from vlog.director_judge import (
                critic_should_revise, judge_director, verdict_to_audit_revision_payload,
            )
            with self._lock:
                proj = self._projects.get(project_id)
                edl_snapshot = (
                    proj.edl
                    if proj is not None and self._planning_attempt_owned(
                        proj, run_id, attempt_id,
                    )
                    else None
                )
            if edl_snapshot is not None:
                try:
                    verdict = judge_director(
                        llm=llm, edl=edl_snapshot, clips=clips, goal=goal,
                        model=effective_model,
                    )
                except Exception:  # noqa: BLE001 — critic 是增强项,失败不阻断出片
                    _logger.warning("[vlog] critic judge failed; skipping", exc_info=True)
                    verdict = None
                if verdict is not None and critic_should_revise(verdict):
                    _logger.info(
                        "[vlog] critic:情绪门未过(murch=%.1f/总分%.0f),触发 1 次自动修订",
                        verdict.murch_score, verdict.score_total)
                    payload = verdict_to_audit_revision_payload(
                        verdict, primary_language=goal.primary_language)
                    with self._lock:
                        proj = self._projects.get(project_id)
                        if (
                            proj is not None
                            and self._planning_attempt_owned(
                                proj, run_id, attempt_id,
                            )
                            and proj.edl is edl_snapshot
                        ):
                            rev = VlogAuditRevision(
                                version=len(edl_snapshot.audit_revision_log) + 1,
                                timestamp=int(time.time() * 1000), **payload,
                            )
                            edl_snapshot.audit_revision_log.append(rev)
                            self._persist_locked(proj)
                            proj.planning_attempt_stage = "plan_revision"
                            proj.plan_progress_stage = "queued"
                        else:
                            rev = None
                    if rev is not None:
                        # bounded=0:修订轮不再自评,防无限循环。
                        return self._plan_worker(
                            project_id=project_id, clips=clips, goal=goal,
                            llm_provider=llm_provider, model=model,
                            set_progress=set_progress, audit_feedback=rev,
                            critic_passes=0, run_id=run_id,
                            attempt_id=attempt_id,
                        )
        with self._lock:
            proj = self._projects.get(project_id)
            return bool(
                proj is not None
                and self._planning_attempt_owned(proj, run_id, attempt_id)
            )

    # ── F08 plan history snapshots ───────────────────────────────────────

    def _plan_history_dir(self, project_id: str) -> Path:
        d = self._project_dir(project_id) / "plan_history"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _snapshot_plan_history(self, project: VlogProject) -> None:
        """Save a versioned copy of the EDL + markdown after each successful
        /plan / regenerate / audit / alt_cuts call. Used for diff view +
        rollback."""
        if project.edl is None:
            return
        from dataclasses import asdict
        history_dir = self._plan_history_dir(project.project_id)
        # Find the next version number.
        existing = sorted(history_dir.glob("v*.json"))
        next_v = 1
        if existing:
            try:
                last = existing[-1].stem  # "v3"
                next_v = int(last.lstrip("v")) + 1
            except ValueError:
                next_v = len(existing) + 1
        snap = {
            "version_n": next_v,
            "saved_at": time.time(),
            "edl": asdict(project.edl),
            "markdown": project.exported_markdown or "",
        }
        snap_path = history_dir / f"v{next_v:03d}.json"
        try:
            atomic_write_text(snap_path, json.dumps(snap, ensure_ascii=False, indent=2))
        except OSError as exc:
            _logger.warning("plan_history snapshot failed: %s", exc)

    def list_plan_history(self, project_id: str) -> list[dict[str, object]]:
        """Return metadata for every saved plan version (no full EDL —
        keeps the response small). UI fetches one version on demand."""
        demo = resolve_vlog_demo(project_id, self._data_root)
        history_dir = checked_demo_child(demo[0], "vlog/plan_history") if demo else self._project_dir(project_id) / "plan_history"
        out: list[dict[str, object]] = []
        for f in sorted(history_dir.glob("v*.json")):
            if demo:
                f = checked_demo_child(demo[0], f"vlog/plan_history/{f.name}")
            try:
                blob = as_obj(json.loads(f.read_text(encoding="utf-8")))
                edl = as_obj(blob.get("edl"))
                out.append({
                    "version_n": int(blob.get("version_n", 0)),  # type: ignore[arg-type]
                    "saved_at": float(blob.get("saved_at", 0.0)),  # type: ignore[arg-type]
                    "scene_count": len(as_list(edl.get("scenes"))),
                    "alt_cut_count": len(as_list(edl.get("alt_cuts"))),
                    "techniques_count": len(as_list(edl.get("techniques"))),
                    "summary_excerpt": (
                        as_str(as_obj(edl.get("insight")).get("summary_zh"))
                    )[:80],
                    **({"label": blob["label"], "read_only": True}
                       if blob.get("read_only") is True and isinstance(blob.get("label"), str) else {}),
                })
            except (OSError, json.JSONDecodeError, KeyError):
                continue
        return out

    def get_plan_history_version(self, project_id: str, version_n: int) -> dict[str, object] | None:
        """Return one historical EDL snapshot in full. Used for diff
        view + 'restore from this version' flow."""
        demo = resolve_vlog_demo(project_id, self._data_root)
        history_dir = checked_demo_child(demo[0], "vlog/plan_history") if demo else self._project_dir(project_id) / "plan_history"
        path = history_dir / f"v{version_n:03d}.json"
        if demo:
            path = checked_demo_child(demo[0], f"vlog/plan_history/{path.name}")
        if not path.is_file():
            # Tolerate older non-zero-padded names.
            path = history_dir / f"v{version_n}.json"
            if demo:
                path = checked_demo_child(demo[0], f"vlog/plan_history/{path.name}")
        if not path.is_file():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None

    # ── F05 user override hook ───────────────────────────────────────────
    _ALLOWED_OVERRIDE_ROLES = frozenset({
        "hook_seed", "world_setup", "cultural_overlay", "emotional_anchor",
        "character_beat", "comic_callback", "knowledge_insert",
        "reaction_moment", "silent_punctuation", "transition_filler",
        "logistic_aside",
    })
    _ALLOWED_OVERRIDE_CLEANUP = frozenset({
        "keep_full", "trim_to_punchline", "drop_intro", "drop_tail",
        "use_reaction_only", "delete", "dedupe_repeat", "split_punchline",
    })

    def override_phrase(
        self,
        project_id: str,
        clip_id: str,
        phrase_index: int,
        *,
        gem_score: int | None = None,
        narrative_role: str | None = None,
        cleanup_directive: str | None = None,
        note: str | None = None,
        clear: bool = False,
    ) -> VlogProject:
        """Record an editor's correction on a single phrase. Persisted on
        the phrase itself so re-runs of analyze/plan honor it. Set
        ``clear=True`` to revert all overrides on this phrase."""
        with self._lock:
            project = self._require(project_id)
            clip = next((c for c in project.clips if c.id == clip_id), None)
            if clip is None:
                raise KeyError(f"clip not found: {clip_id}")
            if phrase_index < 0 or phrase_index >= len(clip.phrases):
                raise ValueError(f"phrase index out of range: {phrase_index}")
            p = clip.phrases[phrase_index]
            if clear:
                p.user_override_gem_score = None
                p.user_override_role = None
                p.user_override_cleanup = None
                p.user_override_note = None
            else:
                # F14 — record the override in the user profile BEFORE we
                # apply, so we capture the "from" value (current/AI) and
                # the "to" value (user's choice). Used by future prompts.
                if gem_score is not None and 1 <= gem_score <= 5:
                    profile = load_profile(self._data_root)
                    record_override(
                        profile, clip_id=clip_id, phrase_excerpt=p.text,
                        field_name="gem_score",
                        from_value=p.gem_score or 0, to_value=gem_score,
                    )
                    save_profile(self._data_root, profile)
                    p.user_override_gem_score = gem_score
                if narrative_role and narrative_role in self._ALLOWED_OVERRIDE_ROLES:
                    p.user_override_role = narrative_role
                if cleanup_directive and cleanup_directive in self._ALLOWED_OVERRIDE_CLEANUP:
                    profile = load_profile(self._data_root)
                    record_override(
                        profile, clip_id=clip_id, phrase_excerpt=p.text,
                        field_name="cleanup_directive",
                        from_value=p.cleanup_directive or "(unset)",
                        to_value=cleanup_directive,
                    )
                    save_profile(self._data_root, profile)
                    p.user_override_cleanup = cleanup_directive
                if note is not None:
                    p.user_override_note = note.strip() or None
            project.updated_at = time.time()
            self._persist_locked(project)
            return project

    def regenerate_scene(
        self,
        project_id: str,
        scene_id: str,
        *,
        llm_provider: str = "",
        model: str = "",
    ) -> VlogProject:
        """Re-run EDLAgent for ONE scene. Keeps all other scenes + insight
        + techniques + skeleton untouched. Used by the plan tab's per-scene
        🔄 button so the editor doesn't pay for a full chain re-run when
        only one scene needs re-cutting."""
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            target = next(
                (s for s in project.edl.scenes if s.id == scene_id), None,
            )
            if target is None:
                raise ValueError(f"scene {scene_id!r} not found in EDL")
            clips = self._eligible_clips(project)
            if not clips:
                raise ValueError("no analyzed clips — material gone since /plan?")
            goal = project.goal
            techniques = list(project.edl.techniques or [])

        # Build a fresh skeleton-only VlogScene (no ranges) from the existing
        # one so EDLAgent re-cuts from scratch but keeps the title/goal/tags
        # the previous narrative pass picked.
        seed = VlogScene(
            id=target.id, label_zh=target.label_zh, type=target.type,
            output_range_s=target.output_range_s, pace=target.pace,
            notes=target.notes, scene_goal=target.scene_goal,
            scene_tags=list(target.scene_tags),
        )
        # A2 · model 分级 + 穿透（同 analyze/plan）。
        effective_model = model or _VLOG_TEXT_MODEL_DEFAULT
        llm = self._tracking_llm(project_id, self._resolve_llm(llm_provider, effective_model))
        replaced = run_edl(llm=llm, scene=seed, clips=clips, goal=goal,
                           techniques=techniques, model=effective_model)
        # Stitch back: keep all other scenes, swap THIS one. Preserve any
        # editor_note / editorial state the user added (these aren't
        # touched by EDLAgent, but we are still careful).
        with self._lock:
            proj = self._projects.get(project_id)
            if proj is None or proj.edl is None:
                raise KeyError(project_id)
            proj.edl.scenes = [
                replaced if s.id == scene_id else s
                for s in proj.edl.scenes
            ]
            proj.exported_markdown = edl_to_markdown(proj.edl)
            proj.exported_markdown_at = time.time()
            proj.updated_at = time.time()
            self._persist_locked(proj)
            self._snapshot_plan_history(proj)
            return proj

    def audit(
        self,
        project_id: str,
        *,
        llm_provider: str = "",
        model: str = "",
    ) -> VlogProject:
        """Run AuditAgent over the current EDL — **non-blocking**.

        Returns the project immediately with ``pipeline_stage=auditing``.
        Daemon thread runs the single big LLM call (~30-60s) and persists
        the result. Frontend's waitForStageDone polls until idle/ready.

        Appends to cleanup_log/character_arcs/audit_revision_log so iterative
        audits accumulate history (rather than replacing).

        Made async on 2026-05-26 — same motivation as analyze: the sync
        HTTP would tie up the renderer for the full 30-60s and races
        Cloudflare / Electron timeouts on slow networks.
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            if project.pipeline_stage in (
                "analyzing", "planning", "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            edl = project.edl
            assert edl is not None  # narrowed after the precondition above
            clips = [
                c for c in project.clips
                if c.status == "ready" and not is_excluded(c)
            ]
            goal = project.goal
            run_id, attempt_id = self._start_planning_attempt_locked(
                project, stage="audit",
            )
            self._set_stage(project, "auditing")
            self._persist_locked(project)

        llm = self._tracking_llm(project_id, self._resolve_llm(llm_provider, model))

        def _worker() -> None:
            t0 = time.monotonic()
            try:
                cleanup, arcs, rev = run_audit(
                    llm=llm, edl=edl, clips=clips, goal=goal,
                )
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is None or not self._planning_attempt_owned(
                        proj, run_id, attempt_id,
                    ):
                        return
                    if proj.edl is None or proj.edl is not edl:
                        self._finish_planning_attempt_locked(
                            proj, run_id, attempt_id, status="failed",
                            error="EDL vanished or changed mid-audit",
                        )
                        self._set_stage(proj, "error", error="EDL vanished mid-audit")
                        self._persist_locked(proj)
                        return
                    proj.edl.cleanup_log.extend(cleanup)
                    # Replace character arcs entirely — auditor's snapshot is
                    # authoritative (vs append, which would duplicate every run).
                    proj.edl.character_arcs = arcs or proj.edl.character_arcs
                    proj.edl.audit_revision_log.append(rev)
                    proj.exported_markdown = edl_to_markdown(proj.edl)
                    proj.exported_markdown_at = time.time()
                    self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id,
                        status="succeeded", completed="audit",
                    )
                    proj.planning_attempt_stage = "complete"
                    self._set_stage(proj, "ready")
                    proj.updated_at = time.time()
                    self._persist_locked(proj)
                    self._snapshot_plan_history(proj)
                dt = time.monotonic() - t0
                _logger.info("[vlog] audit done in %.1fs", dt)
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[vlog] audit failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None and self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id, status="failed", error=plain_vendor_text(str(exc)),
                    ):
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        self._persist_locked(proj)

        threading.Thread(
            target=_worker, daemon=True, name=f"vlog-audit-{project_id}",
        ).start()
        return project

    def alt_cuts(
        self,
        project_id: str,
        presets: list[dict[str, Any]] | None = None,
        *,
        llm_provider: str = "",
        model: str = "",
    ) -> VlogProject:
        """Generate alt-cut versions — **non-blocking**.

        Default presets: 30s 钩子, 60s 情感爆款, 3min 主题剪. Each is one
        LLM call so the total can hit 2-3 min synchronously — async lets
        the user keep browsing while it runs.
        """
        import threading
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            if project.pipeline_stage in (
                "analyzing", "planning", "auditing", "alt_cutting",
            ):
                raise RuntimeError(
                    f"pipeline busy ({project.pipeline_stage}) — wait for completion"
                )
            edl = project.edl
            assert edl is not None  # narrowed after the precondition above
            clips = [
                c for c in project.clips
                if c.status == "ready" and not is_excluded(c)
            ]
            goal = project.goal
            run_id, attempt_id = self._start_planning_attempt_locked(
                project, stage="alt_cuts",
            )
            self._set_stage(project, "alt_cutting")
            self._persist_locked(project)

        llm = self._tracking_llm(project_id, self._resolve_llm(llm_provider, model))

        def _worker() -> None:
            t0 = time.monotonic()
            try:
                alts = run_alt_cuts(
                    llm=llm, clips=clips, goal=goal, presets=presets,
                )
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is None or not self._planning_attempt_owned(
                        proj, run_id, attempt_id,
                    ):
                        return
                    if proj.edl is edl:
                        edl.alt_cuts = alts
                        proj.exported_markdown = edl_to_markdown(edl)
                        proj.exported_markdown_at = time.time()
                    else:
                        self._finish_planning_attempt_locked(
                            proj, run_id, attempt_id, status="failed",
                            error="EDL vanished or changed mid-alt-cuts",
                        )
                        self._set_stage(proj, "error", error="EDL vanished mid-alt-cuts")
                        self._persist_locked(proj)
                        return
                    self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id,
                        status="succeeded", completed="alt_cuts",
                    )
                    proj.planning_attempt_stage = "complete"
                    self._set_stage(proj, "ready")
                    proj.updated_at = time.time()
                    self._persist_locked(proj)
                    self._snapshot_plan_history(proj)
                dt = time.monotonic() - t0
                _logger.info("[vlog] alt_cuts done in %.1fs (%d alts)", dt, len(alts))
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[vlog] alt_cuts failed: %s", exc)
                with self._lock:
                    proj = self._projects.get(project_id)
                    if proj is not None and self._finish_planning_attempt_locked(
                        proj, run_id, attempt_id, status="failed", error=plain_vendor_text(str(exc)),
                    ):
                        self._set_stage(proj, "error", error=plain_vendor_text(str(exc)))
                        self._persist_locked(proj)

        threading.Thread(
            target=_worker, daemon=True, name=f"vlog-alt_cuts-{project_id}",
        ).start()
        return project

    # ── Per-scene editorial field updates (sidebar live-edit) ────────────
    # The studio's script sidebar lets the editor refine narration /
    # music notes / scene goal etc. on the fly. Rather than re-running
    # the plan pipeline, we accept a whitelisted patch per scene id and
    # persist immediately. Markdown cache is regenerated so re-export
    # reflects the edit.
    _SCENE_PATCH_WHITELIST = frozenset({
        "scene_goal",
        "narration_suggestion",
        "music_note",
        "subtitle_design_note",
        "voiceover_line",
        "editor_note",   # F09 freeform per-scene editor comment
    })

    def update_scene_fields(
        self,
        project_id: str,
        scene_id: str,
        patch: dict[str, object],
    ) -> VlogProject:
        """Patch select editor-editable fields on one scene of the current EDL.

        Only fields in ``_SCENE_PATCH_WHITELIST`` are accepted. Other keys
        are silently dropped — keeps the surface narrow so the script
        sidebar can't accidentally clobber agent-owned fields like
        ``scene_tags`` or ``applied_technique_ids``.
        """
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            target = next(
                (s for s in project.edl.scenes if s.id == scene_id), None,
            )
            if target is None:
                raise ValueError(f"scene {scene_id!r} not found in EDL")
            for k, v in patch.items():
                if k not in self._SCENE_PATCH_WHITELIST:
                    continue
                # Empty string → set to None so the markdown export skips the block.
                value: object | None = v
                if isinstance(value, str) and not value.strip():
                    value = None
                elif isinstance(value, str):
                    value = value.strip()
                setattr(target, k, value)
            project.exported_markdown = edl_to_markdown(project.edl)
            project.exported_markdown_at = time.time()
            project.updated_at = time.time()
            self._persist_locked(project)
            return project


    def export_markdown(self, project_id: str) -> str:
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            md = edl_to_markdown(project.edl)
            project.exported_markdown = md
            project.exported_markdown_at = time.time()
            self._persist_locked(project)
            return md

    def compile_film(
        self,
        project_id: str,
        style_id: str,
        *,
        titles: dict[str, str] | None = None,
        aspect: str | None = None,
    ) -> dict[str, Any]:
        """剪辑方案按风格模板编译成片子(composition.html 的数据,``adudir.vlog-film/1``)。

        锁内只取工程快照;探素材时长、测响度(ffprobe/ffmpeg)在锁外做。只读:不改工程、不联网、不扣费。
        写成 Motion 工程由引擎侧完成(``packages/motion-studio/src/adudir-film-writer.mjs``)。
        """
        from vlog.film_compiler import FilmTitles, LocalLibraries, compile_film, ffprobe_duration, load_style

        with self._lock:
            project = self._require(project_id)
            if project.edl is None or not project.edl.scenes:
                raise ValueError("还没有剪辑方案,先生成方案")
            snapshot = asdict(project)
            style_id = style_id or project.edl.style_id or "travel"
            if titles is not None and not titles.get("title") and project.edl.title:
                titles = {**titles, "title": project.edl.title}
        try:
            style = load_style(style_id)
        except (OSError, ValueError) as exc:
            raise ValueError(f"没有这套风格模板:{style_id}") from exc
        from services.app_paths import app_data_root
        from vlog.rhythm import load_music_set

        # iPhone 的 HEIC 照片:片子引擎画不了,用到的转成 JPEG 替身(Mac 自带 sips,按文件身份缓存),素材路径换成替身
        from vlog.media_meta import HEIC_EXTS, still_proxy

        heic_dir = Path(app_data_root()) / "media-cache" / "heic"
        used = {str(src.get("path") or "") for src in ((snapshot.get("edl") or {}).get("sources") or {}).values()}
        swap = {p: str(px) for p in used if Path(p).suffix.lower() in HEIC_EXTS for px in [still_proxy(p, heic_dir)] if px}
        if swap:
            for c in snapshot.get("clips") or []:
                c["path"] = swap.get(str(c.get("path") or ""), c.get("path"))
            for src in ((snapshot.get("edl") or {}).get("sources") or {}).values():
                src["path"] = swap.get(str(src.get("path") or ""), src.get("path"))

        # 模板的固定配乐不在本机就先下载(锁外;下不下来就按情绪选曲,编译结果里会说明);模板自带的音乐文件不用下
        if self._music_fetch is not None:
            for track in load_music_set(style.root).values():
                if track.file:
                    continue
                try:
                    self._music_fetch(track.id)
                except Exception as exc:  # noqa: BLE001 — a track that can't be fetched only loses its beat grid
                    _logger.warning("[vlog] 模板配乐 %s 下载失败: %s", track.id, exc)

        durations: dict[str, float | None] = {}

        def duration(path: str) -> float | None:
            if path not in durations:
                durations[path] = ffprobe_duration(path) if Path(path).exists() else None
            return durations[path]

        # 用户换成了自己的一首歌:整片卡这首歌的拍(拍点导入时算好了)
        music_override = None
        goal_d = snapshot.get("goal") or {}
        song_path = str(goal_d.get("music_file") or "").strip()
        song = Path(song_path) if song_path else None
        grid_file = song.with_name(f"{song.stem}.grid.json") if song is not None else None
        if song is not None and song.is_file() and grid_file is not None and grid_file.is_file():
            from vlog.rhythm import song_music_set

            music_override = song_music_set(song_path, str(goal_d.get("music_title") or song.stem),
                                            json.loads(grid_file.read_text(encoding="utf-8")))

        t = titles or {}
        build = compile_film(
            snapshot, style, LocalLibraries(Path(app_data_root()), probe=duration), music=music_override,
            titles=FilmTitles(kicker=t.get("kicker", ""), title=t.get("title", ""), sub=t.get("sub", ""),
                              ending_kicker=t.get("ending_kicker", ""), ending_title=t.get("ending_title", "")),
            aspect=aspect,
        )
        return build.to_json()

    # ── 专家 VLOG 剪辑(vlogplan/1):逐句稿 → 模型交意图层方案 → 校验、写成剪辑方案 ──

    def expert_digest(self, project_id: str, *, style_id: str = "hustle") -> dict[str, Any]:
        """给专家看的素材逐句稿 + 风格模板说明 + 方案格式样例。只读。"""
        from vlog.expert_plan import PROFILE, footage_digest, plan_example, template_brief
        from vlog.film_compiler import load_style

        self.ensure_capture_meta(project_id)
        with self._lock:
            snapshot = asdict(self._require(project_id))
        try:
            style = load_style(style_id)
        except (OSError, ValueError) as exc:
            raise ValueError(f"没有这套风格模板:{style_id}") from exc
        dg = footage_digest(snapshot)
        if not dg.lines:
            raise ValueError("素材还没有听写出台词,先跑听写")
        guide_file = style.root / "guide.md"
        guide = guide_file.read_text(encoding="utf-8") if guide_file.is_file() else ""
        return {"profile": PROFILE, "style_id": style_id, "digest": dg.text, "truncated": dg.truncated,
                "template": template_brief(style.spec), "guide": guide, "example": plan_example(style.spec),
                "clips": len(dg.clips), "lines": len(dg.lines), "revision": snapshot.get("updated_at")}

    _MUSIC_EXTS: ClassVar[set[str]] = {".mp3", ".m4a", ".aac", ".wav", ".flac", ".ogg"}

    def import_music(self, project_id: str, source: Path) -> dict[str, Any]:
        """用户换成自己的一首歌:复制进 ``<应用数据>/bgm-library/user/``(按内容身份命名,同一首只存一份),在本机算好拍点
        (``<id>.grid.json``),记到工程目标上。之后出片整片卡这首歌的拍。版权由用户自己负责(界面上写明)。"""
        import hashlib
        import shutil

        from services.app_paths import app_data_root
        from vlog.music_grid import analyze

        src = Path(source)
        if not src.is_file() or src.suffix.lower() not in self._MUSIC_EXTS:
            raise ValueError("请选一个音乐文件(mp3 / m4a / aac / wav / flac / ogg)")
        size = src.stat().st_size
        if size > 80 * 1024 * 1024:
            raise ValueError("这首歌文件太大(超过 80 MB)")
        with self._lock:
            self._require(project_id)
        h = hashlib.sha1(str(size).encode())
        with src.open("rb") as f:
            h.update(f.read(4 << 20))
            if size > 8 << 20:
                f.seek(-(4 << 20), 2)
                h.update(f.read())
        song_id = h.hexdigest()[:16]
        root = Path(app_data_root()) / "bgm-library" / "user"
        root.mkdir(parents=True, exist_ok=True)
        dest = root / f"{song_id}{src.suffix.lower()}"
        grid_file = root / f"{song_id}.grid.json"
        if not dest.is_file():
            tmp = dest.with_suffix(".part")
            shutil.copyfile(src, tmp)
            tmp.replace(dest)
        if not grid_file.is_file():
            grid = analyze(dest)
            if not grid.get("beats") or float(grid.get("bpm") or 0) <= 0:
                raise ValueError("这首歌找不到稳定的节拍,换一首节奏清楚的试试")
            grid_file.write_text(json.dumps(grid, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        grid = json.loads(grid_file.read_text(encoding="utf-8"))
        with self._lock:
            project = self._require(project_id)
            project.goal.music_file = str(dest)
            project.goal.music_title = src.stem[:120]
            project.updated_at = time.time()
            self._persist_locked(project)
        return {"title": src.stem[:120], "bpm": grid.get("bpm"), "duration": grid.get("duration")}

    def clear_music(self, project_id: str) -> VlogProject:
        with self._lock:
            project = self._require(project_id)
            project.goal.music_file = ""
            project.goal.music_title = ""
            project.updated_at = time.time()
            self._persist_locked(project)
            return project

    def ensure_capture_meta(self, project_id: str) -> int:
        """补齐素材的拍摄时间 / 地点(读文件自己的元数据,锁外读、锁内按 id 写回,不碰别的字段)。返回补上的段数。
        读过一次读不出的(如 HEIC)记成 shot_at="-",不再反复读。"""
        from concurrent.futures import ThreadPoolExecutor

        from vlog.media_meta import read_capture_meta

        from services.app_paths import app_data_root
        from vlog.media_meta import HEIC_EXTS, HEIC_OK

        def unread(c: VlogClip) -> bool:
            # 没读过;或读过没读出来的 HEIC(那时还转不了,现在能转了)
            return (not c.shot_at and c.geo is None) or (c.shot_at == "-" and HEIC_OK and Path(c.path).suffix.lower() in HEIC_EXTS)

        with self._lock:
            todo = [(c.id, c.path) for c in self._require(project_id).clips if unread(c)]
        if not todo:
            return 0
        heic_dir = Path(app_data_root()) / "media-cache" / "heic"
        with ThreadPoolExecutor(max_workers=8, thread_name_prefix="vlog-meta") as ex:
            metas = list(ex.map(lambda t: (t[0], read_capture_meta(t[1], heic_dir)), todo))
        with self._lock:
            project = self._require(project_id)
            by_id = {c.id: c for c in project.clips}
            n = 0
            for clip_id, meta in metas:
                clip = by_id.get(clip_id)
                if clip is None or not unread(clip):
                    continue
                clip.shot_at = meta.shot_at or "-"
                clip.geo = [round(x, 6) for x in meta.geo] if meta.geo else None
                n += 1
            if n:
                self._persist_locked(project)
        return n

    # 看画面(C14 motion.vlogsee)的镜头类型和瑕疵代码。「其它」是旧写法,照收。
    _SHOT_TYPES: ClassVar[set[str]] = {"风景空镜", "行进空镜", "人在景中", "人物对话", "自拍", "合影", "动物", "美食", "细节",
                                       "车内", "其他", "其它"}
    _VISUAL_FLAGS: ClassVar[dict[str, str]] = {
        **{k: k for k in ("blur", "shake", "dark", "overexposed", "underexposed", "accidental", "obstructed")},
        "模糊": "blur", "糊": "blur", "抖动": "shake", "晃": "shake", "太暗": "dark", "过暗": "dark", "欠曝": "dark",
        "过曝": "overexposed", "误拍": "accidental", "遮挡": "obstructed",
    }
    # 拼图取帧的位置(C14 §1):视频在时长的 15% / 50% / 85%,照片只有一帧。
    SEE_FRAME_AT: ClassVar[tuple[float, ...]] = (0.15, 0.5, 0.85)

    def apply_visuals(self, project_id: str, visuals: dict[str, Any]) -> dict[str, Any]:
        """写回「看画面」的结果(每段素材一份:画面摘要、镜头类型、主体、瑕疵、最好看的一帧、好看程度 1–5)。
        由谁看(MotionGit motion.vlogsee / 应用自己的视觉分析)不管,这里只校验形状、按素材编号写到 clip.visual。
        ``best``(第几帧,1–3)按 :attr:`SEE_FRAME_AT` 换成时刻;直接给了 ``best_t``(秒)就用它。"""
        from vlog.expert_plan import STILL_EXTS

        with self._lock:
            project = self._require(project_id)
            by_id = {c.id.upper(): c for c in project.clips}
            applied, unknown = 0, list[str]()
            for clip_id, raw in visuals.items():
                clip = by_id.get(str(clip_id).strip().upper())
                v = as_obj(raw)
                if clip is None or not v:
                    unknown.append(str(clip_id))
                    continue
                shot = str(v.get("shot") or v.get("shot_type") or "").strip()
                appeal = v.get("appeal")
                best_t, best = v.get("best_t"), v.get("best")
                if not isinstance(best_t, (int, float)) and isinstance(best, int) and 1 <= best <= len(self.SEE_FRAME_AT):
                    still = Path(clip.path).suffix.lower().lstrip(".") in STILL_EXTS
                    best_t = 0.0 if still else max(0.0, float(clip.duration_s or 0)) * self.SEE_FRAME_AT[best - 1]
                flags = [self._VISUAL_FLAGS.get(str(x).strip()) for x in as_list(v.get("flags") or v.get("quality_flags"))]
                clip.visual = VlogVisualProfile(
                    shot_type=shot if shot in self._SHOT_TYPES else (shot[:12] if shot else ""),
                    subjects=[str(x).strip()[:12] for x in as_list(v.get("subjects")) if isinstance(x, str) and x.strip()][:6],
                    quality_flags=list(dict.fromkeys(f for f in flags if f)),
                    highlight_ts=[round(float(best_t), 2)] if isinstance(best_t, (int, float)) and best_t >= 0 else [],
                    visual_summary=str(v.get("summary") or v.get("visual_summary") or "").strip()[:40],
                    analyzed_at=time.time(),
                    appeal=int(appeal) if isinstance(appeal, int) and 1 <= appeal <= 5 else 0,
                )
                applied += 1
            if applied:
                project.updated_at = time.time()
                self._persist_locked(project)
        return {"applied": applied, "unknown": unknown[:20]}

    # ── 看画面(C14 motion.vlogsee):本机抽帧拼图;上传与否由用户每次确认,上传在 Electron 主进程 ──

    @staticmethod
    def _seen(clip: VlogClip) -> bool:
        v = clip.visual
        return v is not None and bool(v.visual_summary or v.appeal)

    def expert_see_plan(self, project_id: str) -> dict[str, Any]:
        """还没看过画面的素材,排成「单 → 张 → [{id, frames}]」(报价只发这个结构,不含图片)。
        跳过:看过的、筛选排除的、文件不在的、编不进片子的格式。按拍摄时刻排,相邻的同场景镜头在一张图里好比较。"""
        from vlog.expert_plan import USABLE_EXTS, STILL_EXTS, _shot_key
        from vlog.see_sheets import plan_orders

        self.ensure_capture_meta(project_id)
        with self._lock:
            snapshot = asdict(self._require(project_id))
            clips = list(self._require(project_id).clips)
        todo: list[tuple[str, str, int, bool]] = []
        for clip, raw in zip(clips, snapshot["clips"], strict=True):
            ext = Path(clip.path).suffix.lower().lstrip(".")
            if self._seen(clip) or ext not in USABLE_EXTS or not Path(clip.path).is_file():
                continue
            if clip.triage is not None and clip.triage.decision == "exclude":
                continue
            # 竖拍格子要更高（每格 ≥160 px 宽），一张装得少：按画面横竖排张。照片读不到尺寸时按竖拍算
            turned = (clip.rotation or 0) % 180 == 90
            w, h = (clip.height, clip.width) if turned else (clip.width, clip.height)
            portrait = not (w and h and w > h)
            todo.append((_shot_key(raw), clip.id, 1 if ext in STILL_EXTS else 3, portrait))
        todo.sort()
        orders = plan_orders([(cid, n, portrait) for _, cid, n, portrait in todo])
        return {"orders": [{"sheets": [{"clips": sheet} for sheet in order]} for order in orders],
                "clips": len(todo), "sheets": sum(len(o) for o in orders)}

    def expert_see_sheets(self, project_id: str, sheets: list[dict[str, Any]]) -> dict[str, Any]:
        """按给定结构(``[{clips:[{id, frames}]}]``,来自 :meth:`expert_see_plan`)抽帧拼图,返回每张的 JPEG(base64)。
        结构原样保持:抽不出的帧画灰格,不认识的编号报错(报价时说好的结构不能变)。抽帧在锁外、并行。"""
        import base64
        from concurrent.futures import ThreadPoolExecutor

        from services.app_paths import app_data_root
        from vlog.expert_plan import STILL_EXTS
        from vlog.media_meta import HEIC_EXTS, still_proxy
        from vlog.see_sheets import CLIPS_PER_SHEET, SeeClip, build_sheet, frame_times

        if not 1 <= len(sheets) <= 16:
            raise ValueError("一次拼 1–16 张图")
        with self._lock:
            by_id = {c.id: c for c in self._require(project_id).clips}
        wanted: list[list[tuple[str, int]]] = []
        for sheet in sheets:
            rows = as_list(as_obj(sheet).get("clips"))
            if not 1 <= len(rows) <= CLIPS_PER_SHEET:
                raise ValueError(f"每张图放 1–{CLIPS_PER_SHEET} 段素材")
            pairs: list[tuple[str, int]] = []
            for row in rows:
                cid, n = str(as_obj(row).get("id") or ""), as_obj(row).get("frames")
                if cid not in by_id:
                    raise ValueError(f"工程里没有素材 {cid}")
                if not isinstance(n, int) or not 1 <= n <= 3:
                    raise ValueError("每段 1–3 帧")
                pairs.append((cid, n))
            wanted.append(pairs)
        import tempfile

        (self._project_dir(project_id) / "see_frames").mkdir(parents=True, exist_ok=True)
        work = Path(tempfile.mkdtemp(prefix="sheet-", dir=self._project_dir(project_id) / "see_frames"))
        heic_dir = Path(app_data_root()) / "media-cache" / "heic"

        def frames_of(cid: str, n: int) -> SeeClip:
            clip = by_id[cid]
            media = Path(clip.path)
            ext = media.suffix.lower().lstrip(".")
            if ext in STILL_EXTS:
                still = still_proxy(media, heic_dir) if media.suffix.lower() in HEIC_EXTS else media
                return SeeClip(cid, tuple([still if still and still.is_file() else None] * n))
            out: list[Path | None] = []
            for i, t in enumerate(frame_times(clip.duration_s, still=False)[:n], start=1):
                dest = work / f"{cid}_{i}.jpg"
                try:
                    if self._frame_extractor is None:
                        raise RuntimeError("没有抽帧工具")
                    self._frame_extractor(media, int(round(t * 1000)), dest)
                    out.append(dest if dest.is_file() and dest.stat().st_size > 0 else None)
                except Exception as exc:  # noqa: BLE001 — 抽不出就画灰格,结构不变
                    _logger.debug("[vlog-see] %s frame %s failed: %s", cid, i, exc)
                    out.append(None)
            return SeeClip(cid, tuple(out))

        try:
            with ThreadPoolExecutor(max_workers=6, thread_name_prefix="vlog-see") as pool:
                built = [list(pool.map(lambda pair: frames_of(*pair), pairs)) for pairs in wanted]
            images = [build_sheet(clips) for clips in built]
        finally:
            shutil.rmtree(work, ignore_errors=True)
        return {"sheets": [{"image_b64": base64.b64encode(jpeg).decode("ascii"),
                            "clips": [{"id": cid, "frames": n} for cid, n in pairs]}
                           for jpeg, pairs in zip(images, wanted, strict=True)]}

    def expert_apply_plan(self, project_id: str, plan: Any, *, style_id: str = "hustle", apply: bool = True,
                          revision: float | None = None) -> dict[str, Any]:
        """校验专家交回的方案;``apply`` 时把筛选结论和剪辑方案写进工程(留一份方案历史)。
        逐句稿按锁内快照现算;写回前核对工程没被别人改过(``revision`` = 读逐句稿时的 updated_at)。"""
        from vlog.expert_plan import check_plan, footage_digest

        with self._lock:
            project = self._require(project_id)
            snapshot = asdict(project)
        if revision is not None and abs(float(snapshot.get("updated_at") or 0) - float(revision)) > 1e-6:
            raise ValueError("素材在专家读完之后又变了,请重新读逐句稿")
        dg = footage_digest(snapshot, include_excluded=True)
        goal = as_obj(snapshot.get("goal"))
        lo, hi = goal.get("target_length_s_min"), goal.get("target_length_s_max")
        chk = check_plan(plan, dg, target_s=(float(lo), float(hi)) if lo and hi else None)
        out: dict[str, Any] = {
            "ok": chk.ok, "errors": chk.errors[:40], "warnings": chk.warnings[:40], "estimate_s": chk.estimate_s,
            "title": chk.title, "screen": {"keep": sum(1 for _, v, _ in chk.screen if v == "keep"),
                                           "exclude": sum(1 for _, v, _ in chk.screen if v == "exclude")},
            "scenes": [{"id": sc["id"], "label": sc["label_zh"], "section": sc["section"], "ranges": len(sc["ranges"]),
                        "punch": len(sc["overlays"])} for sc in chk.scenes],
            "applied": False,
        }
        if not chk.ok or not apply:
            return out
        with self._lock:
            project = self._require(project_id)
            if abs(project.updated_at - float(snapshot.get("updated_at") or 0)) > 1e-6:
                raise ValueError("工程刚被改过,请重新读逐句稿后再交方案")
            # 撤销用(AR-11 方案 A):写入前整份工程存一份;撤销时只要之后没人再改过就整份换回
            before_apply = asdict(project)
            by_id = {c.id: c for c in project.clips}
            for clip_id, decision, reason in chk.screen:
                clip = by_id.get(clip_id)
                if clip is None:
                    continue
                if clip.triage is None:
                    clip.triage = VlogTriage()
                clip.triage.decision = decision
                clip.triage.decided_by = "expert"
                if reason:
                    clip.triage.reasons = [reason]
            for clip_id, index, text in chk.translations:
                clip = by_id.get(clip_id)
                if clip is not None and 0 <= index < len(clip.phrases):
                    phrase = clip.phrases[index]
                    if (phrase.language or "").split("-")[0].lower() != (project.goal.primary_language or "zh").split("-")[0].lower():
                        phrase.translation = text
            # 听写错字:专家给的原话写进 corrected(字幕用它;text 仍是听写原样)
            for clip_id, index, text in chk.fixes:
                clip = by_id.get(clip_id)
                if clip is not None and 0 <= index < len(clip.phrases):
                    clip.phrases[index].corrected = text
            raw = asdict(project)
            raw["edl"] = {
                "version": 3, "generated_at": int(time.time()), "goal": raw.get("goal") or {},
                "sources": chk.sources, "scenes": chk.scenes, "style_id": style_id, "title": chk.title,
            }
            project.edl = _hydrate_project(raw).edl
            if project.edl is not None:
                project.exported_markdown = edl_to_markdown(project.edl)
                project.exported_markdown_at = time.time()
            project.updated_at = time.time()
            self._persist_locked(project)
            self._snapshot_plan_history(project)
            out["undo_token"] = self._save_expert_undo(project, before_apply)
        out["applied"] = True
        return out

    def _expert_undo_dir(self, project_id: str) -> Path:
        d = self._project_dir(project_id) / "expert_undo"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _save_expert_undo(self, project: VlogProject, before: dict[str, Any]) -> str:
        """写入方案前的整份工程 + 写入后的时间戳;最多留最近 10 份。"""
        token = uuid.uuid4().hex[:16]
        d = self._expert_undo_dir(project.project_id)
        (d / f"{token}.json").write_text(json.dumps({"after_updated_at": project.updated_at, "project": before}, ensure_ascii=False))
        for old in sorted(d.glob("*.json"), key=lambda f: f.stat().st_mtime)[:-10]:
            old.unlink(missing_ok=True)
        return token

    def expert_undo_plan(self, project_id: str, token: str) -> dict[str, Any]:
        """撤销一次 apply:写入之后工程没再被改过才整份换回写入前的样子(筛选结论、翻译、错字更正、剪辑方案)。"""
        if not re.fullmatch(r"[0-9a-f]{16}", token or ""):
            raise ValueError("撤销凭据无效")
        f = self._expert_undo_dir(project_id) / f"{token}.json"
        if not f.is_file():
            raise ValueError("这次方案已经撤销过,或撤销记录已过期")
        saved = json.loads(f.read_text())
        with self._lock:
            project = self._require(project_id)
            if abs(project.updated_at - float(saved.get("after_updated_at") or 0)) > 1e-6:
                raise ValueError("方案写入之后工程又被改过,不能撤销(以免覆盖之后的修改)")
            restored = _hydrate_project(saved["project"])
            restored.updated_at = time.time()
            self._projects[project_id] = restored
            self._persist_locked(restored)
            self._snapshot_plan_history(restored)
        f.unlink(missing_ok=True)
        return {"ok": True, "undone": True, "updated_at": restored.updated_at}

    def share_script(self, project_id: str) -> VlogProject:
        """分享剪辑脚本：render the EDL → standalone HTML → upload to the public
        host (adudir.com) → record the public URL on the project.

        The link is PUBLIC — the frontend warns the user about privacy. Re-
        sharing replaces the previous link (revoking the old token first so a
        leaked URL stops working). Raises ValueError (no EDL) / RuntimeError
        (sharing disabled) / ShareError (upload failed)."""
        if self._share_service is None:
            raise RuntimeError("分享服务未配置（请登录后重试）")
        with self._lock:
            project = self._require(project_id)
            if project.edl is None:
                raise ValueError("no EDL yet — run /plan first")
            edl = project.edl
            clips = list(project.clips)  # for the b-roll library section
            old_token = project.share_token
            label = time.strftime("%Y-%m-%d %H:%M")
        # Render + upload OUTSIDE the lock (network IO).
        html = edl_to_share_html(edl, clips=clips, generated_label=label)
        title = edl.goal.theme or "VLOG 剪辑脚本"
        # Best-effort revoke the previous link so it stops resolving.
        if old_token:
            try:
                self._share_service.revoke_share(old_token)
            except ShareError as exc:
                _logger.warning("[vlog] revoke old share %s failed: %s", old_token, exc)
        result = self._share_service.create_html_share(
            html=html, title=title, kind="vlog-script", project_id=project_id,
        )
        with self._lock:
            proj = self._projects.get(project_id) or project
            proj.share_url = result.url
            proj.share_token = result.token
            proj.shared_at = time.time()
            proj.updated_at = time.time()
            self._persist_locked(proj)
            return proj

    def revoke_script_share(self, project_id: str) -> VlogProject:
        """Revoke the project's public share link (the URL stops resolving)."""
        with self._lock:
            project = self._require(project_id)
            token = project.share_token
        if token and self._share_service is not None:
            try:
                self._share_service.revoke_share(token)
            except ShareError as exc:
                _logger.warning("[vlog] revoke share %s failed: %s", token, exc)
        with self._lock:
            project = self._require(project_id)
            project.share_url = None
            project.share_token = None
            project.shared_at = None
            project.updated_at = time.time()
            self._persist_locked(project)
            return project


    def cleanup(self, project_id: str) -> None:
        """Remove the on-disk project directory + drop from memory."""
        with self._lock:
            self._projects.pop(project_id, None)
            d = self._project_dir(project_id)
            if d.exists():
                shutil.rmtree(d, ignore_errors=True)

    def cancel_planning(
        self,
        project_id: str,
        *,
        run_id: str | None = None,
        attempt_id: str | None = None,
    ) -> VlogProject:
        """Revoke a planning worker's write lease.

        Python threads cannot safely be force-killed while inside a vendor
        call. Cancellation is therefore cooperative: the current ids remain
        visible with ``status=canceled`` and every later callback is rejected
        by the ownership guard.
        """
        with self._lock:
            project = self._require(project_id)
            current_run = project.planning_run_id
            current_attempt = project.planning_attempt_id
            if not current_run or not current_attempt:
                raise ValueError("no planning attempt to cancel")
            if run_id and run_id != current_run:
                raise RuntimeError("planning run no longer current")
            if attempt_id and attempt_id != current_attempt:
                raise RuntimeError("planning attempt no longer current")
            if project.planning_attempt_status != "running":
                return project
            project.planning_attempt_status = "canceled"
            project.planning_attempt_stage = "canceled"
            project.planning_attempt_error = None
            project.planning_attempt_finished_at = time.time()
            self._set_stage(project, "idle")
            self._persist_locked(project)
            return project

    # ── Internals ─────────────────────────────────────────────────────────

    def _require(self, project_id: str) -> VlogProject:
        self._refresh_demo_cache(project_id)
        if project_id in self._projects:
            return self._projects[project_id]
        loaded = self._load_from_disk(project_id)
        if loaded is None:
            raise KeyError(f"vlog project not found: {project_id}")
        self._projects[project_id] = loaded
        return loaded

    @staticmethod
    def _eligible_clips(project: VlogProject) -> list[VlogClip]:
        """Clips the plan-stage agents may use.

        ``phrases OR visual`` — silent clips with a P0-V visual profile
        ARE plannable (they enter the EDL pool as BROLL entries). The old
        ``and c.phrases`` filter silently dropped every silent clip
        before run_edl ever saw it, which defeated the visual layer in
        the real /plan path (only direct run_edl tests exercised it).
        Triage-excluded clips never reach the agents."""
        return [
            c for c in project.clips
            if c.status == "ready" and not is_excluded(c)
            and (c.phrases or c.visual is not None)
        ]

    def _set_stage(self, project: VlogProject, stage: str, *, error: str | None = None) -> None:
        project.pipeline_stage = stage
        project.pipeline_error = error
        if stage in ("triaging", "transcribing", "analyzing", "planning", "auditing", "alt_cutting"):
            project.pipeline_started_at = time.time()
        else:
            project.pipeline_started_at = None
            # Returning to a terminal/idle stage → clear any plan sub-stage.
            # The frontend's "阶段 N/4" phase chips key off plan_progress_stage
            # being truthy, INDEPENDENT of pipeline_stage — so an interrupted
            # plan (LLM error / killed mid-skeleton) that left this set to
            # "skeleton" makes the UI show "still planning" forever even though
            # pipeline_stage is idle (2026-06-12 user report: stuck at 3/4).
            project.plan_progress_stage = None
            project.plan_progress_current = 0
            project.plan_progress_total = 0
        project.updated_at = time.time()

    @staticmethod
    def _planning_attempt_owned(
        project: VlogProject, run_id: str, attempt_id: str,
    ) -> bool:
        """True only for the single planning writer currently allowed.

        Callers hold ``self._lock``. Checking status as well as both ids is
        important: cancellation keeps the ids for observability, but revokes
        the worker's permission to publish a late callback.
        """
        return (
            project.planning_run_id == run_id
            and project.planning_attempt_id == attempt_id
            and project.planning_attempt_status == "running"
        )

    def _start_planning_attempt_locked(
        self,
        project: VlogProject,
        *,
        stage: str,
        run_id: str | None = None,
        attempt_id: str | None = None,
    ) -> tuple[str, str]:
        """Mint an ownership token, superseding any still-running attempt."""
        previous = project.planning_attempt_id
        if previous and project.planning_attempt_status == "running":
            project.planning_superseded_attempt_ids.append(previous)
            project.planning_superseded_attempt_ids = (
                project.planning_superseded_attempt_ids[-20:]
            )
        now = time.time()
        run_id = run_id or uuid.uuid4().hex
        attempt_id = attempt_id or uuid.uuid4().hex
        project.planning_run_id = run_id
        project.planning_attempt_id = attempt_id
        project.planning_attempt_stage = stage
        project.planning_attempt_status = "running"
        project.planning_attempt_error = None
        project.planning_attempt_started_at = now
        project.planning_attempt_finished_at = None
        project.planning_attempt_completed_stages = []
        return run_id, attempt_id

    def _advance_planning_attempt_locked(
        self,
        project: VlogProject,
        run_id: str,
        attempt_id: str,
        *,
        stage: str,
        completed: str | None = None,
    ) -> bool:
        if not self._planning_attempt_owned(project, run_id, attempt_id):
            return False
        if completed and completed not in project.planning_attempt_completed_stages:
            project.planning_attempt_completed_stages.append(completed)
        project.planning_attempt_stage = stage
        project.updated_at = time.time()
        return True

    def _finish_planning_attempt_locked(
        self,
        project: VlogProject,
        run_id: str,
        attempt_id: str,
        *,
        status: str,
        error: str | None = None,
        completed: str | None = None,
    ) -> bool:
        if not self._planning_attempt_owned(project, run_id, attempt_id):
            return False
        if completed and completed not in project.planning_attempt_completed_stages:
            project.planning_attempt_completed_stages.append(completed)
        project.planning_attempt_status = status
        project.planning_attempt_error = error
        project.planning_attempt_finished_at = time.time()
        project.updated_at = time.time()
        return True

    def _allocate_clip_id(self, project: VlogProject) -> str:
        existing = {c.id for c in project.clips}
        i = len(project.clips) + 1
        while True:
            cid = f"C{i:04d}"
            if cid not in existing:
                return cid
            i += 1

    def _persist_locked(self, project: VlogProject) -> None:
        """Write project.json. Caller must hold ``self._lock``."""
        if is_demo_project(project.project_id):
            demo = self._refresh_demo_cache(project.project_id)
            if demo is None or demo[1] == "preview" or self._projects.get(project.project_id) is not project:
                self._projects.pop(project.project_id, None)
                from _routes._errors import HTTPError
                raise HTTPError(409, "请先建立自己的样例副本再修改；阶段数据未覆盖。")
        path = self._project_json(project.project_id)
        try:
            atomic_write_text(
                path, json.dumps(asdict(project), ensure_ascii=False, indent=2),
            )
        except OSError as exc:
            _logger.warning("vlog persist failed for %s: %s", project.project_id, exc)
            return
        if self._project_persisted is not None:
            try:
                self._project_persisted(project)
            except Exception:  # noqa: BLE001 - projection must not break VLOG persistence
                _logger.warning(
                    "vlog production projection failed for %s",
                    project.project_id,
                    exc_info=True,
                )

    def _load_from_disk(self, project_id: str) -> VlogProject | None:
        path = self._project_json(project_id)
        if not path.is_file():
            return None
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            if is_demo_project(project_id):
                from _routes._errors import HTTPError
                raise HTTPError(409, "样例阶段数据损坏，未创建空工程。") from exc
            _logger.warning("vlog load failed for %s: %s", project_id, exc)
            return None
        # PURE load — read JSON + hydrate (+ in-memory crash recovery in
        # _hydrate_project). NO side effects (no ffmpeg / thumbnail work):
        # Home's project list + status badges load EVERY disk project through
        # here, so anything heavy here runs for projects the user never opens
        # (2026-06-13 user report). Thumbnail backfill is lazy — see
        # ``_ensure_thumbnails_backfill``, called only when a project is
        # actually opened.
        if is_demo_project(project_id) and (not isinstance(raw, dict) or raw.get("project_id") != project_id):
            from _routes._errors import HTTPError
            raise HTTPError(409, "样例阶段数据身份不匹配。")
        return _hydrate_project(raw)

    # Per-clip thumbnail regen attempts (``<pid>:<clip_id>`` → monotonic ts).
    # Backoff so a still-missing clip RETRIES on a later open (e.g. the user
    # plugged the external drive back in) instead of being permanently
    # blocked by a once-per-project gate — but not on every 1.5s poll.
    _THUMB_RETRY_S = 30.0

    def _ensure_thumbnails_backfill(self, project: VlogProject) -> None:
        """Make sure each clip has a thumbnail — **only when a project is
        actually opened**; per-clip with backoff so failed ones self-heal.

        Decision per clip (regeneration is the LAST resort):
          1. ``thumbnail_path`` set AND the file exists → nothing to do.
          2. file exists at ``<project>/vlog/thumbnails/<id>.jpg`` but the
             path field wasn't persisted → ADOPT it (no ffmpeg).
          3. no thumb file AND source reachable AND not attempted recently
             → regenerate (records an attempt timestamp).
          4. no thumb file AND source unreachable (drive unmounted) → skip.

        Per-clip backoff (not once-per-project) means a clip that failed
        because the external drive was unplugged regenerates on the next
        open once the drive is back — without re-spamming ffmpeg on every
        poll (2026-06-13 user report: IMG_4699.MOV had no cover)."""
        pid = project.project_id
        thumb_dir = self._project_dir(pid) / "thumbnails"
        adopted = False
        to_generate: list[VlogClip] = []
        now = time.monotonic()
        for c in project.clips:
            if Path(c.path).suffix.lower() in self._IMAGE_EXTS:
                continue  # stills use the source file directly as thumb
            # ① already wired + present
            if c.thumbnail_path and Path(c.thumbnail_path).is_file():
                continue
            # ② file is on disk at the deterministic path → adopt, don't render
            conv = thumb_dir / f"{c.id}.jpg"
            if conv.is_file():
                c.thumbnail_path = str(conv)
                adopted = True
                continue
            # ③ genuinely missing — regenerate if source reachable + not just tried
            if not Path(c.path).is_file():
                continue  # ④ source unreachable — skip silently
            key = f"{pid}:{c.id}"
            last = self._thumb_attempts.get(key, 0.0)
            if last and (now - last) < self._THUMB_RETRY_S:
                continue  # tried very recently — let it finish / back off
            self._thumb_attempts[key] = now
            to_generate.append(c)
        if adopted:
            with self._lock:
                self._persist_locked(project)
        for c in to_generate:
            self._generate_thumbnail_async(pid, c.id, Path(c.path))


# ── Hydration ────────────────────────────────────────────────────────────


# Async pipeline stages that, if persisted while the driving thread was
# alive, are stale after a process restart (the thread is gone). On load we
# reset them to "idle" so the user can simply re-trigger. Shared by
# ``_hydrate_project`` (full load) and ``VlogHandler._disk_project_summary``
# (Home list light path) so both report the SAME recovered stage.
_VLOG_STALE_ASYNC_STAGES = frozenset({
    "triaging", "transcribing", "analyzing", "planning",
    "auditing", "alt_cutting",
})


def _hydrate_project(raw: dict[str, Any]) -> VlogProject:
    """Rebuild a VlogProject from its persisted JSON dict.

    Dataclasses ``asdict`` is lossy (no class identity on the way back), so
    we walk the structure and re-instantiate. Defensive against missing keys
    — older project.json blobs upgrade silently when new fields are added.
    """
    from state.vlog_state import (
        VlogAltCut, VlogAuditRevision, VlogCharacterArc, VlogCleanupEntry,
        VlogClip, VlogEDL, VlogFactualCorrection, VlogGoal, VlogMusicCue,
        VlogOverlay, VlogPhrase, VlogRange, VlogScene, VlogSkeletonBlock,
        VlogSourceSummary,
    )

    def hydrate_phrase(d: dict[str, Any]) -> VlogPhrase:
        # Read both ``translation`` (new) and ``translation_zh`` (legacy).
        # New writes only use ``translation``; old project.json files
        # store the value under ``translation_zh`` which we copy forward.
        translation = d.get("translation") if isinstance(d.get("translation"), str) else None
        legacy_zh = d.get("translation_zh") if isinstance(d.get("translation_zh"), str) else None
        # V3.5 — word-level timestamps preserved on disk. Older project.json
        # files have no "words" key; default to empty list.
        words_raw = as_list(d.get("words"))
        words: list[VlogWord] = []
        for raw_w in words_raw:
            if not isinstance(raw_w, dict):
                continue
            w = as_obj(raw_w)
            words.append(VlogWord(
                start=float(w.get("start", 0.0)),  # type: ignore[arg-type]
                end=float(w.get("end", 0.0)),  # type: ignore[arg-type]
                text=str(w.get("text", "")),
                speaker=as_str(w.get("speaker")) if isinstance(w.get("speaker"), str) else None,
            ))
        return VlogPhrase(
            start=float(d.get("start", 0.0)),
            end=float(d.get("end", 0.0)),
            speaker=str(d.get("speaker", "S0")),
            text=str(d.get("text", "")),
            language=d.get("language") if isinstance(d.get("language"), str) else None,
            translation=translation or legacy_zh,
            translation_zh=legacy_zh,
            corrected=d.get("corrected") if isinstance(d.get("corrected"), str) and d.get("corrected") else None,
            gem_score=d.get("gem_score") if isinstance(d.get("gem_score"), int) else None,
            beat_hint=d.get("beat_hint") if isinstance(d.get("beat_hint"), str) else None,
            narrative_role=d.get("narrative_role") if isinstance(d.get("narrative_role"), str) else None,
            cleanup_directive=d.get("cleanup_directive") if isinstance(d.get("cleanup_directive"), str) else None,
            audio_event=d.get("audio_event") if isinstance(d.get("audio_event"), str) else None,
            insight=d.get("insight") if isinstance(d.get("insight"), str) else None,
            user_override_gem_score=d.get("user_override_gem_score") if isinstance(d.get("user_override_gem_score"), int) else None,
            user_override_role=d.get("user_override_role") if isinstance(d.get("user_override_role"), str) else None,
            user_override_cleanup=d.get("user_override_cleanup") if isinstance(d.get("user_override_cleanup"), str) else None,
            user_override_note=d.get("user_override_note") if isinstance(d.get("user_override_note"), str) else None,
            words=words,
        )

    def hydrate_clip(d: dict[str, Any]) -> VlogClip:
        rotation_raw = d.get("rotation")
        rotation = int(rotation_raw) % 360 if isinstance(rotation_raw, int) else 0
        return VlogClip(
            id=str(d["id"]),
            path=str(d.get("path", "")),
            label=str(d.get("label", "")),
            kind=str(d.get("kind", "main")),
            duration_s=float(d.get("duration_s", 0.0)),
            fps=float(d.get("fps", 0.0)),
            width=int(d.get("width", 0)),
            height=int(d.get("height", 0)),
            has_audio=bool(d.get("has_audio", True)),
            added_at=int(d.get("added_at", 0)),
            status=str(d.get("status", "pending")),
            error_message=d.get("error_message") if isinstance(d.get("error_message"), str) else None,
            num_speakers=d.get("num_speakers") if isinstance(d.get("num_speakers"), int) else None,
            transcript_cache_path=d.get("transcript_cache_path") if isinstance(d.get("transcript_cache_path"), str) else None,
            phrases=[hydrate_phrase(as_obj(p)) for p in as_list(d.get("phrases")) if isinstance(p, dict)],
            pre_scan_notes=[str(s) for s in d.get("pre_scan_notes", []) if isinstance(s, str)],
            rotation=rotation,
            thumbnail_path=d.get("thumbnail_path") if isinstance(d.get("thumbnail_path"), str) else None,
            source_mtime=float(d.get("source_mtime", 0.0)) if isinstance(d.get("source_mtime"), (int, float)) else 0.0,
            visual=hydrate_visual(d.get("visual")),
            triage=hydrate_triage(d.get("triage")),
            shot_at=str(d.get("shot_at") or ""),
            geo=[float(x) for x in d["geo"]][:3] if isinstance(d.get("geo"), list) and all(isinstance(x, (int, float)) for x in d["geo"]) and len(d["geo"]) >= 2 else None,
        )

    def hydrate_triage(raw_t: Any) -> VlogTriage | None:
        # Same Any-subscript pattern as hydrate_visual — bad shapes → None.
        if not raw_t:
            return None
        d: dict[str, Any]
        try:
            d = {str(k): raw_t[k] for k in raw_t}
        except (TypeError, KeyError):
            return None
        decision = str(d.get("decision", "keep"))
        return VlogTriage(
            decision=decision if decision in ("keep", "exclude") else "keep",
            decided_by=str(d.get("decided_by", "")),
            reasons=[str(x) for x in d.get("reasons", []) if isinstance(x, str)],
            dup_group=str(d.get("dup_group", "")),
            skip_asr=bool(d.get("skip_asr", False)),
            phash=str(d.get("phash", "")),
            triaged_at=float(d.get("triaged_at", 0.0)) if isinstance(d.get("triaged_at"), (int, float)) else 0.0,
        )

    def hydrate_visual(raw_v: Any) -> VlogVisualProfile | None:
        # Any-subscript access (no isinstance narrowing → no Unknown
        # element chasing under strict pyright). Bad shapes → None.
        if not raw_v:
            return None
        d: dict[str, Any]
        try:
            d = {str(k): raw_v[k] for k in raw_v}
        except (TypeError, KeyError):
            return None
        return VlogVisualProfile(
            shot_type=str(d.get("shot_type", "")),
            subjects=[str(x) for x in d.get("subjects", []) if isinstance(x, str)],
            quality_flags=[str(x) for x in d.get("quality_flags", []) if isinstance(x, str)],
            highlight_ts=[float(x) for x in d.get("highlight_ts", []) if isinstance(x, (int, float))],
            visual_summary=str(d.get("visual_summary", "")),
            scene_changes=[float(x) for x in d.get("scene_changes", []) if isinstance(x, (int, float))],
            analyzed_at=float(d.get("analyzed_at", 0.0)) if isinstance(d.get("analyzed_at"), (int, float)) else 0.0,
            file_hash=str(d.get("file_hash", "")),
            appeal=int(d.get("appeal", 0)) if isinstance(d.get("appeal"), int) and 0 <= int(d.get("appeal", 0)) <= 5 else 0,
        )

    def hydrate_goal(raw_d: Any) -> VlogGoal:
        g = VlogGoal()
        if not isinstance(raw_d, dict):
            return g
        d = as_obj(raw_d)
        g.theme = str(d.get("theme", ""))
        g.tone = str(d.get("tone", ""))
        g.platform = str(d.get("platform", "bilibili"))
        g.aspect = str(d.get("aspect", "16:9"))
        g.target_length_s_min = int(d.get("target_length_s_min", 180))
        g.target_length_s_max = int(d.get("target_length_s_max", 360))
        cast = d.get("cast")
        if isinstance(cast, list):
            g.cast = [as_obj(c) for c in as_list(cast) if isinstance(c, dict)]
        g.must_keep = [str(s) for s in as_list(d.get("must_keep")) if isinstance(s, str)]
        g.must_cut = [str(s) for s in as_list(d.get("must_cut")) if isinstance(s, str)]
        if isinstance(d.get("primary_language"), str) and d["primary_language"].strip():
            g.primary_language = d["primary_language"].strip()
        if isinstance(d.get("asr_engine"), str) and d["asr_engine"].strip():
            g.asr_engine = d["asr_engine"].strip().lower()
        if isinstance(d.get("shoot_date"), str) and d["shoot_date"].strip():
            g.shoot_date = d["shoot_date"].strip()
        if isinstance(d.get("pinned_techniques"), list):
            g.pinned_techniques = [str(t) for t in d["pinned_techniques"] if isinstance(t, str)]
        if isinstance(d.get("banned_techniques"), list):
            g.banned_techniques = [str(t) for t in d["banned_techniques"] if isinstance(t, str)]
        if isinstance(d.get("target_scene_count"), int):
            g.target_scene_count = int(d["target_scene_count"])
        if isinstance(d.get("scene_length_hint"), str):
            g.scene_length_hint = d["scene_length_hint"].strip()
        if isinstance(d.get("template_id"), str):
            g.template_id = d["template_id"].strip()
        g.music_file = str(d.get("music_file") or "")
        g.music_title = str(d.get("music_title") or "")[:120]
        if isinstance(d.get("narrative_mode"), str):
            mode = d["narrative_mode"].strip()
            if mode in ("chronological", "story_arc"):
                g.narrative_mode = mode
        return g

    def hydrate_source(d: dict[str, Any]) -> VlogSourceSummary:
        rot_raw = d.get("rotation")
        rotation = int(rot_raw) % 360 if isinstance(rot_raw, int) else 0
        return VlogSourceSummary(
            id=str(d.get("id", "")),
            path=str(d.get("path", "")),
            label=str(d.get("label", "")),
            kind=str(d.get("kind", "main")),
            duration_s=float(d.get("duration_s", 0.0)),
            fps=float(d.get("fps", 0.0)),
            rotation=rotation,
        )

    def hydrate_range(d: dict[str, Any]) -> VlogRange:
        translation = d.get("quote_translation") if isinstance(d.get("quote_translation"), str) else None
        legacy = d.get("quote_translation_zh") if isinstance(d.get("quote_translation_zh"), str) else None
        return VlogRange(
            source=str(d.get("source", "")),
            start=float(d.get("start", 0.0)),
            end=float(d.get("end", 0.0)),
            role=str(d.get("role", "A_camera")),
            quote_verbatim=str(d.get("quote_verbatim", "")),
            quote_translation=translation or legacy,
            quote_translation_zh=legacy,
            speaker=d.get("speaker") if isinstance(d.get("speaker"), str) else None,
            audio_event=d.get("audio_event") if isinstance(d.get("audio_event"), str) else None,
            gem_score=int(d.get("gem_score", 3)),
            pad_in_ms=d.get("pad_in_ms") if isinstance(d.get("pad_in_ms"), int) else None,
            pad_out_ms=d.get("pad_out_ms") if isinstance(d.get("pad_out_ms"), int) else None,
            reason=str(d.get("reason", "")),
            cleanup_directive=d.get("cleanup_directive") if isinstance(d.get("cleanup_directive"), str) else None,
            visual_note=d.get("visual_note") if isinstance(d.get("visual_note"), str) else None,
            is_killer_line=bool(d.get("is_killer_line", False)),
        )

    def hydrate_overlay(d: dict[str, Any]) -> VlogOverlay:
        return VlogOverlay(
            text=str(d.get("text", "")),
            style=str(d.get("style", "subtitle")),
            start_in_scene_s=float(d.get("start_in_scene_s", 0.0)),
            duration_s=float(d.get("duration_s", 0.0)),
            anchor=d.get("anchor") if isinstance(d.get("anchor"), str) else None,
            source=d.get("source") if isinstance(d.get("source"), str) else None,
            source_time=float(d["source_time"]) if isinstance(d.get("source_time"), (int, float)) else None,
        )

    def hydrate_music(d: dict[str, Any] | None) -> VlogMusicCue | None:
        if not isinstance(d, dict):
            return None
        return VlogMusicCue(
            action=str(d.get("action", "continue")),
            mood=str(d.get("mood", "")),
            start_in_scene_s=float(d.get("start_in_scene_s", 0.0)),
            fade_in_s=d.get("fade_in_s") if isinstance(d.get("fade_in_s"), (int, float)) else None,
            fade_out_s=d.get("fade_out_s") if isinstance(d.get("fade_out_s"), (int, float)) else None,
            asset_path=d.get("asset_path") if isinstance(d.get("asset_path"), str) else None,
        )

    def hydrate_correction(d: dict[str, Any]) -> VlogFactualCorrection:
        return VlogFactualCorrection(
            claim_at_s=float(d.get("claim_at_s", 0.0)),
            issue=str(d.get("issue", "")),
            correction=str(d.get("correction", "")),
            suggest_overlay=bool(d.get("suggest_overlay", True)),
        )

    def hydrate_scene(d: dict[str, Any]) -> VlogScene:
        rng = as_list(d.get("output_range_s")) or [0.0, 0.0]
        scene_tags_raw = d.get("scene_tags")
        scene_tags = (
            [str(t) for t in as_list(scene_tags_raw) if isinstance(t, str) and t.strip()]
            if isinstance(scene_tags_raw, list) else []
        )
        return VlogScene(
            id=str(d.get("id", "")),
            label_zh=str(d.get("label_zh", "")),
            type=str(d.get("type", "talking_head")),
            output_range_s=(float(rng[0]), float(rng[1])),
            ranges=[hydrate_range(as_obj(r)) for r in as_list(d.get("ranges")) if isinstance(r, dict)],
            voiceover_line=d.get("voiceover_line") if isinstance(d.get("voiceover_line"), str) else None,
            overlays=[hydrate_overlay(as_obj(o)) for o in as_list(d.get("overlays")) if isinstance(o, dict)],
            music_cue=hydrate_music(d.get("music_cue")),
            color_grade=d.get("color_grade") if isinstance(d.get("color_grade"), str) else None,
            pace=str(d.get("pace", "medium")),
            notes=d.get("notes") if isinstance(d.get("notes"), str) else None,
            factual_corrections=[
                hydrate_correction(as_obj(c))
                for c in as_list(d.get("factual_corrections")) if isinstance(c, dict)
            ],
            scene_goal=d.get("scene_goal") if isinstance(d.get("scene_goal"), str) else None,
            scene_tags=scene_tags,
            narration_suggestion=d.get("narration_suggestion") if isinstance(d.get("narration_suggestion"), str) else None,
            music_note=d.get("music_note") if isinstance(d.get("music_note"), str) else None,
            subtitle_design_note=d.get("subtitle_design_note") if isinstance(d.get("subtitle_design_note"), str) else None,
            applied_technique_ids=[
                str(t) for t in as_list(d.get("applied_technique_ids"))
                if isinstance(t, str) and t.strip()
            ],
            editor_note=d.get("editor_note") if isinstance(d.get("editor_note"), str) else None,
            section=d.get("section") if isinstance(d.get("section"), str) else None,
            chapter=int(d["chapter"]) if isinstance(d.get("chapter"), int) else None,
            place=str(d["place"])[:16] if isinstance(d.get("place"), str) and d["place"].strip() else None,
            day=int(d["day"]) if isinstance(d.get("day"), int) and 1 <= int(d["day"]) <= 60 else None,
            say=str(d["say"])[:24] if isinstance(d.get("say"), str) and d["say"].strip() else None,
        )

    def hydrate_block(d: dict[str, Any]) -> VlogSkeletonBlock:
        rng = as_list(d.get("output_range_s")) or [0.0, 0.0]
        return VlogSkeletonBlock(
            act=str(d.get("act", "SETUP")),
            label_zh=str(d.get("label_zh", "")),
            output_range_s=(float(rng[0]), float(rng[1])),
            scene_ids=[str(x) for x in as_list(d.get("scene_ids")) if isinstance(x, str)],
        )

    def hydrate_cleanup(d: dict[str, Any]) -> VlogCleanupEntry:
        return VlogCleanupEntry(
            type=str(d.get("type", "added")),
            anchor_source=str(d.get("anchor_source", "")),
            anchor_time_s=float(d.get("anchor_time_s", 0.0)),
            reason=str(d.get("reason", "")),
        )

    def hydrate_arc(d: dict[str, Any]) -> VlogCharacterArc:
        return VlogCharacterArc(
            person=str(d.get("person", "")),
            arc_zh=str(d.get("arc_zh", "")),
            key_scene_ids=[str(x) for x in d.get("key_scene_ids", []) if isinstance(x, str)],
        )

    def hydrate_rev(d: dict[str, Any]) -> VlogAuditRevision:
        def _opt_score(v: Any) -> float | None:
            # Don't accept bool (bool subclasses int); accept numeric only.
            if isinstance(v, bool):
                return None
            return float(v) if isinstance(v, (int, float)) else None
        return VlogAuditRevision(
            version=int(d.get("version", 1)),
            timestamp=int(d.get("timestamp", 0)),
            summary=str(d.get("summary", "")),
            additions=[str(s) for s in d.get("additions", []) if isinstance(s, str)],
            removals=[str(s) for s in d.get("removals", []) if isinstance(s, str)],
            arc_changes=[str(s) for s in d.get("arc_changes", []) if isinstance(s, str)],
            # V3.5 — 3-axis rubric (None on pre-V3.5 entries; UI can detect
            # missing scores and hide the badge gracefully).
            review_score_semantic=_opt_score(d.get("review_score_semantic")),
            review_score_temporal=_opt_score(d.get("review_score_temporal")),
            review_score_perceptual=_opt_score(d.get("review_score_perceptual")),
            review_axis_issues=[
                str(s) for s in d.get("review_axis_issues", []) if isinstance(s, str)
            ],
        )

    def hydrate_alt(d: dict[str, Any]) -> VlogAltCut:
        a = VlogAltCut(
            id=str(d.get("id", f"alt_{uuid.uuid4().hex[:8]}")),
            label_zh=str(d.get("label_zh", "")),
            pitch=str(d.get("pitch", "")),
            target_platform=str(d.get("target_platform", "bilibili")),
            target_aspect=str(d.get("target_aspect", "16:9")),
            target_length_s=int(d.get("target_length_s", 60)),
            workload_est=str(d.get("workload_est", "medium")),
            goal=hydrate_goal(d.get("goal") or {}),
            sources={str(k): hydrate_source(as_obj(v)) for k, v in as_obj(d.get("sources")).items() if isinstance(v, dict)},
            skeleton=[hydrate_block(as_obj(b)) for b in as_list(d.get("skeleton")) if isinstance(b, dict)],
            scenes=[hydrate_scene(as_obj(s)) for s in as_list(d.get("scenes")) if isinstance(s, dict)],
            cleanup_log=[hydrate_cleanup(as_obj(c)) for c in as_list(d.get("cleanup_log")) if isinstance(c, dict)],
            character_arcs=[hydrate_arc(as_obj(a)) for a in as_list(d.get("character_arcs")) if isinstance(a, dict)],
            subtitles_master_srt_path=d.get("subtitles_master_srt_path") if isinstance(d.get("subtitles_master_srt_path"), str) else None,
            subtitles_style=str(d.get("subtitles_style", "natural_sentence")),
            subtitles_burn_in=bool(d.get("subtitles_burn_in", False)),
        )
        return a

    def hydrate_phrase_ref(d: dict[str, Any]) -> Any:
        from state.vlog_state import VlogPhraseRef as _SR
        return _SR(
            clip_id=str(d.get("clip_id", "")),
            phrase_index=int(d.get("phrase_index", 0)) if isinstance(d.get("phrase_index"), int) else 0,
            quote_excerpt=str(d.get("quote_excerpt", "")),
            reason_zh=str(d.get("reason_zh", "")),
        )

    def hydrate_key_thread(d: dict[str, Any]) -> Any:
        from state.vlog_state import VlogKeyThread as _SK
        return _SK(
            label_zh=str(d.get("label_zh", "")),
            summary_zh=str(d.get("summary_zh", "")),
            phrase_refs=[str(x) for x in as_list(d.get("phrase_refs")) if isinstance(x, str)],
        )

    def hydrate_insight(d: dict[str, Any] | None) -> Any | None:
        if not isinstance(d, dict):
            return None
        from state.vlog_state import VlogInsight as _VI
        return _VI(
            summary_zh=str(d.get("summary_zh", "")),
            narrative_strategy=str(d.get("narrative_strategy", "")),
            emotional_core_top3=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("emotional_core_top3")) if isinstance(r, dict)],
            hidden_punchlines=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("hidden_punchlines")) if isinstance(r, dict)],
            cleanup_concrete=[str(s) for s in as_list(d.get("cleanup_concrete")) if isinstance(s, str)],
            character_arcs=[hydrate_arc(as_obj(a)) for a in as_list(d.get("character_arcs")) if isinstance(a, dict)],
            key_threads=[hydrate_key_thread(as_obj(t)) for t in as_list(d.get("key_threads")) if isinstance(t, dict)],
            delete_candidates=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("delete_candidates")) if isinstance(r, dict)],
            hidden_gems=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("hidden_gems")) if isinstance(r, dict)],
            hook_candidates=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("hook_candidates")) if isinstance(r, dict)],
            payoff_candidates=[hydrate_phrase_ref(as_obj(r)) for r in as_list(d.get("payoff_candidates")) if isinstance(r, dict)],
        )

    def hydrate_technique_pick(d: dict[str, Any]) -> VlogSelectedTechnique:
        return VlogSelectedTechnique(
            technique_id=str(d.get("technique_id", "")),
            scope=str(d.get("scope", "global")),
            rationale_zh=str(d.get("rationale_zh", "")),
        )

    def hydrate_edl(d: dict[str, Any] | None) -> VlogEDL | None:
        if not isinstance(d, dict):
            return None
        return VlogEDL(
            version=int(d.get("version", 2)),
            generated_at=int(d.get("generated_at", 0)),
            goal=hydrate_goal(d.get("goal") or {}),
            sources={str(k): hydrate_source(as_obj(v)) for k, v in as_obj(d.get("sources")).items() if isinstance(v, dict)},
            skeleton=[hydrate_block(as_obj(b)) for b in as_list(d.get("skeleton")) if isinstance(b, dict)],
            scenes=[hydrate_scene(as_obj(s)) for s in as_list(d.get("scenes")) if isinstance(s, dict)],
            cleanup_log=[hydrate_cleanup(as_obj(c)) for c in as_list(d.get("cleanup_log")) if isinstance(c, dict)],
            character_arcs=[hydrate_arc(as_obj(a)) for a in as_list(d.get("character_arcs")) if isinstance(a, dict)],
            subtitles_master_srt_path=d.get("subtitles_master_srt_path") if isinstance(d.get("subtitles_master_srt_path"), str) else None,
            subtitles_style=str(d.get("subtitles_style", "natural_sentence")),
            subtitles_burn_in=bool(d.get("subtitles_burn_in", False)),
            alt_cuts=[hydrate_alt(as_obj(a)) for a in as_list(d.get("alt_cuts")) if isinstance(a, dict)],
            audit_revision_log=[hydrate_rev(as_obj(r)) for r in as_list(d.get("audit_revision_log")) if isinstance(r, dict)],
            insight=hydrate_insight(d.get("insight")),
            techniques=[
                hydrate_technique_pick(as_obj(t)) for t in as_list(d.get("techniques"))
                if isinstance(t, dict) and as_obj(t).get("technique_id")
            ],
            narration_script=[str(x) for x in as_list(d.get("narration_script")) if isinstance(x, str)],
            style_id=d.get("style_id") if isinstance(d.get("style_id"), str) else None,
            title=d.get("title") if isinstance(d.get("title"), str) else None,
        )

    # ── Crash recovery ──────────────────────────────────────────────────
    # Async stages (triaging/transcribing/analyzing/planning/auditing/
    # alt_cutting) run on daemon threads that die WITH the process. A
    # freshly hydrated project therefore CANNOT have a live worker — if the
    # persisted stage is one of these, the previous run was killed mid-flight
    # (app restart / crash). Leaving it as-is makes the UI spin "分析中…"
    # forever with nothing driving it (2026-06-13 user report). Reset to
    # idle + clear plan sub-progress so the user can simply re-trigger;
    # partial results (gem_scores / visual profiles already written) survive.
    raw_stage = str(raw.get("pipeline_stage", "idle"))
    recovered_interrupted = raw_stage in _VLOG_STALE_ASYNC_STAGES
    pipeline_stage = "idle" if recovered_interrupted else raw_stage
    plan_progress_stage = (
        None if recovered_interrupted
        else (raw.get("plan_progress_stage") if isinstance(raw.get("plan_progress_stage"), str) else None)
    )
    raw_attempt_status = (
        raw.get("planning_attempt_status")
        if isinstance(raw.get("planning_attempt_status"), str)
        else None
    )
    recovered_running_attempt = recovered_interrupted and raw_attempt_status == "running"
    planning_attempt_status = "canceled" if recovered_running_attempt else raw_attempt_status
    planning_attempt_stage = (
        "interrupted"
        if recovered_running_attempt
        else (
            raw.get("planning_attempt_stage")
            if isinstance(raw.get("planning_attempt_stage"), str)
            else None
        )
    )
    # A clip caught mid-ASR is also stale → back to pending so it re-queues.
    clips = [hydrate_clip(as_obj(c)) for c in as_list(raw.get("clips")) if isinstance(c, dict)]
    if recovered_interrupted:
        for _c in clips:
            if _c.status == "transcribing":
                _c.status = "pending"

    return VlogProject(
        project_id=str(raw.get("project_id", "")),
        version=int(raw.get("version", 1)),
        clips=clips,
        goal=hydrate_goal(raw.get("goal") or {}),
        pipeline_stage=pipeline_stage,
        pipeline_error=raw.get("pipeline_error") if isinstance(raw.get("pipeline_error"), str) else None,
        pipeline_started_at=None if recovered_interrupted else (raw.get("pipeline_started_at") if isinstance(raw.get("pipeline_started_at"), (int, float)) else None),
        plan_progress_stage=plan_progress_stage,
        plan_progress_current=0 if recovered_interrupted else (int(raw.get("plan_progress_current", 0)) if isinstance(raw.get("plan_progress_current"), int) else 0),
        plan_progress_total=0 if recovered_interrupted else (int(raw.get("plan_progress_total", 0)) if isinstance(raw.get("plan_progress_total"), int) else 0),
        planning_run_id=raw.get("planning_run_id") if isinstance(raw.get("planning_run_id"), str) else None,
        planning_attempt_id=raw.get("planning_attempt_id") if isinstance(raw.get("planning_attempt_id"), str) else None,
        planning_attempt_stage=planning_attempt_stage,
        planning_attempt_status=planning_attempt_status,
        planning_attempt_error=(
            "backend restarted before the planning attempt completed"
            if recovered_running_attempt
            else (
                raw.get("planning_attempt_error")
                if isinstance(raw.get("planning_attempt_error"), str)
                else None
            )
        ),
        planning_attempt_started_at=(
            raw.get("planning_attempt_started_at")
            if isinstance(raw.get("planning_attempt_started_at"), (int, float))
            else None
        ),
        planning_attempt_finished_at=(
            time.time()
            if recovered_running_attempt
            else (
                raw.get("planning_attempt_finished_at")
                if isinstance(raw.get("planning_attempt_finished_at"), (int, float))
                else None
            )
        ),
        planning_attempt_completed_stages=[
            str(stage) for stage in as_list(raw.get("planning_attempt_completed_stages"))
            if isinstance(stage, str)
        ],
        planning_superseded_attempt_ids=[
            str(value) for value in as_list(raw.get("planning_superseded_attempt_ids"))
            if isinstance(value, str)
        ][-20:],
        edl=hydrate_edl(raw.get("edl")),
        exported_markdown=raw.get("exported_markdown") if isinstance(raw.get("exported_markdown"), str) else None,
        exported_markdown_at=raw.get("exported_markdown_at") if isinstance(raw.get("exported_markdown_at"), (int, float)) else None,
        share_url=raw.get("share_url") if isinstance(raw.get("share_url"), str) else None,
        share_token=raw.get("share_token") if isinstance(raw.get("share_token"), str) else None,
        shared_at=raw.get("shared_at") if isinstance(raw.get("shared_at"), (int, float)) else None,
        created_at=float(raw.get("created_at", 0.0)),
        updated_at=float(raw.get("updated_at", 0.0)),
        llm_calls=[
            VlogLlmCallRecord(
                when=float(as_obj(r).get("when", 0.0)),  # type: ignore[arg-type]
                model=str(as_obj(r).get("model", "")),
                prompt_chars=int(as_obj(r).get("prompt_chars", 0)),  # type: ignore[arg-type]
                reply_chars=int(as_obj(r).get("reply_chars", 0)),  # type: ignore[arg-type]
                estimated_cny=float(as_obj(r).get("estimated_cny", 0.0)),  # type: ignore[arg-type]
            )
            for r in as_list(raw.get("llm_calls"))
            if isinstance(r, dict)
        ],
        llm_spend_cny=float(raw.get("llm_spend_cny", 0.0)),
    )


class _SpendTrackingLLM:
    """LLMService wrapper that records every chat() call's spend against
    a VlogProject. Used by VlogHandler so the F16 budget UI knows what
    each /plan / /analyze / /audit actually costs."""

    def __init__(self, *, inner: LLMService, project_id: str, handler: 'VlogHandler') -> None:
        self._inner = inner
        self._pid = project_id
        self._handler = handler

    def chat(
        self, *, messages: list[dict[str, str]], system_prompt: str, model: str,
        permissive_safety: bool = False, max_output_tokens: int | None = None,
        response_schema: Any = None, fail_on_truncation: bool = False,
    ) -> str:
        reply = self._inner.chat(
            messages=messages, system_prompt=system_prompt, model=model,
            permissive_safety=permissive_safety,
            max_output_tokens=max_output_tokens,
            response_schema=response_schema,
            fail_on_truncation=fail_on_truncation,
        )
        try:
            prompt_chars = len(system_prompt or "") + sum(
                len(str(m.get("content", ""))) for m in messages
            )
            self._handler._record_llm_spend(  # pyright: ignore[reportPrivateUsage]
                self._pid, model=model,
                prompt_chars=prompt_chars, reply_chars=len(reply or ""),
            )
        except Exception:  # noqa: BLE001 — never break the LLM call on tracking failure
            _logger.exception("[vlog] LLM spend tracking failed")
        return reply


def _norm_quote_for_dedupe(text: str) -> str:
    """Strip punctuation/space/case for cross-take dialogue dedupe."""
    return re.sub(r"[\s，。、；：！？,.!?…\"'`()（）]+", "", (text or "").lower())


def _dedupe_scene_ranges(scenes: "list[VlogScene]") -> int:
    """Drop ranges whose verbatim dialogue repeats one already used earlier.

    run_edl runs per-scene so it only enforces phrase_index uniqueness within a
    scene; the same line spoken in two takes (different clips/phrase_indexes)
    slips into different scenes. We keep the first occurrence and drop later
    repeats (exact normalized match, or one fully contains the other when the
    shorter is ≥10 chars — guards against short-fragment false positives).
    B-roll ranges (empty quote) are never touched. Returns dropped count."""
    seen: list[str] = []
    dropped = 0
    for scene in scenes:
        kept: list[Any] = []
        for r in scene.ranges:
            nq = _norm_quote_for_dedupe(getattr(r, "quote_verbatim", "") or "")
            if len(nq) >= 5:
                is_dup = any(
                    nq == s or (min(len(nq), len(s)) >= 10 and (nq in s or s in nq))
                    for s in seen
                )
                if is_dup:
                    dropped += 1
                    continue
                seen.append(nq)
            kept.append(r)
        scene.ranges = kept
    return dropped


def _to_state_ref(r: "_AgentPhraseRef") -> "VlogPhraseRef":
    """Convert agent's VlogPhraseRef dataclass to the state-layer one. The
    two dataclasses are *almost* identical but live in different modules to
    keep the agent layer free of state-layer imports."""
    return VlogPhraseRef(
        clip_id=r.clip_id,
        phrase_index=r.phrase_index,
        quote_excerpt=r.quote_excerpt,
        reason_zh=r.reason_zh,
    )


def _hash_file(path: Path) -> str:
    """Quick file fingerprint for ASR cache validation. SHA256 of first +
    middle + last 1 MB chunks; fast for huge video files and stable across
    metadata changes.
    """
    size = path.stat().st_size
    h = hashlib.sha256()
    with path.open("rb") as f:
        # head
        h.update(f.read(1024 * 1024))
        if size > 3 * 1024 * 1024:
            f.seek(size // 2)
            h.update(f.read(1024 * 1024))
            f.seek(max(0, size - 1024 * 1024))
            h.update(f.read(1024 * 1024))
    h.update(str(size).encode())
    return h.hexdigest()
