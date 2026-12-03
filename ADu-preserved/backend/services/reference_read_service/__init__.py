"""Bounded, unauthenticated public-page reading; never invokes a model/provider."""
from __future__ import annotations

import hashlib
import http.client
import ipaddress
import queue
import re
import socket
import ssl
import threading
import time
from dataclasses import dataclass
from html.parser import HTMLParser
from typing import Any, Callable, Protocol, cast
from urllib.parse import urljoin, urlsplit, urlunsplit

MAX_BYTES = 2 * 1024 * 1024
MAX_TEXT = 60000
TOTAL_SECONDS = 20.0


class ReferenceReadError(ValueError):
    pass


def checkpoint(cancel: threading.Event, deadline: float) -> None:
    if cancel.is_set():
        raise ReferenceReadError("资料读取已取消")
    if time.monotonic() >= deadline:
        raise ReferenceReadError("资料读取超时，请重试或粘贴正文")


def public_url(value: object) -> str:
    """No credentials (including opaque query tokens) ever enter durable state."""
    if not isinstance(value, str) or len(value) > 2048 or any(ord(c) < 33 for c in value):
        raise ReferenceReadError("请输入不含空格的公开 HTTP(S) 网页地址")
    try:
        parsed = urlsplit(value)
        if (parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None
                or parsed.password is not None or parsed.query or parsed.fragment
                or parsed.port not in (None, 80 if parsed.scheme == "http" else 443)):
            raise ValueError
        host = parsed.hostname.encode("idna").decode("ascii").lower().rstrip(".")
        if not host or "%" in host or host == "localhost" or host.endswith((".localhost", ".local", ".internal")):
            raise ValueError
        try:
            address = ipaddress.ip_address(host)
        except ValueError:
            if not re.fullmatch(r"[a-z0-9.-]+", host) or "." not in host:
                raise ValueError
        else:
            if not address.is_global or address.is_multicast:
                raise ValueError
        authority = f"[{host}]" if ":" in host else host
        return urlunsplit((parsed.scheme, authority, parsed.path or "/", "", ""))
    except (ValueError, UnicodeError) as exc:
        raise ReferenceReadError("仅支持公开 HTTP(S) 网页；请移除登录信息、查询参数、片段和非标准端口，或粘贴正文") from exc


@dataclass(frozen=True)
class PageResponse:
    status: int
    content_type: str
    location: str | None
    body: bytes


class ReferenceTransport(Protocol):
    def get(self, url: str, *, cancel: threading.Event, deadline: float) -> PageResponse: ...


class PublicPageTransport:
    """Resolve once per hop and connect to that validated IP, retaining TLS SNI.

    DNS resolution is bounded at the caller; a timed-out OS resolver thread can
    finish its DNS lookup but has no socket/body/state-write capability.
    """
    def __init__(self, *, resolver: Callable[..., Any] = socket.getaddrinfo,
                 socket_factory: Callable[..., Any] = socket.socket) -> None:
        self.resolver, self.socket_factory = resolver, socket_factory

    def get(self, url: str, *, cancel: threading.Event, deadline: float) -> PageResponse:
        url = public_url(url)
        parsed = urlsplit(url)
        host = parsed.hostname or ""
        port = 443 if parsed.scheme == "https" else 80
        answers: queue.Queue[list[tuple[int, int, int, str, tuple[str, int] | tuple[str, int, int, int]]] | None] = queue.Queue(maxsize=1)
        def resolve() -> None:
            try:
                answers.put(cast(list[tuple[int, int, int, str, tuple[str, int] | tuple[str, int, int, int]]], self.resolver(host, port, type=socket.SOCK_STREAM)))
            except Exception:
                answers.put(None)
        threading.Thread(target=resolve, daemon=True, name="motion-reference-dns").start()
        while True:
            checkpoint(cancel, deadline)
            try:
                raw = answers.get(timeout=min(.1, max(.001, deadline - time.monotonic())))
                break
            except queue.Empty:
                continue
        if not isinstance(raw, list) or not raw:
            raise ReferenceReadError("公开网页域名无法解析")
        resolved: list[tuple[int, int, int, tuple[str, int] | tuple[str, int, int, int]]] = []
        for family, socktype, proto, _, address in raw:
            ip = ipaddress.ip_address(address[0])
            if not ip.is_global or ip.is_multicast:
                raise ReferenceReadError("该网页解析到非公开地址，读取已停止")
            resolved.append((family, socktype, proto, address))
        checkpoint(cancel, deadline)
        family, socktype, proto, address = resolved[0]
        connection = http.client.HTTPConnection(host, port, timeout=.5)
        sock = self.socket_factory(family, socktype, proto)
        sock.settimeout(min(.5, max(.001, deadline - time.monotonic())))
        response: http.client.HTTPResponse | None = None
        stopped = threading.Event()
        def abort_blocked_io() -> None:
            while not stopped.wait(.05):
                if cancel.is_set() or time.monotonic() >= deadline:
                    try:
                        sock.shutdown(socket.SHUT_RDWR)
                    except OSError:
                        pass
                    return
        watchdog = threading.Thread(target=abort_blocked_io, daemon=True, name="motion-reference-deadline")
        watchdog.start()
        try:
            sock.connect(address)  # exact checked sockaddr; no second DNS lookup
            checkpoint(cancel, deadline)
            if parsed.scheme == "https":
                sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host, do_handshake_on_connect=False)
                sock.do_handshake()
            connection.sock = sock
            connection.request("GET", parsed.path or "/", headers={
                "Host": parsed.netloc, "User-Agent": "ADuDir-Motion-Reference/1.0",
                "Accept": "text/html, text/plain", "Accept-Encoding": "identity", "Connection": "close"})
            response = connection.getresponse()
            content_type = response.getheader("Content-Type", "")
            location = response.getheader("Location")
            if response.status in (301, 302, 303, 307, 308):
                return PageResponse(response.status, content_type, location, b"")
            if response.status != 200:
                raise ReferenceReadError("网页未允许公开读取，请粘贴可使用的正文")
            if content_type.split(";", 1)[0].strip().lower() not in ("text/html", "text/plain"):
                raise ReferenceReadError("只读取 HTML 或纯文本；视频、PDF 和下载链接请改用正文")
            if response.getheader("Content-Encoding", "identity").lower() not in ("", "identity"):
                raise ReferenceReadError("网页使用了不支持的压缩响应，请粘贴正文")
            length = response.getheader("Content-Length")
            if length and (not length.isdigit() or int(length) > MAX_BYTES):
                raise ReferenceReadError("网页超过 2 MiB 读取限制，请粘贴需要的正文")
            data = bytearray()
            while True:
                checkpoint(cancel, deadline)
                block = response.read1(min(16384, MAX_BYTES + 1 - len(data)))
                if not block:
                    break
                data.extend(block)
                if len(data) > MAX_BYTES:
                    raise ReferenceReadError("网页超过 2 MiB 读取限制，请粘贴需要的正文")
            checkpoint(cancel, deadline)
            if length and len(data) != int(length):
                raise ReferenceReadError("网页正文未完整接收，请重试")
            return PageResponse(response.status, content_type, None, bytes(data))
        except ReferenceReadError:
            raise
        except Exception as exc:
            # Never expose redirect URL, credentials, peer data or headers.
            raise ReferenceReadError("公开网页读取失败或连接超时，请重试或粘贴正文") from exc
        finally:
            stopped.set()
            watchdog.join(1)
            if response is not None:
                response.close()
            connection.close()
            sock.close()


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.in_title = False
        self.parts: list[str] = []
        self.title: list[str] = []
    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in ("script", "style", "noscript", "template", "svg"):
            self.hidden += 1
        if tag == "title": self.in_title = True
        if tag in ("p", "div", "br", "li", "h1", "h2", "h3", "section"): self.parts.append("\n")
    def handle_endtag(self, tag: str) -> None:
        if tag in ("script", "style", "noscript", "template", "svg") and self.hidden: self.hidden -= 1
        if tag == "title": self.in_title = False
        if tag in ("p", "div", "li", "h1", "h2", "h3", "section"): self.parts.append("\n")
    def handle_data(self, data: str) -> None:
        if self.hidden: return
        if self.in_title: self.title.append(data)
        else: self.parts.append(data)


class ReferenceReadService:
    def __init__(self, transport: ReferenceTransport | None = None) -> None:
        self.transport = transport or PublicPageTransport()

    def read(self, *, kind: str, value: str, title: str, cancel: threading.Event) -> dict[str, object]:
        deadline = time.monotonic() + TOTAL_SECONDS
        checkpoint(cancel, deadline)
        original, final = None, None
        if kind == "text":
            text = value
        elif kind == "url":
            original = final = public_url(value)
            for hop in range(4):
                checkpoint(cancel, deadline)
                response = self.transport.get(final, cancel=cancel, deadline=deadline)
                if response.status in (301, 302, 303, 307, 308):
                    if hop == 3 or not response.location:
                        raise ReferenceReadError("网页跳转过多或缺少地址，请粘贴正文")
                    final = public_url(urljoin(final, response.location))
                    continue
                if response.status != 200 or len(response.body) > MAX_BYTES:
                    raise ReferenceReadError("网页响应无效或超过读取限制")
                mime = response.content_type.split(";", 1)[0].strip().lower()
                if mime not in ("text/plain", "text/html"):
                    raise ReferenceReadError("只支持公开 HTML 或纯文本正文")
                charset = re.search(r"charset\s*=\s*[\"']?([A-Za-z0-9_-]+)", response.content_type, re.I)
                try:
                    decoded = response.body.decode(charset.group(1) if charset else "utf-8", errors="strict")
                except (LookupError, UnicodeError) as exc:
                    raise ReferenceReadError("网页文字编码无法完整读取，请粘贴正文") from exc
                if mime == "text/html":
                    parser = _Text(); parser.feed(decoded); parser.close()
                    text = "\n".join(line.strip() for line in "".join(parser.parts).splitlines() if line.strip())
                    title = title or "".join(parser.title).strip()[:200]
                else:
                    text = decoded
                break
            else:
                raise ReferenceReadError("网页读取未完成")
        else:
            raise ReferenceReadError("无效的参考资料类型")
        checkpoint(cancel, deadline)
        if not text.strip() or len(text) > MAX_TEXT or "\x00" in text:
            raise ReferenceReadError("资料正文应为 1–60000 字的可读文本；请缩小范围后重试")
        return {"source_kind": kind, "source_url": original, "final_url": final, "title": title or ("网页资料" if kind == "url" else "粘贴资料"),
                "read_at": time.time(), "text": text, "text_sha256": hashlib.sha256(text.encode()).hexdigest(),
                "scope_start": 0, "scope_end": len(text), "summary": text[:2000], "selected": False,
                "summary_method": "verbatim-excerpt-v1", "verification": "untrusted-text-not-fact-checked"}
