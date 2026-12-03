"""可灵 (Kling) 视频生成服务（快手 AI）。

支持文生视频 (T2V) 和图生视频 (I2V)。
认证: API Key（通过 Authorization: Bearer 传递）
Endpoint: https://api.klingai.com/v1/videos/text2video 等
文档: https://kwai-kolors.github.io/kling-ai/docs/api/
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import logging
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import requests

logger = logging.getLogger(__name__)

_BASE_URL = "https://api.klingai.com/v1"
_DEFAULT_T2V_MODEL = "kling-v1"
_DEFAULT_I2V_MODEL = "kling-v1"
_POLL_TIMEOUT = 300  # 5 分钟最大等待
_POLL_INTERVAL = 5   # 5 秒轮询一次


def _image_to_data_url(image_url: str) -> str:
    """将 file:// 或本地路径转成 base64 data URL。"""
    parsed = urlparse(image_url)
    if parsed.scheme == "file":
        local_path = Path(local_path_from_file_url(image_url, posix="parsed-raw"))
    elif parsed.scheme in ("http", "https"):
        return image_url
    else:
        local_path = Path(image_url)
    ext = local_path.suffix.lower()
    mime = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/png"
    data = base64.b64encode(local_path.read_bytes()).decode()
    return f"data:{mime};base64,{data}"


class KlingVideoGenService:
    """调用可灵 (Kling) API 生成视频。"""

    def __init__(self, api_key: str) -> None:
        self._key = api_key
        self._headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

    # ------------------------------------------------------------------ #
    # Public interface                                                      #
    # ------------------------------------------------------------------ #

    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        material_paths: list[str] | None = None,  # unused – Kling API doesn't support omni
    ) -> str:
        """提交文生视频任务，返回 task_id。"""
        effective_model = model if model else _DEFAULT_T2V_MODEL
        aspect_ratio = _resolve_aspect(width, height)
        body: dict[str, Any] = {
            "model_name": effective_model,
            "prompt": prompt,
            "aspect_ratio": aspect_ratio,
            "duration": str(duration),
        }
        logger.info("[Kling T2V] model=%s ratio=%s duration=%ds", effective_model, aspect_ratio, duration)
        return self._submit("/videos/text2video", body)

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
    ) -> str:
        """提交图生视频任务，返回 task_id。"""
        effective_model = model if model else _DEFAULT_I2V_MODEL
        aspect_ratio = _resolve_aspect(width, height)
        resolved_url = _image_to_data_url(image_url)
        body: dict[str, Any] = {
            "model_name": effective_model,
            "prompt": prompt,
            "image": resolved_url,
            "aspect_ratio": aspect_ratio,
            "duration": str(duration),
        }
        logger.info("[Kling I2V] model=%s ratio=%s duration=%ds", effective_model, aspect_ratio, duration)
        return self._submit("/videos/image2video", body)

    def get_task_status(self, task_id: str) -> dict[str, object]:
        """轮询任务状态。返回 {status, video_url?, error?}。"""
        url = f"{_BASE_URL}/videos/text2video/{task_id}"
        r = requests.get(url, headers=self._headers, timeout=30)
        if not r.ok:
            try:
                err = r.json()
            except Exception:
                err = r.text
            logger.error("[Kling status] %s %s — %s", r.status_code, r.reason, err)
            return {"status": "error", "error": f"API {r.status_code}: {err}"}

        data: dict[str, Any] = r.json()
        # Kling 响应结构: { "data": { "task_status": "...", "task_result": {...} } }
        raw_task: object = data.get("data")
        task_data: dict[str, Any] = raw_task if isinstance(raw_task, dict) else {}  # type: ignore[assignment]
        status = str(task_data.get("task_status", ""))

        if status == "succeed":
            raw_result: object = task_data.get("task_result")
            result: dict[str, Any] = raw_result if isinstance(raw_result, dict) else {}  # type: ignore[assignment]
            raw_videos: object = result.get("videos")
            videos: list[dict[str, Any]] = raw_videos if isinstance(raw_videos, list) else []  # type: ignore[assignment]
            if videos:
                video_url = str(videos[0].get("url", ""))
                return {"status": "done", "video_url": video_url}
            return {"status": "error", "error": "succeeded but no video_url"}

        if status == "failed":
            msg = str(task_data.get("task_status_msg", "unknown error"))
            return {"status": "error", "error": msg}

        # "processing" | "submitted" | "waiting"
        return {"status": "pending"}

    # ------------------------------------------------------------------ #
    # Internal                                                             #
    # ------------------------------------------------------------------ #

    def _submit(self, path: str, body: dict[str, Any]) -> str:
        url = f"{_BASE_URL}{path}"
        r = requests.post(url, headers=self._headers, json=body, timeout=30)
        if not r.ok:
            try:
                err = r.json()
            except Exception:
                err = r.text
            logger.error("[Kling submit] %s %s — %s", r.status_code, r.reason, err)
            raise RuntimeError(f"Kling API {r.status_code}: {err}")
        data: dict[str, Any] = r.json()
        task_data: dict[str, Any] = data.get("data") or {}
        task_id = task_data.get("task_id")
        if not task_id:
            raise RuntimeError(f"Kling API 未返回 task_id: {data}")
        logger.info("[Kling] task submitted: %s", task_id)
        return str(task_id)


# ── helpers ────────────────────────────────────────────────────────────────────

def _resolve_aspect(width: int, height: int) -> str:
    """将宽高转换为 Kling 接受的宽高比字符串。"""
    from math import gcd
    g = gcd(width, height)
    w, h = width // g, height // g
    mapping = {
        (16, 9): "16:9",
        (9, 16): "9:16",
        (1, 1):  "1:1",
        (4, 3):  "4:3",
        (3, 4):  "3:4",
    }
    return mapping.get((w, h), "16:9")
