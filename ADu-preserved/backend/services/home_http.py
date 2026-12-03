"""后端连「自家服务」（MotionGit、adudir）的出站：先直连，连不上再走系统代理，走代理成功后这个地址就一直走代理。

用户反馈 B261121-02（Windows 1.3.33）：识别字幕时后端经系统代理连 motiongit.com，代理把连接重置（WinError 10054），
「上传口播音轨失败：连不上 MotionGit」；同一时刻应用主进程（motiongit-race.ts：先直连，都不通才走系统代理）一切正常。
总指挥 11-20：后端所有连 MotionGit / adudir 的出站都用这一处，不各写一遍（开着 Clash 之类代理的用户很需要）。

- 自家地址（``HOME_HOSTS`` 及其子域）：先直连（不读环境变量和系统设置里的代理；requests 5 秒连不上算不通），连接失败
  再走系统代理（``urllib.request.getproxies()``：应用给后端的 HTTP(S)_PROXY，或系统设置）。走代理成功后，这个地址在
  这个后端进程里之后都先走代理。没有配置任何代理时，直连失败就照原样报错。
  注意 adudir.com 在应用给后端的 NO_PROXY 里（python-backend.ts），所以走代理这一步是明确指定代理，不靠环境变量。
- 只在「请求肯定没被处理」时换路重发：连不上、DNS 失败、建连超时、代理失败、TLS 握手失败；连接在中途被重置这类说不准
  的，只有幂等的请求（GET、HEAD、PUT、DELETE、OPTIONS）或带 Idempotency-Key 的才重发。已经发出、等回应超时的不重发。
- 备用域名（用户 11-22：「把 motiongit.cn 这个域名作为 app 内相关接口请求的备用域名」；和主进程 motiongit-origins.ts 同一规则）：
  https://motiongit.com/api/v1/ 下的小请求（不带文件、正文小于 1 MB、不是下载地址）在 motiongit.com 连不上时（连不上、
  DNS、TLS；GET/HEAD 还包括中途断开和超时）改问 https://motiongit.cn，并在之后 10 分钟里先问它，10 分钟后先回主域名。
  4xx/5xx 是服务的回答，不换。只用 ``BACKUP_ORIGINS`` 里的地址。adudir.com 的备用等服务端确认后再加。
- 别的地址：完全照旧（requests 的默认行为、``urllib.request.urlopen``）。
- 日志：换路时记一行（地址、方法、路径不带 query、原因的类型），不记请求头和正文。
"""
from __future__ import annotations

import logging
import threading
import urllib.error
import urllib.request
from typing import Any, Callable, Protocol, cast
from urllib.parse import urlsplit

import requests

_logger = logging.getLogger(__name__)

HOME_HOSTS = ("motiongit.com", "motiongit.cn", "adudir.com")
# 直连多久连不上算不通（requests 的连接超时；读回应的等待照调用方给的）
DIRECT_CONNECT_S = 5.0
_IDEMPOTENT = frozenset({"GET", "HEAD", "PUT", "DELETE", "OPTIONS"})
# 主 → 备（只在这里列出的地址之间换；回应里给的地址不算）
BACKUP_ORIGINS: dict[str, tuple[str, ...]] = {"https://motiongit.com": ("https://motiongit.cn",)}
PREFER_BACKUP_S = 600.0
_SMALL_BODY = 1024 * 1024


def home_host(url: str) -> str | None:
    """``url`` 是自家地址时返回它的主机名，否则 None。"""
    try:
        parts = urlsplit(url)
    except ValueError:
        return None
    host = (parts.hostname or "").lower()
    if parts.scheme not in ("https", "http") or not host:
        return None
    return host if any(host == h or host.endswith("." + h) for h in HOME_HOSTS) else None


def system_proxies() -> dict[str, str]:
    """系统代理（环境变量优先，其次系统设置）；只取 http / https。"""
    found = urllib.request.getproxies()
    return {k: v for k in ("http", "https") if (v := found.get(k))}


class _Sticky:
    """走代理成功过的地址（这个进程里之后都先走代理）。"""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hosts: set[str] = set()

    def has(self, host: str) -> bool:
        with self._lock:
            return host in self._hosts

    def add(self, host: str) -> None:
        with self._lock:
            self._hosts.add(host)

    def clear(self) -> None:
        with self._lock:
            self._hosts.clear()


_STICKY = _Sticky()


def _note(host: str, method: str, url: str, exc: BaseException) -> None:
    _logger.info("[home-http] 直连 %s 没连上，改走系统代理: %s %s (%s)", host, method, url.split("?", 1)[0], type(exc).__name__)


# ── requests ────────────────────────────────────────────────────────────────

class _Requester(Protocol):
    def request(self, method: str, url: str, **kwargs: Any) -> requests.Response: ...


def _never_sent(exc: requests.RequestException) -> bool:
    """连接没建立起来（请求肯定没到服务器）。"""
    if isinstance(exc, (requests.ConnectTimeout, requests.exceptions.ProxyError, requests.exceptions.SSLError)):
        return True
    from urllib3.exceptions import ConnectTimeoutError, NewConnectionError, ProxyError

    seen: set[int] = set()
    stack: list[Any] = [exc]
    while stack:
        item = stack.pop()
        if item is None or id(item) in seen:
            continue
        seen.add(id(item))
        if isinstance(item, (NewConnectionError, ConnectTimeoutError, ProxyError)):
            return True
        stack.extend([getattr(item, "reason", None), getattr(item, "__cause__", None), getattr(item, "__context__", None)])
        stack.extend(a for a in getattr(item, "args", ()) if isinstance(a, BaseException))
    return False


class HomeHttp:
    """和 ``requests.Session`` 同样用法（request / get / post / put / delete / head）。"""

    def __init__(self, *, direct: _Requester | None = None, proxied: _Requester | None = None,
                 plain: _Requester | None = None, proxies: Callable[[], dict[str, str]] | None = None,
                 sticky: _Sticky | None = None) -> None:
        if direct is None:
            session = requests.Session()
            session.trust_env = False  # 不读环境变量和系统设置里的代理
            direct = cast(_Requester, session)
        if proxied is None:
            session = requests.Session()
            session.trust_env = False  # 代理由下面明确给出（NO_PROXY 里有 adudir.com）
            proxied = cast(_Requester, session)
        self._direct, self._proxied = direct, proxied
        self._plain: _Requester = plain or cast(_Requester, requests.Session())
        self._proxies: Callable[[], dict[str, str]] = proxies or (lambda: system_proxies())  # 每次调用时才读
        self._sticky = sticky or _STICKY

    def request(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        backups = _backup_route(url, kwargs)
        if backups is None:
            return self._attempt(method, url, **kwargs)
        primary, path = backups
        order = _PREFERRED.order(primary)
        repeatable = method.upper() in ("GET", "HEAD")
        last: requests.RequestException | None = None
        for index, origin in enumerate(order):
            if index and last is not None and not (_never_sent(last) or repeatable and isinstance(last, (requests.ConnectionError, requests.Timeout))):
                break
            try:
                response = self._attempt(method, origin + path, **kwargs)
            except requests.RequestException as exc:
                last = exc
                _logger.warning("[home_http] %s %s via %s: %s", method.upper(), urlsplit(url).path, urlsplit(origin).hostname, type(exc).__name__)
                continue
            if index:
                _PREFERRED.note(primary, origin)
                _logger.warning("[home_http] %s %s answered by %s after %s could not be reached", method.upper(), urlsplit(url).path,
                                urlsplit(origin).hostname, urlsplit(order[0]).hostname)
            return response
        assert last is not None
        raise last

    def _attempt(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        host = home_host(url)
        if host is None:
            return self._plain.request(method, url, **kwargs)
        proxies = self._proxies()
        if proxies and self._sticky.has(host):
            return self._proxied.request(method, url, proxies=proxies, **kwargs)
        timeout: Any = kwargs.get("timeout")
        read: Any = cast(tuple[Any, Any], timeout)[1] if isinstance(timeout, tuple) else timeout
        data: Any = kwargs.get("data")
        start: int | None = data.tell() if hasattr(data, "tell") and hasattr(data, "seek") else None
        try:
            return self._direct.request(method, url, **{**kwargs, "timeout": (DIRECT_CONNECT_S, read)})
        except requests.ConnectionError as exc:
            if not proxies or isinstance(exc, requests.ReadTimeout):
                raise
            given: dict[str, Any] = kwargs.get("headers") or {}
            headers = {str(k).lower() for k in given}
            if not (_never_sent(exc) or method.upper() in _IDEMPOTENT or "idempotency-key" in headers):
                raise
            _note(host, method.upper(), url, exc)
        if start is not None:
            data.seek(start)  # 上传的文件从头再读
        response = self._proxied.request(method, url, proxies=proxies, **kwargs)
        self._sticky.add(host)
        return response

    def get(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("POST", url, **kwargs)

    def put(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("PUT", url, **kwargs)

    def delete(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("DELETE", url, **kwargs)

    def head(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request("HEAD", url, **kwargs)


class _Preferred:
    """备用域名的短期记忆：主域名连不上、备用答上来之后，10 分钟里先问备用；过了就先回主域名。"""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._until: dict[str, tuple[str, float]] = {}

    def order(self, primary: str, now: float | None = None) -> list[str]:
        import time
        backups = list(BACKUP_ORIGINS.get(primary, ()))
        with self._lock:
            kept = self._until.get(primary)
            moment = time.monotonic() if now is None else now
            if kept and kept[1] > moment and kept[0] in backups:
                return [kept[0], primary, *[b for b in backups if b != kept[0]]]
            self._until.pop(primary, None)
        return [primary, *backups]

    def note(self, primary: str, origin: str, now: float | None = None) -> None:
        import time
        with self._lock:
            if origin == primary:
                self._until.pop(primary, None)
            else:
                self._until[primary] = (origin, (time.monotonic() if now is None else now) + PREFER_BACKUP_S)

    def clear(self) -> None:
        with self._lock:
            self._until.clear()


_PREFERRED = _Preferred()


def _backup_route(url: str, kwargs: dict[str, Any]) -> tuple[str, str] | None:
    """(主域名, 路径+query)：这个请求可以用备用域名时；否则 None。"""
    try:
        parts = urlsplit(url)
    except ValueError:
        return None
    origin = f"{parts.scheme}://{parts.netloc}"
    if origin not in BACKUP_ORIGINS or parts.username or parts.password or not parts.path.startswith("/api/v1/"):
        return None
    if parts.path.rstrip("/").rsplit("/", 1)[-1] in ("download", "personal-download", "package", "source"):
        return None
    if kwargs.get("files") is not None:
        return None
    data = kwargs.get("data")
    if data is not None and not (isinstance(data, (str, bytes)) and len(data) < _SMALL_BODY):
        return None
    return origin, parts.path + (f"?{parts.query}" if parts.query else "")


_shared: HomeHttp | None = None
_shared_lock = threading.Lock()


def home_http() -> HomeHttp:
    """进程里共用的一个（连接池和「之后走代理」的记忆共用）。"""
    global _shared
    with _shared_lock:
        if _shared is None:
            _shared = HomeHttp()
        return _shared


# ── urllib ──────────────────────────────────────────────────────────────────
def _bypassed(url: str) -> bool:
    """这个地址本来就不走代理（NO_PROXY 里有它）。"""
    return bool(requests.utils.should_bypass_proxies(url, no_proxy=None))


_DIRECT_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def home_urlopen(request: urllib.request.Request | str, *, timeout: float,
                 proxies: Callable[[], dict[str, str]] | None = None, sticky: _Sticky | None = None) -> Any:
    """``urllib.request.urlopen(request, timeout=…)`` 的替身，用法和返回值一样。

    urllib 里建连和发请求出错时抛 URLError（不含 HTTPError），读回应时出错抛的是别的；所以只在 URLError 时换路。
    直连这一步：地址本来就不走代理（NO_PROXY 里有它，或者根本没配代理）时就是 ``urllib.request.urlopen``，否则用不走
    代理的 opener。"""
    url = request.full_url if isinstance(request, urllib.request.Request) else request
    host = home_host(url)
    if host is None:
        return urllib.request.urlopen(request, timeout=timeout)
    marks = sticky or _STICKY
    found = proxies() if proxies is not None else system_proxies()
    opener_with_proxy = (lambda: urllib.request.build_opener(urllib.request.ProxyHandler(found)))
    if found and marks.has(host):
        return opener_with_proxy().open(request, timeout=timeout)
    try:
        if not found or _bypassed(url):
            return urllib.request.urlopen(request, timeout=timeout)
        return _DIRECT_OPENER.open(request, timeout=timeout)
    except urllib.error.HTTPError:
        raise
    except urllib.error.URLError as exc:
        if not found:
            raise
        method = request.get_method() if isinstance(request, urllib.request.Request) else "GET"
        _note(host, method, url, exc)
    response = opener_with_proxy().open(request, timeout=timeout)
    marks.add(host)
    return response
