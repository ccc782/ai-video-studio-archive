"""SFX 音效库管理路由 — list / upload / patch / delete / file stream。

镜像 bgm_library.py 结构，差异：
  • mood_tags / style → category + tags
  • bpm 字段去掉（SFX 无 BPM 概念）
  • 单独 prefix ``/api/sfx-library`` — 跟 BGM 库独立 CRUD

前端 SfxLibraryModal 调本路由；智能匹配（recommend-sfx）按 BGM 路线后续
加在 timeline_ai 路由里。
"""

from __future__ import annotations

import logging
import tempfile
from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from app_handler import AppHandler
from services.sfx_library_service import (
    CATEGORY_VOCAB,
    TAG_SUGGESTIONS,
    SfxLibraryEntry,
    SfxLibraryError,
    SfxLibraryService,
)
from state import get_state_service

_logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/sfx-library", tags=["sfx-library"])


# ── DTOs ─────────────────────────────────────────────────────────────


class SfxLibraryEntryDto(BaseModel):
    id: str
    title: str
    filename: str
    original_filename: str
    category: str
    tags: list[str]
    duration_sec: float
    license: str = "CC0"
    note: str = ""
    added_at: int = 0
    remote_url: str = ""
    # P0 来源/license 元数据 — UI 显示来源标签(custom/freesound/…)+ 合规审计。
    source: str = "freesound"
    author: str = ""
    attribution_required: bool = False
    commercial_ok: bool = True
    redistribution_standalone_ok: bool = False
    source_url: str = ""
    # 内置库富标注（docs/SFX_BUNDLED_LIBRARY.md）；用户库条目为默认值
    bundled: bool = False
    pack: str = ""            # basic=基本音效 | full=全部音效（下载包） | ""=用户库
    title_en: str = ""
    subcategory: str = ""
    family: str = ""
    description: str = ""
    use_for: list[str] = Field(default_factory=list)
    avoid_for: list[str] = Field(default_factory=list)
    style: str = ""
    mood: list[str] = Field(default_factory=list)
    intensity: str = ""
    sync_meets: str = ""
    sync_at: float | None = None
    fits_seconds: list[float] | None = None
    under_voiceover_db: float | None = None
    ok_under_speech: bool = False
    loopable: bool = False
    pairs_with: list[str] = Field(default_factory=list)
    quality: int = 0
    norm_gain_db: float = 0.0
    level_lufs: float | None = None
    variant_note: str = ""
    # 前端 <audio src=> 用 — 走 /api/sfx-library/file/{id}，跟 BGM 同口径
    url: str
    cached: bool = False


def _to_dto(entry: SfxLibraryEntry, *, base_url: str = "/api/sfx-library/file") -> SfxLibraryEntryDto:
    d = asdict(entry)
    return SfxLibraryEntryDto(
        **d,
        url=f"{base_url}/{d['id']}",
        cached=bool(d.get("filename")),
    )


class ListLibraryResponse(BaseModel):
    entries: list[SfxLibraryEntryDto]
    category_vocab: list[str] = Field(default_factory=list)
    """前端编辑器下拉用 — 跟 service 里 ``CATEGORY_VOCAB`` 一致。"""
    tag_suggestions: list[str] = Field(default_factory=list)
    """前端 tag 输入框 autocomplete 建议词。tag 本身不强约束。"""


class LocalSfxPathResponse(BaseModel):
    path: str


class UpdateEntryRequest(BaseModel):
    """局部更新，None 字段跳过。"""
    title: str | None = None
    category: str | None = None
    tags: list[str] | None = None
    license: str | None = None
    note: str | None = None


# ── Helpers ──────────────────────────────────────────────────────────


def _require_lib(handler: AppHandler) -> SfxLibraryService:
    lib = getattr(handler, "sfx_library", None)
    if lib is None:
        raise HTTPError(503, "SFX 库服务未初始化(handler.sfx_library 为 None)")
    return lib


# ── Routes ───────────────────────────────────────────────────────────


@router.get("/list", response_model=ListLibraryResponse)
def route_list_library(
    handler: AppHandler = Depends(get_state_service),
) -> ListLibraryResponse:
    """列出库内所有 SFX，带 category/tag 词汇表给 UI 当下拉/建议源。"""
    lib = _require_lib(handler)
    entries = lib.list_entries()
    return ListLibraryResponse(
        entries=[_to_dto(e) for e in entries],
        category_vocab=list(CATEGORY_VOCAB),
        tag_suggestions=list(TAG_SUGGESTIONS),
    )


class SearchSfxRequest(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=8, ge=1, le=30)
    category: str | None = None
    pack: str | None = None   # basic | full；None = 已安装的全部


class SfxSearchHit(BaseModel):
    entry: SfxLibraryEntryDto
    score: float
    matched_tokens: list[str] = Field(default_factory=list)


class SearchSfxResponse(BaseModel):
    hits: list[SfxSearchHit]
    backend: str = "keyword"   # keyword | clap(语义,可选 extra)


@router.post("/search", response_model=SearchSfxResponse)
def route_search_sfx(
    req: SearchSfxRequest,
    handler: AppHandler = Depends(get_state_service),
) -> SearchSfxResponse:
    """**共享音效检索**(时间线 NLE + 口播视觉模版共用):在统一 catalog(Freesound +
    24 个 custom 视觉模版音 + 后续 Sonniss/CC0 种子)里按描述检索 top-k。

    当前后端 = 关键词/双语 tag 重合度评分(`recommend_sfx_by_query`,零 LLM、近 0 延迟,
    覆盖统一库)。语义检索(CLAP + sqlite-vec,跨语言「撞门→door slam」)为可选 extra,
    安装后在此切换 backend='clap';未装则优雅回退关键词(见 docs/SFX_UPGRADE_PLAN.md P1)。
    """
    from timeline_ai.sfx_recommender import recommend_sfx_by_query
    lib = _require_lib(handler)
    entries = [e for e in lib.list_entries() if not req.pack or e.pack == req.pack]
    recs = recommend_sfx_by_query(
        req.query, entries, top_k=req.top_k, category_filter=req.category,
    )
    hits = [
        SfxSearchHit(
            entry=_to_dto(r.entry), score=float(r.score), matched_tokens=list(r.matched_tokens),
        )
        for r in recs
    ]
    return SearchSfxResponse(hits=hits, backend="keyword")


class AutoCuesRequest(BaseModel):
    # description 或 narration 至少给一个;use_llm 时优先 narration。
    description: str = ""
    duration_ms: int = Field(ge=1, le=600_000)
    max_cues: int = Field(default=2, ge=1, le=5)
    # 'custom_wav' = 只用可直接渲染的 24 个视觉模版音(给口播视觉模版);None = 任意(时间线/通用)。
    source_filter: str | None = None
    # P3b:use_llm + narration → 让 LLM 读内容出音效时间表;失败/空回落 P3a 确定性。
    use_llm: bool = False
    narration: str | None = None
    llm_provider: str = ""
    llm_model: str = ""


class AutoCueDto(BaseModel):
    at_ms: int
    clip: str       # 共享库 entry id(= 渲染层 clip 名 / 时间线可拉)
    volume: float
    event: str      # entrance | accent | impact | ambient
    title: str = ""


class AutoCuesResponse(BaseModel):
    cues: list[AutoCueDto]
    backend: str = "deterministic"   # deterministic | llm


# ── 「全部音效」下载包 ───────────────────────────────────────────────


class SfxPackStatusDto(BaseModel):
    pack_id: str
    title: str
    available: bool
    installed: bool
    state: str
    count: int
    bytes_total: int
    bytes_done: int
    installed_sha256: str = ""
    error: str = ""


class SfxPacksResponse(BaseModel):
    basic_count: int
    packs: list[SfxPackStatusDto]


def _require_packs(lib: SfxLibraryService) -> SfxLibraryService:
    if not hasattr(lib, "pack_status"):
        raise HTTPError(503, "音效包服务不可用")
    return lib


@router.get("/packs", response_model=SfxPacksResponse)
def route_list_packs(handler: AppHandler = Depends(get_state_service)) -> SfxPacksResponse:
    """基本音效条数 + 「全部音效」下载包状态（是否已上线、是否已安装、下载进度）。"""
    lib = _require_packs(_require_lib(handler))
    basic = sum(1 for e in lib.list_entries() if e.pack == "basic")
    return SfxPacksResponse(basic_count=basic, packs=[SfxPackStatusDto(**lib.pack_status("full"))])  # type: ignore[attr-defined]


@router.post("/packs/{pack_id}/download", response_model=SfxPackStatusDto)
def route_download_pack(pack_id: str, handler: AppHandler = Depends(get_state_service)) -> SfxPackStatusDto:
    """开始下载（后台进行，轮询 /packs 看进度）。只接受固定包名，下载地址来自随安装包的清单。"""
    lib = _require_packs(_require_lib(handler))
    if pack_id != "full":
        raise HTTPError(404, f"未知音效包: {pack_id}")
    try:
        return SfxPackStatusDto(**lib.start_pack_download(pack_id))  # type: ignore[attr-defined]
    except SfxLibraryError as exc:
        raise HTTPError(409, str(exc)) from exc


@router.post("/packs/{pack_id}/cancel", response_model=SfxPackStatusDto)
def route_cancel_pack(pack_id: str, handler: AppHandler = Depends(get_state_service)) -> SfxPackStatusDto:
    lib = _require_packs(_require_lib(handler))
    if pack_id != "full":
        raise HTTPError(404, f"未知音效包: {pack_id}")
    return SfxPackStatusDto(**lib.cancel_pack_download(pack_id))  # type: ignore[attr-defined]


@router.post("/auto-cues", response_model=AutoCuesResponse)
def route_auto_cues(
    req: AutoCuesRequest,
    handler: AppHandler = Depends(get_state_service),
) -> AutoCuesResponse:
    """Auto-Foley:给 shot 描述/narration + 时长,**自动**产 SFX cue 时间表,复用统一共享库
    语义检索。视觉模版当 sfxCues、时间线当建议 clip——两边共用。
    · `use_llm=True` + narration → LLM 编排(P3b,读内容出音效时间表);
    · 否则 / LLM 不可用 / 空产出 → 确定性首版(P3a:入场 whoosh + 中段 accent,零 LLM)。"""
    from sfx.auto_foley import LlmSfxScheduler, auto_sfx_cues
    lib = _require_lib(handler)
    entries = lib.list_entries()
    backend = "deterministic"
    cues = []  # type: ignore[var-annotated]

    if req.use_llm and (req.narration or "").strip():
        router_obj = getattr(handler, "llm_router", None)
        if router_obj is not None:
            try:
                llm = router_obj.resolve(provider=req.llm_provider, model=req.llm_model)
                cues = LlmSfxScheduler(llm, req.llm_model).schedule(
                    str(req.narration), req.duration_ms, entries,
                    max_cues=req.max_cues, source_filter=req.source_filter,
                )
                if cues:
                    backend = "llm"
            except Exception:  # noqa: BLE001 — LLM 路径任何问题 → 回落确定性
                cues = []

    if not cues:  # 确定性兜底(LLM 关 / 不可用 / 空产出)。
        cues = auto_sfx_cues(
            req.narration or req.description, req.duration_ms, entries,
            max_cues=req.max_cues, source_filter=req.source_filter,
        )
    return AutoCuesResponse(
        backend=backend,
        cues=[AutoCueDto(at_ms=c.at_ms, clip=c.clip, volume=c.volume, event=c.event, title=c.title)
              for c in cues],
    )


@router.get("/file/{entry_id}")
def route_get_file(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> FileResponse:
    """音效文件流式响应。跟 BGM 同口径懒下载逻辑。"""
    _logger.info("[SfxFile] GET id=%s — 路由命中", entry_id)
    lib = _require_lib(handler)
    try:
        path = lib.ensure_local(entry_id)
    except SfxLibraryError as exc:
        _logger.warning("[SfxFile] GET id=%s 失败: %s", entry_id, exc)
        raise HTTPError(404, f"SFX 不可用: {exc}") from exc
    _logger.info("[SfxFile] GET id=%s ok path=%s", entry_id, path)
    return FileResponse(str(path))


@router.get("/resolve/{entry_id}", response_model=LocalSfxPathResponse)
def route_resolve_file(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> LocalSfxPathResponse:
    """Resolve a stable SFX id to the local file used by native export."""
    lib = _require_lib(handler)
    try:
        path = lib.ensure_local(entry_id)
    except SfxLibraryError as exc:
        raise HTTPError(404, f"SFX 不可用: {exc}") from exc
    return LocalSfxPathResponse(path=str(path.resolve()))


@router.post("/upload", response_model=SfxLibraryEntryDto)
async def route_upload(
    file: UploadFile = File(...),
    title: str = Form(...),
    category: str = Form(...),
    # tags 按逗号分隔字符串 — multipart form 不直接支持 list[str]。
    tags: str = Form(""),
    duration_sec: float = Form(0.0),
    license: str = Form("CC0"),
    note: str = Form(""),
    handler: AppHandler = Depends(get_state_service),
) -> SfxLibraryEntryDto:
    """上传 SFX 文件。multipart/form-data 字段：
        file        - 二进制音频
        title       - 必填，显示名
        category    - 必填，CATEGORY_VOCAB 之一
        tags        - 逗号分隔，例 "door,wood,creak"
        duration_sec- 前端 audio.duration 测出来传过来
        license     - 默认 CC0
        note        - 一句话描述
    """
    lib = _require_lib(handler)
    original_filename = file.filename or "uploaded.mp3"
    suffix = Path(original_filename).suffix.lower() or ".mp3"
    tmp = tempfile.NamedTemporaryFile(prefix="sfx_upload_", suffix=suffix, delete=False)
    try:
        try:
            while True:
                chunk = await file.read(1 << 20)  # 1MB
                if not chunk:
                    break
                tmp.write(chunk)
        finally:
            tmp.close()
        tags_list = [t.strip() for t in tags.split(",") if t.strip()]
        try:
            entry = lib.add_file(
                src_path=Path(tmp.name),
                original_filename=original_filename,
                title=title,
                category=category,
                tags=tags_list,
                duration_sec=duration_sec,
                license=license,
                note=note,
            )
        except SfxLibraryError as exc:
            raise HTTPError(400, str(exc)) from exc
        return _to_dto(entry)
    finally:
        try:
            Path(tmp.name).unlink(missing_ok=True)
        except OSError:
            pass


@router.patch("/entry/{entry_id}", response_model=SfxLibraryEntryDto)
def route_update_entry(
    entry_id: str,
    request: UpdateEntryRequest,
    handler: AppHandler = Depends(get_state_service),
) -> SfxLibraryEntryDto:
    """局部更新 entry 的 metadata。"""
    lib = _require_lib(handler)
    try:
        entry = lib.update_metadata(
            entry_id,
            title=request.title,
            category=request.category,
            tags=request.tags,
            license=request.license,
            note=request.note,
        )
    except SfxLibraryError as exc:
        msg = str(exc)
        # entry 不存在 → 404；其它都是输入校验 → 400
        code = 404 if "不存在" in msg else 400
        raise HTTPError(code, msg) from exc
    return _to_dto(entry)


@router.delete("/entry/{entry_id}")
def route_delete_entry(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, bool]:
    """删除 entry — catalog 行 + 本地文件一起清。"""
    lib = _require_lib(handler)
    try:
        lib.remove(entry_id)
    except SfxLibraryError as exc:
        msg = str(exc)
        code = 404 if "不存在" in msg else 500
        raise HTTPError(code, msg) from exc
    return {"ok": True}
