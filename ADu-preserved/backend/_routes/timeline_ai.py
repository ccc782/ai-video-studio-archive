"""Routes for FinishingStudio AI capabilities (Phase 2+)."""

from __future__ import annotations

from file_urls import local_path_from_file_url
import logging
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from services.gating_client import (
    FEATURE_FUNC_LLM,
    GatingClient,
    GatingUnavailableError,
    QuotaExceededError,
)
from state import get_state_service
from timeline_ai.bgm_engine import (
    BgmCatalogEntry,
    BgmRecommendation,
    MoodAnalysis,
    compute_duck_segments,
    get_builtin_catalog,
    recommend_bgm_for_subtitles,
)
from timeline_ai.sfx_recommender import recommend_sfx_by_query
from timeline_ai.finishing_pass import plan_finishing
from timeline_ai.quality_detector import (
    QualityMark,
    TimelineClipForQuality,
    detect_duplicate_assets,
    detect_flash_clips,
    detect_isolated_clips,
    detect_long_gaps,
    get_metadata_thresholds,
    get_mode_thresholds,
    report_to_marks,
)
from timeline_ai.pacing_detector import (
    detect_choppy_runs,
    detect_marathon_clips,
    detect_track_overlaps,
    get_pacing_thresholds,
)
from services.voiceover_asr_service.motiongit_asr_service import billing_refusal_of, billing_refusal_text
from services.creation_runtime.timeline_subtitle_generation import (
    SubtitleGenerationError, generate_timeline_subtitles,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/timeline-ai", tags=["timeline-ai"])

# ── A2 功能性 LLM 门控(免费累计 1 次,PRO 无限)──────────────────────────
# 配乐推荐 / 分段配乐 / 发布元数据 / 素材搜索 CJK 英译共享 func_llm 累计配额。
# 功能门控走 fail-closed:配额服务不可达时保守拦截(503),不白送本该计入
# 累计上限的额度。check→do→consume:超限拦截,成功后才计数。
_gating = GatingClient()


def _gate_func_llm() -> None:
    """干活前查功能性 LLM 累计配额;超限 → 402,服务不可达 → 503。"""
    try:
        _gating.check(feature_key=FEATURE_FUNC_LLM, fail_open=False)
    except QuotaExceededError as exc:
        raise HTTPError(
            402,
            str(exc) or "免费功能性 AI 试用次数已用完 — 升级 PRO 解锁无限使用。",
        ) from exc
    except GatingUnavailableError as exc:
        raise HTTPError(503, str(exc)) from exc


def _consume_func_llm() -> None:
    """功能成功后计一次 func_llm 累计用量(best-effort,失败静默)。"""
    _gating.consume(feature_key=FEATURE_FUNC_LLM)

# 匹配 voiceover 翻译已支持的 5 种 + 中文 passthrough
SubtitleLang = Literal["zh", "en", "ja", "ko", "es", "ru"]


# ── Phase 2 字幕生成 ──────────────────────────────────────────────────


class TimelineClipPayload(BaseModel):
    clip_id: str = Field(min_length=1)
    media_path: str = Field(min_length=1)
    """``file://`` URL 或绝对文件路径都接受。后端 normalize 成 Path。"""
    language_hint: str | None = None
    """可选：告诉 ASR 源语种，加速识别 + 提高准确度。'zh' / 'en' / etc."""


class GenerateSubtitlesRequest(BaseModel):
    project_id: str = Field(min_length=1)
    project_type: Literal["video-editing", "screenplay"] = "video-editing"
    source_action_id: str | None = Field(default=None, min_length=1)
    base_revision: str | None = Field(default=None, min_length=1)
    execution_id: str | None = Field(default=None, min_length=1, max_length=128)
    clips: list[TimelineClipPayload] = Field(min_length=1, max_length=200)
    target_languages: list[SubtitleLang] = Field(min_length=1, max_length=6)
    """要生成字幕的语种列表。源语种会自动补一份（detect 后），不需要重复列。"""
    asr_context: str | None = Field(default=None, max_length=4000)
    """C10：口播稿、已有字幕或专名表，只在走 MotionGit 识别时交给 mg-asr（截到 2000 字），让专名更准。"""


class SubtitleWordDto(BaseModel):
    text: str
    start_ms: int
    end_ms: int


class SubtitleEntryDto(BaseModel):
    start_ms: int
    end_ms: int
    text: str
    words: list[SubtitleWordDto] = Field(default_factory=lambda: list[SubtitleWordDto]())
    """源语种的逐词时间（有则口播粗剪按词落刀）；译文为空。"""


class ClipSubtitlesDto(BaseModel):
    clip_id: str
    detected_lang: str
    by_lang: dict[str, list[SubtitleEntryDto]]


class GenerateSubtitlesResponse(BaseModel):
    """每条 clip 一个 ClipSubtitlesDto。失败的 clip 跳过；前端从 errors 拿
    失败明细，部分成功 + 部分失败的 case 不阻塞整体流程。"""
    clips: list[ClipSubtitlesDto]
    errors: list[str] = Field(default_factory=list)
    production_run_id: str
    replayed: bool = False


@router.get("/asr-route")
def route_asr_route(handler: AppHandler = Depends(get_state_service)) -> dict[str, str]:
    """C10：字幕识别这次会走哪条线。关联了 MotionGit Key → motiongit（只扣 MotionGit 积分，每分钟 5 积分）；
    否则沿用设置里的 gemini / volcengine（阿杜账号计费）。只返回线路名，不返回 Key。"""
    motiongit_asr = getattr(handler, "_voiceover_motiongit_asr", None)
    if motiongit_asr is not None and motiongit_asr.available():
        return {"provider": "motiongit"}
    return {"provider": handler.state.app_settings.voiceover_asr_provider}


@router.post("/generate-subtitles", response_model=GenerateSubtitlesResponse)
def route_generate_subtitles(
    req: GenerateSubtitlesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> GenerateSubtitlesResponse:
    """跑 Phase 2 字幕 pipeline。

    依赖启动时组装好的 ASR + LLM 服务（speech_tools，_init_media_services），
    避免在这里重新搭建一次 service stack。
    """
    vo = getattr(handler, "speech_tools", None)
    if vo is None:
        raise HTTPError(503, "speech services not initialized — ASR/LLM unavailable")

    llm = getattr(vo, "_translation_llm", None)

    # 按 ``app_settings.voiceover_asr_provider`` 在 gemini / volcengine 之间切。
    # app_handler.py 启动时把两个 service 实例挂到 handler 的 attribute 上 —
    # subtitle_engine 调的是 ``asr.transcribe(...)``，必须是 service 实例。
    provider = handler.state.app_settings.voiceover_asr_provider
    asr_real = (
        getattr(handler, "_voiceover_volcengine_asr", None)
        if provider == "volcengine"
        else getattr(handler, "_voiceover_gemini_asr", None)
    )
    # C10：关联了 MotionGit 账户 Key 时改走 MotionGit mg-asr，只扣 MotionGit 积分；没关联时仍用阿杜识别。
    motiongit_asr = getattr(handler, "_voiceover_motiongit_asr", None)
    if motiongit_asr is not None and motiongit_asr.available():
        provider, asr_real = "motiongit", motiongit_asr
    if asr_real is None:
        raise HTTPError(
            503,
            f"ASR service '{provider}' 未就绪 — 请在管理后台配置 "
            f"{'Volcengine TTS API key' if provider == 'volcengine' else 'Gemini API key'}",
        )
    if llm is None:
        raise HTTPError(503, "AI 服务还没准备好，请稍后再试")
    projector = getattr(handler, "timeline_subtitle_production_projector", None)
    if projector is None:
        raise HTTPError(503, "时间线字幕任务追踪服务仍在启动")

    request_token = uuid.uuid4().hex
    try:
        result = generate_timeline_subtitles(
            projector=projector,
            billed_generate=vo.timeline_subtitles_billed,
            project_id=req.project_id,
            project_type=req.project_type,
            source_action_id=req.source_action_id or f"toolbar:{req.project_id}:{request_token}",
            base_revision=req.base_revision or f"untracked:{request_token}",
            provider=provider, asr=asr_real, llm=llm,
            clips=[(clip.clip_id, clip.media_path, clip.language_hint) for clip in req.clips],
            target_languages=list(req.target_languages),
            authorize=_normalize_media_path,
            execution_id=req.execution_id or request_token,
            asr_context=req.asr_context if provider == "motiongit" else None,
        )
    except SubtitleGenerationError as exc:
        raise HTTPError(exc.status, str(exc), {"code": exc.code, "run_id": exc.run_id}, quiet=True) from exc
    except ValueError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    except Exception as exc:
        # 总指挥 11-20：积分不足 / 预算到顶是用户能处理的情况，回 402（不当 500 服务错误记录和上报）
        refusal = billing_refusal_of(exc)
        said = str(refusal) if refusal is not None else billing_refusal_text(str(exc))
        if said is not None:
            raise HTTPError(402, said, {"code": "insufficient_credits"}, quiet=True) from exc
        raise HTTPError(500, f"字幕生成失败：{exc}") from exc
    return GenerateSubtitlesResponse(
        clips=[ClipSubtitlesDto.model_validate(item) for item in result.clips],
        errors=result.errors, production_run_id=result.run_id, replayed=result.replayed,
    )


class CancelSubtitlesRequest(BaseModel):
    project_id: str = Field(min_length=1, max_length=200)
    project_type: Literal["video-editing", "screenplay"] = "video-editing"
    source_action_id: str = Field(min_length=1, max_length=512)
    base_revision: str = Field(min_length=1, max_length=1024)
    execution_id: str = Field(min_length=1, max_length=128)


@router.post("/cancel-subtitles")
def route_cancel_subtitles(
    req: CancelSubtitlesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    projector = getattr(handler, "timeline_subtitle_production_projector", None)
    if projector is None:
        raise HTTPError(503, "时间线字幕任务追踪服务仍在启动")
    try:
        run = projector.cancel_action(
            req.project_id, project_type=req.project_type, source_action_id=req.source_action_id,
            base_revision=req.base_revision, execution_id=req.execution_id,
        )
    except ValueError as exc:
        raise HTTPError(409, str(exc), quiet=True) from exc
    return {"run_id": run.id, "status": run.status, "draining": run.status == "running"}


# ── Phase 3 BGM 推荐 + Duck ───────────────────────────────────────────


class BgmCatalogEntryDto(BaseModel):
    id: str
    title: str
    mood_tags: list[str]
    style: str
    bpm: int | None = None
    duration_sec: float
    url: str = ""
    license: str = "CC0"
    note: str = ""
    ext: str = ""               # 小写扩展名(.mp3/.wav…),空=未知
    supported: bool = True       # 是否为可播放格式(自动配乐只选 True)
    unsupportedReason: str = ""  # supported=False 时的人话原因


class MoodAnalysisDto(BaseModel):
    mood: str
    energy: str
    description: str
    suggested_tags: list[str] = Field(default_factory=list)


class BgmRecommendationDto(BaseModel):
    entry: BgmCatalogEntryDto
    score: float
    rationale: str


class RecommendBgmRequest(BaseModel):
    project_id: str = Field(min_length=1)
    subtitle_texts: list[str] = Field(default_factory=list, max_length=1000)
    """按时间顺序的字幕文本列表（任何语种都可，LLM 自己理解）。空 list
    会跳过 LLM 调用，直接返回 catalog 默认顺序 — 除非传了 ``context``。"""
    top_k: int = Field(default=4, ge=1, le=10)
    context: dict[str, str] = Field(default_factory=dict)
    """可选剧本上下文,优先级高于字幕。短剧助手 V3 翻拍传 ``scriptReverse``
    的 genre/tone/pacing/visual_style;导演助手 finishing 传空。空 dict
    跟旧行为完全一致(纯字幕推断)。"""


class RecommendBgmResponse(BaseModel):
    mood: MoodAnalysisDto
    recommendations: list[BgmRecommendationDto]
    catalog: list[BgmCatalogEntryDto]
    """完整 catalog 也回传一份，方便前端做"换一首"切换。"""


@router.post("/recommend-bgm", response_model=RecommendBgmResponse)
def route_recommend_bgm(
    req: RecommendBgmRequest,
    handler: AppHandler = Depends(get_state_service),
) -> RecommendBgmResponse:
    """跑 LLM mood 推荐。LLM 不可用时降级到内置库默认顺序。"""
    _gate_func_llm()  # A2 功能性 LLM 门控(免费累计 1 次,PRO 无限)
    vo = getattr(handler, "speech_tools", None)
    llm = getattr(vo, "_translation_llm", None) if vo else None

    # 优先用 BgmLibraryService 的用户库;库为空时退化到内置示例(让首次
    # 启动的用户至少能看到"BGM 推荐"长什么样)。
    from timeline_ai.bgm_format import bgm_ext, is_supported_bgm, unsupported_reason
    # id → (ext, supported, reason):格式支持信息源,只有库 entry 带 filename/remote_url
    fmt_map: dict[str, tuple[str, bool, str]] = {}
    lib = getattr(handler, "bgm_library", None)
    if lib is not None:
        lib_entries = lib.list_entries()
        if lib_entries:
            catalog = [
                BgmCatalogEntry(
                    id=e.id,
                    title=e.title,
                    mood_tags=list(e.mood_tags),
                    style=e.style,
                    bpm=e.bpm,
                    duration_sec=e.duration_sec,
                    url=f"/api/bgm-library/file/{e.id}",
                    license=e.license,
                    note=e.note,
                )
                for e in lib_entries
            ]
            for e in lib_entries:
                fn = getattr(e, "filename", "") or ""
                ru = getattr(e, "remote_url", "") or ""
                fmt_map[e.id] = (
                    bgm_ext(fn, ru), is_supported_bgm(fn, ru), unsupported_reason(fn, ru),
                )
        else:
            catalog = get_builtin_catalog()
    else:
        catalog = get_builtin_catalog()

    mood, recs = recommend_bgm_for_subtitles(
        subtitle_texts=req.subtitle_texts,
        catalog=catalog,
        llm=llm,
        top_k=req.top_k,
        context=req.context or None,
    )

    def _supported(entry_id: str) -> bool:
        return fmt_map.get(entry_id, ("", True, ""))[1]

    # 自动配乐安全:不支持格式的从推荐里剔除(自动选永不落到坏曲);
    # 全被剔除则保留原序(让用户在目录里看到带"格式不支持"标记的曲,手动决定)。
    supported_recs = [r for r in recs if _supported(r.entry.id)]
    final_recs = supported_recs if supported_recs else recs

    _consume_func_llm()  # 成功才计一次累计用量
    return RecommendBgmResponse(
        mood=_mood_to_dto(mood),
        recommendations=[_rec_to_dto(r, fmt_map) for r in final_recs],
        catalog=[_entry_to_dto(e, fmt_map) for e in catalog],  # 目录保留全部 + supported 标记
    )


class DuckIntervalDto(BaseModel):
    start_sec: float
    end_sec: float


class DuckSegmentDto(BaseModel):
    start_sec: float
    duration_sec: float
    trim_start_sec: float
    volume: float
    fade_in_sec: float = 0.0   # 段起点音量渐变(段间 crossfade,消除音量台阶 pop)


class ComputeDuckRequest(BaseModel):
    subtitle_intervals: list[DuckIntervalDto] = Field(default_factory=lambda: [])
    # 上下界防 DoS:切片段数 = timeline/bgm,无界时 1e9/0.001 生成千万段 OOM。
    # 24h 时间线上限 + 0.5s BGM 下限 → 段数 ≤172800,安全(真实 BGM 都 ≥秒级)。
    timeline_total_sec: float = Field(gt=0, le=86400)
    bgm_duration_sec: float = Field(ge=0.5)
    speak_volume: float = Field(default=0.18, ge=0, le=1)
    silence_volume: float = Field(default=0.5, ge=0, le=1)


class ComputeDuckResponse(BaseModel):
    segments: list[DuckSegmentDto]


@router.post("/compute-duck", response_model=ComputeDuckResponse)
def route_compute_duck(req: ComputeDuckRequest) -> ComputeDuckResponse:
    """无副作用的纯计算路由 —— 把字幕轨切成 BGM 切片列表。

    放后端是为了让算法逻辑跟 bgm_engine 在一起、好测试，前端只负责把
    DuckSegment 转成 TimelineClip。
    """
    segs = compute_duck_segments(
        subtitle_intervals=[(i.start_sec, i.end_sec) for i in req.subtitle_intervals],
        timeline_total_sec=req.timeline_total_sec,
        bgm_duration_sec=req.bgm_duration_sec,
        speak_volume=req.speak_volume,
        silence_volume=req.silence_volume,
    )
    return ComputeDuckResponse(segments=[
        DuckSegmentDto(**asdict(s)) for s in segs
    ])


def _entry_to_dto(
    e: BgmCatalogEntry,
    fmt_map: dict[str, tuple[str, bool, str]] | None = None,
) -> BgmCatalogEntryDto:
    """转 DTO,并附格式支持信息。fmt_map[id]=(ext, supported, reason);
    缺省(builtin catalog 等)按从 url 推断扩展名、默认支持。"""
    from timeline_ai.bgm_format import bgm_ext, is_supported_bgm, unsupported_reason
    base = BgmCatalogEntryDto(**asdict(e))
    if fmt_map is not None and e.id in fmt_map:
        ext, supported, reason = fmt_map[e.id]
    else:
        # builtin / 无库信息:从 url 末段推断
        ext = bgm_ext(remote_url=e.url)
        supported = is_supported_bgm(remote_url=e.url)
        reason = unsupported_reason(remote_url=e.url)
    base.ext = ext
    base.supported = supported
    base.unsupportedReason = reason
    return base


def _mood_to_dto(m: MoodAnalysis) -> MoodAnalysisDto:
    return MoodAnalysisDto(**asdict(m))


def _rec_to_dto(
    r: BgmRecommendation,
    fmt_map: dict[str, tuple[str, bool, str]] | None = None,
) -> BgmRecommendationDto:
    return BgmRecommendationDto(
        entry=_entry_to_dto(r.entry, fmt_map),
        score=r.score,
        rationale=r.rationale,
    )


# ── V0.5+ — AI 精剪扫描（素材质量 + 重复检测）─────────────────────


class QualityClipPayload(BaseModel):
    clip_id: str = Field(min_length=1)
    start_sec: float
    duration_sec: float
    track_index: int
    is_locked: bool = False
    has_audio_or_video: bool = True
    asset_id: str | None = None
    """跨 clip 重复检测的 key。importedUrl 临时素材通常没有 → 跳过。"""
    media_path: str | None = None
    """``file://`` URL 或绝对路径。缺省 → 该 clip 跳过视频质量检测。"""
    trim_start_sec: float = 0.0
    trim_end_sec: float = 0.0
    speed: float = 1.0


class ScanQualityRequest(BaseModel):
    project_id: str = Field(min_length=1)
    # max_length 防 DoS:每个 clip 触发一次 VideoQualityService.analyze(opencv/ffprobe 子进程)
    clips: list[QualityClipPayload] = Field(default_factory=lambda: [], max_length=200)
    timeline_total_sec: float = Field(gt=0)
    mode: Literal["aggressive", "temperate", "conservative"] = "temperate"


class QualityMarkDto(BaseModel):
    id: str
    reason: Literal[
        "black_frame", "blurry", "static_frame", "duplicate_asset",
        "long_gap", "flash_clip", "isolated_clip",
        "choppy_run", "marathon_clip", "track_overlap",
    ]
    severity: Literal["low", "medium", "high"]
    start_sec: float
    end_sec: float
    description: str
    suggested_action: Literal["keep", "remove"]
    related_clip_ids: list[str] = Field(default_factory=lambda: [])


class ScanQualityResponse(BaseModel):
    marks: list[QualityMarkDto]
    quality_errors: list[str] = Field(default_factory=lambda: [])
    """视频质量分析失败的 clip 列表。整体不阻塞 — 重复素材检测仍正常
    出，前端显示警告但不影响"应用"。"""


@router.post("/scan-quality", response_model=ScanQualityResponse)
def route_scan_quality(
    req: ScanQualityRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ScanQualityResponse:
    """AI 精剪扫描 —— 素材基本质量 (黑屏/模糊/静止) + 重复素材。

    视频质量检测会读源文件（opencv 抽帧），第一次扫长视频会慢，结果
    按 (path, mtime, sample_fps) 缓存到磁盘，二次扫秒级返回。
    重复素材是纯逻辑，不读文件。
    """
    quality_clips = [
        TimelineClipForQuality(
            clip_id=c.clip_id,
            timeline_start_sec=c.start_sec,
            duration_sec=c.duration_sec,
            asset_id=c.asset_id,
            trim_start_sec=c.trim_start_sec,
            trim_end_sec=c.trim_end_sec,
            is_locked=c.is_locked,
            has_audio_or_video=c.has_audio_or_video,
            track_index=c.track_index,
        )
        for c in req.clips
    ]
    marks: list[QualityMark] = []
    marks.extend(detect_duplicate_assets(quality_clips))
    # 纯 timeline 元数据维度(零媒体访问,不依赖 VideoQualityService)
    _meta = get_metadata_thresholds(req.mode)
    marks.extend(detect_long_gaps(quality_clips, min_gap_sec=_meta.long_gap_sec))
    marks.extend(detect_flash_clips(quality_clips, max_clip_sec=_meta.flash_clip_sec))
    marks.extend(detect_isolated_clips(quality_clips, isolation_sec=_meta.isolation_sec))
    # 节奏维度(纯元数据,见 pacing_detector)
    _pace = get_pacing_thresholds(req.mode)
    marks.extend(detect_choppy_runs(quality_clips, choppy_clip_sec=_pace.choppy_clip_sec, min_run=_pace.choppy_min_run))
    marks.extend(detect_marathon_clips(quality_clips, median_mult=_pace.marathon_mult, floor_sec=_pace.marathon_floor_sec))
    marks.extend(detect_track_overlaps(quality_clips))

    quality_marks, errors = _scan_video_quality(req, quality_clips, handler)
    marks.extend(quality_marks)
    marks.sort(key=lambda m: m.start_sec)
    return ScanQualityResponse(
        marks=[_quality_mark_to_dto(m) for m in marks],
        quality_errors=errors,
    )


def _scan_video_quality(
    req: ScanQualityRequest,
    quality_clips: list[TimelineClipForQuality],
    handler: AppHandler,
) -> tuple[list[QualityMark], list[str]]:
    """对每条带 media_path 的 clip 跑视频质量检测。

    跳过条件：缺 media_path / 非媒体 clip / 锁定轨 / speed!=1（变速会让
    采样时间和 timeline 时间不对齐）。
    """
    service = getattr(handler, "_video_quality_service", None)
    if service is None:
        return [], ["VideoQualityService 未注册"]

    thresholds = get_mode_thresholds(req.mode)
    out: list[QualityMark] = []
    errors: list[str] = []
    qclip_by_id = {q.clip_id: q for q in quality_clips}

    for c in req.clips:
        if not c.has_audio_or_video or c.is_locked or not c.media_path:
            continue
        if abs(c.speed - 1.0) > 1e-3:
            continue
        media = _normalize_media_path(c.media_path)
        if media is None:
            errors.append(f"{c.clip_id}: invalid media_path {c.media_path}")
            continue
        try:
            report = service.analyze(
                media,
                trim_start_sec=max(0.0, c.trim_start_sec),
                trim_end_sec=max(0.0, c.trim_end_sec),
                thresholds=thresholds,
            )
        except Exception as exc:
            logger.warning("[timeline-ai] quality scan failed for %s: %s", c.clip_id, exc)
            errors.append(f"{c.clip_id}: {exc}")
            continue
        out.extend(report_to_marks(clip=qclip_by_id[c.clip_id], report=report))
    return out, errors


def _quality_mark_to_dto(m: QualityMark) -> QualityMarkDto:
    return QualityMarkDto(
        id=m.id,
        reason=m.reason,
        severity=m.severity,
        start_sec=m.start_sec,
        end_sec=m.end_sec,
        description=m.description,
        suggested_action=m.suggested_action,
        related_clip_ids=list(m.related_clip_ids or []),
    )


# ── 工具 ──────────────────────────────────────────────────────────────


def _normalize_media_path(s: str) -> Path | None:
    """``file://`` URL 或绝对路径都接受。返回 None = 拒绝（路径不合法）。

    SECURITY (H-4): root 白名单 — 仅允许 projects_root() 或
    app_data_root()/cache,downloads 之下的文件. 防止 token 泄漏后引导
    把任意系统文件路径 (家庭录像 / 商业资料) 抽帧上传到 Gemini API.
    """
    s = s.strip()
    if not s:
        return None
    if s.startswith("file://"):
        # macOS 路径里可能有空格 / Unicode；urllib 解码（Windows 路径：file_urls.py）
        s = local_path_from_file_url(s, posix="unquote")
    p = Path(s)
    if not p.is_absolute():
        return None
    try:
        resolved = p.resolve()
    except (OSError, RuntimeError):
        return None
    from services.app_paths import projects_root, app_data_root, opened_project_folders
    allowed_roots = [
        *opened_project_folders(),
        projects_root().resolve(),
        (app_data_root() / "cache").resolve(),
        (app_data_root() / "downloads").resolve(),
        # Motion 工程的工作区（electron studio-service.ts motionWorkspacesRoot）：模板成片 / AI 定制工程的口播就在这里，
        # 不放行时这类工程的字幕识别和口播粗剪一律 400（2026-11-09 口播粗剪实测）。
        (app_data_root() / "motion-editor" / "workspaces").resolve(),
        # 用文件打开、不在工作区里的工程文件夹：桌面主进程说现在打开着的（app_paths.set_opened_project_folders）
    ]
    for root in allowed_roots:
        try:
            resolved.relative_to(root)
            return p
        except ValueError:
            continue
    return None



# ── SFX 关键词推荐 ──────────────────────────────────────────────────


class RecommendSfxRequest(BaseModel):
    """SFX 关键词推荐请求 — 不调 LLM 走 token 匹配。"""
    query: str = Field(min_length=1, max_length=500)
    """动作描述，例 ``"门砰地关上"`` / ``"glass breaks"`` /
    ``"快速转场 whoosh"``。中英文混合都支持。"""
    top_k: int = Field(default=5, ge=1, le=20)
    category: str = ""
    """可选 category 过滤,如 ``"impact"`` / ``"whoosh"`` 只在该分类下推。
    空表示不限分类。"""


class SfxEntryDto(BaseModel):
    id: str
    title: str
    category: str
    tags: list[str]
    duration_sec: float
    license: str
    url: str
    cached: bool
    pack: str = ""  # basic=基本音效 | full=全部音效（下载包） | ""=用户库


class SfxRecommendationDto(BaseModel):
    entry: SfxEntryDto
    score: float
    matched_tokens: list[str]
    """命中的关键 token,前端可高亮"为什么推这条"。"""


class RecommendSfxResponse(BaseModel):
    recommendations: list[SfxRecommendationDto]


@router.post("/recommend-sfx", response_model=RecommendSfxResponse)
def route_recommend_sfx(
    req: RecommendSfxRequest,
    handler: AppHandler = Depends(get_state_service),
) -> RecommendSfxResponse:
    """SFX 关键词推荐 — 输入动作描述,返回 top-k 最匹配的库内音效。

    不调 LLM (关键词匹配足够准 + 延迟近 0)。需要 LLM 改写 query 时,前端
    自己先调 /api/llm/chat,再把改写后的关键词喂给这个 endpoint。
    """
    lib = getattr(handler, "sfx_library", None)
    if lib is None:
        return RecommendSfxResponse(recommendations=[])
    entries = lib.list_entries()
    if not entries:
        return RecommendSfxResponse(recommendations=[])

    recs = recommend_sfx_by_query(
        query=req.query,
        catalog=entries,
        top_k=req.top_k,
        category_filter=req.category or None,
    )
    return RecommendSfxResponse(
        recommendations=[
            SfxRecommendationDto(
                entry=SfxEntryDto(
                    id=r.entry.id,
                    title=r.entry.title,
                    category=r.entry.category,
                    tags=list(r.entry.tags),
                    duration_sec=r.entry.duration_sec,
                    license=r.entry.license,
                    url=f"/api/sfx-library/file/{r.entry.id}",
                    cached=bool(r.entry.filename),
                    pack=str(getattr(r.entry, "pack", "") or ""),
                ),
                score=r.score,
                matched_tokens=list(r.matched_tokens),
            )
            for r in recs
        ],
    )


# ═══════════════════════════════════════════════════════════════════════
# v2.1 §B-1 — 3 条新路由（Pexels / librosa / dHash 视觉相似度）
# ═══════════════════════════════════════════════════════════════════════


# ── /detect-bpm — librosa 节拍检测 ────────────────────────────────────


class DetectBpmRequest(BaseModel):
    audio_path: str = Field(..., description="本地音频文件绝对路径")


class DetectBpmResponse(BaseModel):
    bpm: float
    confidence: float                 # 0-1，置信度
    beat_times: list[float]           # 节拍时间点（秒）
    duration_sec: float


@router.post("/detect-bpm", response_model=DetectBpmResponse)
def route_detect_bpm(
    req: DetectBpmRequest,
    handler: AppHandler = Depends(get_state_service),
) -> DetectBpmResponse:
    """librosa 节拍检测（Q6=完整三件事）。

    admin panel 上传 BGM 时自动调；时间线 ruler 节拍 lane 渲染前调。
    1 分钟 mp3 约 2-3 秒（CPU），可接受。

    SECURITY (v2.1 P11)：audio_path 必须在 ADuDir 允许 root 下，
    防止读 /etc/passwd 等任意文件。

    P25：超长音频拒绝（>10min）— librosa.load 是阻塞 + 内存峰值
    随时长线性增长（46min mp3 实测 19s + 数百 MB 内存）。
    超过的让用户用 ffmpeg 先截取，或后续走 Jobs 任务层异步跑。
    """
    detector = getattr(handler, "beat_detection", None)
    if detector is None:
        raise HTTPError(503, "beat_detection service not initialized")

    from services.app_paths import validate_user_media_path
    try:
        audio_path = validate_user_media_path(req.audio_path)
    except ValueError as exc:
        raise HTTPError(404, str(exc)) from exc

    # P25：先 probe duration（不 load 数据），>10min 拒。
    _MAX_BPM_AUDIO_SEC = 600.0
    try:
        from services import numba_guard
        if not numba_guard.usable():
            raise HTTPError(503, f"{numba_guard.MESSAGE}，请稍后再试或更新阿杜导演")
        import librosa  # type: ignore[import-untyped]
        duration_sec = float(librosa.get_duration(path=str(audio_path)))
    except HTTPError:
        raise
    except Exception as exc:
        raise HTTPError(400, "无法读取音频时长 — 文件可能损坏或格式不支持") from exc
    if duration_sec > _MAX_BPM_AUDIO_SEC:
        raise HTTPError(
            413,
            f"audio too long ({duration_sec:.0f}s); max {_MAX_BPM_AUDIO_SEC:.0f}s "
            f"for sync /detect-bpm. Truncate with ffmpeg or use async Jobs path.",
        )

    try:
        result = detector.analyze(audio_path)
    except Exception as exc:
        raise HTTPError(500, "节拍检测失败 — 详细日志见后端 stderr") from exc

    return DetectBpmResponse(
        bpm=result.bpm,
        confidence=result.confidence,
        beat_times=result.beat_times,
        duration_sec=result.duration_sec,
    )


# ── 最后一公里 · 一键收尾(finishingPass)确定性编排端点 ──────────────
# 无副作用纯计算路由:前端传时间线快照,后端用确定性核心(timeline_ai.finishing_*)
# 编排收尾提案,每个改 clip 的子步过机械闸门一(收紧不重排)自检。前端只负责把
# accepted 步骤的 op 投影到时间线 + diff 染色审退。放后端是为了让算法核心可无头测。

class FinishingClipPayload(BaseModel):
    trackIndex: int = 0
    id: str
    startTime: float = 0.0
    duration: float = 0.0
    source: str = ""


class FinishingTransitionPayload(BaseModel):
    id: str
    type: str = "none"
    durationSec: float = 0.0


class FinishingPlanRequest(BaseModel):
    clips: list[FinishingClipPayload] = Field(default_factory=lambda: [])
    transitions: list[FinishingTransitionPayload] = Field(default_factory=lambda: [])
    unify_style: Literal["hardcut", "dissolve"] = "hardcut"
    dissolve_sec: float = Field(default=0.5, ge=0, le=5)


class FinishingStepDto(BaseModel):
    step: str
    reason: str
    changes: int
    gateViolations: list[str]
    accepted: bool


class FinishingPlanResponse(BaseModel):
    steps: list[FinishingStepDto]
    summary: str
    allAccepted: bool


@router.post("/finishing-plan", response_model=FinishingPlanResponse)
def route_finishing_plan(req: FinishingPlanRequest) -> FinishingPlanResponse:
    """一键收尾确定性编排:产出收尾提案(每步带 reason + 闸门自检结果)。"""
    clips = [
        {"trackIndex": c.trackIndex, "id": c.id, "startTime": c.startTime,
         "duration": c.duration, "source": c.source or c.id}
        for c in req.clips
    ]
    transitions = [
        {"id": t.id, "type": t.type, "durationSec": t.durationSec}
        for t in req.transitions
    ]
    plan = plan_finishing(
        clips,  # type: ignore[arg-type]
        transitions=transitions or None,  # type: ignore[arg-type]
        unify_style=req.unify_style,
        dissolve_sec=req.dissolve_sec,
    )
    return FinishingPlanResponse(
        steps=[FinishingStepDto(**s) for s in plan["steps"]],
        summary=plan["summary"],
        allAccepted=plan["allAccepted"],
    )


# ── 最后一公里 · 响度 / 静音 / 近重复扫描(Motion 片子的工具直调,可无头测)──────
from timeline_ai.finishing_loudness import plan_loudness_batch as _plan_loudness_batch
from timeline_ai.finishing_loudness import TrackLoudnessInput as _TrackLoudnessInput
from timeline_ai.finishing_neardup import cluster_near_duplicates as _cluster_near_dup
from timeline_ai.finishing_neardup import ClipHash as _ClipHash


class LoudnessScanTrackDto(BaseModel):
    track_index: int
    role: str = "default"
    media_path: str
    """该音轨代表性音频/视频文件的绝对路径(前端取轨上第一个有音频的 clip)。"""


class LoudnessScanRequest(BaseModel):
    tracks: list[LoudnessScanTrackDto] = Field(default_factory=lambda: [])


class LoudnessScanResultDto(BaseModel):
    trackIndex: int
    role: str
    targetLufs: float
    measuredLufs: float
    gainDb: float
    truePeakAfterDbtp: float
    needsLimiting: bool
    measuredLra: float | None = None
    dynamicRangeFlag: str = "unknown"


class LoudnessScanResponse(BaseModel):
    results: list[LoudnessScanResultDto]
    errors: list[str]
    skipped: list[int] = Field(default_factory=list)
    """轨号:太短(短于 loudnorm 的 400 ms 窗口)或无声,测不出响度,不调也不算失败(总指挥 11-16)。"""


@router.post("/finishing/loudness-scan", response_model=LoudnessScanResponse)
def route_loudness_scan(
    req: LoudnessScanRequest,
    handler: AppHandler = Depends(get_state_service),
) -> LoudnessScanResponse:
    """统一响度:逐轨用 ffmpeg loudnorm 实测 LUFS/真峰 → 按 role 归一算增益。

    测量是重副作用(走 handler.loudness_measure service,测试注 Fake);归一决策
    是纯函数 plan_loudness_batch。逐轨兜底:某轨测量失败只记 errors,不连累其它轨。
    """
    svc = getattr(handler, "loudness_measure", None)
    if svc is None:
        # app_handler 的 wiring 可能未含本 service(timeline 提交未带 app_handler);
        # 就地 lazy 构造 + 缓存。构造无副作用(仅 measure() 才 spawn ffmpeg)。
        from services.loudness_measure_service import LoudnessMeasureServiceImpl
        svc = LoudnessMeasureServiceImpl()
        try:
            handler.loudness_measure = svc
        except Exception:  # noqa: BLE001 — 缓存失败不致命,本次仍用新建实例
            pass
    from pathlib import Path as _Path
    from services.loudness_measure_service.loudness_measure_service import measured_or_none
    measured: list[_TrackLoudnessInput] = []
    errors: list[str] = []
    skipped: list[int] = []
    for t in req.tracks:
        p = _Path(t.media_path)
        if not p.is_absolute():
            errors.append(f"轨 {t.track_index}: media_path 必须是绝对路径")
            continue
        try:
            m = svc.measure(p)
        except Exception as exc:  # noqa: BLE001 — 逐轨兜底,失败不连累其它轨
            errors.append(f"轨 {t.track_index}: 测量失败 {exc}")
            continue
        # 总指挥 11-16: 0.3 s 的音效 loudnorm 测出 -inf(短于 400 ms 窗口),写进 JSON 就抛 ValueError、整个接口 500。
        # 测不出的(-inf / NaN)是太短或无声:跳过这条,其余照常
        lufs, peak = measured_or_none(m.measured_lufs), measured_or_none(m.measured_true_peak_dbtp)
        if lufs is None or peak is None:
            skipped.append(t.track_index)
            continue
        measured.append({
            "trackIndex": t.track_index,
            "role": t.role,
            "measuredLufs": lufs,
            "measuredTruePeakDbtp": peak,
            "measuredLra": measured_or_none(m.measured_lra),
        })
    plans = _plan_loudness_batch(measured)
    results = [
        LoudnessScanResultDto(
            trackIndex=p["trackIndex"], role=p["role"], targetLufs=p["targetLufs"],
            measuredLufs=p["measuredLufs"], gainDb=p["gainDb"],
            truePeakAfterDbtp=p["truePeakAfterDbtp"], needsLimiting=p["needsLimiting"],
            measuredLra=p["measuredLra"], dynamicRangeFlag=p["dynamicRangeFlag"],
        )
        for p in plans
    ]
    if not results and errors:
        raise HTTPError(500, f"响度测量全部失败:{errors[0]}")
    return LoudnessScanResponse(results=results, errors=errors, skipped=skipped)


# ── 内容感知去废话(silence auto-cut)——逐 clip 检测静音段 → 可剪除区间 ─────
class SilenceScanClipDto(BaseModel):
    clip_id: str
    media_path: str
    """该 clip 媒体文件的绝对路径(视频取音轨 / 音频直接测)。"""
    trim_start: float = 0.0
    """clip 可见源窗口起点(源内秒);只在窗口内规划剪除。"""
    src_duration: float = 0.0
    """clip 可见源时长(源内秒,= duration*speed);<=0 表示不限窗口上界。"""


class SilenceScanRequest(BaseModel):
    # max_length 防 DoS:每个 clip 触发一次 ffmpeg 音轨解码检测(子进程)
    clips: list[SilenceScanClipDto] = Field(default_factory=lambda: [], max_length=200)
    noise_db: float = Field(default=-35.0, ge=-90.0, le=0.0)
    """低于此响度判静音(dB);太高会误吞轻声说话。"""
    min_silence_sec: float = Field(default=0.8, ge=0.1, le=10.0)
    """短于此的静音不报(呼吸/顿号不算废话)。"""
    margin_sec: float = Field(default=0.15, ge=0.0, le=0.5)
    """每段静音两端内缩余量(留呼吸口,避免吃词头/尾)。"""
    min_cut_sec: float = Field(default=0.4, ge=0.1, le=10.0)
    """内缩后仍 ≥ 此才剪(短停顿是节奏,不剪)。"""


class SilenceIntervalDto(BaseModel):
    start: float    # 源内秒
    end: float


class SilenceScanResultDto(BaseModel):
    clipId: str
    silences: list[SilenceIntervalDto]   # 规划后的可剪除区间(源内秒)


class SilenceScanResponse(BaseModel):
    results: list[SilenceScanResultDto]
    errors: list[str]


@router.post("/finishing/silence-scan", response_model=SilenceScanResponse)
def route_silence_scan(
    req: SilenceScanRequest,
    handler: AppHandler = Depends(get_state_service),
) -> SilenceScanResponse:
    """内容感知去废话:逐 clip 跑 ffmpeg silencedetect → 静音段,内缩 margin + min_cut 门槛
    规划出**可剪除**区间(源内秒)。测量是重副作用(走 handler.silence_detect service,测试注
    Fake);解析 + 规划是纯函数(finishing_silencecut)。逐 clip 兜底:某 clip 失败只记 errors。
    与音频体检(整段 near_silent/clipping)正交 —— 这个找片内可删的死气。映射到时间线并走
    removeTimeRanges op 真删合拢在前端。
    """
    from timeline_ai.finishing_silencecut import plan_silence_cut

    svc = getattr(handler, "silence_detect", None)
    if svc is None:
        from services.silence_detect_service import SilenceDetectServiceImpl
        svc = SilenceDetectServiceImpl()
        try:
            handler.silence_detect = svc
        except Exception:  # noqa: BLE001
            pass
    results: list[SilenceScanResultDto] = []
    errors: list[str] = []
    for c in req.clips:
        p = Path(c.media_path)
        if not p.is_absolute():
            errors.append(f"clip {c.clip_id}: media_path 必须是绝对路径")
            continue
        try:
            raw = svc.measure(p, noise_db=req.noise_db, min_silence_sec=req.min_silence_sec)
        except Exception as exc:  # noqa: BLE001 — 逐 clip 兜底
            errors.append(f"clip {c.clip_id}: 检测失败 {exc}")
            continue
        src_end = (c.trim_start + c.src_duration) if c.src_duration > 0 else float("inf")
        planned = plan_silence_cut(
            raw, src_start=c.trim_start, src_end=src_end,
            margin_sec=req.margin_sec, min_cut_sec=req.min_cut_sec,
        )
        if not planned:
            continue   # 无可剪死气 → 不产结果
        results.append(SilenceScanResultDto(
            clipId=c.clip_id,
            silences=[SilenceIntervalDto(start=i["start"], end=i["end"]) for i in planned],
        ))
    if not results and errors and len(errors) == len(req.clips):
        raise HTTPError(500, f"静音检测全部失败:{errors[0]}")
    return SilenceScanResponse(results=results, errors=errors)


# ── 跨片段近重复检测(误拖两次的素材 / 反复用的同一段空镜)─────────────────
class NearDupClipDto(BaseModel):
    clip_id: str
    media_path: str
    """该 clip 代表性视频文件的绝对路径(取首个采样帧 dHash 当代表)。"""


class NearDupScanRequest(BaseModel):
    # max_length 防 DoS:每个 clip 触发一次代表帧抽取(子进程)
    clips: list[NearDupClipDto] = Field(default_factory=lambda: [], max_length=200)
    max_distance: int = Field(default=5, ge=0, le=64)
    """两 clip 代表帧 dHash 的 Hamming ≤ 此 → 判近重复。0=完全相同。"""


class DupClusterDto(BaseModel):
    clipIds: list[str]
    size: int
    maxDistance: int


class NearDupScanResponse(BaseModel):
    clusters: list[DupClusterDto]
    scanned: int            # 成功取到代表帧的 clip 数
    errors: list[str]


@router.post("/finishing/near-dup-scan", response_model=NearDupScanResponse)
def route_near_dup_scan(
    req: NearDupScanRequest,
    handler: AppHandler = Depends(get_state_service),
) -> NearDupScanResponse:
    """跨 clip 近重复检测:逐 clip 取代表帧 dHash → 按 Hamming 聚类找重复镜头。

    取帧/算 dHash 是重副作用(复用 handler.visual_similarity service,测试注 Fake);
    聚类是纯函数 cluster_near_duplicates。逐 clip 兜底:某 clip 取帧失败只记 errors。
    与 /analyze-similarity(单条视频内相邻帧静态段)正交 —— 那个查"片内无变化",
    这个查"片间撞脸"。
    """
    svc = getattr(handler, "visual_similarity", None)
    if svc is None:
        raise HTTPError(503, "visual_similarity service 未初始化")
    from pathlib import Path as _Path
    hashes: list[_ClipHash] = []
    errors: list[str] = []
    for c in req.clips:
        p = _Path(c.media_path)
        if not p.is_absolute():
            errors.append(f"clip {c.clip_id}: media_path 必须是绝对路径")
            continue
        try:
            res = svc.analyze_video(p, sample_fps=1.0, max_frames=1)
            frames = res.frames
            if not frames:
                raise RuntimeError("无可采样帧")
            hashes.append({"clipId": c.clip_id, "dhash": frames[0].dhash})
        except Exception as exc:  # noqa: BLE001 — 逐 clip 兜底
            errors.append(f"clip {c.clip_id}: 取帧失败 {exc}")
            continue
    clusters = _cluster_near_dup(hashes, max_distance=req.max_distance)
    return NearDupScanResponse(
        clusters=[
            DupClusterDto(clipIds=cl["clipIds"], size=cl["size"], maxDistance=cl["maxDistance"])
            for cl in clusters
        ],
        scanned=len(hashes),
        errors=errors,
    )
