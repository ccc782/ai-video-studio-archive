"""火山引擎 Ark API 图片生成服务（Seedream 系列）。

使用 Bearer Token 认证，与视频生成共用同一个 JIMENG_API_KEY。
Endpoint: POST https://ark.cn-beijing.volces.com/api/v3/images/generations
Model: doubao-seedream-4-5-251128
"""

from __future__ import annotations

import time
import uuid
from pathlib import Path
from typing import Any, cast

import requests

_ARK_BASE = "https://ark.cn-beijing.volces.com/api/v3"
_DEFAULT_MODEL = "doubao-seedream-4-5-251128"
_TIMEOUT = (15, 120)  # (connect, read) seconds
_RETRY_DELAYS = (5, 15, 30)  # seconds to wait before retries on 429 (generation API)
# Exponential backoff for download — ~62s total budget before giving up.
# Chosen so a typical NAT/WiFi blip or a brief CDN hiccup is absorbed silently,
# but we don't block the user for too long if the remote URL is genuinely dead.
_DOWNLOAD_BACKOFFS = (2, 4, 8, 16, 32)


class ImageDownloadFailedError(RuntimeError):
    """Raised when the generation call succeeded (remote URL was issued) but
    the follow-up download to local disk failed after all retries. The caller
    may present a "re-download only" retry to the user instead of a full
    regeneration. The remote URL is attached so the caller can try again later.
    """

    def __init__(self, remote_url: str, cause: BaseException | None = None) -> None:
        self.remote_url = remote_url
        super().__init__("图片已生成但下载失败（网络波动），请重试")
        if cause is not None:
            self.__cause__ = cause

# 4K 尺寸映射 — Seedream 4.0 / 4.5 使用（无上限限制）
_ASPECT_TO_SIZE_4K: dict[str, str] = {
    "1:1":  "4096x4096",
    "16:9": "5456x3072",
    "9:16": "3072x5456",
    "4:3":  "4728x3544",
    "3:4":  "3544x4728",
    "3:2":  "5016x3344",
    "2:3":  "3344x5016",
    "21:9": "6256x2680",
    "9:21": "2680x6256",
}

# HD 尺寸映射 — Seedream 5.0 使用（像素上限约 10,404,496）
_ASPECT_TO_SIZE_HD: dict[str, str] = {
    "1:1":  "3072x3072",   # 9,437,184 px
    "16:9": "3840x2160",   # 8,294,400 px
    "9:16": "2160x3840",
    "4:3":  "3520x2640",   # 9,292,800 px
    "3:4":  "2640x3520",
    "3:2":  "3840x2560",   # 9,830,400 px
    "2:3":  "2560x3840",
    "21:9": "4096x1764",   # 7,225,344 px
    "9:21": "1764x4096",
}

# 需要 HD 尺寸的模型前缀
_HD_MODEL_PREFIXES = ("doubao-seedream-5-0",)

# 默认使用 4K
_ASPECT_TO_SIZE = _ASPECT_TO_SIZE_4K


class ArkImageGenService:
    """生成图片，使用火山引擎 Ark API（Seedream 4.5）。"""

    def __init__(self, api_key: str, model: str = _DEFAULT_MODEL) -> None:
        self._key = api_key
        self._model = model
        self._headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    def text_to_image(
        self,
        *,
        prompt: str,
        width: int = 1280,
        height: int = 720,
        req_key: str = "",          # ignored, kept for interface compatibility
        model: str = "",            # overrides instance default when provided
        reference_image_urls: list[str] | None = None,
        save_dir: Path | None = None,
        filename_stem: str = "",    # e.g. "char_林晓", "storyboard_3"
    ) -> str:
        """生成图片，保存到指定目录（默认 ~/.popcut/images/），返回 file:// URL。"""
        effective_model = model if model else self._model
        size = _resolve_size(width, height, effective_model)

        body: dict[str, Any] = {
            "model": effective_model,
            "prompt": prompt,
            "size": size,
            "response_format": "url",
            "watermark": False,
            "sequential_image_generation": "disabled",
        }

        # 主体参考模式：使用 Seedream /images/generations 的 image 字段传入参考图
        # 注意：image 字段是 images/generations 专用格式（URL 字符串或列表），
        # 不同于 chat API 的 image_url 结构体格式。
        if reference_image_urls:
            urls = reference_image_urls[:10]  # Seedream 最多支持 10 张参考图
            body["image"] = urls[0] if len(urls) == 1 else urls

        last_exc: Exception | None = None
        for attempt, delay in enumerate((*_RETRY_DELAYS, None)):  # type: ignore[arg-type]
            resp = requests.post(
                f"{_ARK_BASE}/images/generations",
                headers=self._headers,
                json=body,
                timeout=_TIMEOUT,
            )
            if resp.status_code == 429 and delay is not None:
                time.sleep(delay)
                last_exc = None
                continue
            if not resp.ok:
                # Ark wraps the actual failure in a JSON ``error`` object even
                # on 401/403/422. Without unwrapping it, ``raise_for_status``
                # gives a flat "403 Forbidden" with zero diagnostic value —
                # users can't tell whether it's a wrong key, a model they
                # didn't subscribe to, or an account-level block.
                detail_msg: str
                try:
                    payload: Any = resp.json()
                    err: Any = cast(dict[str, Any], payload).get("error") if isinstance(payload, dict) else None
                    if isinstance(err, dict):
                        err_dict = cast(dict[str, Any], err)
                        code: Any = err_dict.get("code") or err_dict.get("type") or ""
                        msg: Any = err_dict.get("message") or ""
                        detail_msg = f"{code} {msg}".strip() or str(err_dict)
                    else:
                        detail_msg = str(cast(Any, payload))[:300]
                except Exception:
                    detail_msg = (resp.text or "")[:300]
                last_exc = RuntimeError(
                    f"Ark 图片生成 HTTP {resp.status_code}（model={effective_model}）：{detail_msg}"
                )
                # 4xx other than 429 won't recover by retrying — no point looping.
                if 400 <= resp.status_code < 500:
                    break
                if delay is not None:
                    time.sleep(delay)
                    continue
                break
            last_exc = None
            break
        if last_exc is not None:
            raise last_exc
        data: dict[str, Any] = resp.json()  # type: ignore[possibly-undefined]

        items: list[dict[str, Any]] = data.get("data") or []
        url = next((str(item["url"]) for item in items if item.get("url")), None)
        if not url:
            raise RuntimeError(f"Ark 图片 API 未返回 URL：{data}")

        # Download succeeds → returns file:// URI. Failure raises
        # ImageDownloadFailedError(remote_url=url) so the caller can offer
        # "retry download only" without re-running generation (which would
        # waste the API call and likely produce a different image).
        return _download_to_local(url, save_dir, filename_stem)

    def download_to_local(
        self,
        *,
        remote_url: str,
        save_dir: Path | None = None,
        filename_stem: str = "",
    ) -> str:
        """Re-download a previously-generated image from its remote URL to
        local disk. Same retry policy as ``text_to_image``'s post-generation
        download step. Use this when the generation itself was fine but the
        initial download was interrupted by transient network issues — it's
        cheaper than regenerating and keeps the image identity stable.
        """
        return _download_to_local(remote_url, save_dir, filename_stem)


# ── helpers ───────────────────────────────────────────────────────────────────

def _download_to_local(
    remote_url: str,
    save_dir: Path | None,
    filename_stem: str,
) -> str:
    """Retry download with exponential backoff. On total failure, raise
    ImageDownloadFailedError carrying the remote URL so the caller can offer
    a "retry download only" option instead of full regeneration.
    """
    import logging
    _log = logging.getLogger(__name__)

    download_exc: Exception | None = None
    img_resp = None
    for attempt, delay in enumerate(_DOWNLOAD_BACKOFFS):
        try:
            img_resp = requests.get(
                remote_url,
                timeout=(15, 120),
            )
            img_resp.raise_for_status()
            download_exc = None
            break
        except Exception as exc:
            download_exc = exc
            if attempt < len(_DOWNLOAD_BACKOFFS) - 1:
                _log.warning(
                    "[ark image-gen] download attempt %d/%d failed (%s); sleeping %ds",
                    attempt + 1, len(_DOWNLOAD_BACKOFFS), type(exc).__name__, delay,
                )
                time.sleep(delay)
    if download_exc is not None or img_resp is None:
        raise ImageDownloadFailedError(remote_url, cause=download_exc)

    if save_dir is not None:
        target_dir = save_dir
    else:
        from services.app_paths import app_data_root
        target_dir = app_data_root() / "images"
    target_dir.mkdir(parents=True, exist_ok=True)
    content_type = img_resp.headers.get("content-type", "image/jpeg").split(";")[0]
    ext = ".jpg" if "jpeg" in content_type else ".png"
    ts = int(time.time())
    stem = f"{filename_stem}_{ts}" if filename_stem else str(uuid.uuid4())
    file_path = target_dir / f"{stem}{ext}"
    file_path.write_bytes(img_resp.content)
    return file_path.as_uri()


def _aspect_ratio(width: int, height: int) -> str:
    """将像素宽高转换为最近的宽高比字符串。"""
    from math import gcd
    g = gcd(width, height)
    return f"{width // g}:{height // g}"


def _resolve_size(width: int, height: int, model: str = "") -> str:
    """根据模型选择尺寸映射表，精确匹配宽高比；无匹配则直接用像素字符串。"""
    size_map = (
        _ASPECT_TO_SIZE_HD
        if any(model.startswith(p) for p in _HD_MODEL_PREFIXES)
        else _ASPECT_TO_SIZE_4K
    )
    ratio = _aspect_ratio(width, height)
    if ratio in size_map:
        return size_map[ratio]
    return f"{width}x{height}"
