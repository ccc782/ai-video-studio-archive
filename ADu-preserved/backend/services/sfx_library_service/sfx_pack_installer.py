"""「全部音效」下载包安装器：按随安装包的 packs.json 下载、校验、解包到应用数据目录。

安全边界（与首页 demo 资源下载同口径，见 docs/HOME_DEMO_DISTRIBUTION_2026-10-21.md）：
  · 下载地址只来自随安装包的 packs.json（https），前端只传固定包名 "full"，不传 URL/路径；
  · 禁止重定向、超时、按清单字节数封顶，SHA256 必须与清单一致；
  · zip 成员白名单：catalog.json 与 audio/<来源>/<文件>；拒绝绝对路径、..、符号链接、目录穿越、
    超出清单的解包总量；解包后 catalog 里每个文件必须存在；
  · 在临时目录完成后原子晋升到 packs/full/<sha256>/，再原子写 installed.json 指针；旧版本随后删除。
网络/IO 在锁外进行，锁只保护进度状态。
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import shutil
import stat
import threading
import time
import zipfile
from collections.abc import Callable, Iterator
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Protocol, cast

_logger = logging.getLogger(__name__)

SCHEMA = "adudir.sfx-packs/1"
PACK_IDS = ("full",)
_MEMBER_RE = re.compile(r"^(catalog\.json|audio/[a-z0-9][a-z0-9_-]{0,40}/[A-Za-z0-9][A-Za-z0-9._-]{0,200})$")
_CHUNK = 1 << 16


class SfxPackError(RuntimeError):
    """清单缺失/未发布、下载或校验失败。"""


class _BadSize(SfxPackError):
    """下到的大小和清单不符：已下的部分不能用来续传。"""


class PackFetcher(Protocol):
    """返回 (内容总长度或 None, 字节块迭代器)。实现必须禁止重定向、只接受 2xx。
    续传时以关键字 start=已有字节数 调用：能续传的实现返回 206 时的剩余长度和剩余字节；不能续传就抛 _NoResume
    （调用方从头下）。不支持 start 的实现只会以 (url, timeout=…) 调用。"""

    def __call__(self, url: str, *, timeout: float) -> tuple[int | None, Iterator[bytes]]: ...


class NoResume(Exception):
    """服务器不支持从中间接着下（没有回 206）：从头下。"""


def requests_fetcher(url: str, *, timeout: float, start: int = 0) -> tuple[int | None, Iterator[bytes]]:
    from services.public_media import STALL_S, get_stream

    # 总指挥 11-16: the pack (media.openaicut.com) straight, through the proxy only when that cannot connect; cut only
    # when it stops moving
    headers = {"User-Agent": "ADuDir/1.0 (sfx pack)"}
    if start > 0:
        headers["Range"] = f"bytes={start}-"
    resp = get_stream(url, stall_s=min(float(timeout), STALL_S), allow_redirects=False, headers=headers)
    if start > 0 and resp.status_code != 206:
        resp.close()
        raise NoResume(f"HTTP {resp.status_code}")
    if resp.status_code not in (200, 206):
        resp.close()
        raise SfxPackError(f"下载失败 HTTP {resp.status_code}")
    length = resp.headers.get("Content-Length")
    return (int(length) if length and length.isdigit() else None), resp.iter_content(chunk_size=_CHUNK)


# 总指挥 11-20（3319e6258 之后）：安装包缺音效库时的自动下载，不能变成「每次启动都重下 148MB」（参照 86MB 热更新补丁在缺 tar
# 的机器上每 5 分钟重下的事故）。自动下载（不是用户在音效面板里点的）：
#   · 失败后按 AUTO_BACKOFF_S 退避，一天（滚动 24 小时）最多 AUTO_MAX_PER_DAY 次，状态记在 packs/<id>/auto.json，跨启动保留；
#   · 下到一半断了（网络断、应用退出）留着 .partial-<sha>.zip，下次从断点接着下；已经下完整的直接校验，不再下；
#   · 限速 AUTO_RATE_BPS，不把用户的网络占满；
#   · 下一次开始前清掉上次中途退出留下的临时目录和别的版本的残片；
#   · 失败不进界面的错误状态（用户没要求过这个下载），只在日志里记一行开始 / 完成 / 失败原因。
AUTO_BACKOFF_S = (10 * 60, 60 * 60, 24 * 60 * 60)
AUTO_MAX_PER_DAY = 3
AUTO_RATE_BPS = 2 * 1024 * 1024
_DAY_S = 24 * 60 * 60


class _Throttle:
    """按平均速率限速：已写的字节数超过 rate × 已用时间，就等到追平。sleep 返回 True 表示被取消。"""

    def __init__(self, rate: float, clock: Callable[[], float], sleep: Callable[[float], bool]) -> None:
        self._rate, self._clock, self._sleep = rate, clock, sleep
        self._t0 = clock()
        self._sent = 0

    def take(self, n: int) -> bool:
        self._sent += n
        ahead = self._sent / self._rate - (self._clock() - self._t0)
        return self._sleep(ahead) if ahead > 0.05 else False


@dataclass
class PackStatus:
    pack_id: str
    title: str
    available: bool            # 清单里有已发布的下载地址
    installed: bool
    state: str                 # idle | downloading | verifying | installing | done | error | cancelled
    count: int
    bytes_total: int
    bytes_done: int
    installed_sha256: str = ""
    error: str = ""


# 用户反馈 B261120-57（总指挥 11-20）：1.3.24 的 Mac 安装包里没有 resources/sfx-library（基本音效和它的 packs.json 都没带上），
# 「全部音效」就连下载地址都不知道了。这是已经发布在 R2 上的那一份全部音效（2908 个，包含基本音效）的清单，只在随包的
# packs.json 不在时使用；随包的在就以随包的为准。地址只来自这里或随包清单，仍然只认 https 和 sha256。
FALLBACK_MANIFEST: dict[str, Any] = {
    "schema": SCHEMA,
    "packs": {
        "full": {
            "title": "全部音效",
            "url": "https://media.openaicut.com/sfx/v1/sfx-full-a5f5732fa63b1cf886ebc153b6f0839a3f68e708471a3442a733a213111537c0.zip",
            "sha256": "a5f5732fa63b1cf886ebc153b6f0839a3f68e708471a3442a733a213111537c0",
            "bytes": 148198224,
            "unpacked_bytes": 147633102,
            "count": 2908,
        },
    },
}


def load_manifest(path: Path | None, fallback: dict[str, Any] | None = None) -> dict[str, Any]:
    if path is None or not path.is_file():
        return fallback or {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    if not isinstance(raw, dict) or cast(dict[str, Any], raw).get("schema") != SCHEMA:
        return {}
    return cast(dict[str, Any], raw)


class SfxPackInstaller:
    def __init__(self, manifest_path: Path | None, install_root: Path, *,
                 fetcher: PackFetcher | None = None, on_installed: Callable[[], None] | None = None,
                 fallback_manifest: dict[str, Any] | None = None, clock: Callable[[], float] = time.time) -> None:
        self._manifest_path = manifest_path
        self._fallback = fallback_manifest
        self._clock = clock
        self._auto: set[str] = set()
        self._root = install_root
        self._fetch: PackFetcher = fetcher or requests_fetcher
        self._on_installed = on_installed
        self._lock = threading.Lock()
        self._state: dict[str, PackStatus] = {}
        self._cancel: dict[str, threading.Event] = {}
        self._threads: dict[str, threading.Thread] = {}

    # ── 查询 ───────────────────────────────────────────────────────

    def _spec(self, pack_id: str) -> dict[str, Any]:
        packs = cast(dict[str, Any], load_manifest(self._manifest_path, self._fallback).get("packs") or {})
        spec = packs.get(pack_id)
        return cast(dict[str, Any], spec) if isinstance(spec, dict) else {}

    def installed_dir(self, pack_id: str = "full") -> Path | None:
        """已安装且与当前清单 sha256 一致的目录；清单换版本后旧包视为未安装（需重新下载）。"""
        pointer = self._root / pack_id / "installed.json"
        try:
            sha = str(json.loads(pointer.read_text(encoding="utf-8")).get("sha256") or "")
        except (OSError, json.JSONDecodeError, AttributeError):
            return None
        spec = self._spec(pack_id)
        if not re.fullmatch(r"[a-f0-9]{64}", sha) or (spec.get("sha256") and spec.get("sha256") != sha):
            return None
        d = self._root / pack_id / sha
        return d if (d / "catalog.json").is_file() else None

    def status(self, pack_id: str = "full") -> PackStatus:
        spec = self._spec(pack_id)
        installed = self.installed_dir(pack_id)
        base = PackStatus(
            pack_id=pack_id, title=str(spec.get("title") or "全部音效"),
            available=bool(spec.get("url")), installed=installed is not None,
            state="done" if installed is not None else "idle", count=int(spec.get("count") or 0),
            bytes_total=int(spec.get("bytes") or 0),
            bytes_done=int(spec.get("bytes") or 0) if installed is not None else 0,
            installed_sha256=installed.name if installed is not None else "",
        )
        with self._lock:
            live = self._state.get(pack_id)
            if live is not None and (live.state in ("downloading", "verifying", "installing") or not base.installed):
                return replace(live, available=base.available, installed=base.installed,
                               installed_sha256=base.installed_sha256)
        return base

    # ── 下载 ───────────────────────────────────────────────────────

    def start(self, pack_id: str = "full", *, automatic: bool = False) -> PackStatus:
        if pack_id not in PACK_IDS:
            raise SfxPackError(f"未知音效包: {pack_id}")
        spec = self._spec(pack_id)
        url, sha, size = str(spec.get("url") or ""), str(spec.get("sha256") or ""), int(spec.get("bytes") or 0)
        if not url:
            raise SfxPackError("全部音效暂未上线")
        if not url.startswith("https://") or not re.fullmatch(r"[a-f0-9]{64}", sha) or size <= 0:
            raise SfxPackError("音效包清单无效")
        if self.installed_dir(pack_id) is not None:
            return self.status(pack_id)
        with self._lock:
            live = self._state.get(pack_id)
            if live is not None and live.state in ("downloading", "verifying", "installing"):
                return replace(live)
            cancel = threading.Event()
            self._cancel[pack_id] = cancel
            if automatic:
                self._auto.add(pack_id)
            else:
                self._auto.discard(pack_id)
            self._state[pack_id] = PackStatus(pack_id, str(spec.get("title") or "全部音效"), True, False, "downloading",
                                              int(spec.get("count") or 0), size, 0)
            t = threading.Thread(target=self._run, args=(pack_id, url, sha, size, int(spec.get("unpacked_bytes") or 0), cancel),
                                 name=f"sfx-pack-{pack_id}", daemon=True)
            self._threads[pack_id] = t
        t.start()
        return self.status(pack_id)

    # ── 自动下载（安装包缺音效库时）────────────────────────────────

    def _auto_file(self, pack_id: str) -> Path:
        return self._root / pack_id / "auto.json"

    def _auto_read(self, pack_id: str) -> dict[str, Any]:
        try:
            raw = json.loads(self._auto_file(pack_id).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}
        return cast(dict[str, Any], raw) if isinstance(raw, dict) else {}

    def _auto_write(self, pack_id: str, value: dict[str, Any] | None) -> None:
        f = self._auto_file(pack_id)
        try:
            if value is None:
                f.unlink(missing_ok=True)
                return
            f.parent.mkdir(parents=True, exist_ok=True)
            tmp = f.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(value), encoding="utf-8")
            tmp.replace(f)
        except OSError as exc:
            _logger.info("[SfxPack] %s 自动下载状态没写成: %s", pack_id, exc)

    def auto_wait_s(self, pack_id: str = "full") -> float:
        """距离下一次允许自动下载还要等多少秒（0 = 现在就可以）。"""
        now = self._clock()
        state = self._auto_read(pack_id)
        tries = [float(t) for t in cast(list[Any], state.get("tries") or []) if isinstance(t, (int, float)) and now - float(t) < _DAY_S]
        wait = max(0.0, float(state.get("next_at") or 0) - now)
        if len(tries) >= AUTO_MAX_PER_DAY:
            wait = max(wait, min(tries) + _DAY_S - now)
        return wait

    def auto_start(self, pack_id: str = "full") -> bool:
        """安装包缺音效库时由服务启动调用：不在退避期、今天次数没用完才开始；从不抛错。返回是否开始了下载。"""
        try:
            if self.installed_dir(pack_id) is not None:
                self._auto_write(pack_id, None)
                return False
            wait = self.auto_wait_s(pack_id)
            if wait > 0:
                _logger.info("[SfxPack] %s 自动下载上次没成功，%d 分钟后再试（%s）", pack_id, int(wait // 60) + 1,
                             str(self._auto_read(pack_id).get("error") or "")[:120])
                return False
            now = self._clock()
            state = self._auto_read(pack_id)
            tries = [float(t) for t in cast(list[Any], state.get("tries") or []) if isinstance(t, (int, float)) and now - float(t) < _DAY_S]
            self._auto_write(pack_id, {**state, "tries": [*tries, now]})
            status = self.start(pack_id, automatic=True)
            if status.state == "downloading":
                _logger.info("[SfxPack] %s 安装包里没有内置音效库，后台自动下载全部音效（%d MB，限速 %d MB/s）",
                             pack_id, status.bytes_total // (1 << 20), AUTO_RATE_BPS // (1 << 20))
            return status.state in ("downloading", "verifying", "installing")
        except Exception as exc:  # noqa: BLE001 — 自动下载绝不影响服务启动
            _logger.info("[SfxPack] %s 自动下载没有开始: %s", pack_id, exc)
            return False

    def _auto_failed(self, pack_id: str, error: str) -> None:
        state = self._auto_read(pack_id)
        failures = int(state.get("failures") or 0) + 1
        delay = AUTO_BACKOFF_S[min(failures, len(AUTO_BACKOFF_S)) - 1]
        self._auto_write(pack_id, {**state, "failures": failures, "next_at": self._clock() + delay, "error": error[:300]})
        _logger.info("[SfxPack] %s 自动下载失败（第 %d 次），%d 分钟后再试: %s", pack_id, failures, delay // 60, error[:200])

    def _clean_leftovers(self, pack_id: str, sha: str) -> None:
        """上次中途退出留下的临时目录，以及别的版本的半截文件。当前版本的半截文件留着续传。"""
        folder = self._root / pack_id
        if not folder.is_dir():
            return
        for item in folder.iterdir():
            if item.name.startswith(".work-"):
                shutil.rmtree(item, ignore_errors=True)
            elif item.name.startswith(".partial-") and item.name != f".partial-{sha}.zip":
                item.unlink(missing_ok=True)

    def cancel(self, pack_id: str = "full") -> PackStatus:
        with self._lock:
            ev = self._cancel.get(pack_id)
        if ev is not None:
            ev.set()
        return self.status(pack_id)

    def wait(self, pack_id: str = "full", timeout: float | None = None) -> None:
        """测试/CLI 用：等待后台下载线程结束。"""
        with self._lock:
            t = self._threads.get(pack_id)
        if t is not None:
            t.join(timeout)

    def _set(self, pack_id: str, **kw: Any) -> None:
        with self._lock:
            cur = self._state.get(pack_id)
            if cur is not None:
                self._state[pack_id] = replace(cur, **kw)

    def _run(self, pack_id: str, url: str, sha: str, size: int, unpacked_limit: int, cancel: threading.Event) -> None:
        work = self._root / pack_id / f".work-{sha}"
        archive = self._root / pack_id / f".partial-{sha}.zip"
        automatic = pack_id in self._auto
        try:
            self._clean_leftovers(pack_id, sha)
            work.mkdir(parents=True)
            self._download(pack_id, url, size, archive, cancel, automatic=automatic)
            self._set(pack_id, state="verifying")
            if _sha256(archive) != sha:
                archive.unlink(missing_ok=True)
                raise SfxPackError("音效包校验失败（SHA256 不一致），请重试")
            if cancel.is_set():
                raise _Cancelled()
            self._set(pack_id, state="installing")
            staged = work / "unpacked"
            _safe_extract(archive, staged, unpacked_limit or size * 2)
            _check_catalog(staged)
            final = self._root / pack_id / sha
            if final.exists():
                shutil.rmtree(final)
            staged.replace(final)
            pointer = self._root / pack_id / "installed.json"
            tmp = pointer.with_suffix(".json.tmp")
            tmp.write_text(json.dumps({"sha256": sha}), encoding="utf-8")
            tmp.replace(pointer)
            for old in (self._root / pack_id).iterdir():  # 删除旧版本，保留当前与指针
                if old.is_dir() and old.name != sha and re.fullmatch(r"[a-f0-9]{64}", old.name):
                    shutil.rmtree(old, ignore_errors=True)
            archive.unlink(missing_ok=True)
            self._set(pack_id, state="done", bytes_done=size, installed=True, installed_sha256=sha)
            if automatic:
                self._auto_write(pack_id, None)
            _logger.info("[SfxPack] %s 安装完成 sha=%s", pack_id, sha[:12])
            if self._on_installed is not None:
                self._on_installed()
        except _Cancelled:
            archive.unlink(missing_ok=True)
            self._set(pack_id, state="cancelled", error="")
        except Exception as exc:  # noqa: BLE001 — 后台线程：失败写进状态，界面可重试
            said = str(exc) if isinstance(exc, SfxPackError) else f"下载或安装失败：{exc}"
            # 下完整了却不对（解包、目录出错）或者大小不对的，不留着续传；只下了一半（网络断了）的留着，下次接着下
            if isinstance(exc, _BadSize) or (archive.is_file() and archive.stat().st_size >= size):
                archive.unlink(missing_ok=True)
            if automatic:
                # 用户没要求过这个下载：不进界面的错误状态，只记日志，按退避下次再试
                self._auto_failed(pack_id, said)
                self._set(pack_id, state="idle", error="", bytes_done=0)
            else:
                _logger.warning("[SfxPack] %s 安装失败: %s", pack_id, exc)
                self._set(pack_id, state="error", error=said)
        finally:
            shutil.rmtree(work, ignore_errors=True)
            with self._lock:
                self._auto.discard(pack_id)

    def _download(self, pack_id: str, url: str, size: int, dest: Path, cancel: threading.Event, *,
                  automatic: bool = False) -> None:
        have = dest.stat().st_size if dest.is_file() else 0
        if have > size:
            dest.unlink()
            have = 0
        if have == size:  # 上次已经下完整：直接去校验
            self._set(pack_id, bytes_done=size)
            return
        length: int | None = None
        chunks: Iterator[bytes] = iter(())
        if have > 0:
            try:
                length, chunks = cast(Callable[..., tuple[int | None, Iterator[bytes]]], self._fetch)(url, timeout=60, start=have)
                if length is not None and length != size - have:
                    raise NoResume(f"续传长度 {length} 不对")
                _logger.info("[SfxPack] %s 从 %d MB 处接着下", pack_id, have // (1 << 20))
            except (NoResume, TypeError):
                have = 0
        if have == 0:
            length, chunks = self._fetch(url, timeout=60)
            if length is not None and length != size:
                raise _BadSize("音效包大小与清单不一致")
        throttle = _Throttle(AUTO_RATE_BPS, time.monotonic, cancel.wait) if automatic else None
        done = have
        with dest.open("ab" if have else "wb") as f:
            for chunk in chunks:
                if cancel.is_set():
                    raise _Cancelled()
                done += len(chunk)
                if done > size:
                    raise _BadSize("音效包超出清单大小")
                f.write(chunk)
                self._set(pack_id, bytes_done=done)
                if throttle is not None and throttle.take(len(chunk)):
                    raise _Cancelled()
        if done != size:
            raise OSError(f"音效包下载不完整（{done}/{size} 字节），下次接着下")


class _Cancelled(Exception):
    pass


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _safe_extract(archive: Path, dest: Path, limit: int) -> None:
    dest.mkdir(parents=True)
    total = 0
    with zipfile.ZipFile(archive) as zf:
        names: set[str] = set()
        for info in zf.infolist():
            name = info.filename
            if info.is_dir() or not _MEMBER_RE.fullmatch(name) or ".." in name.split("/"):
                raise SfxPackError(f"音效包含不允许的文件: {name[:80]}")
            if stat.S_ISLNK(info.external_attr >> 16):
                raise SfxPackError("音效包含符号链接")
            if name.lower() in names:
                raise SfxPackError("音效包含重复文件")
            names.add(name.lower())
            total += info.file_size
            if total > limit:
                raise SfxPackError("音效包解包体积超出清单")
        root = dest.resolve()
        for info in zf.infolist():
            target = (dest / info.filename).resolve()
            if not target.is_relative_to(root):
                raise SfxPackError("音效包路径越界")
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, target.open("wb") as out:
                shutil.copyfileobj(src, out, _CHUNK)


def _check_catalog(staged: Path) -> None:
    try:
        cat = json.loads((staged / "catalog.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SfxPackError("音效包目录损坏") from exc
    rows = cast(list[Any], cast(dict[str, Any], cat).get("entries") or []) if isinstance(cat, dict) else []
    if not rows:
        raise SfxPackError("音效包目录为空")
    for r in rows:
        rel = str(cast(dict[str, Any], r).get("file") or "") if isinstance(r, dict) else ""
        if not _MEMBER_RE.fullmatch(rel) or not (staged / rel).is_file():
            raise SfxPackError(f"音效包缺文件: {rel[:80]}")
