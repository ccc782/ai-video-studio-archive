"""ShareService — host a generated HTML page at a public, persistent URL.

The desktop app has no public webserver of its own, so a "share this as a
link" feature uploads the HTML to the admin panel (adudir.com), which stores
it and serves it at ``https://adudir.com/api/shares/s/<token>``. The link is
PUBLIC (anyone with it can view) and persistent until revoked — the UI warns
the user about the privacy implication.

Protocol + real (HTTP to admin panel, end-user JWT auth) + fake (returns a
deterministic local URL, no network) — the standard test-boundary shape.
"""

from __future__ import annotations

import logging
from typing import Callable, Protocol

import requests

from services._http_retry import request_with_retry
from services.home_http import home_http

_logger = logging.getLogger(__name__)

_MAX_HTML_BYTES = 5 * 1024 * 1024  # 5MB — a script page is tiny; cap abuse


class ShareError(Exception):
    """Raised when a share can't be created/revoked (network, auth, size)."""


class ShareResult:
    __slots__ = ("token", "url")

    def __init__(self, token: str, url: str) -> None:
        self.token = token
        self.url = url


class ShareService(Protocol):
    def create_html_share(
        self, *, html: str, title: str, kind: str = "vlog-script", project_id: str = "",
    ) -> ShareResult:
        """Upload ``html`` and return its public URL + token. Raises ShareError."""
        ...

    def revoke_share(self, token: str) -> None:
        """Delete a previously created share. Raises ShareError on failure."""
        ...


class RealShareService:
    """Posts the HTML to the admin panel's ``/api/shares`` endpoints.

    ``admin_base`` is the admin API root (e.g. ``https://adudir.com/api``).
    ``token_source`` returns the logged-in end user's JWT — the same callable
    the Gemini relay uses (``app_handler._gemini_credential_source``) — so a
    share is always attributed to (and revocable by) its creator.
    """

    def __init__(self, admin_base: str, token_source: Callable[[], str]) -> None:
        self._base = admin_base.rstrip("/")
        self._token_source = token_source

    def _auth(self) -> dict[str, str]:
        tok = (self._token_source() or "").strip()
        if not tok:
            raise ShareError("未登录：分享需要先登录账号")
        return {"Authorization": f"Bearer {tok}"}

    def create_html_share(
        self, *, html: str, title: str, kind: str = "vlog-script", project_id: str = "",
    ) -> ShareResult:
        if len(html.encode("utf-8")) > _MAX_HTML_BYTES:
            raise ShareError("脚本内容过大，无法分享")
        headers = {**self._auth(), "Content-Type": "application/json"}
        payload = {"html": html, "title": title, "kind": kind, "project_id": project_id}
        try:
            resp = request_with_retry(
                lambda: home_http().post(
                    f"{self._base}/shares/vlog-script",
                    headers=headers, json=payload, timeout=30,
                ),
                label="share",
            )
        except requests.RequestException as exc:
            raise ShareError(f"上传分享失败：{exc}") from exc
        if resp.status_code == 401:
            raise ShareError("登录已过期：请重新登录后再分享")
        if resp.status_code >= 400:
            raise ShareError(f"上传分享失败（HTTP {resp.status_code}）：{_safe_text(resp)}")
        try:
            body = resp.json()
        except ValueError as exc:
            raise ShareError("分享服务返回了非 JSON 响应") from exc
        url = body.get("url")
        token = body.get("token")
        if not isinstance(url, str) or not url.startswith("http") or not isinstance(token, str):
            raise ShareError(f"分享服务未返回有效链接：{body}")
        _logger.info("[share] created %s → %s", kind, url)
        return ShareResult(token=token, url=url)

    def revoke_share(self, token: str) -> None:
        try:
            resp = home_http().delete(
                f"{self._base}/shares/s/{token}",
                headers=self._auth(),
                timeout=30,
            )
        except requests.RequestException as exc:
            raise ShareError(f"撤销分享失败：{exc}") from exc
        if resp.status_code not in (200, 204, 404):
            raise ShareError(f"撤销分享失败（HTTP {resp.status_code}）：{_safe_text(resp)}")
        _logger.info("[share] revoked %s", token)


class FakeShareService:
    """In-memory share host for tests/offline — no network. Stores HTML so a
    test can assert what would have been uploaded, and returns a stable URL."""

    def __init__(self) -> None:
        self.created: dict[str, str] = {}   # token -> html
        self.revoked: list[str] = []
        self._counter = 0

    def create_html_share(
        self, *, html: str, title: str, kind: str = "vlog-script", project_id: str = "",
    ) -> ShareResult:
        if len(html.encode("utf-8")) > _MAX_HTML_BYTES:
            raise ShareError("脚本内容过大，无法分享")
        self._counter += 1
        token = f"fake{self._counter:04d}"
        self.created[token] = html
        return ShareResult(token=token, url=f"https://share.fake.local/s/{token}")

    def revoke_share(self, token: str) -> None:
        self.revoked.append(token)
        self.created.pop(token, None)


def _safe_text(resp: "requests.Response") -> str:
    try:
        return resp.text[:200]
    except Exception:  # noqa: BLE001
        return "<unreadable>"
