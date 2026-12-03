"""硅基流动 (SiliconFlow) 图片生成服务。

支持 Kolors、FLUX.1、Stable Diffusion 等多种模型。
认证: Bearer Token (SILICONFLOW_API_KEY)
Endpoint: POST https://api.siliconflow.cn/v1/images/generations
文档: https://docs.siliconflow.cn/api-reference/images/images-generations
"""

from __future__ import annotations

import time
import uuid
from pathlib import Path
from typing import Any

import requests

from services._http_retry import request_with_retry

_BASE_URL = "https://api.siliconflow.cn/v1"
_DEFAULT_MODEL = "Kwai-Kolors/Kolors"
_TIMEOUT = 120  # seconds — some models are slow


class SiliconFlowImageGenService:
    """调用硅基流动 API 生成图片（Kolors / FLUX.1 / SD3 等）。"""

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
        filename_stem: str = "",
    ) -> str:
        """生成图片，保存到本地目录，返回 file:// URL。"""
        effective_model = model if model else self._model
        size = _resolve_size(width, height)

        body: dict[str, Any] = {
            "model": effective_model,
            "prompt": prompt,
            "image_size": size,
            "num_inference_steps": 20,
            "num_images": 1,
        }

        # 参考图（图生图模式）— 通过 image_prompt_type 传入
        if reference_image_urls:
            body["image_prompt"] = reference_image_urls[0]
            body["image_prompt_type"] = "FaceID"

        resp = requests.post(
            f"{_BASE_URL}/images/generations",
            headers=self._headers,
            json=body,
            timeout=_TIMEOUT,
        )
        resp.raise_for_status()
        data: dict[str, Any] = resp.json()

        images: list[dict[str, Any]] = data.get("images") or []
        url = next((str(img["url"]) for img in images if img.get("url")), None)
        if not url:
            raise RuntimeError(f"SiliconFlow API 未返回图片 URL：{data}")

        # 下载并保存到本地（生成已成功/已计费，仅是取结果 — 对瞬时 5xx/网络
        # 抖动重试，避免一次 CDN blip 让整张图白生成；成功路径行为不变）。
        img_resp = request_with_retry(
            lambda: requests.get(url, timeout=60), label="siliconflow-img",
        )
        img_resp.raise_for_status()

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


# ── helpers ────────────────────────────────────────────────────────────────────

# SiliconFlow 接受 "widthxheight" 格式，并有固定的枚举值
_SUPPORTED_SIZES = {
    "1:1":  "1024x1024",
    "16:9": "1280x720",
    "9:16": "720x1280",
    "4:3":  "1024x768",
    "3:4":  "768x1024",
    "3:2":  "1152x768",
    "2:3":  "768x1152",
    "21:9": "1536x640",
}


def _aspect_ratio(width: int, height: int) -> str:
    from math import gcd
    g = gcd(width, height)
    return f"{width // g}:{height // g}"


def _resolve_size(width: int, height: int) -> str:
    ratio = _aspect_ratio(width, height)
    if ratio in _SUPPORTED_SIZES:
        return _SUPPORTED_SIZES[ratio]
    # 直接用像素，SiliconFlow 也支持自定义尺寸
    return f"{width}x{height}"
