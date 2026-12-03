"""本地文件 → 公网 URL 暂存(给「只收公网 URL 输入」的数字人服务用)。

火山 OmniHuman / WaveSpeed 等不接受 base64 / 本地文件直传,只收**公网可访问 URL**
(不像 RunningHub 能 multipart 直传二进制)。这里复用 lipsync(Vidu)已验证的
**东京 GCP VM uploader**(adudir-uploader):POST multipart + ``X-Upload-Token`` →
返回 ``{url}``,1h TTL 由服务端 cron 自清。东京 VM 国内服务(火山)+ 海外(WaveSpeed)
**都可直连**,所以同一个暂存喂两个 provider。

与 [[cn_services_bypass_proxy]] 同理:走 ``direct_requests_post`` 直连(绕过 backend 的
HTTPS_PROXY),避免上传被代理路由到不可达节点。env 与 Vidu 共用 ``LIPSYNC_TOKYO_UPLOAD_*``。
"""
from __future__ import annotations

import logging
import mimetypes
import os
from pathlib import Path
from typing import Any, cast

from services._proxy_bypass import direct_requests_post

_logger = logging.getLogger(__name__)


class PublicUploadError(Exception):
    """上传到公网暂存失败(未配置 / 网络 / 服务端拒绝 / 响应无 url)。"""


def upload_to_public_url(
    path: Path, *, base: str | None = None, token: str | None = None, timeout: float = 300.0,
) -> str:
    """上传本地文件到东京 uploader,返回 1h 有效的公网 URL。

    ``base`` / ``token`` 默认读 ``LIPSYNC_TOKYO_UPLOAD_BASE`` / ``LIPSYNC_TOKYO_UPLOAD_TOKEN``
    (与 Vidu 共用同一台东京 uploader)。未配置 → ``PublicUploadError``,调用方据此回退或报错。
    """
    base = (base or os.environ.get("LIPSYNC_TOKYO_UPLOAD_BASE", "")).rstrip("/")
    token = token if token is not None else os.environ.get("LIPSYNC_TOKYO_UPLOAD_TOKEN", "")
    if not base:
        raise PublicUploadError(
            "公网暂存未配置(LIPSYNC_TOKYO_UPLOAD_BASE)。OmniHuman / WaveSpeed 需要公网 URL 输入。")
    if not path.is_file():
        raise PublicUploadError(f"file missing: {path}")
    mime = mimetypes.guess_type(str(path))[0] or "application/octet-stream"
    _logger.info("[public-upload] %s (%d bytes) → 东京 uploader(1h 公网 URL)",
                 path.name, path.stat().st_size)
    # SSL/连接瞬断重试(实测 codex.adudir.com 偶发 [SSL] record layer failure)。
    # 每次重开文件句柄(files 流会被消费)。最多 3 次,指数退避。
    import time as _t  # noqa: PLC0415
    resp = None
    last_exc: Exception | None = None
    for _attempt in range(3):
        try:
            with open(path, "rb") as f:
                resp = direct_requests_post(
                    f"{base}/", headers={"X-Upload-Token": token},
                    files={"file": (path.name, f, mime)}, timeout=timeout)
            break
        except Exception as exc:  # noqa: BLE001 — 网络/SSL 瞬断 → 重试
            last_exc = exc
            _logger.warning("[public-upload] 第%d次上传失败(%s),重试…", _attempt + 1, str(exc)[:120])
            _t.sleep(1.5 * (_attempt + 1))
    if resp is None:
        raise PublicUploadError(f"公网上传失败(重试3次): {last_exc}") from last_exc
    if resp.status_code >= 400:
        raise PublicUploadError(f"公网上传 HTTP {resp.status_code}: {resp.text[:200]}")
    try:
        body_any = resp.json()
    except ValueError as exc:
        raise PublicUploadError(f"公网上传返回非 JSON: {resp.text[:200]}") from exc
    body = cast("dict[str, Any]", body_any) if isinstance(body_any, dict) else {}
    url = body.get("url")
    if not isinstance(url, str) or not url.startswith("http"):
        raise PublicUploadError(f"公网上传无 url: {resp.text[:200]}")
    _logger.info("[public-upload] → %s", url)
    return url
