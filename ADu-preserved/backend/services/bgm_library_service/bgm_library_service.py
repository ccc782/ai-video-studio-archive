"""跨工程的 BGM 音乐库 — 用户/管理员收集 royalty-free mp3 后,所有短剧
工程共享。本服务是 catalog.json + 音频文件的薄包装。

为啥单独建 service 而不是塞 bgm_engine.py:
  • bgm_engine 是无状态的"读 catalog → 出推荐"算法,不关心 catalog 怎么
    持久化。把 IO 拆出来让算法路径继续 pure(测试不需要碰磁盘)。
  • catalog 是跨工程资源,跟项目状态(project_dir/)没关系。
  • 后续加"自动 mood-tag(Gemini 听 mp3)"是侧效应,放算法层会污染纯函数。

存储布局:
  app_data_root() / "bgm-library" /
    ├── catalog.json                ← source of truth(进程内 in-memory 缓存)
    ├── <safe_id>.mp3
    ├── <safe_id>.mp3
    └── ...

文件命名 ``<safe_id>.mp3`` 而非保留原文件名 — 避免用户上传"我的(2).mp3"
之类的怪名字撞到 macOS / Windows 路径规则,也跟元数据 id 一一对应方便
join。原文件名保留在 catalog entry 的 ``original_filename`` 字段。

并发:
  • Service 实例由 AppHandler 单例持有,所有路由调同一个实例。
  • 加锁: ``threading.Lock`` 保护 catalog.json 读写,避免并发上传时丢数据。
  • 上传走磁盘 IO(copy_file),不在锁内做以免长时间 hold lock。
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
import threading
import uuid

from services.bgm_library_service.categories import install_categories
from services.bgm_library_service.mirror import install_mirror, mirror_of, read_mirror
from services.public_media import get_stream
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Protocol, cast

_logger = logging.getLogger(__name__)
# 11-15 (后端全量测试崩溃 Bus error): two requests for the same new song probed it at once through libsndfile/audioread
# and the native decoder crashed the whole process (2 runs in 5 of test_one_download_of_a_song_when_asked_twice_at_once).
# A song is probed once in its life: one probe at a time, and none once another request has filled what was missing.
_PROBE_LOCK = threading.Lock()

# Catalog schema version. 用户已有 v1 catalog 时,启动后 service 检查
# 这个 number,>1 的迁移加在 ``_migrate_catalog``。当前没有迁移路径,
# 但提前留口免得后面加字段时被迫做 catalog rebuild。
_CATALOG_VERSION = 1

# 预设词汇表 — 跟 bgm_engine.py 一致(LLM 选 mood 也用这套词)。
# 库管理 UI 也读这个,做下拉框约束,避免用户填"开心"/"嗨"/"happy"/"开心的"
# 这种近义但不重叠的 tag 碎片化。
MOOD_VOCAB = (
    "uplifting", "inspiring", "chill", "warm", "tense", "suspense",
    "energetic", "fun", "calm", "thoughtful", "heroic", "dramatic",
    "intimate", "sad", "romantic", "epic", "mysterious",
)

STYLE_VOCAB = (
    "cinematic", "lofi", "pop", "ambient", "orchestral", "electronic",
    "acoustic", "rock", "jazz", "folk", "soundtrack",
)

# 支持的音频扩展名 — 上传时白名单校验,避免用户传 wmv / aac 等
# 浏览器 <audio> 不一定支持的格式。后续要扩 wav/flac 把后缀加这。
ALLOWED_AUDIO_EXTS = frozenset({".mp3", ".wav", ".m4a", ".ogg"})


@dataclass
class BgmLibraryEntry:
    """跟 ``bgm_engine.BgmCatalogEntry`` 一致的形状,但多了持久化所需字段
    (``id`` / ``filename`` / ``original_filename`` / ``added_at`` /
    ``remote_url``)。

    Lazy / 远程模式:
      • ``remote_url`` 非空 = 该 entry 来自在线源(Jamendo / Archive.org / etc),
        catalog 录入时不下载文件 — 几百条 metadata 几 KB 瞬间入库
      • ``filename`` 非空 = 已下载到本地 cache 目录(``<id>.mp3``),
        ensure_local() 返直接返路径,下次秒命中
      • 两者都空 = 异常 entry(catalog 损坏),路由层拒绝服务
    """
    id: str
    title: str
    filename: str                          # 已缓存的本地文件名,空 = 未缓存(仅远程)
    original_filename: str                 # 用户上传原名 / 远程 URL basename,UI 展示
    mood_tags: list[str]
    style: str
    bpm: int | None = None
    duration_sec: float = 0.0
    license: str = "CC0"
    note: str = ""
    added_at: int = 0                      # epoch seconds
    remote_url: str = ""                   # 远程源 URL,非空时 ensure_local 按需下载


@dataclass
class _CatalogPayload:
    """catalog.json 顶层结构。version 字段允许后续 schema 迁移。

    ``last_curated_version`` 记录已 ingest 的 curated_catalog.json 版本 —
    服务每次启动比对它和 curated 文件里的 version,后者高就 ingest 新条目
    (跳过已存在 id,保留用户删除痕迹)。
    """
    version: int = _CATALOG_VERSION
    entries: list[BgmLibraryEntry] = field(default_factory=lambda: cast(list[BgmLibraryEntry], []))
    last_curated_version: int = 0


class BgmLibraryError(RuntimeError):
    """非法输入 / IO 失败 / 重复 id 时抛。路由层翻成 400 / 500。"""


class _TransientDownloadError(BgmLibraryError):
    """A download that may work if tried again: the network, a timeout, the server busy (5xx, 429)."""


# 总负责 11-14（用户报音乐库播放失败：没缓存的曲子临时去 archive.org 下载，7 首只拿到 2 首、35–79 秒，4 首 100 秒没回）:
# each address tried this many times on a passing failure, a little apart; one attempt never runs longer than this
DOWNLOAD_ATTEMPTS = 3
DOWNLOAD_BACKOFF_S = (2.0, 6.0)
# 总指挥 11-16: an attempt is cut only when no bytes came for this long (not for its total length: a slow network still
# finishes); the mirror (media.openaicut.com) is fetched straight, through the proxy only when that cannot connect
STALL_S = 30.0
_TRANSIENT_STATUS = frozenset({408, 425, 429, 500, 502, 503, 504})
# the mirror tried twice at most; one that could not be reached is passed over this long (the song's own address at
# once), so a mirror out of reach never adds its retries to every song
MIRROR_ATTEMPTS = 2
MIRROR_DOWN_S = 600.0


class BgmLibraryService(Protocol):
    def list_entries(self) -> list[BgmLibraryEntry]: ...
    def get_entry(self, entry_id: str) -> BgmLibraryEntry | None: ...
    def get_file_path(self, entry_id: str) -> Path | None: ...
    def is_cached(self, entry_id: str) -> bool: ...
    def ensure_local(self, entry_id: str) -> Path: ...
    def prepare(self, entry_id: str) -> dict[str, str]: ...
    def prepare_state(self, entry_id: str) -> dict[str, str]: ...
    def add_file(
        self,
        *,
        src_path: Path,
        original_filename: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry: ...
    def add_remote_entry(
        self,
        *,
        remote_url: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry: ...
    def update_metadata(
        self,
        entry_id: str,
        *,
        title: str | None = None,
        mood_tags: list[str] | None = None,
        style: str | None = None,
        bpm: int | None = None,
        license: str | None = None,
        note: str | None = None,
    ) -> BgmLibraryEntry: ...
    def remove(self, entry_id: str) -> None: ...
    def rebuild_from_sources(self) -> int: ...


class BgmLibraryServiceImpl:
    """生产实现 — 文件落 app_data_root,catalog 内存缓存 + 即时写盘。

    ``root_dir`` 默认 ``app_data_root() / "bgm-library"``。测试可以覆盖到
    tmp_path 隔离。
    """

    def __init__(
        self,
        root_dir: Path | None = None,
        *,
        curated_catalog_path: Path | None = None,
        auto_ingest: bool = True,
        admin_base: str | None = None,
        mood_tagger: Any = None,
    ) -> None:
        # SP2 · 自动 mood-tag 服务(听音频出标签)。None = 入库时按需 lazy 构建(走账号
        # Gemini 凭据);测试可注入 FakeBgmMoodTagService。与 auto-BPM 同为侧效应。
        self._mood_tagger = mood_tagger
        if root_dir is None:
            from services.app_paths import app_data_root
            root_dir = app_data_root() / "bgm-library"
        self._root = root_dir
        self._catalog_path = root_dir / "catalog.json"
        self._lock = threading.Lock()
        self._cache: _CatalogPayload | None = None
        self._admin_base = admin_base
        # admin-panel BGM catalog 本地缓存路径
        self._admin_cache_path = self._root.parent / "cache" / "bgm-catalog.json"
        # **数据源优先级**:
        #   1) admin-panel /api/bgm-catalog/list(主源,服务端维护的真相)
        #   2) curated_catalog.json(向后兼容 — 旧版客户端用过的离线种子,
        #      只在 admin 拉取失败 + 本地无 user catalog 时兜底)
        #
        # ``auto_ingest=True`` 标记"开机后第一次有人查 catalog 就 ingest"。
        # **不再在 ctor 里同步阻塞** — BGM 是二三级面板,绝大多数 session
        # 用户根本不进编辑器/VLOG plan 选 BGM,启动时跑 ingest 是浪费。改成
        # 第一次 ``list_entries()`` / ``get_entry()`` / ``ingest_from_admin()``
        # 时 lazy 调一次,后续走 cache。失败也不阻断业务,只 warn。
        self._curated_path = (
            curated_catalog_path
            or (Path(__file__).resolve().parent / "curated_catalog.json")
        )
        self._auto_ingest_pending = bool(auto_ingest)
        self._ingest_lock = threading.Lock()
        # 02 / 用户 11-12: the shipped music categories (「流行 Vlog」) beside the library, for the panel and 阿杜's search
        install_categories(self._root)
        install_mirror(self._root)
        self._mirror = read_mirror()
        # 总负责 11-14: one download of a song at a time (the preview and an export asking at once share it), and songs
        # made ready in the background for the preview (prepare / prepare_state)
        self._fetch_guard = threading.Lock()
        self._fetch_locks: dict[str, threading.Lock] = {}
        self._prepared: dict[str, dict[str, str]] = {}
        self._prepare_pool: Any = None
        self._mirror_down_until = 0.0

    @property
    def root(self) -> Path:
        """The library folder (catalog.json, the tracks, categories.json)."""
        return self._root

    def _maybe_lazy_ingest(self) -> None:
        """First-read trigger — runs ``_ingest_from_admin_or_curated`` once,
        thread-safely. Subsequent calls are no-ops. Errors are logged + the
        flag still clears (we don't retry on every read; rely on
        ``force_resync`` for manual refresh)."""
        if not self._auto_ingest_pending:
            return
        with self._ingest_lock:
            if not self._auto_ingest_pending:
                return
            self._auto_ingest_pending = False
            try:
                self._ingest_from_admin_or_curated()
            except Exception as exc:
                _logger.warning("[BgmLibrary] lazy ingest 全部失败: %s", exc)
            try:
                self._drop_withdrawn()
            except Exception as exc:  # noqa: BLE001 — the library stays as it is
                _logger.warning("[BgmLibrary] 撤下曲目没清理: %s", exc)

    def _drop_withdrawn(self) -> int:
        """总负责 11-14: songs the app withdrew (curated_catalog.json ``withdrawn``: a broken entry — bgm_377f487a8e6d's address
        was a whole album's zip, not a song) taken out of this library, whichever source brought them (the server's catalog
        lists it too until it is changed there), their downloaded file with them. A person's own songs are never listed."""
        try:
            withdrawn = {str(x) for x in json.loads(self._curated_path.read_text(encoding="utf-8")).get("withdrawn") or []}
        except (OSError, ValueError, AttributeError):
            return 0
        if not withdrawn:
            return 0
        with self._lock:
            payload = self._load_locked()
            gone = [e for e in payload.entries if e.id in withdrawn]
            if not gone:
                return 0
            payload.entries = [e for e in payload.entries if e.id not in withdrawn]
            self._save_locked(payload)
        for e in gone:
            if e.filename:
                (self._root / e.filename).unlink(missing_ok=True)
        _logger.info("[BgmLibrary] 撤下 %d 首: %s", len(gone), ", ".join(e.id for e in gone))
        return len(gone)

    # ── public API ───────────────────────────────────────────────

    def list_entries(self) -> list[BgmLibraryEntry]:
        self._maybe_lazy_ingest()
        with self._lock:
            payload = self._load_locked()
            # 返回副本避免调用方意外 mutation 命中缓存(catalog 是 source of truth)
            return [
                BgmLibraryEntry(**asdict(e)) for e in payload.entries
            ]

    def get_entry(self, entry_id: str) -> BgmLibraryEntry | None:
        self._maybe_lazy_ingest()
        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry_id:
                    return BgmLibraryEntry(**asdict(e))
        return None

    def get_file_path(self, entry_id: str) -> Path | None:
        """返回库内实际文件路径。entry 不存在 / 仅远程未缓存 / 文件丢失
        都返 None — 调用方根据 entry.remote_url 决定是否要 ensure_local()
        触发按需下载。"""
        entry = self.get_entry(entry_id)
        if entry is None or not entry.filename:
            return None
        path = self._root / entry.filename
        return path if path.is_file() else None

    def is_cached(self, entry_id: str) -> bool:
        """是否已下载到本地缓存。UI 用来决定显示 ☁ / ✓。"""
        return self.get_file_path(entry_id) is not None

    def ensure_local(self, entry_id: str, *, timeout: int = 60) -> Path:
        """保证本地有文件,有就直接返,没就走 remote_url 下载。

        关键路径:已缓存的 entry 直接返路径(零网络);未缓存且无 remote_url
        抛 BgmLibraryError("文件丢失,无在线源可重下");有 remote_url 就
        stream download 到 library 目录,更新 catalog 的 filename 字段。

        ``timeout`` 是单次下载的 HTTP 超时秒数;高品质 mp3 一般 5-15MB,
        家用网络几秒就好,60s 留足余量。多个 entry 并发下载由调用方自己
        起线程池处理 — service 单调用是同步阻塞。
        """
        cached = self.get_file_path(entry_id)
        if cached is not None:
            return cached
        entry = self.get_entry(entry_id)
        if entry is None:
            raise BgmLibraryError(f"entry 不存在: {entry_id}")
        if not entry.remote_url:
            raise BgmLibraryError(
                f"entry {entry_id} 既无本地缓存又无远程源,无法 ensure_local"
            )
        import requests

        # 推断扩展名 — 优先从 URL 末尾,fallback 到 .mp3
        url_path = entry.remote_url.split("?")[0]
        ext = ""
        for candidate in (".mp3", ".wav", ".m4a", ".ogg"):
            if url_path.lower().endswith(candidate):
                ext = candidate
                break
        if not ext:
            ext = ".mp3"

        self._root.mkdir(parents=True, exist_ok=True)
        target_filename = f"{entry.id}{ext}"
        target_path = self._root / target_filename
        # 并发 ensure_local 同 entry 时(2 路由请求同时来),第二个看到
        # target_path 已存在,跳过下载直接更新 catalog 即可 — 文件大小
        # 校验留给操作系统(下载方式是 ``write_bytes(content)`` 原子)。
        with self._fetch_lock(entry.id):
            if not target_path.is_file():
                # 总负责 11-14: the mirror on R2 first (archive.org is slow or blocked in China), checked by its SHA-256;
                # the song's own address when the mirror does not have it, does not answer or does not match. Each one
                # tried again on a passing failure (the network, a timeout, the server busy), never asked of the person.
                mirrored = mirror_of(entry.remote_url, getattr(self, "_mirror", None))
                if mirrored and time.monotonic() < self._mirror_down_until:
                    mirrored = None
                sources = ([(mirrored[0], mirrored[1], True)] if mirrored else []) + [(entry.remote_url, None, False)]
                last: Exception | None = None
                for url, sha, is_mirror in sources:
                    try:
                        self._fetch(entry.id, url, sha, target_path, timeout, attempts=MIRROR_ATTEMPTS if is_mirror else DOWNLOAD_ATTEMPTS)
                        last = None
                        break
                    except BgmLibraryError as exc:
                        last = exc
                        if is_mirror and isinstance(exc, _TransientDownloadError):
                            self._mirror_down_until = time.monotonic() + MIRROR_DOWN_S
                        _logger.warning("[BgmLibrary] ensure_local id=%s %s 没下载成功: %s", entry.id, url, exc)
                if last is not None:
                    raise BgmLibraryError(f"下载失败: {last}") from last

        # 元数据自愈 — remote catalog 入库时只有 metadata,~20% 的曲 duration_sec=0、
        # 几乎全库 bpm=None。这些缺失会让"自动配乐"对该曲炸掉(compute-duck 路由
        # bgm_duration_sec ge=0.5 → 422)、beat-snap 拿不到节拍。这里在**真正下载到
        # 文件后**(每首曲一生只跑一次)探测真实 duration/bpm 回写 catalog,让库逐步
        # 自愈。全程 best-effort:探测失败只 warn,绝不阻断"曲已下载可用"这件事。
        # 探测在锁外做(librosa 加载是重活,守"绝不持锁跑重 IO/compute")。
        probed_duration = 0.0
        probed_bpm: int | None = None
        need_duration = entry.duration_sec <= 0
        need_bpm = entry.bpm is None
        if need_duration or need_bpm:
            with _PROBE_LOCK:
                fresh = self.get_entry(entry.id)
                if fresh is not None:
                    need_duration = need_duration and fresh.duration_sec <= 0
                    need_bpm = need_bpm and fresh.bpm is None
                if need_duration or need_bpm:
                    probed_duration, probed_bpm = self._probe_audio_metadata(
                        target_path, want_duration=need_duration, want_bpm=need_bpm
                    )

        # 更新 catalog: filename 写上,标记已缓存 + 回填探测到的缺失元数据
        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry.id:
                    e.filename = target_filename
                    if need_duration and probed_duration > 0:
                        e.duration_sec = probed_duration
                    if need_bpm and probed_bpm and probed_bpm > 0:
                        e.bpm = probed_bpm
                    break
            self._save_locked(payload)
        _logger.info("[BgmLibrary] ensure_local ok id=%s path=%s", entry.id, target_path)
        return target_path

    def _fetch_lock(self, entry_id: str) -> threading.Lock:
        with self._fetch_guard:
            lock = self._fetch_locks.get(entry_id)
            if lock is None:
                lock = self._fetch_locks[entry_id] = threading.Lock()
            return lock

    def _fetch(self, entry_id: str, url: str, sha: str | None, target_path: Path, timeout: int, *, attempts: int = DOWNLOAD_ATTEMPTS) -> None:
        """``url`` into ``target_path`` whole (through a file of its own beside it, renamed once complete), its SHA-256
        checked when known; tried DOWNLOAD_ATTEMPTS times on a passing failure. Raises BgmLibraryError."""
        import requests

        last: BgmLibraryError | None = None
        for attempt in range(max(1, attempts)):
            if attempt:
                time.sleep(DOWNLOAD_BACKOFF_S[min(attempt - 1, len(DOWNLOAD_BACKOFF_S) - 1)])
            tmp_path = target_path.with_name(f".{target_path.name}.{uuid.uuid4().hex[:8]}.part")
            _logger.info("[BgmLibrary] ensure_local id=%s 下载 %s（第 %d 次）", entry_id, url, attempt + 1)
            try:
                # User-Agent 是 Archive.org 等服务的硬要求 — 默认 python-requests UA 经常被拒(空 body 200)
                resp = get_stream(url, stall_s=min(float(timeout), STALL_S),
                                  headers={"User-Agent": "ADuDir/1.0 (BGM library fetcher)"})
                if resp.status_code in _TRANSIENT_STATUS:
                    raise _TransientDownloadError(f"远程下载 HTTP {resp.status_code}: {url}")
                if not resp.ok:
                    raise BgmLibraryError(f"远程下载 HTTP {resp.status_code}: {url}")
                digest = hashlib.sha256()
                size = 0
                with tmp_path.open("wb") as f:
                    for chunk in resp.iter_content(chunk_size=1 << 16):
                        if chunk:
                            f.write(chunk)
                            digest.update(chunk)
                            size += len(chunk)
                if size == 0:
                    raise _TransientDownloadError(f"远程返回空文件: {url}")
                if sha is not None and digest.hexdigest() != sha:
                    raise BgmLibraryError(f"镜像文件校验不符: {url}")
                tmp_path.replace(target_path)
                return
            except _TransientDownloadError as exc:
                last = exc
            except requests.RequestException as exc:
                last = _TransientDownloadError(f"{type(exc).__name__}: {url}")
            except BgmLibraryError:
                raise
            finally:
                tmp_path.unlink(missing_ok=True)
            _logger.warning("[BgmLibrary] ensure_local id=%s %s 第 %d 次没成: %s", entry_id, url, attempt + 1, last)
        assert last is not None
        raise last

    def prepare(self, entry_id: str) -> dict[str, str]:
        """总负责 11-14: the song made ready in the background (the preview waits on prepare_state instead of on a request
        held open for a minute). Ready already, or being made: said as it is."""
        state = self.prepare_state(entry_id)
        if state["state"] in ("ready", "downloading", "missing"):
            return state
        with self._fetch_guard:
            if self._prepared.get(entry_id, {}).get("state") == "downloading":
                return dict(self._prepared[entry_id])
            self._prepared[entry_id] = {"state": "downloading"}
            if self._prepare_pool is None:
                from concurrent.futures import ThreadPoolExecutor
                self._prepare_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="bgm-prepare")
            pool = self._prepare_pool

        def run() -> None:
            try:
                self.ensure_local(entry_id)
                result = {"state": "ready"}
            except BgmLibraryError as exc:
                result = {"state": "failed", "error": str(exc)[:300]}
            except Exception as exc:  # noqa: BLE001 — a background task says what became of it
                _logger.warning("[BgmLibrary] prepare id=%s: %s", entry_id, exc)
                result = {"state": "failed", "error": type(exc).__name__}
            with self._fetch_guard:
                self._prepared[entry_id] = result

        pool.submit(run)
        return {"state": "downloading"}

    def prepare_state(self, entry_id: str) -> dict[str, str]:
        """``ready`` (on this machine), ``downloading``, ``failed`` (with ``error``; prepare tries again), ``idle``, or
        ``missing`` (no such song)."""
        if self.get_file_path(entry_id) is not None:
            return {"state": "ready"}
        if self.get_entry(entry_id) is None:
            return {"state": "missing"}
        with self._fetch_guard:
            return dict(self._prepared.get(entry_id) or {"state": "idle"})

    @staticmethod
    def _probe_audio_metadata(
        path: Path, *, want_duration: bool, want_bpm: bool
    ) -> tuple[float, int | None]:
        """探测音频真实时长(+ 可选 BPM)。返回 (duration_sec, bpm)。

        best-effort:任何失败(librosa 缺失/解码失败/文件损坏)都吞掉返
        (0.0, None) —— 调用方据此决定是否回写,不抛。

        • duration 用 ``librosa.get_duration(path=...)`` 只读 header,极快;
        • bpm 仅在 ``want_bpm`` 时跑 ``BeatDetectionServiceImpl``(整文件加载,
          较重)—— 一首曲一生只在首次下载时跑一次,可接受。
        """
        duration = 0.0
        bpm: int | None = None
        if want_duration:
            try:
                from services.numba_guard import librosa
                duration = float(librosa.get_duration(path=str(path)))
            except Exception as exc:
                _logger.warning("[BgmLibrary] duration 探测失败 %s: %s", path.name, exc)
        if want_bpm:
            try:
                from services.beat_detection_service import BeatDetectionServiceImpl
                detected = BeatDetectionServiceImpl().detect_bpm_only(path)
                if detected and detected > 0:
                    bpm = int(round(detected))
            except Exception as exc:
                _logger.warning("[BgmLibrary] bpm 探测失败 %s: %s", path.name, exc)
        return duration, bpm

    def add_file(
        self,
        *,
        src_path: Path,
        original_filename: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry:
        """把 ``src_path`` copy 进库 + 写一条 entry。``src_path`` 是用户
        上传后落到临时位置的文件;upload 路由会先写 tmp 再调本方法。

        Raises:
            BgmLibraryError:文件不存在 / 后缀不支持 / 元数据非法。
        """
        if not src_path.is_file():
            raise BgmLibraryError(f"源文件不存在: {src_path}")
        ext = src_path.suffix.lower()
        if ext not in ALLOWED_AUDIO_EXTS:
            raise BgmLibraryError(
                f"不支持的音频格式: {ext}(支持 {', '.join(sorted(ALLOWED_AUDIO_EXTS))})"
            )
        title = title.strip()
        if not title:
            raise BgmLibraryError("title 不能为空")
        mood_tags_clean = self._sanitize_tags(mood_tags)
        style = style.strip().lower()
        # SP2 · 自动 mood-tag:用户没给 mood_tags(且/或没给 style)时,让 Gemini 听样本推断。
        # 与 auto-BPM 同为侧效应:失败静默回退(空 tags / style 仍可后续手填)。在 copy 落库
        # 前对原始 src_path 推断即可,避免依赖落库后的路径。
        if not mood_tags_clean or not style:
            inferred = self._infer_mood_tags(src_path)
            if inferred is not None:
                if not mood_tags_clean and inferred.mood_tags:
                    mood_tags_clean = self._sanitize_tags(inferred.mood_tags)
                if not style and inferred.style:
                    style = inferred.style
                if (not bpm or bpm <= 0) and inferred.bpm:
                    bpm = inferred.bpm
        if not style:
            raise BgmLibraryError("style 不能为空(自动 mood-tag 也未能推断,请手动指定)")

        entry_id = self._mint_id(original_filename, src_path)
        # 文件落库 — copy 不是 move,源文件由路由层(tempfile.NamedTemporaryFile)
        # 负责自己清理,我们不动它。
        self._root.mkdir(parents=True, exist_ok=True)
        target_filename = f"{entry_id}{ext}"
        target_path = self._root / target_filename
        if target_path.exists():
            # 内容指纹撞库 — 用户上传同一文件两次,直接返回已有 entry。
            existing = self.get_entry(entry_id)
            if existing is not None:
                _logger.info("[BgmLibrary] dedupe: id=%s already exists, returning existing", entry_id)
                return existing
        try:
            shutil.copyfile(str(src_path), str(target_path))
        except OSError as exc:
            raise BgmLibraryError(f"copy 失败: {exc}") from exc

        # v2.1 数据通路 1 — 缺 BPM 时自动用 librosa 检测。失败静默回退到
        # None（user 后续可手动填）。lazy import 避免 librosa 启动开销。
        auto_bpm: int | None = bpm if bpm and bpm > 0 else None
        if auto_bpm is None:
            try:
                from services.beat_detection_service import BeatDetectionServiceImpl
                detected = BeatDetectionServiceImpl().detect_bpm_only(target_path)
                if detected and 30 < detected < 300:  # 合理范围 sanity
                    auto_bpm = int(round(detected))
                    _logger.info("[BgmLibrary] auto-detected bpm=%d for %s", auto_bpm, entry_id)
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[BgmLibrary] auto BPM detect failed for %s: %s", entry_id, exc)

        entry = BgmLibraryEntry(
            id=entry_id,
            title=title,
            filename=target_filename,
            original_filename=original_filename or src_path.name,
            mood_tags=mood_tags_clean,
            style=style,
            bpm=auto_bpm,
            duration_sec=max(0.0, float(duration_sec)),
            license=license.strip() or "CC0",
            note=note.strip(),
            added_at=int(time.time()),
        )
        with self._lock:
            payload = self._load_locked()
            payload.entries.append(entry)
            self._save_locked(payload)
        _logger.info(
            "[BgmLibrary] add id=%s title=%r style=%s tags=%s dur=%.1fs",
            entry_id, title, style, mood_tags_clean, duration_sec,
        )
        return BgmLibraryEntry(**asdict(entry))

    def add_remote_entry(
        self,
        *,
        remote_url: str,
        title: str,
        mood_tags: list[str],
        style: str,
        bpm: int | None = None,
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> BgmLibraryEntry:
        """录入远程 URL — **不下载文件**,只写 catalog。300 首 metadata 1-2KB
        每条 → 全库几百 KB 几秒内入库完成。

        用户选中应用时 ``ensure_local()`` 才触发实际下载。已存在同 URL
        (按 URL 算指纹去重)直接返已有 entry。

        Raises:
            BgmLibraryError: URL 非 http(s) / title 空 / style 空 / tags 非法
        """
        if not remote_url.startswith(("http://", "https://")):
            raise BgmLibraryError(f"remote_url 必须是 http(s) URL: {remote_url[:80]}")
        title = title.strip()
        if not title:
            raise BgmLibraryError("title 不能为空")
        style = style.strip().lower()
        if not style:
            raise BgmLibraryError("style 不能为空")
        mood_tags_clean = self._sanitize_tags(mood_tags)

        # URL 指纹 dedupe — sha1 整个 URL 前 12 位,而不是文件内容(文件还没下)
        digest = hashlib.sha1(remote_url.encode("utf-8")).hexdigest()[:12]
        entry_id = f"bgm_{digest}"

        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry_id:
                    return BgmLibraryEntry(**asdict(e))

            entry = BgmLibraryEntry(
                id=entry_id,
                title=title,
                filename="",                    # 未缓存
                original_filename=remote_url.rsplit("/", 1)[-1].split("?")[0],
                mood_tags=mood_tags_clean,
                style=style,
                bpm=bpm if bpm and bpm > 0 else None,
                duration_sec=max(0.0, float(duration_sec)),
                license=license.strip() or "CC0",
                note=note.strip(),
                added_at=int(time.time()),
                remote_url=remote_url,
            )
            payload.entries.append(entry)
            self._save_locked(payload)
            return BgmLibraryEntry(**asdict(entry))

    def update_metadata(
        self,
        entry_id: str,
        *,
        title: str | None = None,
        mood_tags: list[str] | None = None,
        style: str | None = None,
        bpm: int | None = None,
        license: str | None = None,
        note: str | None = None,
    ) -> BgmLibraryEntry:
        """局部更新 — None 字段跳过。bpm 传 0 解释成"清空(变 None)"。"""
        with self._lock:
            payload = self._load_locked()
            target: BgmLibraryEntry | None = None
            for e in payload.entries:
                if e.id == entry_id:
                    target = e
                    break
            if target is None:
                raise BgmLibraryError(f"entry 不存在: {entry_id}")
            if title is not None:
                t = title.strip()
                if not t:
                    raise BgmLibraryError("title 不能为空")
                target.title = t
            if mood_tags is not None:
                target.mood_tags = self._sanitize_tags(mood_tags)
            if style is not None:
                s = style.strip().lower()
                if not s:
                    raise BgmLibraryError("style 不能为空")
                target.style = s
            if bpm is not None:
                target.bpm = None if bpm <= 0 else int(bpm)
            if license is not None:
                target.license = license.strip() or "CC0"
            if note is not None:
                target.note = note.strip()
            self._save_locked(payload)
            return BgmLibraryEntry(**asdict(target))

    def remove(self, entry_id: str) -> None:
        """删 entry + 删文件。文件不存在静默忽略(catalog 被手动改过)。"""
        with self._lock:
            payload = self._load_locked()
            target: BgmLibraryEntry | None = None
            kept: list[BgmLibraryEntry] = []
            for e in payload.entries:
                if e.id == entry_id:
                    target = e
                else:
                    kept.append(e)
            if target is None:
                raise BgmLibraryError(f"entry 不存在: {entry_id}")
            payload.entries = kept
            self._save_locked(payload)
            file_path = self._root / target.filename
            if file_path.is_file():
                try:
                    file_path.unlink()
                except OSError as exc:
                    _logger.warning("[BgmLibrary] remove 文件失败 path=%s err=%s", file_path, exc)
        _logger.info("[BgmLibrary] removed id=%s", entry_id)

    # ── internals ────────────────────────────────────────────────

    def _load_locked(self) -> _CatalogPayload:
        """读 catalog.json 进内存。已加锁状态下调用。"""
        if self._cache is not None:
            return self._cache
        if not self._catalog_path.is_file():
            self._cache = _CatalogPayload()
            return self._cache
        try:
            raw = self._catalog_path.read_text(encoding="utf-8")
            data = cast(dict[str, Any], json.loads(raw))
            version = int(data.get("version", 1))
            entries_raw = cast(list[dict[str, Any]], data.get("entries") or [])
            entries: list[BgmLibraryEntry] = []
            for d in entries_raw:
                try:
                    entries.append(BgmLibraryEntry(
                        id=str(d.get("id", "")),
                        title=str(d.get("title", "")),
                        filename=str(d.get("filename", "")),
                        original_filename=str(d.get("original_filename", "")),
                        mood_tags=[str(x) for x in cast(list[Any], d.get("mood_tags") or []) if isinstance(x, str)],
                        style=str(d.get("style", "")),
                        bpm=(int(d["bpm"]) if d.get("bpm") else None),
                        duration_sec=float(d.get("duration_sec") or 0.0),
                        license=str(d.get("license", "CC0")),
                        note=str(d.get("note", "")),
                        added_at=int(d.get("added_at") or 0),
                        remote_url=str(d.get("remote_url", "")),
                    ))
                except (TypeError, ValueError) as exc:
                    _logger.warning("[BgmLibrary] catalog 条目解析失败,跳过: %s err=%s", d, exc)
            last_curated = int(data.get("last_curated_version", 0))
            self._cache = _CatalogPayload(
                version=version, entries=entries, last_curated_version=last_curated,
            )
        except (OSError, json.JSONDecodeError) as exc:
            _logger.warning("[BgmLibrary] catalog 读取失败,空库继续: %s", exc)
            self._cache = _CatalogPayload()
        return self._cache

    def _save_locked(self, payload: _CatalogPayload) -> None:
        """原子写 — 先写 .tmp 再 rename,避免半途 crash 留下半截 JSON。"""
        self._root.mkdir(parents=True, exist_ok=True)
        tmp_path = self._catalog_path.with_suffix(".json.tmp")
        data = {
            "version": payload.version,
            "entries": [asdict(e) for e in payload.entries],
            "last_curated_version": payload.last_curated_version,
        }
        try:
            tmp_path.write_text(
                json.dumps(data, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            tmp_path.replace(self._catalog_path)
        except OSError as exc:
            raise BgmLibraryError(f"catalog 写入失败: {exc}") from exc
        # 更新内存缓存
        self._cache = payload

    def rebuild_from_sources(self) -> int:
        """强制从 admin/curated 重新 ingest — 用户在 UI 点"重新加载库"时调。

        与启动期 ingest 的差别：先把 ``last_curated_version`` 归零，让 curated
        路径无视版本检查重做。已存在的 entry 仍按 id 去重，不会重复插入。

        Returns 重 ingest 后库内 entry 总数。
        """
        with self._lock:
            payload = self._load_locked()
            payload.last_curated_version = 0
            self._save_locked(payload)
        try:
            self._ingest_from_admin_or_curated()
        except Exception as exc:
            _logger.warning("[BgmLibrary] rebuild_from_sources 失败: %s", exc)
        with self._lock:
            payload = self._load_locked()
            return len(payload.entries)

    def _ingest_from_admin_or_curated(self) -> None:
        """启动时拉服务端 catalog → 失败用 curated.json 兜底 → 都失败留空。

        admin 路径每次启动都尝试 sync(有 24h 缓存避免每次冷启动都打网络)。
        admin 失败时退化到 curated.json — curated 自己有版本检查避免重复
        ingest,所以无条件 fallback 是安全的。
        """
        # 1. 尝试 admin-panel
        try:
            from services.bgm_library_service.admin_catalog_client import (
                get_or_fetch_catalog,
            )
            remote_entries = get_or_fetch_catalog(
                cache_path=self._admin_cache_path,
                base=self._admin_base,
            )
            if remote_entries:
                self._ingest_remote_entries(remote_entries, source_label="admin")
                _logger.info(
                    "[BgmLibrary] admin ingest 完成 — 服务端 %d entries",
                    len(remote_entries),
                )
                return
            _logger.info("[BgmLibrary] admin 返空 catalog,fallback 到 curated")
        except Exception as exc:
            _logger.warning(
                "[BgmLibrary] admin catalog 拉取失败 (%s),fallback 到 curated",
                exc,
            )

        # 2. admin 失败 → curated 兜底(自带 version 检查,安全无条件调)
        self._ingest_curated_if_newer()

    def _ingest_remote_entries(
        self,
        remote_entries: list[Any],
        *,
        source_label: str,
    ) -> None:
        """把 admin client 返的 entries 合并进 user catalog。

        策略:
          • 已存在(按 entry_id)→ 更新 metadata,保留 filename(本地缓存标记)
          • 不存在 → 追加
          • admin 删除的(本次响应没出现) → 不动 user catalog(用户编辑保留)
            真正的"清理过时 entry"由服务端软删 + 客户端 list 时过滤来处理
        """
        with self._lock:
            payload = self._load_locked()
            by_id = {e.id: e for e in payload.entries}
            added = 0
            updated = 0
            now = int(time.time())
            for remote in remote_entries:
                eid = remote.id
                if not eid:
                    continue
                if eid in by_id:
                    e = by_id[eid]
                    # 更新元数据,保留 filename(本地下载状态)
                    e.title = remote.title
                    if remote.remote_url:
                        e.remote_url = remote.remote_url
                    e.mood_tags = list(remote.mood_tags)
                    e.style = remote.style
                    e.bpm = remote.bpm
                    if remote.duration_sec:
                        e.duration_sec = remote.duration_sec
                    e.license = remote.license
                    e.note = remote.note
                    updated += 1
                else:
                    payload.entries.append(BgmLibraryEntry(
                        id=eid,
                        title=remote.title,
                        filename="",
                        original_filename=remote.remote_url.rsplit("/", 1)[-1].split("?")[0],
                        mood_tags=list(remote.mood_tags),
                        style=remote.style,
                        bpm=remote.bpm,
                        duration_sec=remote.duration_sec,
                        license=remote.license,
                        note=remote.note,
                        added_at=now,
                        remote_url=remote.remote_url,
                    ))
                    added += 1
            self._save_locked(payload)
            _logger.info(
                "[BgmLibrary] %s ingest: +%d 新增 ~%d 更新 (用户 catalog 总 %d 条)",
                source_label, added, updated, len(payload.entries),
            )

    def _ingest_curated_if_newer(self) -> None:
        """启动时按版本号 ingest curated_catalog.json — 新条目并入用户
        catalog,已存在 id 跳过(保留用户删除痕迹 + 元数据本地编辑)。

        策略:
          • 没 curated 文件 → 跳过(开发环境 / 测试环境常见)
          • curated.version <= last_curated_version → 没新东西,跳过
          • 否则:遍历 curated entries,id 不在用户 catalog 里就追加,
            更新 last_curated_version。原子写一次。
        """
        if not self._curated_path.is_file():
            _logger.info("[BgmLibrary] 无 curated catalog 文件,跳过 ingest: %s", self._curated_path)
            return
        try:
            data = cast(dict[str, Any], json.loads(self._curated_path.read_text(encoding="utf-8")))
        except (OSError, json.JSONDecodeError) as exc:
            _logger.warning("[BgmLibrary] 读 curated catalog 失败: %s", exc)
            return
        curated_version = int(data.get("version", 0))
        curated_entries_raw = cast(list[dict[str, Any]], data.get("entries") or [])

        with self._lock:
            payload = self._load_locked()
            # 版本检查 — 已 ingest 过同版本就跳过。**例外**：用户 catalog
            # 当前是空的（fresh install / 误删了 catalog.json / cache 损坏
            # 重建空文件），即使 version 相同也要重新 ingest，否则用户看
            # 到的就是"音乐库未加载"占位错误。这是 2026-05-21 收到的用户
            # 报告的根因 — 不能让 version 检查盖过"库实际是空的"事实。
            if curated_version <= payload.last_curated_version and len(payload.entries) > 0:
                _logger.info(
                    "[BgmLibrary] curated v%d ≤ ingested v%d,跳过",
                    curated_version, payload.last_curated_version,
                )
                return
            if len(payload.entries) == 0 and payload.last_curated_version > 0:
                _logger.warning(
                    "[BgmLibrary] 用户 catalog 空但 last_curated_version=%d — "
                    "强制重新 ingest curated v%d",
                    payload.last_curated_version, curated_version,
                )
            existing_ids = {e.id for e in payload.entries}
            added = 0
            for d in curated_entries_raw:
                eid = str(d.get("id", ""))
                if not eid or eid in existing_ids:
                    continue
                try:
                    payload.entries.append(BgmLibraryEntry(
                        id=eid,
                        title=str(d.get("title", "")),
                        filename="",   # curated 全是 remote,未缓存
                        original_filename=str(d.get("remote_url", "")).rsplit("/", 1)[-1].split("?")[0],
                        mood_tags=[str(x) for x in cast(list[Any], d.get("mood_tags") or []) if isinstance(x, str)],
                        style=str(d.get("style", "")),
                        bpm=(int(d["bpm"]) if d.get("bpm") else None),
                        duration_sec=float(d.get("duration_sec") or 0.0),
                        license=str(d.get("license", "CC")),
                        note=str(d.get("note", "")),
                        added_at=int(time.time()),
                        remote_url=str(d.get("remote_url", "")),
                    ))
                    existing_ids.add(eid)
                    added += 1
                except (TypeError, ValueError) as exc:
                    _logger.warning("[BgmLibrary] curated 条目解析失败,跳过: %s err=%s", eid, exc)
            payload.last_curated_version = curated_version
            self._save_locked(payload)
            _logger.info(
                "[BgmLibrary] ingest curated v%d: +%d 条 (user catalog 总 %d 条)",
                curated_version, added, len(payload.entries),
            )

    def _mint_id(self, original_filename: str, src_path: Path) -> str:
        """生成 entry id。基于文件内容 sha1 前 12 位,避免同文件多次上传
        催生重复条目;同时也作为目录内文件名稳定锚点。
        """
        try:
            with src_path.open("rb") as f:
                # 只读前 1MB 算指纹 — 真正的"是否同文件"是软认定,够 dedupe
                # 用户重复上传场景。完整哈希对几十 MB 的 mp3 浪费时间。
                chunk = f.read(1 << 20)
            digest = hashlib.sha1(chunk).hexdigest()[:12]
        except OSError:
            # 读不到内容退化到 name 指纹,反正 service 调用方会校验 src
            # 文件存在,这里只是兜底防 crash
            digest = hashlib.sha1(original_filename.encode("utf-8")).hexdigest()[:12]
        return f"bgm_{digest}"

    def _infer_mood_tags(self, audio_path: Path) -> Any:
        """SP2 · 用 Gemini 听音频推断 mood/style/bpm。返回 BgmMoodTag 或 None(失败/不可用)。
        ``self._mood_tagger`` 已注入(测试)则直接用;否则 lazy 构建走账号 Gemini 凭据。"""
        tagger = self._mood_tagger
        if tagger is None:
            try:
                from services.bgm_mood_tag_service import BgmMoodTagServiceImpl
                from app_handler import _gemini_credential_source  # noqa: SLF001  # pyright: ignore[reportPrivateUsage]  复用账号 JWT 解析
                tagger = BgmMoodTagServiceImpl(
                    api_key=_gemini_credential_source,
                    mood_vocab=MOOD_VOCAB, style_vocab=STYLE_VOCAB,
                )
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[BgmLibrary] mood-tagger 构建失败,跳过自动 tag: %s", exc)
                return None
        try:
            result = tagger.infer_tags(audio_path)
            _logger.info("[BgmLibrary] auto mood-tag: moods=%s style=%s bpm=%s",
                         result.mood_tags, result.style, result.bpm)
            return result
        except Exception as exc:  # noqa: BLE001
            _logger.warning("[BgmLibrary] auto mood-tag failed for %s: %s", audio_path.name, exc)
            return None

    @staticmethod
    def _sanitize_tags(tags: list[Any]) -> list[str]:
        """去重 + 小写 + strip + 过滤空。不做词汇表强约束 — UI 层在
        编辑器里只让用户选预设词,但 API 仍接受自由词(避免老 catalog
        升级时报错)。"""
        seen: set[str] = set()
        out: list[str] = []
        for t in tags:
            if not isinstance(t, str):
                continue
            clean = t.strip().lower()
            if clean and clean not in seen:
                seen.add(clean)
                out.append(clean)
        return out


__all__ = [
    "ALLOWED_AUDIO_EXTS",
    "BgmLibraryEntry",
    "BgmLibraryError",
    "BgmLibraryService",
    "BgmLibraryServiceImpl",
    "MOOD_VOCAB",
    "STYLE_VOCAB",
]
