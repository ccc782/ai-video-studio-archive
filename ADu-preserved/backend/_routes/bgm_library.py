"""BGM 音乐库管理路由 — list / upload / patch / delete / file stream.

跟 timeline_ai 路由是分开的:
  • timeline_ai 关心"算法和推荐",输入是字幕/上下文,输出是推荐排序
  • 本文件关心"库的 CRUD",输入是 mp3 文件/元数据,输出是 catalog entries

前端 BGM 库管理 UI 调本路由,推荐路由(timeline_ai)从库 service 读 catalog
做推荐 — 两条独立链路共享 BgmLibraryService 实例(由 AppHandler 持有)。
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
from services.bgm_library_service import (
    BgmLibraryEntry,
    BgmLibraryError,
    BgmLibraryService,
    MOOD_VOCAB,
    STYLE_VOCAB,
)
from services.bgm_library_service.categories import VLOG_POP, category_members
from state import get_state_service
from vendor_wording import plain_vendor_text

_logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/bgm-library", tags=["bgm-library"])


# ── DTOs ─────────────────────────────────────────────────────────────


class BgmLibraryEntryDto(BaseModel):
    id: str
    title: str
    filename: str
    original_filename: str
    mood_tags: list[str]
    style: str
    bpm: int | None = None
    duration_sec: float
    license: str = "CC0"
    note: str = ""
    added_at: int = 0
    remote_url: str = ""
    # ``url`` 给前端用 — 直接 <audio src=> 播放,不走 file:// 协议。
    # 前端通过 /api/bgm-library/file/{id} 拉文件,Electron / 浏览器都行得通。
    # 远程未缓存 entry 第一次 GET 时后端按需下载(几秒内)。
    url: str
    # ``cached`` UI 区分 ☁ 在线 / ✓ 已下载 — 也告诉用户"这首听起来要等几秒"
    cached: bool = False


def _to_dto(entry: BgmLibraryEntry, *, base_url: str = "/api/bgm-library/file") -> BgmLibraryEntryDto:
    """library entry → DTO,补 ``url`` + ``cached`` 字段。"""
    d = asdict(entry)
    return BgmLibraryEntryDto(
        **d,
        url=f"{base_url}/{d['id']}",
        cached=bool(d.get("filename")),  # filename 非空 = 已落本地缓存
    )


class ListLibraryResponse(BaseModel):
    entries: list[BgmLibraryEntryDto]
    mood_vocab: list[str] = Field(default_factory=list)
    """前端编辑器下拉用 — 跟 service 里 ``MOOD_VOCAB`` 一致。"""
    style_vocab: list[str] = Field(default_factory=list)


class LocalBgmPathResponse(BaseModel):
    path: str


class UpdateEntryRequest(BaseModel):
    """局部更新,None 字段跳过 — 跟 service.update_metadata 一一对应。
    bpm 传 0 表示"清空"(变 None)。"""
    title: str | None = None
    mood_tags: list[str] | None = None
    style: str | None = None
    bpm: int | None = None
    license: str | None = None
    note: str | None = None


# ── Helpers ──────────────────────────────────────────────────────────


def _require_lib(handler: AppHandler) -> BgmLibraryService:
    lib = getattr(handler, "bgm_library", None)
    if lib is None:
        raise HTTPError(503, "BGM 库服务未初始化(handler.bgm_library 为 None)")
    return lib


# ── Routes ───────────────────────────────────────────────────────────


@router.get("/list", response_model=ListLibraryResponse)
def route_list_library(
    handler: AppHandler = Depends(get_state_service),
) -> ListLibraryResponse:
    """列出库内所有 BGM,带 mood/style 词汇表给 UI 当下拉源。"""
    lib = _require_lib(handler)
    entries = lib.list_entries()
    # 02 / 用户 11-12: 「流行 Vlog」 (categories.py) shown and chosen as one more mood, first in the list
    root = getattr(lib, "root", None)  # the test fake has no folder
    members = category_members(root).get(VLOG_POP, set()) if isinstance(root, Path) else set()
    dtos = [_to_dto(e) for e in entries]
    for dto in dtos:
        if dto.id in members and VLOG_POP not in dto.mood_tags:
            dto.mood_tags = [VLOG_POP, *dto.mood_tags]
    return ListLibraryResponse(
        entries=dtos,
        mood_vocab=[VLOG_POP, *MOOD_VOCAB] if members else list(MOOD_VOCAB),
        style_vocab=list(STYLE_VOCAB),
    )


class RebuildLibraryResponse(BaseModel):
    total: int
    """重新 ingest 后库内 entry 总数。"""


@router.post("/rebuild", response_model=RebuildLibraryResponse)
def route_rebuild_library(
    handler: AppHandler = Depends(get_state_service),
) -> RebuildLibraryResponse:
    """从 admin / curated 源强制重新 ingest — 用户点"重新加载库"时调。

    Why: 用户报"音乐库未加载" — 启动期 ingest 走版本检查会跳过同版本，但
    用户本地 catalog 可能已经空了（fresh install 但 curated 没打包进去/
    cache 误删/catalog.json 损坏后重建为空）。这条路径无视版本检查重新
    拉一次,把库恢复到可用状态。
    """
    lib = _require_lib(handler)
    total = lib.rebuild_from_sources()
    return RebuildLibraryResponse(total=total)


@router.get("/file/{entry_id}")
def route_get_file(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> FileResponse:
    """音频文件流式响应 — 前端 <audio> 标签直接 src 这条路径。

    懒下载:本地缓存不存在但 entry 有 ``remote_url`` 时,自动触发下载
    (同步阻塞,几秒到十几秒),下载完落本地缓存,后续请求秒命中。
    """
    _logger.info("[BgmFile] GET id=%s — 路由命中", entry_id)
    lib = _require_lib(handler)
    try:
        path = lib.ensure_local(entry_id)
    except BgmLibraryError as exc:
        _logger.warning("[BgmFile] GET id=%s 失败: %s", entry_id, exc)
        raise HTTPError(404, f"BGM 不可用: {exc}") from exc
    _logger.info("[BgmFile] GET id=%s ok path=%s", entry_id, path)
    return FileResponse(str(path))


class BgmPrepareState(BaseModel):
    """总负责 11-14: a song being made ready on this machine for the preview: ready, downloading, failed (error),
    idle, missing."""
    state: str
    error: str | None = None


@router.post("/prepare/{entry_id}", response_model=BgmPrepareState)
def route_prepare(entry_id: str, handler: AppHandler = Depends(get_state_service)) -> BgmPrepareState:
    """Start making the song ready in the background (the library's own address, its mirror first; passing failures
    tried again); the preview asks GET /prepare/{id} until it is, instead of holding /file open for a minute."""
    lib = _require_lib(handler)
    state = lib.prepare(entry_id)
    if state.get("state") == "missing":
        raise HTTPError(404, f"BGM 不存在: {entry_id}")
    return BgmPrepareState(**state)


@router.get("/prepare/{entry_id}", response_model=BgmPrepareState)
def route_prepare_state(entry_id: str, handler: AppHandler = Depends(get_state_service)) -> BgmPrepareState:
    lib = _require_lib(handler)
    state = lib.prepare_state(entry_id)
    if state.get("state") == "missing":
        raise HTTPError(404, f"BGM 不存在: {entry_id}")
    return BgmPrepareState(**state)


@router.get("/resolve/{entry_id}", response_model=LocalBgmPathResponse)
def route_resolve_file(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> LocalBgmPathResponse:
    """Resolve a stable library id to the local file used by native export.

    The authenticated renderer persists only ``/api/bgm-library/file/{id}``.
    Native ffmpeg export cannot consume that relative URL, so it resolves the
    entry immediately before export. ``ensure_local`` also downloads remote
    catalog entries once, keeping dynamic ports and auth tokens out of project
    files and export payload fingerprints.
    """
    lib = _require_lib(handler)
    try:
        path = lib.ensure_local(entry_id)
    except BgmLibraryError as exc:
        raise HTTPError(404, f"BGM 不可用: {exc}") from exc
    return LocalBgmPathResponse(path=str(path.resolve()))


@router.post("/upload", response_model=BgmLibraryEntryDto)
async def route_upload(
    file: UploadFile = File(...),
    title: str = Form(...),
    # mood_tags 按逗号分隔的字符串 — multipart form 不直接支持 list[str],
    # 路由层 split 后送给 service。
    mood_tags: str = Form(""),
    # SP2 · style 改为可选:留空时 service 让 Gemini 听样本自动推断 mood/style/bpm。
    style: str = Form(""),
    bpm: int | None = Form(None),
    duration_sec: float = Form(0.0),
    license: str = Form("CC0"),
    note: str = Form(""),
    handler: AppHandler = Depends(get_state_service),
) -> BgmLibraryEntryDto:
    """上传 mp3 到库。multipart/form-data,字段:
        file        - 二进制音频文件
        title       - 必填,显示名
        mood_tags   - 逗号分隔,例 "chill,warm";留空则 Gemini 自动推断(SP2)
        style       - 可选,例 "lofi";留空则 Gemini 自动推断(SP2)
        bpm         - 可选,正整数
        duration_sec- 前端 audio.duration 测出来传过来(后端不读音频元数据)
        license     - 默认 CC0
        note        - 一句话描述
    """
    lib = _require_lib(handler)
    original_filename = file.filename or "uploaded.mp3"
    # 落 tempfile 而非直接给 service Path('uploaded.mp3') — UploadFile 是
    # SpooledTemporaryFile 包装,没有"真路径";service.add_file 需要从磁盘 copy。
    suffix = Path(original_filename).suffix.lower() or ".mp3"
    tmp = tempfile.NamedTemporaryFile(prefix="bgm_upload_", suffix=suffix, delete=False)
    try:
        try:
            while True:
                chunk = await file.read(1 << 20)  # 1MB
                if not chunk:
                    break
                tmp.write(chunk)
        finally:
            tmp.close()
        tags_list = [t.strip() for t in mood_tags.split(",") if t.strip()]
        try:
            entry = lib.add_file(
                src_path=Path(tmp.name),
                original_filename=original_filename,
                title=title,
                mood_tags=tags_list,
                style=style,
                bpm=bpm,
                duration_sec=duration_sec,
                license=license,
                note=note,
            )
        except BgmLibraryError as exc:
            raise HTTPError(400, str(exc)) from exc
    finally:
        # 总是清理 tmp,不论上传成功还是 service 拒收
        try:
            Path(tmp.name).unlink(missing_ok=True)
        except OSError:
            pass
    return _to_dto(entry)


@router.patch("/entry/{entry_id}", response_model=BgmLibraryEntryDto)
def route_update_entry(
    entry_id: str,
    req: UpdateEntryRequest,
    handler: AppHandler = Depends(get_state_service),
) -> BgmLibraryEntryDto:
    lib = _require_lib(handler)
    try:
        entry = lib.update_metadata(
            entry_id,
            title=req.title,
            mood_tags=req.mood_tags,
            style=req.style,
            bpm=req.bpm,
            license=req.license,
            note=req.note,
        )
    except BgmLibraryError as exc:
        raise HTTPError(400, str(exc)) from exc
    return _to_dto(entry)


@router.delete("/entry/{entry_id}")
def route_delete_entry(
    entry_id: str,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, str]:
    lib = _require_lib(handler)
    try:
        lib.remove(entry_id)
    except BgmLibraryError as exc:
        raise HTTPError(404, str(exc)) from exc
    return {"status": "ok", "removed": entry_id}


# ── 批量导入 ─────────────────────────────────────────────────────────


class ImportPackRequest(BaseModel):
    pack_id: str = Field(min_length=1)
    """seed pack 标识。当前可用:``opengameart_cc0``。后续加包注册到
    ``seed_packs.list_seed_packs()`` 即可。"""


class ImportTrackResult(BaseModel):
    title: str
    status: str   # "added" / "skipped" / "failed"
    entry_id: str = ""
    error: str = ""


class ImportPackResponse(BaseModel):
    pack_id: str
    total: int
    added: int
    skipped: int
    failed: int
    results: list[ImportTrackResult]


@router.post("/import-pack", response_model=ImportPackResponse)
def route_import_pack(
    req: ImportPackRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ImportPackResponse:
    """从预设包批量导入 — 下载每条 URL → 落到 library 目录 → 写 catalog.

    单条失败不阻断整体:某 URL 404 / 下载超时 / 文件破损 → 那条 status=failed,
    其他继续。前端拿 results 渲染表格。

    去重:service.add_file 内部基于文件内容 sha1 dedupe,同曲多次导入只占
    一份。
    """
    import tempfile
    import requests
    from services.bgm_library_service.seed_packs import list_seed_packs

    lib = _require_lib(handler)
    packs = list_seed_packs()
    if req.pack_id not in packs:
        raise HTTPError(400, f"未知 seed pack: {req.pack_id}(可用: {list(packs.keys())})")

    tracks = packs[req.pack_id]
    results: list[ImportTrackResult] = []
    existing_ids = {e.id for e in lib.list_entries()}

    for track in tracks:
        # 下载到 tmpfile,然后调 service.add_file
        suffix = Path(track.url.split("?")[0]).suffix or ".mp3"
        tmp = tempfile.NamedTemporaryFile(prefix="bgm_seed_", suffix=suffix, delete=False)
        try:
            try:
                resp = requests.get(track.url, timeout=60, stream=True)
                if not resp.ok:
                    results.append(ImportTrackResult(
                        title=track.title, status="failed",
                        error=f"HTTP {resp.status_code}",
                    ))
                    continue
                for chunk in resp.iter_content(chunk_size=1 << 16):
                    if chunk:
                        tmp.write(chunk)
                tmp.close()
            except requests.RequestException as exc:
                results.append(ImportTrackResult(
                    title=track.title, status="failed",
                    error=f"download: {exc}",
                ))
                try:
                    tmp.close()
                except Exception:
                    pass
                continue

            try:
                entry = lib.add_file(
                    src_path=Path(tmp.name),
                    original_filename=Path(track.url).name,
                    title=track.title,
                    mood_tags=list(track.mood_tags),
                    style=track.style,
                    bpm=track.bpm,
                    license=track.license,
                    note=(track.note + (f" — {track.attribution}" if track.attribution else "")).strip(),
                )
            except BgmLibraryError as exc:
                results.append(ImportTrackResult(
                    title=track.title, status="failed", error=plain_vendor_text(str(exc)),
                ))
                continue
            if entry.id in existing_ids:
                results.append(ImportTrackResult(
                    title=track.title, status="skipped",
                    entry_id=entry.id, error="already in library",
                ))
            else:
                existing_ids.add(entry.id)
                results.append(ImportTrackResult(
                    title=track.title, status="added", entry_id=entry.id,
                ))
        finally:
            try:
                Path(tmp.name).unlink(missing_ok=True)
            except OSError:
                pass

    added = sum(1 for r in results if r.status == "added")
    skipped = sum(1 for r in results if r.status == "skipped")
    failed = sum(1 for r in results if r.status == "failed")
    return ImportPackResponse(
        pack_id=req.pack_id, total=len(tracks),
        added=added, skipped=skipped, failed=failed,
        results=results,
    )


class ImportFolderRequest(BaseModel):
    folder_path: str = Field(min_length=1)
    """用户机器上的文件夹绝对路径。后端 scan 这个目录下所有 mp3/wav/m4a/ogg,
    每个文件作为一条 entry 加入库。文件名(不含扩展名)作 title,mood_tags
    默认空 — 用户上传后到管理 UI 编辑。"""
    recursive: bool = True
    default_mood_tags: list[str] = Field(default_factory=list)
    """所有导入项的初始 mood tags(同套用于整批,如"用户上传"等)。"""
    default_style: str = "imported"


@router.post("/import-folder", response_model=ImportPackResponse)
def route_import_folder(
    req: ImportFolderRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ImportPackResponse:
    """扫描本地文件夹批量导入 — 用户自己下载了一堆 mp3 / wav,指给我们.

    跟 import-pack 用同一个 ImportPackResponse 形状,前端共享结果展示组件.
    """
    from services.bgm_library_service import ALLOWED_AUDIO_EXTS

    lib = _require_lib(handler)
    folder = Path(req.folder_path).expanduser()
    if not folder.is_dir():
        raise HTTPError(400, f"文件夹不存在: {folder}")

    files: list[Path] = []
    if req.recursive:
        for ext in ALLOWED_AUDIO_EXTS:
            files.extend(folder.rglob(f"*{ext}"))
    else:
        for ext in ALLOWED_AUDIO_EXTS:
            files.extend(folder.glob(f"*{ext}"))
    # 跳过 macOS .DS_Store / __MACOSX / etc 路径下的隐藏文件
    files = [f for f in files if not any(p.startswith(".") for p in f.parts)]
    files.sort()

    results: list[ImportTrackResult] = []
    existing_ids = {e.id for e in lib.list_entries()}

    for fp in files:
        title = fp.stem.replace("_", " ").replace("-", " ").strip() or fp.name
        try:
            entry = lib.add_file(
                src_path=fp,
                original_filename=fp.name,
                title=title,
                mood_tags=req.default_mood_tags,
                style=req.default_style,
                license="user-provided",
                note=f"批量导入自 {folder}",
            )
        except BgmLibraryError as exc:
            results.append(ImportTrackResult(title=title, status="failed", error=plain_vendor_text(str(exc))))
            continue
        if entry.id in existing_ids:
            results.append(ImportTrackResult(
                title=title, status="skipped",
                entry_id=entry.id, error="already in library",
            ))
        else:
            existing_ids.add(entry.id)
            results.append(ImportTrackResult(
                title=title, status="added", entry_id=entry.id,
            ))

    added = sum(1 for r in results if r.status == "added")
    skipped = sum(1 for r in results if r.status == "skipped")
    failed = sum(1 for r in results if r.status == "failed")
    return ImportPackResponse(
        pack_id=f"folder:{folder.name}", total=len(files),
        added=added, skipped=skipped, failed=failed,
        results=results,
    )


class ListPacksResponse(BaseModel):
    packs: list[dict[str, object]]
    """每个 pack 的元数据:{id, name, count, description, sample_titles}"""


@router.get("/seed-packs", response_model=ListPacksResponse)
def route_list_seed_packs() -> ListPacksResponse:
    """列出可用预设包元数据 — 前端"导入预设音乐包"按钮选择源用."""
    from services.bgm_library_service.seed_packs import list_seed_packs
    packs = list_seed_packs()
    return ListPacksResponse(packs=[
        {
            "id": pack_id,
            "name": _pack_display_name(pack_id),
            "count": len(tracks),
            "description": _pack_description(pack_id),
            "sample_titles": [t.title for t in tracks[:5]],
        }
        for pack_id, tracks in packs.items()
    ])


def _pack_display_name(pack_id: str) -> str:
    return {
        "opengameart_cc0": "OpenGameArt CC0 精选",
    }.get(pack_id, pack_id)


def _pack_description(pack_id: str) -> str:
    return {
        "opengameart_cc0": (
            "OpenGameArt 公共领域(CC0)音乐 — 影视氛围/悬疑/史诗/世界风/"
            "都市风全覆盖,无版权限制。商用免费免署名。"
        ),
    }.get(pack_id, "")


# ── 在线 catalog 导入 (Lazy mode) ───────────────────────────────────


class ImportOnlineRequest(BaseModel):
    source: str = Field(default="archive_org")
    """目前可用:``archive_org``(无需 auth)。后续加 jamendo / pixabay 等
    需要 admin panel 配 client_id 的源同样形式接入。"""
    target_count: int = Field(default=300, ge=10, le=2000)
    """期望入库数量。Archive.org 实际可能比这多(每张专辑 ~4 首),路由层
    会精确截断到 target_count。"""


@router.post("/import-online", response_model=ImportPackResponse)
def route_import_online(
    req: ImportOnlineRequest,
    handler: AppHandler = Depends(get_state_service),
) -> ImportPackResponse:
    """在线 BGM 库批量导入 — 不下载文件,只录 catalog 元数据。

    实施细节:
      • Archive.org 路径多 query (ambient/cinematic/electronic/acoustic/piano)
        + concurrent metadata 调用,300 首预计 5-15s(取决于网速)
      • 每条 entry 落 catalog with ``remote_url=...``,``filename=""``
      • 用户在 modal 里看到的是 "☁ 在线" 标签 → 点选试听 / 应用时触发
        ``/file/{id}`` 路由的 ensure_local → 后台下载 → 落本地缓存
      • 第二次同 entry 选用秒命中本地缓存
    """
    lib = _require_lib(handler)

    if req.source == "archive_org":
        from services.bgm_library_service.archive_org_fetcher import (
            fetch_archive_org_catalog,
        )
        try:
            tracks = fetch_archive_org_catalog(target_count=req.target_count)
        except Exception as exc:
            raise HTTPError(503, f"Archive.org 拉取失败: {exc}") from exc
    else:
        raise HTTPError(400, f"未知 source: {req.source}(可用: archive_org)")

    results: list[ImportTrackResult] = []
    existing_ids = {e.id for e in lib.list_entries()}
    for tr in tracks:
        try:
            entry = lib.add_remote_entry(
                remote_url=tr.remote_url,
                title=tr.title,
                mood_tags=list(tr.mood_tags),
                style=tr.style,
                duration_sec=tr.duration_sec,
                license=tr.license,
                note=tr.note,
            )
        except BgmLibraryError as exc:
            results.append(ImportTrackResult(title=tr.title, status="failed", error=plain_vendor_text(str(exc))))
            continue
        if entry.id in existing_ids:
            results.append(ImportTrackResult(
                title=tr.title, status="skipped",
                entry_id=entry.id, error="already in library",
            ))
        else:
            existing_ids.add(entry.id)
            results.append(ImportTrackResult(
                title=tr.title, status="added", entry_id=entry.id,
            ))

    added = sum(1 for r in results if r.status == "added")
    skipped = sum(1 for r in results if r.status == "skipped")
    failed = sum(1 for r in results if r.status == "failed")
    return ImportPackResponse(
        pack_id=f"online:{req.source}",
        total=len(tracks),
        added=added, skipped=skipped, failed=failed,
        results=results,
    )
