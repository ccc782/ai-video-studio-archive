"""Google Gemini image generation — REST client.

Default model: ``gemini-3-pro-image-preview`` — the Gemini 3 Pro Image model
(branded "Gemini 3 Pro × Nano Banana"). Supports text→image, multi-image
fusion / edit, and multi-turn refinement, all via the same generateContent
shape as the older 2.5 Flash Image preview.

Doc: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-pro-image
(Vertex AI page — same model ID is exposed on the Gemini Developer API
endpoint we use here, ``generativelanguage.googleapis.com``.)

Endpoint:
    POST /v1beta/models/<model>:generateContent
Auth:
    x-goog-api-key: <gemini-api-key>   ← shares the key with Gemini LLM/TTS
Body (text-to-image):
    {
      "contents": [{"parts": [{"text": "<prompt>"}]}],
      "generationConfig": {"responseModalities": ["IMAGE"]}
    }
Body (image-edit / multi-image-fusion — pass each ref + the prompt as parts):
    {
      "contents": [{"parts": [
        {"inlineData": {"mimeType": "image/png", "data": "<b64>"}},
        ...,
        {"text": "<prompt>"}
      ]}],
      "generationConfig": {"responseModalities": ["IMAGE"]}
    }

Response: ``candidates[0].content.parts[i].inlineData.{mimeType, data}``
where ``data`` is base64 PNG/JPEG.

Implements the same ``ImageGenService`` Protocol the popcut_handler dispatches
to, so registering this service as ``extra_image["gemini"]`` is all that's
needed to expose it to the UI.
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import logging
import time
from pathlib import Path
from typing import Any, Callable, cast

import requests

from gemini_endpoint import BASE_URL as _GEMINI_BASE
from services._http_retry import request_with_retry

logger = logging.getLogger(__name__)

_BASE = f"{_GEMINI_BASE}/v1beta"
_DEFAULT_MODEL = "gemini-3-pro-image-preview"
_TIMEOUT = (15, 120)
_MAX_RETRIES = 3
_RETRY_SLEEP = 1.5


class GeminiImageGenError(RuntimeError):
    """Raised on auth / network / quota / parse failures."""


class GeminiImageGenService:
    """Text-to-image + reference-guided edit via Gemini's Nano Banana model."""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        model: str = _DEFAULT_MODEL,
        post: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model = model
        self._post: Callable[..., requests.Response] = post or requests.post

    # Protocol surface — matches ArkImageGenService.text_to_image signature.
    # ``width`` / ``height`` / ``req_key`` are accepted for compatibility but
    # ignored: Gemini doesn't expose dimension or req_key knobs in this preview.
    def text_to_image(
        self,
        *,
        prompt: str,
        width: int = 512,                # ignored — Gemini chooses canvas
        height: int = 512,               # ignored
        req_key: str = "",               # ignored — placeholder for ImageGenService
        model: str = "",                 # overrides instance default when set
        reference_image_urls: list[str] | None = None,
        save_dir: Path | None = None,
        filename_stem: str = "",
    ) -> str:
        if not prompt.strip():
            raise GeminiImageGenError("cannot generate image from empty prompt")
        api_key = self._api_key_src()
        if not api_key:
            raise GeminiImageGenError(
                "需要登录 — Gemini 图像生成要求账号登录。请点击右上角登录后重试。"
            )

        effective_model = model or self._model
        url = f"{_BASE}/models/{effective_model}:generateContent"
        headers = {
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        }
        parts: list[dict[str, Any]] = []
        for ref in (reference_image_urls or []):
            try:
                mime, b64 = _image_to_inline_data(ref)
            except GeminiImageGenError as exc:
                logger.warning("[GeminiImage] skipping ref %s: %s", ref, exc)
                continue
            parts.append({"inlineData": {"mimeType": mime, "data": b64}})
        parts.append({"text": prompt})

        body: dict[str, Any] = {
            "contents": [{"parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE"]},
        }

        last_exc: Exception | None = None
        for attempt in range(1, _MAX_RETRIES + 1):
            try:
                logger.info(
                    "[GeminiImage] gen start model=%s chars=%d refs=%d attempt=%d/%d",
                    effective_model, len(prompt), len(reference_image_urls or []),
                    attempt, _MAX_RETRIES,
                )
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                if not resp.ok:
                    # Surface Google's structured error before raising — same
                    # diagnostic-quality bar Ark error path now meets.
                    detail: str
                    try:
                        payload: Any = resp.json()
                        err: Any = cast(dict[str, Any], payload).get("error") if isinstance(payload, dict) else None
                        if isinstance(err, dict):
                            err_dict = cast(dict[str, Any], err)
                            detail = f"{err_dict.get('status') or ''} {err_dict.get('message') or ''}".strip()
                        else:
                            detail = str(cast(Any, payload))[:300]
                    except Exception:
                        detail = (resp.text or "")[:300]
                    raise GeminiImageGenError(
                        f"Gemini image-gen HTTP {resp.status_code}（model={effective_model}）：{detail}"
                    )
                payload = cast(dict[str, Any], resp.json())
                image_bytes, mime = _extract_image_bytes(payload)
                ext = ".jpg" if "jpeg" in mime else ".png"
                out_path = _save_to_local(image_bytes, save_dir, filename_stem, ext)
                logger.info("[GeminiImage] gen ok model=%s out=%s", effective_model, out_path)
                return out_path.as_uri()
            except GeminiImageGenError:
                raise
            except Exception as exc:
                last_exc = exc
                logger.warning("[GeminiImage] attempt %d/%d failed: %s", attempt, _MAX_RETRIES, exc)
                if attempt < _MAX_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
        raise GeminiImageGenError(f"Gemini image-gen failed after {_MAX_RETRIES} attempts: {last_exc}") from last_exc


# ── helpers ────────────────────────────────────────────────────────────────


def _extract_image_bytes(payload: dict[str, Any]) -> tuple[bytes, str]:
    """Pull the first image part out of a generateContent response."""
    candidates = cast(list[dict[str, Any]], payload.get("candidates") or [])
    if not candidates:
        raise GeminiImageGenError(f"Gemini response missing 'candidates': {payload!r}")
    content = cast(dict[str, Any], candidates[0].get("content") or {})
    parts = cast(list[dict[str, Any]], content.get("parts") or [])
    for part in parts:
        inline_raw = part.get("inlineData") or part.get("inline_data")
        if isinstance(inline_raw, dict):
            inline = cast(dict[str, Any], inline_raw)
            data_raw = inline.get("data")
            if data_raw:
                mime = str(inline.get("mimeType") or inline.get("mime_type") or "image/png")
                return base64.b64decode(str(data_raw)), mime
    raise GeminiImageGenError(f"Gemini response contained no image parts: {payload!r}")


def _image_to_inline_data(src: str) -> tuple[str, str]:
    """Return (mimeType, base64-data) for a local, http(s), or data-URI image.

    Accepts 4 input forms:
      • ``data:image/<mime>;base64,<payload>`` — asset entry states store
        their referenceImages as base64 data URIs (see AssetsStudio.tsx
        ``compressImage`` output). Previously this branch was missing, so
        Path("data:image/jpeg;base64,/9j/...") triggered OSError 63
        "File name too long" and the whole image-gen call 500'd.
      • http:// / https:// — fetched with requests.
      • file:// — local file URL.
      • raw filesystem path.
    """
    s = src.strip()

    # Data URI — most common reference-image form coming from the frontend.
    if s.startswith("data:"):
        try:
            header, payload = s.split(",", 1)
        except ValueError as exc:
            raise GeminiImageGenError("malformed data URI reference image") from exc
        # header looks like "data:image/jpeg;base64"
        mime = "image/png"
        for part in header[5:].split(";"):
            if "/" in part:
                mime = part.strip() or mime
                break
        # If not base64-encoded, encode it now so downstream always gets b64.
        if ";base64" in header:
            return mime, payload
        return mime, base64.b64encode(payload.encode("utf-8")).decode("ascii")

    if s.startswith(("http://", "https://")):
        # Reference-image fetch — retry transient 5xx/network blips so a
        # flaky CDN doesn't fail the whole generation. Success path unchanged.
        r = request_with_retry(lambda: requests.get(s, timeout=30), label="gemini-img-ref")
        if not r.ok:
            raise GeminiImageGenError(f"failed to fetch reference image: HTTP {r.status_code}")
        mime = r.headers.get("Content-Type", "image/png").split(";")[0].strip() or "image/png"
        return mime, base64.b64encode(r.content).decode("ascii")

    if s.startswith("file://"):
        path = Path(local_path_from_file_url(s))
    else:
        path = Path(s)
    if not path.is_file():
        raise GeminiImageGenError(f"reference image not found: {src}")
    ext = path.suffix.lower()
    mime = (
        "image/jpeg" if ext in (".jpg", ".jpeg")
        else "image/webp" if ext == ".webp"
        else "image/png"
    )
    return mime, base64.b64encode(path.read_bytes()).decode("ascii")


def _save_to_local(
    data: bytes, save_dir: Path | None, filename_stem: str, ext: str,
) -> Path:
    """Mirror ArkImageGenService's filename convention so downstream code
    treating Gemini-generated and Ark-generated paths uniformly works."""
    if save_dir is not None:
        target_dir = save_dir
    else:
        from services.app_paths import app_data_root
        target_dir = app_data_root() / "images"
    target_dir.mkdir(parents=True, exist_ok=True)
    ts = int(time.time())
    safe_stem = filename_stem if filename_stem else f"gemini_{ts}"
    out = target_dir / f"{safe_stem}_{ts}{ext}"
    out.write_bytes(data)
    return out


__all__ = ["GeminiImageGenService", "GeminiImageGenError"]
