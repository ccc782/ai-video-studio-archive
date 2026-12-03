"""跨工程的 SFX 音效库 — 短促音效（破门 / 玻璃碎 / 转场 whoosh / 脚步 等），
所有工程共享。架构跟 ``BgmLibraryService`` 对照，差异：

  • 时长域：0.1-5s（vs BGM 30s-5min）
  • 分类轴：``category``（动作类型）+ ``tags``（关键词，如 "door"/"glass"/"metal"）
    替代 BGM 的 ``mood_tags`` + ``style`` + ``bpm``
  • 用途：单点强调 / 转场点睛（vs BGM 整段铺底）
  • 量级：初始 ~30 条，后续靠 admin 扩到数百

存储布局：
  app_data_root() / "sfx-library" /
    ├── catalog.json
    ├── <safe_id>.mp3
    └── ...

跟 BGM 库**不共享磁盘空间**：分开存避免列表/搜索时混在一起，UX 直觉更清晰。

并发：跟 BGM 同套（threading.Lock + tmp 原子写）。
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Protocol, cast

_logger = logging.getLogger(__name__)


_CATALOG_VERSION = 1


# ── SFX 分类词汇表 ───────────────────────────────────────────────────
# 跟 BGM MOOD_VOCAB 同一逻辑：UI 下拉框约束，避免 tag 碎片化。
#
# 用 "动作类型" 而不是 "情绪" 分类，因为 SFX 跟剧情语义关联，不是氛围。

CATEGORY_VOCAB = (
    "impact",        # 撞击 / 爆炸 / 拳击 / 物体落地 — 用于强调瞬间
    "whoosh",        # 转场 / 镜头快速移动 / 风过 — 镜头切换前后
    "ui",            # 通知 / 点击 / 滴答 — 界面 / 字幕浮现
    "foley",         # 脚步 / 衣服摩擦 / 倒水 / 翻书页 — 现实质感补全
    "ambient_short", # 鸟叫 / 雷声 / 钟声短促版 — 场景定位
    "vocal",         # 笑声 / 叹息 / 群众反应 — 人声反应
    "tech",          # 机械 / 电脑 / 引擎 / 通话忙音 — 科技/赛博类
    "magic",         # 魔法 / 闪光 / 异能 / 闪现 — 玄幻 / 短剧异能
    "transition",    # 滤镜切换 / scene change / 字幕扫描 — 节目级转场
)

# tag 词汇 — 不强约束（关键词太多无法穷举），但给 UI 建议常用项做
# 输入提示，仍允许用户自填。
TAG_SUGGESTIONS = (
    "door", "glass", "metal", "wood", "water", "fire", "wind",
    "footstep", "punch", "explosion", "scream", "laugh", "phone",
    "click", "swipe", "whoosh", "bell", "thunder", "rain", "car",
    "engine", "magic", "sparkle", "alarm", "notification",
)

# 支持的音频扩展名（跟 BGM 同口径）
ALLOWED_AUDIO_EXTS = frozenset({".mp3", ".wav", ".m4a", ".ogg", ".flac"})

# ── P0:视觉模版 24 个 custom wav 的库元数据 ────────────────────────────────
# 这 24 个本地合成短音(resources/sfx-custom/*.wav)原是口播视觉模版动画(揭示/弹出/
# 装配)的音效源,SFX.json 的 clip 名 = 这里的 key。P0 把它们注册进**共享 catalog**,
# entry id = clip 名,source=custom_wav,这样时间线也能浏览/使用,且 SFX.json.clip = 库 id。
# 自研合成 → CC0、可商用、但不作独立 clip 重分发(产品红线)。
_CUSTOM_SFX_BUNDLE_VERSION = 1
_CUSTOM_SFX_META: dict[str, tuple[str, str, list[str]]] = {
    # name: (title, category, tags)
    "whoosh_long":   ("Whoosh 长", "whoosh", ["whoosh", "transition", "sweep", "呼啸", "转场"]),
    "whoosh_short":  ("Whoosh 短", "whoosh", ["whoosh", "swipe", "transition", "呼啸", "划过"]),
    "airy_sweep":    ("空气扫掠", "whoosh", ["airy", "sweep", "whoosh", "transition", "扫掠"]),
    "pop_tight":     ("Pop 紧致", "ui", ["pop", "click", "ui", "弹出", "气泡"]),
    "pop_soft":      ("Pop 柔和", "ui", ["pop", "soft", "click", "ui", "弹出"]),
    "click_glass":   ("玻璃点击", "ui", ["click", "glass", "ui", "点击", "玻璃"]),
    "chime_high":    ("铃音 高", "ui", ["chime", "bell", "notification", "铃", "提示"]),
    "chime_mid":     ("铃音 中", "ui", ["chime", "bell", "notification", "铃", "提示"]),
    "chime_low":     ("铃音 低", "ui", ["chime", "bell", "low", "铃"]),
    "bell_low_long": ("低铃 长", "ui", ["bell", "low", "chime", "drone", "铃", "钟"]),
    "boop_ascend":   ("Boop 升", "ui", ["boop", "beep", "ascend", "ui", "提示音"]),
    "boop_descend":  ("Boop 降", "ui", ["boop", "beep", "descend", "ui", "提示音"]),
    "buzz_short":    ("蜂鸣 短", "ui", ["buzz", "alert", "ui", "蜂鸣", "警告"]),
    "kick_thud":     ("鼓击落地", "impact", ["kick", "thud", "impact", "drum", "落地", "撞击"]),
    "synth_hit":     ("合成器击打", "impact", ["synth", "hit", "stab", "impact", "击打"]),
    "tap_wood":      ("木质轻敲", "foley", ["tap", "wood", "knock", "敲", "木"]),
    "vinyl_crack":   ("黑胶噼啪", "foley", ["vinyl", "crackle", "texture", "黑胶", "噪点"]),
    "sparkle":       ("闪光", "magic", ["sparkle", "magic", "shine", "闪光", "魔法"]),
    "shimmer":       ("微光", "magic", ["shimmer", "magic", "glitter", "微光", "魔法"]),
    "rise_warm":     ("暖色上升", "transition", ["riser", "rise", "sweep", "transition", "上升", "转场"]),
    "fall_warm":     ("暖色下落", "transition", ["fall", "drop", "sweep", "transition", "下落", "转场"]),
    "tape_stop":     ("磁带停转", "transition", ["tape", "stop", "rewind", "transition", "磁带", "停顿"]),
    "glitch_pulse":  ("故障脉冲", "tech", ["glitch", "pulse", "digital", "tech", "故障", "电子"]),
    "digital_zap":   ("数字电击", "tech", ["digital", "zap", "electric", "tech", "电子", "电击"]),
}

# SFX 时长上限 — 防止用户把整段 BGM 误传到 SFX 库。15s 留个余量给"长 whoosh"
# 类的转场音；超过的归类为 BGM。这是软约束（warning 日志，不 reject）。
_SFX_DURATION_SOFT_CAP_SEC = 15.0


# ── Dataclasses ──────────────────────────────────────────────────────


@dataclass
class SfxLibraryEntry:
    """SFX 库 entry。跟 BgmLibraryEntry 结构平行，但语义不同：

    • 没有 ``mood_tags`` / ``style`` / ``bpm``（这些是 BGM 概念）
    • 有 ``category``（来自 CATEGORY_VOCAB）+ ``tags``（关键词数组）

    Lazy 远程模式：跟 BGM 同套 — ``remote_url`` 非空 + ``filename`` 空 = 仅
    metadata 入库，ensure_local() 按需下载。

    P0(SFX 统一共享层):新增 ``source`` + per-clip license 元数据，让**时间线**和
    **视觉模版**(口播)共用同一份库 —— 视觉模版的 24 个 custom wav 以 ``source=custom_wav``
    注册进同一 catalog,SFX.json 的 clip 名 = entry id。license 元数据为将来批量 ingest
    Sonniss/CC0 + license 审计留底(见 docs/SFX_UPGRADE_PLAN.md)。
    """
    id: str
    title: str
    filename: str                          # 本地缓存文件名，空 = 仅远程
    original_filename: str                 # 上传原名 / URL basename
    category: str                          # CATEGORY_VOCAB 之一
    tags: list[str]                        # ["door","wood","creak"]
    duration_sec: float = 0.0              # 关键字段 — UI 显示 + 智能匹配考虑
    license: str = "CC0"
    note: str = ""
    added_at: int = 0
    remote_url: str = ""
    # ── P0 来源 / license 元数据 ──────────────────────────────────────────
    # source: freesound | custom_wav | remotion_pkg | generated | sonniss | cc0 | upload
    source: str = "freesound"
    author: str = ""
    attribution_required: bool = False     # CC-BY 等需署名
    commercial_ok: bool = True             # 能否商用(混入成片)
    redistribution_standalone_ok: bool = False  # 能否作独立 clip 重分发(产品红线:默认禁)
    source_url: str = ""
    # ── 内置库富标注（docs/SFX_BUNDLED_LIBRARY.md）：让 AI 只读文字就能判断怎么用 ──
    # 用户库条目全部取默认值；内置库条目由 resources/sfx-library/catalog.json 提供。
    bundled: bool = False                  # 内置只读条目（基本音效随安装包 / 全部音效下载包）
    pack: str = ""                         # basic=基本音效（随安装包） | full=全部音效（服务器下载） | ""=用户库
    title_en: str = ""
    subcategory: str = ""                  # 细分类（sfx-kit 28 类 + 补充类）
    family: str = ""                       # 同组变体：同 family 轮换使用避免重复
    description: str = ""                  # 一句话描述声音本身
    use_for: list[str] = field(default_factory=lambda: cast(list[str], []))    # 适合的画面时刻
    avoid_for: list[str] = field(default_factory=lambda: cast(list[str], []))  # 不适合的场合
    style: str = ""                        # 写实/卡通/科技/游戏8bit/电影感/极简界面/魔幻
    mood: list[str] = field(default_factory=lambda: cast(list[str], []))
    intensity: str = ""                    # soft/medium/hard
    sync_meets: str = ""                   # instant/arrival/move-peak/action-start/build-end/release
    sync_at: float | None = None           # 对齐点在文件内的秒数：起播时间 = 目标时刻 − sync_at
    fits_seconds: list[float] | None = None  # 随动作持续类：适配的动作时长区间
    under_voiceover_db: float | None = None  # 与人声重叠时再降多少 dB；None = 不宜压人声
    ok_under_speech: bool = False
    loopable: bool = False
    pairs_with: list[str] = field(default_factory=lambda: cast(list[str], []))
    quality: int = 0                       # 1–5 专业短视频可用度；0 = 未评
    norm_gain_db: float = 0.0              # 播放/混音时施加，统一库内响度
    level_lufs: float | None = None        # 最响 150 ms 响度（BS.1770）
    variant_note: str = ""


@dataclass
class _CatalogPayload:
    """catalog.json 顶层结构。``last_curated_version`` 同 BGM 用途 — 跟踪已
    ingest 的 curated_catalog.json 版本，启动时按需增量 ingest 新条目。"""
    version: int = _CATALOG_VERSION
    entries: list[SfxLibraryEntry] = field(default_factory=lambda: cast(list[SfxLibraryEntry], []))
    last_curated_version: int = 0
    # P0:已 ingest 的 custom wav 包版本(=_CUSTOM_SFX_BUNDLE_VERSION);增量并入 24 个视觉模版音效。
    last_custom_bundle_version: int = 0


class SfxLibraryError(RuntimeError):
    """非法输入 / IO 失败 / 重复 id 时抛。路由层翻成 400 / 500。"""


# ── Protocol ─────────────────────────────────────────────────────────


class SfxLibraryService(Protocol):
    def list_entries(self) -> list[SfxLibraryEntry]: ...
    def get_entry(self, entry_id: str) -> SfxLibraryEntry | None: ...
    def get_file_path(self, entry_id: str) -> Path | None: ...
    def is_cached(self, entry_id: str) -> bool: ...
    def ensure_local(self, entry_id: str, *, timeout: int = 60) -> Path: ...
    def add_file(
        self,
        *,
        src_path: Path,
        original_filename: str,
        title: str,
        category: str,
        tags: list[str],
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
        source: str = "upload",
        author: str = "",
        attribution_required: bool = False,
        commercial_ok: bool = True,
        redistribution_standalone_ok: bool = False,
        source_url: str = "",
    ) -> SfxLibraryEntry: ...
    def add_remote_entry(
        self,
        *,
        remote_url: str,
        title: str,
        category: str,
        tags: list[str],
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> SfxLibraryEntry: ...
    def update_metadata(
        self,
        entry_id: str,
        *,
        title: str | None = None,
        category: str | None = None,
        tags: list[str] | None = None,
        license: str | None = None,
        note: str | None = None,
    ) -> SfxLibraryEntry: ...
    def remove(self, entry_id: str) -> None: ...
    def rebuild_from_sources(self) -> int: ...


# ── 生产实现 ────────────────────────────────────────────────────────


class SfxLibraryServiceImpl:
    """生产实现 — 跟 BgmLibraryServiceImpl 一一对照。"""

    def __init__(
        self,
        root_dir: Path | None = None,
        *,
        curated_catalog_path: Path | None = None,
        bundled_custom_dir: Path | None = None,
        bundled_library_dir: Path | None = None,
        pack_fetcher: Any = None,
        auto_ingest: bool = True,
    ) -> None:
        production = root_dir is None
        if root_dir is None:
            from services.app_paths import app_data_root
            root_dir = app_data_root() / "sfx-library"
        # 内置音效库（只读，随安装包）：生产默认取 <仓库或 Resources>/resources/sfx-library；
        # 测试传了 root_dir 时只在显式给出 bundled_library_dir 才加载，避免污染用例。
        if bundled_library_dir is None and production:
            bundled_library_dir = _default_bundled_library_dir()
        self._bundle_dir = bundled_library_dir
        self._bundle: dict[str, tuple[SfxLibraryEntry, Path]] | None = None
        self._bundle_lock = threading.Lock()
        # 「全部音效」下载包：清单随基本音效（packs.json），装到用户数据 sfx-library/packs/
        from .sfx_pack_installer import FALLBACK_MANIFEST, SfxPackInstaller
        # 用户反馈 B261120-57: an install without its bundled library (1.3.24 Mac) knows the full pack's address all the same
        bundle_missing = production and not (bundled_library_dir and (bundled_library_dir / "catalog.json").is_file())
        self._packs = SfxPackInstaller(
            bundled_library_dir / "packs.json" if bundled_library_dir else None,
            root_dir / "packs", fetcher=pack_fetcher, on_installed=self._reload_bundled,
            fallback_manifest=FALLBACK_MANIFEST if production else None,
        )
        # …and gets it by itself, in the background: the built-in sound effects are there a few minutes later, no reinstall
        # (back-off, a daily limit, resume, a rate limit and quiet failures: SfxPackInstaller.auto_start)
        if bundle_missing:
            self._packs.auto_start("full")
        self._root = root_dir
        self._catalog_path = root_dir / "catalog.json"
        self._lock = threading.Lock()
        self._cache: _CatalogPayload | None = None
        self._curated_path = (
            curated_catalog_path
            or (Path(__file__).resolve().parent / "curated_catalog.json")
        )
        # P0:24 个 custom wav 目录(resources/sfx-custom)。
        # 默认从仓库根解析;测试可注入临时目录。
        self._custom_dir = bundled_custom_dir or _default_template_sfx_dir()
        # SFX admin-panel catalog 暂不接入（先靠 curated.json 提供初始内容；
        # 后续上线 SFX admin 控制台时再加 admin_catalog_client 仿造 BGM）。
        # **不在 ctor 里 ingest** — SFX 是编辑器二三级面板,绝大多数 session
        # 用户根本不点。第一次 ``list_entries() / get_entry()`` 时再 lazy 跑。
        self._auto_ingest_pending = bool(auto_ingest)
        self._ingest_lock = threading.Lock()

    def _maybe_lazy_ingest(self) -> None:
        """First-read trigger — runs ``_ingest_curated_if_newer`` once,
        thread-safely. Subsequent calls are no-ops."""
        if not self._auto_ingest_pending:
            return
        with self._ingest_lock:
            if not self._auto_ingest_pending:
                return
            self._auto_ingest_pending = False
            try:
                self._ingest_curated_if_newer()
            except Exception as exc:
                _logger.warning("[SfxLibrary] lazy curated ingest 失败: %s", exc)
            try:
                self._ingest_bundled_custom_if_needed()
            except Exception as exc:
                _logger.warning("[SfxLibrary] lazy custom-wav ingest 失败: %s", exc)

    # ── public API ───────────────────────────────────────────────

    def list_entries(self) -> list[SfxLibraryEntry]:
        self._maybe_lazy_ingest()
        with self._lock:
            payload = self._load_locked()
            user = [SfxLibraryEntry(**asdict(e)) for e in payload.entries]
        taken = {e.id for e in user}
        bundled = [SfxLibraryEntry(**asdict(e)) for e, _ in self._bundled().values() if e.id not in taken]
        return user + bundled

    def get_entry(self, entry_id: str) -> SfxLibraryEntry | None:
        self._maybe_lazy_ingest()
        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry_id:
                    return SfxLibraryEntry(**asdict(e))
        hit = self._bundled().get(entry_id)
        return SfxLibraryEntry(**asdict(hit[0])) if hit else None

    def get_file_path(self, entry_id: str) -> Path | None:
        hit = self._bundled().get(entry_id)
        if hit is not None and not self._user_has(entry_id):
            return hit[1] if hit[1].is_file() else None
        entry = self.get_entry(entry_id)
        if entry is None or not entry.filename:
            return None
        path = self._root / entry.filename
        return path if path.is_file() else None

    def is_cached(self, entry_id: str) -> bool:
        return self.get_file_path(entry_id) is not None

    def ensure_local(self, entry_id: str, *, timeout: int = 60) -> Path:
        cached = self.get_file_path(entry_id)
        if cached is not None:
            return cached
        entry = self.get_entry(entry_id)
        if entry is None:
            raise SfxLibraryError(f"entry 不存在: {entry_id}")
        if not entry.remote_url:
            raise SfxLibraryError(
                f"entry {entry_id} 既无本地缓存又无远程源，无法 ensure_local"
            )
        import requests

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
        if not target_path.is_file():
            _logger.info("[SfxLibrary] ensure_local id=%s 下载 %s", entry.id, entry.remote_url)
            try:
                from services.public_media import STALL_S, get_stream

                # 总指挥 11-16: our own media straight, through the proxy only when that cannot connect
                resp = get_stream(
                    entry.remote_url,
                    stall_s=min(float(timeout), STALL_S),
                    headers={"User-Agent": "ADuDir/1.0 (SFX library fetcher)"},
                )
                if not resp.ok:
                    raise SfxLibraryError(
                        f"远程下载 HTTP {resp.status_code}: {entry.remote_url}"
                    )
                tmp_path = target_path.with_suffix(target_path.suffix + ".part")
                with tmp_path.open("wb") as f:
                    for chunk in resp.iter_content(chunk_size=1 << 16):
                        if chunk:
                            f.write(chunk)
                tmp_path.replace(target_path)
            except requests.RequestException as exc:
                raise SfxLibraryError(f"下载失败: {exc}") from exc

        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry.id:
                    e.filename = target_filename
                    break
            self._save_locked(payload)
        _logger.info("[SfxLibrary] ensure_local ok id=%s path=%s", entry.id, target_path)
        return target_path

    def add_file(
        self,
        *,
        src_path: Path,
        original_filename: str,
        title: str,
        category: str,
        tags: list[str],
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
        source: str = "upload",
        author: str = "",
        attribution_required: bool = False,
        commercial_ok: bool = True,
        redistribution_standalone_ok: bool = False,
        source_url: str = "",
    ) -> SfxLibraryEntry:
        if not src_path.is_file():
            raise SfxLibraryError(f"源文件不存在: {src_path}")
        ext = src_path.suffix.lower()
        if ext not in ALLOWED_AUDIO_EXTS:
            raise SfxLibraryError(
                f"不支持的音频格式: {ext}（支持 {', '.join(sorted(ALLOWED_AUDIO_EXTS))}）"
            )
        title = title.strip()
        if not title:
            raise SfxLibraryError("title 不能为空")
        category = self._sanitize_category(category)
        tags_clean = self._sanitize_tags(tags)

        if duration_sec > _SFX_DURATION_SOFT_CAP_SEC:
            _logger.warning(
                "[SfxLibrary] %s 时长 %.1fs 超过 SFX 软上限 %.0fs — "
                "如果是 BGM 应该传到 BGM 库",
                title, duration_sec, _SFX_DURATION_SOFT_CAP_SEC,
            )

        entry_id = self._mint_id(original_filename, src_path)
        self._root.mkdir(parents=True, exist_ok=True)
        target_filename = f"{entry_id}{ext}"
        target_path = self._root / target_filename
        if target_path.exists():
            existing = self.get_entry(entry_id)
            if existing is not None:
                _logger.info("[SfxLibrary] dedupe id=%s,返回已有 entry", entry_id)
                return existing
        try:
            shutil.copyfile(str(src_path), str(target_path))
        except OSError as exc:
            raise SfxLibraryError(f"copy 失败: {exc}") from exc

        entry = SfxLibraryEntry(
            id=entry_id,
            title=title,
            filename=target_filename,
            original_filename=original_filename or src_path.name,
            category=category,
            tags=tags_clean,
            duration_sec=max(0.0, float(duration_sec)),
            license=license.strip() or "CC0",
            note=note.strip(),
            added_at=int(time.time()),
            source=source.strip() or "upload",
            author=author.strip(),
            attribution_required=bool(attribution_required),
            commercial_ok=bool(commercial_ok),
            redistribution_standalone_ok=bool(redistribution_standalone_ok),
            source_url=source_url.strip(),
        )
        with self._lock:
            payload = self._load_locked()
            payload.entries.append(entry)
            self._save_locked(payload)
        _logger.info(
            "[SfxLibrary] add id=%s title=%r cat=%s tags=%s dur=%.1fs",
            entry_id, title, category, tags_clean, duration_sec,
        )
        return SfxLibraryEntry(**asdict(entry))

    def add_remote_entry(
        self,
        *,
        remote_url: str,
        title: str,
        category: str,
        tags: list[str],
        duration_sec: float = 0.0,
        license: str = "CC0",
        note: str = "",
    ) -> SfxLibraryEntry:
        if not remote_url.startswith(("http://", "https://")):
            raise SfxLibraryError(f"remote_url 必须是 http(s) URL: {remote_url[:80]}")
        title = title.strip()
        if not title:
            raise SfxLibraryError("title 不能为空")
        category = self._sanitize_category(category)
        tags_clean = self._sanitize_tags(tags)

        digest = hashlib.sha1(remote_url.encode("utf-8")).hexdigest()[:12]
        entry_id = f"sfx_{digest}"

        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry_id:
                    _logger.info("[SfxLibrary] dedupe url id=%s,返回已有 entry", entry_id)
                    return SfxLibraryEntry(**asdict(e))
            entry = SfxLibraryEntry(
                id=entry_id,
                title=title,
                filename="",
                original_filename=remote_url.rsplit("/", 1)[-1].split("?")[0],
                category=category,
                tags=tags_clean,
                duration_sec=max(0.0, float(duration_sec)),
                license=license.strip() or "CC0",
                note=note.strip(),
                added_at=int(time.time()),
                remote_url=remote_url,
            )
            payload.entries.append(entry)
            self._save_locked(payload)
        _logger.info(
            "[SfxLibrary] add remote id=%s title=%r cat=%s url=%s",
            entry_id, title, category, remote_url[:80],
        )
        return SfxLibraryEntry(**asdict(entry))

    def update_metadata(
        self,
        entry_id: str,
        *,
        title: str | None = None,
        category: str | None = None,
        tags: list[str] | None = None,
        license: str | None = None,
        note: str | None = None,
    ) -> SfxLibraryEntry:
        self._reject_bundled(entry_id)
        with self._lock:
            payload = self._load_locked()
            for e in payload.entries:
                if e.id == entry_id:
                    if title is not None:
                        t = title.strip()
                        if not t:
                            raise SfxLibraryError("title 不能为空")
                        e.title = t
                    if category is not None:
                        e.category = self._sanitize_category(category)
                    if tags is not None:
                        e.tags = self._sanitize_tags(tags)
                    if license is not None:
                        e.license = license.strip() or "CC0"
                    if note is not None:
                        e.note = note.strip()
                    self._save_locked(payload)
                    return SfxLibraryEntry(**asdict(e))
            raise SfxLibraryError(f"entry 不存在: {entry_id}")

    def remove(self, entry_id: str) -> None:
        self._reject_bundled(entry_id)
        with self._lock:
            payload = self._load_locked()
            target_idx = -1
            target_entry: SfxLibraryEntry | None = None
            for i, e in enumerate(payload.entries):
                if e.id == entry_id:
                    target_idx = i
                    target_entry = e
                    break
            if target_idx < 0:
                raise SfxLibraryError(f"entry 不存在: {entry_id}")
            del payload.entries[target_idx]
            self._save_locked(payload)
        if target_entry and target_entry.filename:
            try:
                (self._root / target_entry.filename).unlink(missing_ok=True)
            except OSError as exc:
                _logger.warning("[SfxLibrary] remove file failed (catalog 已删): %s", exc)
        _logger.info("[SfxLibrary] removed id=%s", entry_id)

    # ── 内置音效库（只读）─────────────────────────────────────────────

    def _bundled(self) -> dict[str, tuple[SfxLibraryEntry, Path]]:
        """懒加载 resources/sfx-library/catalog.json，进程内只读一次。坏文件/缺目录 → 空。"""
        if self._bundle is not None:
            return self._bundle
        with self._bundle_lock:
            if self._bundle is None:
                merged = load_bundled_library(self._bundle_dir, default_pack="basic") if self._bundle_dir else {}
                full_dir = self._packs.installed_dir("full")
                if full_dir is not None:
                    # 基本音效与全部音效同 id 同内容：已随安装包的保留安装包路径，其余取下载包
                    for k, v in load_bundled_library(full_dir, default_pack="full").items():
                        merged.setdefault(k, v)
                self._bundle = merged
        return self._bundle

    def _reload_bundled(self) -> None:
        with self._bundle_lock:
            self._bundle = None

    # ── 「全部音效」下载包 ──────────────────────────────────────────

    def pack_status(self, pack_id: str = "full") -> dict[str, Any]:
        return asdict(self._packs.status(pack_id))

    def start_pack_download(self, pack_id: str = "full") -> dict[str, Any]:
        from .sfx_pack_installer import SfxPackError
        try:
            return asdict(self._packs.start(pack_id))
        except SfxPackError as exc:
            raise SfxLibraryError(str(exc)) from exc

    def cancel_pack_download(self, pack_id: str = "full") -> dict[str, Any]:
        return asdict(self._packs.cancel(pack_id))

    def wait_pack_download(self, pack_id: str = "full", timeout: float | None = None) -> None:
        self._packs.wait(pack_id, timeout)

    def _user_has(self, entry_id: str) -> bool:
        with self._lock:
            return any(e.id == entry_id for e in self._load_locked().entries)

    def _reject_bundled(self, entry_id: str) -> None:
        if entry_id in self._bundled() and not self._user_has(entry_id):
            raise SfxLibraryError(f"内置音效不可修改或删除: {entry_id}")

    # ── internal helpers ────────────────────────────────────────────

    def _sanitize_category(self, raw: str) -> str:
        v = raw.strip().lower()
        if not v:
            raise SfxLibraryError("category 不能为空")
        if v not in CATEGORY_VOCAB:
            raise SfxLibraryError(
                f"未知 category: {raw!r}。可选: {', '.join(CATEGORY_VOCAB)}"
            )
        return v

    @staticmethod
    def _sanitize_tags(raw: list[str]) -> list[str]:
        out: list[str] = []
        seen: set[str] = set()
        for t in raw:
            tt = t.strip().lower()
            if not tt or tt in seen:
                continue
            # tag 限制：英文 / 中文 / 数字 / 下划线-连字符；过滤明显的脏数据
            if len(tt) > 30:
                continue
            seen.add(tt)
            out.append(tt)
        return out

    @staticmethod
    def _mint_id(original_filename: str, src_path: Path) -> str:
        """sha1 文件前 1MB 内容指纹 — 内容相同的文件去重命中。"""
        h = hashlib.sha1()
        try:
            with src_path.open("rb") as f:
                h.update(f.read(1 << 20))
        except OSError:
            h.update(original_filename.encode("utf-8"))
            h.update(str(time.time_ns()).encode())
        return f"sfx_{h.hexdigest()[:12]}"

    def _load_locked(self) -> _CatalogPayload:
        """读 catalog.json,内存缓存命中直接返。必须在持锁状态下调用。"""
        if self._cache is not None:
            return self._cache
        if not self._catalog_path.is_file():
            self._cache = _CatalogPayload()
            return self._cache
        try:
            raw = json.loads(self._catalog_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            _logger.warning("[SfxLibrary] catalog 读取失败,重建空: %s", exc)
            self._cache = _CatalogPayload()
            return self._cache
        if not isinstance(raw, dict):
            self._cache = _CatalogPayload()
            return self._cache
        d = cast(dict[str, Any], raw)
        entries_raw = cast(list[Any], d.get("entries") or [])
        entries: list[SfxLibraryEntry] = []
        for er in entries_raw:
            if not isinstance(er, dict):
                continue
            er = cast(dict[str, Any], er)
            try:
                entries.append(SfxLibraryEntry(
                    id=str(er.get("id") or ""),
                    title=str(er.get("title") or ""),
                    filename=str(er.get("filename") or ""),
                    original_filename=str(er.get("original_filename") or ""),
                    category=str(er.get("category") or "impact"),
                    tags=[str(t) for t in cast(list[Any], er.get("tags") or []) if isinstance(t, str)],
                    duration_sec=float(er.get("duration_sec") or 0.0),
                    license=str(er.get("license") or "CC0"),
                    note=str(er.get("note") or ""),
                    added_at=int(er.get("added_at") or 0),
                    remote_url=str(er.get("remote_url") or ""),
                    # P0 新字段(旧 catalog 缺 → 安全默认)。
                    source=str(er.get("source") or "freesound"),
                    author=str(er.get("author") or ""),
                    attribution_required=bool(er.get("attribution_required", False)),
                    commercial_ok=bool(er.get("commercial_ok", True)),
                    redistribution_standalone_ok=bool(er.get("redistribution_standalone_ok", False)),
                    source_url=str(er.get("source_url") or ""),
                ))
            except (TypeError, ValueError):
                continue
        self._cache = _CatalogPayload(
            version=int(d.get("version") or _CATALOG_VERSION),
            entries=entries,
            last_curated_version=int(d.get("last_curated_version") or 0),
            last_custom_bundle_version=int(d.get("last_custom_bundle_version") or 0),
        )
        return self._cache

    def _save_locked(self, payload: _CatalogPayload) -> None:
        self._root.mkdir(parents=True, exist_ok=True)
        tmp_path = self._catalog_path.with_suffix(self._catalog_path.suffix + ".tmp")
        try:
            tmp_path.write_text(
                json.dumps(asdict(payload), ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            tmp_path.replace(self._catalog_path)
        except OSError as exc:
            raise SfxLibraryError(f"catalog 写入失败: {exc}") from exc
        self._cache = payload

    def rebuild_from_sources(self) -> int:
        """强制从 curated 源重新 ingest — 用户在 UI 点"重新加载库"时调。

        归零 ``last_curated_version`` 后调 ingest。purge v1 mislabeled 也会
        触发,清掉旧的错配条目。

        Returns 重建后库内 entry 总数。
        """
        with self._lock:
            payload = self._load_locked()
            payload.last_curated_version = 0
            self._save_locked(payload)
        try:
            self._ingest_curated_if_newer()
        except Exception as exc:
            _logger.warning("[SfxLibrary] rebuild_from_sources 失败: %s", exc)
        with self._lock:
            return len(self._load_locked().entries)

    def _ingest_curated_if_newer(self) -> None:
        """按版本号 ingest curated_catalog.json — 新条目并入用户 catalog。

        每次启动 service 检查 curated.json 的 version 字段，比已 ingest 版本
        新就增量并入；保留用户删除痕迹（不重新加回已删 id）。
        """
        if not self._curated_path.is_file():
            return
        try:
            raw = json.loads(self._curated_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            _logger.warning("[SfxLibrary] curated 读取失败: %s", exc)
            return
        if not isinstance(raw, dict):
            return
        d = cast(dict[str, Any], raw)
        curated_version = int(d.get("version") or 0)
        curated_entries = cast(list[Any], d.get("entries") or [])

        with self._lock:
            payload = self._load_locked()
            # 2026-05-27: 仅按 version 短路。之前我加过 ``and len(entries) > 0`` 想
            # 让"fresh install 但 cache 损坏"的情况自动恢复,但这跟"用户主动
            # 删光"的合法路径无法区分。改回纯 version 检查;cache 异常恢复走
            # 显式的 ``rebuild_from_sources()`` API(把 last_curated_version 归零)。
            if curated_version <= payload.last_curated_version:
                return
            # **purge v1 mislabeled entries**: 2026-05-21 用户报"标题跟实际内容
            # 对不上"的根因 — v1 catalog 用手填的 sfx_impact_door_slam 等 ID
            # 但 mixkit 真实 URL 跟标题完全错配。v2 起 ID 一律 sfx_mixkit_<hash>
            # 从真实 mixkit DOM 抓的。这里识别 v1 那批 prefix 并清掉。
            _V1_PREFIXES = (
                "sfx_impact_", "sfx_whoosh_", "sfx_ui_", "sfx_foley_",
                "sfx_ambient_", "sfx_vocal_", "sfx_tech_", "sfx_magic_",
                "sfx_transition_",
            )
            before = len(payload.entries)
            payload.entries = [
                e for e in payload.entries
                if not any(e.id.startswith(p) for p in _V1_PREFIXES)
            ]
            purged = before - len(payload.entries)
            if purged > 0:
                _logger.warning(
                    "[SfxLibrary] 清除 %d 条 v1 mislabeled curated 条目（user uploads 保留）",
                    purged,
                )
            by_id = {e.id: e for e in payload.entries}
            added = 0
            now = int(time.time())
            for er in curated_entries:
                if not isinstance(er, dict):
                    continue
                er = cast(dict[str, Any], er)
                eid = str(er.get("id") or "")
                if not eid or eid in by_id:
                    continue
                try:
                    entry = SfxLibraryEntry(
                        id=eid,
                        title=str(er.get("title") or ""),
                        filename="",
                        original_filename=str(er.get("remote_url", "")).rsplit("/", 1)[-1].split("?")[0],
                        category=str(er.get("category") or "impact"),
                        tags=[str(t) for t in cast(list[Any], er.get("tags") or []) if isinstance(t, str)],
                        duration_sec=float(er.get("duration_sec") or 0.0),
                        license=str(er.get("license") or "CC0"),
                        note=str(er.get("note") or ""),
                        added_at=now,
                        remote_url=str(er.get("remote_url") or ""),
                        source=str(er.get("source") or "freesound"),
                        author=str(er.get("author") or ""),
                        attribution_required=bool(er.get("attribution_required", False)),
                        commercial_ok=bool(er.get("commercial_ok", True)),
                        redistribution_standalone_ok=bool(er.get("redistribution_standalone_ok", False)),
                        source_url=str(er.get("source_url") or str(er.get("remote_url") or "")),
                    )
                except (TypeError, ValueError):
                    continue
                payload.entries.append(entry)
                added += 1
            payload.last_curated_version = curated_version
            self._save_locked(payload)
            _logger.info(
                "[SfxLibrary] curated v%d → 新增 %d 条 entries（总 %d）",
                curated_version, added, len(payload.entries),
            )

    def _ingest_bundled_custom_if_needed(self) -> None:
        """P0:把视觉模版的 24 个 custom wav 注册进共享 catalog（source=custom_wav）。

        entry id = clip 名(= SFX.json.clip),文件拷进库 root 让 /api/sfx-library/file/{id}
        可服务,这样**时间线**也能浏览/使用这些精校短音。版本短路(只 ingest 一次),
        保留用户删除痕迹(已存在 id 不重加)。自研合成 → CC0、可商用、不作独立 clip 重分发。
        """
        if not self._custom_dir.is_dir():
            _logger.info("[SfxLibrary] custom wav 目录不存在,跳过: %s", self._custom_dir)
            return
        with self._lock:
            payload = self._load_locked()
            if payload.last_custom_bundle_version >= _CUSTOM_SFX_BUNDLE_VERSION:
                return
            by_id = {e.id: e for e in payload.entries}
            now = int(time.time())
            self._root.mkdir(parents=True, exist_ok=True)
            added = 0
            for name, (title, category, tags) in _CUSTOM_SFX_META.items():
                if name in by_id:
                    continue
                src = self._custom_dir / f"{name}.wav"
                if not src.is_file():
                    _logger.warning("[SfxLibrary] custom wav 缺文件,跳过: %s", src)
                    continue
                target_filename = f"{name}.wav"
                try:
                    shutil.copyfile(str(src), str(self._root / target_filename))
                except OSError as exc:
                    _logger.warning("[SfxLibrary] custom wav 拷贝失败 %s: %s", name, exc)
                    continue
                payload.entries.append(SfxLibraryEntry(
                    id=name, title=title, filename=target_filename,
                    original_filename=f"{name}.wav", category=category,
                    tags=self._sanitize_tags(tags), duration_sec=0.0,
                    license="CC0", note="视觉模版 custom 合成音(共享)", added_at=now,
                    source="custom_wav", author="ADuDir",
                    attribution_required=False, commercial_ok=True,
                    redistribution_standalone_ok=False,
                ))
                added += 1
            payload.last_custom_bundle_version = _CUSTOM_SFX_BUNDLE_VERSION
            self._save_locked(payload)
            _logger.info("[SfxLibrary] custom wav v%d → 新增 %d 条(视觉模版↔时间线共用)",
                         _CUSTOM_SFX_BUNDLE_VERSION, added)


def _default_bundled_library_dir() -> Path | None:
    """开发与安装包同一相对布局：<根>/backend/services/sfx_library_service/ → <根>/resources/sfx-library。
    可用环境变量 ADUDIR_SFX_BUNDLE_DIR 覆盖：安装包由 Electron 按 Resources 给出，因为后台热更新后
    代码在用户数据目录里，按代码相对路径找不到随包的音效（electron/sfx-resources-env.ts）。"""
    import os

    override = os.environ.get("ADUDIR_SFX_BUNDLE_DIR", "").strip()
    if override:
        return Path(override)
    return Path(__file__).resolve().parents[3] / "resources" / "sfx-library"


def _default_template_sfx_dir() -> Path:
    """24 个自定义 wav：<根>/resources/sfx-custom；安装包同上由 ADUDIR_SFX_TEMPLATE_DIR 给出。"""
    import os

    override = os.environ.get("ADUDIR_SFX_TEMPLATE_DIR", "").strip()
    if override:
        return Path(override)
    return Path(__file__).resolve().parents[3] / "resources" / "sfx-custom"


def _opt_float(v: Any) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _str_list(v: Any) -> list[str]:
    return [str(x) for x in cast(list[Any], v) if isinstance(x, str)] if isinstance(v, list) else []


def load_bundled_library(bundle_dir: Path, *, default_pack: str = "basic") -> dict[str, tuple[SfxLibraryEntry, Path]]:
    """读内置库 catalog（scripts/sfx_build_bundle.py 产出）。单条脏数据跳过，不影响其它条目。"""
    catalog = bundle_dir / "catalog.json"
    if not catalog.is_file():
        _logger.info("[SfxLibrary] 内置音效库不存在，跳过: %s", catalog)
        return {}
    try:
        raw = json.loads(catalog.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        _logger.warning("[SfxLibrary] 内置音效库 catalog 读取失败: %s", exc)
        return {}
    out: dict[str, tuple[SfxLibraryEntry, Path]] = {}
    rows = cast(list[Any], cast(dict[str, Any], raw).get("entries") or []) if isinstance(raw, dict) else []
    for r in rows:
        if not isinstance(r, dict):
            continue
        d = cast(dict[str, Any], r)
        try:
            entry_id, rel = str(d["id"]), str(d["file"])
            sync = cast(dict[str, Any], d.get("sync") or {})
            level = cast(dict[str, Any], d.get("level") or {})
            fits = d.get("fits_seconds")
            category = str(d.get("category") or "foley")
            entry = SfxLibraryEntry(
                id=entry_id,
                title=str(d.get("title") or entry_id),
                filename=Path(rel).name,
                original_filename=Path(rel).name,
                category=category if category in CATEGORY_VOCAB else "foley",
                tags=_str_list(d.get("tags")),
                duration_sec=float(d.get("duration_sec") or 0.0),
                license=str(d.get("license") or "CC0-1.0"),
                note=str(d.get("variant_note") or ""),
                source=str(d.get("source") or "bundled"),
                author=str(d.get("author") or ""),
                attribution_required=False,
                commercial_ok=True,
                redistribution_standalone_ok=False,
                source_url=str(d.get("source_url") or ""),
                bundled=True,
                pack=str(d.get("pack") or default_pack),
                title_en=str(d.get("title_en") or ""),
                subcategory=str(d.get("subcategory") or ""),
                family=str(d.get("family") or ""),
                description=str(d.get("description") or ""),
                use_for=_str_list(d.get("use_for")),
                avoid_for=_str_list(d.get("avoid_for")),
                style=str(d.get("style") or ""),
                mood=_str_list(d.get("mood")),
                intensity=str(d.get("intensity") or ""),
                sync_meets=str(sync.get("meets") or ""),
                sync_at=_opt_float(sync.get("at")),
                fits_seconds=[float(x) for x in cast(list[Any], fits)][:2] if isinstance(fits, list) and len(cast(list[Any], fits)) == 2 else None,
                under_voiceover_db=_opt_float(d.get("under_voiceover_db")),
                ok_under_speech=bool(d.get("ok_under_speech", False)),
                loopable=bool(d.get("loopable", False)),
                pairs_with=_str_list(d.get("pairs_with")),
                quality=int(d.get("quality") or 0),
                norm_gain_db=float(d.get("norm_gain_db") or 0.0),
                level_lufs=_opt_float(level.get("lufs")),
                variant_note=str(d.get("variant_note") or ""),
            )
        except (KeyError, TypeError, ValueError):
            continue
        out[entry_id] = (entry, bundle_dir / rel)
    _logger.info("[SfxLibrary] 内置音效库 %d 条: %s", len(out), bundle_dir)
    return out


__all__ = [
    "load_bundled_library",
    "CATEGORY_VOCAB",
    "TAG_SUGGESTIONS",
    "ALLOWED_AUDIO_EXTS",
    "SfxLibraryEntry",
    "SfxLibraryError",
    "SfxLibraryService",
    "SfxLibraryServiceImpl",
]
