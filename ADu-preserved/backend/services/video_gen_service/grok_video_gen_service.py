"""xAI Grok Imagine video generation — REST client.

API docs: https://docs.x.ai/developers/model-capabilities/video/generation

Async pattern (matches Ark Seedance):
  1. POST /v1/videos/generations  → returns {request_id}
  2. Poll GET /v1/videos/{request_id} until status=='done'
  3. Download the temporary video URL to local disk

Auth: Bearer ``XAI_API_KEY``. Single key, no HMAC.

Capabilities:
  • text-to-video      — only ``prompt``
  • image-to-video     — ``image`` (URL or base64 data URI)
  • reference-guided   — ``reference_images: [{url}]``
  • Limits: 1-15s duration, 480p / 720p, common aspect ratios.
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import logging
import os
import re
from pathlib import Path
from typing import Any, Callable, cast

import requests

logger = logging.getLogger(__name__)

# 短剧助手的提示词带 Jimeng/Seedance 专用标记,Grok 看不懂 —— 与 Veo 同样要剥掉:
#   • ``@图N（名）`` Jimeng 多参引用标记。Grok 通过 ``reference_images`` 参数单独拿到素材图,
#     prompt 里的 @图N 文本纯属噪音(模型会把 "@图1" 当字面文字读)。剥掉,但**保留括号里的
#     名字**(角色名是模型要读的)—— 这点与 Veo 的"整段删掉"不同:Veo 靠重复裸名兜底,这里更稳。
#   • ``口型同步`` Seedance 口型指令,Grok 不吃 —— 删标记,保留前面的 ``角色名说：「台词」``。
_GROK_PROMPT_STRIP_PATTERNS: tuple[tuple[str, str], ...] = (
    # @图N（名） → 名(保留括号内名字,去掉 @图N 标记本身)
    (r"@图\d+\s*[（(]([^）)]*)[）)]", r"\1"),
    # 裸 @图N(无括号) → 删
    (r"@图\d+", ""),
    # Seedance 口型指令 — 删标记,保留前面的台词
    (r"\s*口型同步", ""),
    # 收尾:压缩多余空白
    (r"[ \t]+", " "),
)


def _sanitize_prompt_for_grok(raw: str) -> str:
    """剥掉 Grok 看不懂的短剧标记(@图N 引用标记 / 口型同步),保留角色名与台词。
    不含这些标记的普通 prompt 原样返回,非短剧调用零开销。"""
    out = raw
    for pat, repl in _GROK_PROMPT_STRIP_PATTERNS:
        out = re.sub(pat, repl, out)
    return out.strip()

# 默认走 Worker relay：api.x.ai 在 CN 完全不通，relay.openaicut.com/xai/v1/* 透传。
# 海外/dev 可以 env ``XAI_BASE_URL`` 覆盖回直连。
_BASE = os.environ.get("XAI_BASE_URL", "").rstrip("/") or "https://relay.openaicut.com/xai/v1"
_MODEL_ID = "grok-imagine-video"
_TIMEOUT = (15, 120)
# 容忍这么多次连续瞬时轮询失败(代理/网络/网关 5xx)再放弃,避免一次抖动炸掉
# 还在生成的任务。~5s/次 → ~3min。
_MAX_TRANSIENT_POLL_FAILS = 36
# Duration caps per Grok doc. Reference-to-video (reference_images / image)
# is stricter than pure T2V — the API surface returns HTTP 400 at submit
# time if this is violated, so we pre-clamp on the client.
_T2V_MAX_DURATION = 15
_REF_MAX_DURATION = 10


class GrokVideoGenError(RuntimeError):
    """Raised on any failure — invalid key, network, polling timeout."""


class GrokVideoGenService:
    """Submit + poll wrapper for the xAI Grok Imagine video API.

    Designed to plug into the same handler interface popcut_handler uses
    for Seedance / Jimeng-web — the public surface mirrors them so the
    handler can dispatch by provider without case-specific code paths.
    """

    def __init__(self, *, api_key: str | Callable[[], str]) -> None:
        self._key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        # Consecutive transient poll-failure counter per task (proxy/网络/网关
        # 5xx). A blip must not kill a still-rendering job — see Veo service.
        self._poll_transient_fails: dict[str, int] = {}

    # ── Public API ─────────────────────────────────────────────────────────

    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int,
        width: int,
        height: int,
        model: str = _MODEL_ID,
        material_paths: list[str] | None = None,
    ) -> str:
        """Submit a text-to-video job. Returns Grok's request_id (used as
        our task id by the handler's status-polling code path)."""
        # Grok reference-to-video mode caps duration at 10s (vs 15s pure
        # T2V). Detect ref presence here so the clamp in _base_body uses
        # the right upper bound — otherwise the API 400s with
        # "Duration Xs exceeds the maximum allowed for reference-to-video".
        has_refs = bool(material_paths)
        body: dict[str, Any] = self._base_body(
            prompt, duration, width, height, model,
            max_duration=_REF_MAX_DURATION if has_refs else _T2V_MAX_DURATION,
        )
        if has_refs:
            body["reference_images"] = [
                {"url": _to_grok_image_field(p)} for p in (material_paths or [])[:3]
            ]
        return self._submit(body)

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int,
        width: int,
        height: int,
        model: str = _MODEL_ID,
    ) -> str:
        """Image-to-video. ``image_url`` may be an http(s) URL, a file://
        URI, or an absolute local path — we convert local files to a
        base64 data URI on the fly (Grok accepts both). Same 10s cap as
        reference-to-video applies.
        """
        body: dict[str, Any] = self._base_body(
            prompt, duration, width, height, model,
            max_duration=_REF_MAX_DURATION,
        )
        body["image"] = _to_grok_image_field(image_url)
        return self._submit(body)

    def get_task_status(self, task_id: str, *, model: str = _MODEL_ID) -> dict[str, object]:
        """Returns ``{status: 'pending'|'running'|'done'|'error',
        url?, path?, error?}`` — same shape Jimeng/Ark services return so
        the handler treats them interchangeably.
        """
        url = f"{_BASE}/videos/{task_id}"

        def _transient(reason: str) -> dict[str, object]:
            n = self._poll_transient_fails.get(task_id, 0) + 1
            self._poll_transient_fails[task_id] = n
            if n >= _MAX_TRANSIENT_POLL_FAILS:
                self._poll_transient_fails.pop(task_id, None)
                return {"status": "error", "error": f"Grok 轮询持续失败({n} 次，网络/代理/网关问题），已放弃：{reason}"}
            return {"status": "running"}

        try:
            resp = requests.get(
                url,
                headers={"Authorization": f"Bearer {self._key()}"},
                timeout=_TIMEOUT,
            )
        except requests.RequestException as exc:
            return _transient(f"status request failed: {exc}")
        if not resp.ok:
            if resp.status_code >= 500 or resp.status_code == 429:
                return _transient(f"status HTTP {resp.status_code}: {resp.text[:150]}")
            return {"status": "error", "error": f"Grok status HTTP {resp.status_code}: {resp.text[:200]}"}
        try:
            data = cast(dict[str, Any], resp.json())
        except ValueError as exc:
            return _transient(f"status JSON parse failed: {exc}")

        # Got a clean response — reset transient streak.
        self._poll_transient_fails.pop(task_id, None)

        # Grok statuses: pending | done | expired | failed
        status = str(data.get("status", "")).lower()
        if status == "done":
            video_obj: object = data.get("video") or {}
            video_url = ""
            if isinstance(video_obj, dict):
                video_url = str(cast(dict[str, Any], video_obj).get("url") or "")
            if not video_url:
                return {"status": "error", "error": "Grok response missing video.url"}
            duration_val = 0.0
            if isinstance(video_obj, dict):
                duration_val = float(cast(dict[str, Any], video_obj).get("duration") or 0)
            return {"status": "done", "url": video_url, "duration_sec": duration_val}
        if status in ("failed", "expired"):
            return {"status": "error", "error": f"Grok task {status}"}
        return {"status": "running"}

    # ── Internals ─────────────────────────────────────────────────────────

    def _key(self) -> str:
        k = self._key_src()
        if not k:
            raise GrokVideoGenError(
                "xAI Grok API Key 未配置。请在管理面板里填入 ``xai`` / "
                "``grok`` key，或设置 ``XAI_API_KEY`` 环境变量。"
            )
        return k

    def _base_body(
        self,
        prompt: str,
        duration: int,
        width: int,
        height: int,
        model: str,
        *,
        max_duration: int = _T2V_MAX_DURATION,
    ) -> dict[str, Any]:
        # Grok constraints:
        #   • pure T2V:              1-15s
        #   • reference-to-video:    1-10s  (reference_images or image set)
        #   • resolution:            480p | 720p
        #   • aspect_ratio:          common ARs
        body: dict[str, Any] = {
            "model": model or _MODEL_ID,
            "prompt": _sanitize_prompt_for_grok(prompt),
            "duration": max(1, min(max_duration, int(duration))),
            "aspect_ratio": _to_grok_ar(width, height),
            "resolution": _to_grok_resolution(height),
        }
        return body

    def _submit(self, body: dict[str, Any]) -> str:
        url = f"{_BASE}/videos/generations"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self._key()}",
        }
        try:
            resp = requests.post(url, headers=headers, json=body, timeout=_TIMEOUT)
        except requests.RequestException as exc:
            raise GrokVideoGenError(f"Grok submit failed: {exc}") from exc
        if not resp.ok:
            raise GrokVideoGenError(
                f"Grok submit HTTP {resp.status_code}: {resp.text[:300]}"
            )
        try:
            data = cast(dict[str, Any], resp.json())
        except ValueError as exc:
            raise GrokVideoGenError(f"Grok submit JSON parse failed: {exc}") from exc
        request_id = str(data.get("request_id") or "")
        if not request_id:
            raise GrokVideoGenError(f"Grok submit missing request_id: {data}")
        logger.info("[Grok video] submitted request_id=%s", request_id)
        return request_id


# ── helpers ────────────────────────────────────────────────────────────────


_AR_TABLE: list[tuple[str, float]] = [
    ("1:1",  1.0),
    ("16:9", 16 / 9),
    ("9:16", 9 / 16),
    ("4:3",  4 / 3),
    ("3:4",  3 / 4),
    ("3:2",  3 / 2),
    ("2:3",  2 / 3),
]


def _to_grok_ar(width: int, height: int) -> str:
    """Map (width, height) to the closest Grok-supported aspect_ratio
    string. Defaults to 16:9 if dimensions are degenerate."""
    if width <= 0 or height <= 0:
        return "16:9"
    target = width / height
    return min(_AR_TABLE, key=lambda kv: abs(kv[1] - target))[0]


def _to_grok_resolution(height: int) -> str:
    """Grok supports 480p and 720p only. Round up by height."""
    return "720p" if height >= 600 else "480p"


def _to_grok_image_field(src: str) -> str:
    """Normalize an image source to something Grok will accept. Inputs:
        • http(s) URL → returned verbatim
        • file:// URI → converted to base64 data URI
        • absolute local path → same
    Anything else passes through (caller's responsibility to keep valid).
    """
    s = src.strip()
    if s.startswith(("http://", "https://", "data:")):
        return s
    # file:// or absolute path
    path: Path
    if s.startswith("file://"):
        path = Path(local_path_from_file_url(s))
    else:
        path = Path(s)
    if not path.is_file():
        # Pass through and let Grok return its own error rather than
        # masking the issue here.
        return s
    raw = path.read_bytes()
    mime = "image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "image/png"
    return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"


__all__ = ["GrokVideoGenService", "GrokVideoGenError"]
