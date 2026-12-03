"""Google Veo video generation — REST client.

API doc: https://ai.google.dev/gemini-api/docs/video

Async pattern (operation-based):
  1. POST  /v1beta/models/<model>:predictLongRunning  → returns {"name": "models/.../operations/<id>"}
  2. Poll  GET /v1beta/<operation_name>               → payload has done:bool, response.generateVideoResponse.generatedSamples[i].video.uri
  3. GET   <video.uri>                                 → MP4 bytes — REQUIRES x-goog-api-key auth header

Auth: ``x-goog-api-key: <gemini-api-key>`` — reuses the Gemini LLM/TTS key.
No extra admin-panel entry.

Unlike most video APIs, Veo's output URI is NOT a public CDN link — it
must be fetched with the same API key that submitted the job. We handle
that inside ``get_task_status`` so the popcut handler's generic HTTP
downloader doesn't need credentials: when a task completes, we stream
the MP4 to a cache file and return ``{"status":"done", "local_path": ...,
"video_url": "file://..."}`` — the handler then just moves the local file
into the project's storyboard directory.

Capabilities (per Veo 3.1 preview / Veo 3 / Veo 2):
  • text-to-video      — ``prompt`` only
  • image-to-video     — ``image.inlineData`` (base64 + mimeType)
  • Durations        — 4 / 6 / 8 seconds (varies by model tier)
  • Resolutions      — 720p / 1080p / 4k (varies)
  • Aspect ratios    — 16:9, 9:16
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import logging
import re
import tempfile
import time
from pathlib import Path

# ── prompt sanitization ──────────────────────────────────────────────────────
# Veo 3.x ALWAYS generates audio — there is no API flag to disable it. The
# RAI (safety) classifier therefore inspects both video AND audio for every
# request. Short-drama / 短剧 prompts from ScreenplayVideoGen carry Jimeng-
# and Seedance-specific syntax that Veo can't interpret:
#   • ``@图1（煜）``  — Jimeng multi-reference marker (no meaning to Veo;
#                      when Veo's audio classifier tries to render it it
#                      often trips safety with "issue with the audio for
#                      your prompt"). Veo gets the actual images via the
#                      ``referenceImages`` param, so the textual @图N tag
#                      is pure noise — strip it.
#   • ``口型同步``    — Seedance 2.0 lip-sync DIRECTIVE. Veo doesn't take
#                      that instruction, so the bare word is noise — strip
#                      it. But the DIALOGUE it trails (``角色名说：「台词」``)
#                      is exactly what the user typed and wants spoken:
#                      Veo 3.x voices quoted dialogue, so we KEEP it.
#
# Earlier this sanitizer stripped the whole ``「台词」口型同步`` segment —
# dialogue included — out of caution over the audio safety filter. That
# silently dropped the user's lines (2026-05-03 bug report: "Veo 没有按
# 用户填写的台词生成视频"). We now keep the dialogue and only remove the
# Seedance directive; if a specific line trips the RAI audio filter, the
# completion handler surfaces a clear, actionable message instead.
_VEO_PROMPT_STRIP_PATTERNS: tuple[tuple[str, str], ...] = (
    # @图N(name) with either Chinese or ASCII parens, name optional
    (r"@图\d+\s*[（(][^）)]*[）)]", ""),
    (r"@图\d+", ""),
    # Seedance lip-sync directive — drop the bare marker, keep the
    # preceding ``角色名说：「台词」`` so Veo voices the line.
    (r"\s*口型同步", ""),
    # Collapse whitespace/newlines left behind
    (r"[ \t]+", " "),
    (r"\n{3,}", "\n\n"),
)


def _sanitize_prompt_for_veo(raw: str) -> str:
    """Strip short-drama-assistant markup that Veo can't interpret (Jimeng
    ``@图N`` reference tags, Seedance ``口型同步`` directive) while
    PRESERVING the user's dialogue so Veo 3.x voices it. No-op for prompts
    that don't contain the markers, so non-短剧 callers pay nothing."""
    out = raw
    for pat, repl in _VEO_PROMPT_STRIP_PATTERNS:
        out = re.sub(pat, repl, out)
    return out.strip()
from typing import Any, Callable, cast

import requests

from gemini_endpoint import BASE_URL as _GEMINI_BASE

logger = logging.getLogger(__name__)

_BASE = f"{_GEMINI_BASE}/v1beta"
# 2026-05+: Vertex AI exposes Veo under the GA ``-001`` suffix. The legacy
# AI-Studio ``-preview`` ids return 404 on Vertex. The relay defaults to the
# Vertex backend so we name the GA model directly.
_DEFAULT_MODEL = "veo-3.1-generate-001"
_TIMEOUT = (15, 120)
_DOWNLOAD_TIMEOUT = (15, 300)
# Tolerate this many consecutive transient poll failures (proxy/网络/网关 5xx)
# before giving up. At ~5s/poll this is ~3min of continuous failure — long
# enough to ride out blips, bounded so a real outage still terminates.
_MAX_TRANSIENT_POLL_FAILS = 36
_MAX_SUBMIT_RETRIES = 3
_RETRY_SLEEP = 1.5


class VeoVideoGenError(RuntimeError):
    """Raised on any Veo failure — auth, network, quota, parse."""


class VeoVideoGenService:
    """Submit + poll + authed-download wrapper for Veo.

    Designed to plug into the same VideoGenService surface the popcut
    handler already uses for Grok/Kling/Jimeng. The one twist is that
    Veo's output URI needs auth; we resolve that inside get_task_status
    so the handler's status dispatch can stay provider-agnostic.
    """

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        cache_dir: Path | None = None,
        post: Callable[..., requests.Response] | None = None,
        get: Callable[..., requests.Response] | None = None,
    ) -> None:
        self._key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        # Cache dir for downloaded MP4s before the handler moves them
        # into the project storyboard folder. Keeps auth-fetched bytes
        # off any world-readable tmp dir when the app data root is set.
        if cache_dir is not None:
            self._cache_dir = cache_dir
        else:
            from services.app_paths import app_data_root
            try:
                root = app_data_root()
            except Exception:
                root = Path(tempfile.gettempdir())
            self._cache_dir = root / "cache" / "veo"
        self._post: Callable[..., requests.Response] = post or requests.post
        self._get: Callable[..., requests.Response] = get or requests.get
        # Track ops whose submission parameters got downgraded by the
        # 400-fallback chain in ``_submit``. ``get_task_status`` surfaces a
        # ``warning`` field on completion so the UI can toast — otherwise
        # the degradation is silent.
        self._refs_stripped_ops: set[str] = set()
        self._aspect_downgraded_ops: set[str] = set()  # 9:16 → 16:9
        self._duration_downgraded_ops: set[str] = set()  # 4/6s → 8s
        # Count consecutive *transient* poll failures per op (proxy drop /
        # read-timeout / gateway 5xx). A single blip must NOT kill a job whose
        # video is still rendering server-side — we report 'running' and let the
        # next poll retry. Only after this many back-to-back failures do we give
        # up. Reset to 0 on any successful poll.
        self._poll_transient_fails: dict[str, int] = {}

    # ── Public API ─────────────────────────────────────────────────────────

    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int = 8,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        material_paths: list[str] | None = None,
    ) -> str:
        """Submit a T2V job. Returns the operation name (used as task_id).

        ``material_paths`` (up to 3 images) feed into Veo 3.1's
        ``parameters.referenceImages`` so generated video keeps the same
        characters/scenes the short-drama assistant attached to the shot.
        Only Veo 3.1+ supports this — on veo-3.0 models we drop the refs
        with a warning (the API would 400 otherwise).

        Reference-mode constraints on Vertex AI (``reference_to_video``):
        aspect 9:16 and 16:9 both work, but the **output duration MUST be
        8s** — a 4s/6s request is ACCEPTED at submit (HTTP 200) and then
        fails the operation async with ``code 3: "Unsupported output
        video duration N seconds, supported durations are [8] for feature
        reference_to_video"``. Because Vertex doesn't 400 at submit, the
        ``_submit`` duration-downgrade fallback (which only fires on a
        submit-time 400 — the AI Studio behavior) never triggers. So we
        force 8s up front whenever refs are attached, and flag it via
        ``_duration_downgraded_ops`` so the status poll surfaces a warning
        toast. Aspect is NOT forced (9:16 portrait works with refs).
        """
        cleaned = _sanitize_prompt_for_veo(prompt)
        if cleaned != prompt:
            logger.info("[Veo] prompt sanitized: stripped short-drama markers")
        effective_model = model or _DEFAULT_MODEL
        refs = _build_reference_images(material_paths, effective_model)
        instance: dict[str, Any] = {"prompt": cleaned}
        effective_duration = duration
        forced_duration_for_refs = False
        if refs:
            instance["referenceImages"] = refs
            # reference_to_video only supports 8s output (see docstring).
            if _snap_duration(duration) != 8:
                logger.info(
                    "[Veo] reference_to_video requires 8s output; forcing "
                    "duration 8s (requested %ss)", duration,
                )
                effective_duration = 8
                forced_duration_for_refs = True
            logger.info("[Veo] attaching %d reference image(s) aspect=%s duration=%ds",
                        len(refs), _to_aspect_ratio(width, height), effective_duration)
        op_name = self._submit(
            model=effective_model,
            instances=[instance],
            parameters=_build_parameters(effective_duration, width, height),
            has_refs=bool(refs),
        )
        if forced_duration_for_refs:
            self._duration_downgraded_ops.add(op_name)
        return op_name

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int = 8,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        resolution: str | None = None,
        aspect_ratio: str | None = None,
        preserve_request: bool = False,
    ) -> str:
        """Submit an I2V job. ``image_url`` may be http(s), file://, or a local path."""
        mime, b64 = _image_to_inline_data(image_url)
        cleaned = _sanitize_prompt_for_veo(prompt)
        if cleaned != prompt:
            logger.info("[Veo] prompt sanitized: stripped short-drama markers")
        # Use Vertex-style ``bytesBase64Encoded`` shape — 2026-04 Google
        # stopped accepting ``inlineData`` on the generativelanguage endpoint
        # (see note on _build_reference_images for the 400 error body).
        instance: dict[str, Any] = {
            "prompt": cleaned,
            "image": {"bytesBase64Encoded": b64, "mimeType": mime},
        }
        return self._submit(
            model=model or _DEFAULT_MODEL,
            instances=[instance],
            parameters={**_build_parameters(duration, width, height),
                        **({'resolution': resolution} if resolution else {}),
                        **({'aspectRatio': aspect_ratio} if aspect_ratio else {})},
            preserve_request=preserve_request,
            has_refs=False,
        )

    def get_task_status(self, task_id: str) -> dict[str, object]:
        """Poll the operation; on completion, auth-download the MP4.

        ``task_id`` is the full operation name returned by submit. Two
        shapes coexist depending on the upstream:

        - AI Studio LRO (legacy):
          ``models/veo-3.1-generate-preview/operations/<op_id>``
        - Vertex LRO (current, via relay):
          ``projects/<P>/locations/<L>/publishers/google/models/<M>/operations/<op_id>``

        Vertex's LRO poll is ``POST {model}:fetchPredictOperation`` with
        ``{"operationName": ...}`` body — NOT ``GET {op_path}`` like AI
        Studio. We send the POST shape; the relay's path rewriter turns
        ``/v1beta/models/{M}:fetchPredictOperation`` into the correct
        Vertex resource URL, so the same call works regardless of
        backend.

        Returns ``{status: 'pending'|'running'|'done'|'error',
        video_url?, local_path?, error?}``. ``video_url`` is a
        ``file://`` URI pointing to the already-downloaded cache file
        so the popcut handler can treat it uniformly with other
        providers that return a remote URL.
        """
        op_name = task_id.lstrip("/")
        model = _extract_model_from_op_name(op_name)
        if not model:
            logger.error("[Veo] cannot extract model from op_name: %s", op_name)
            return {"status": "error", "error": f"Veo poll: cannot extract model from op_name {op_name!r}"}
        poll_url = f"{_BASE}/models/{model}:fetchPredictOperation"
        headers = {
            **self._auth_headers(),
            "Content-Type": "application/json",
        }
        body = {"operationName": op_name}

        # Transient failures (proxy drop / read-timeout / gateway 5xx / relay
        # HTML error page) must NOT kill a job whose video is still rendering
        # server-side. Report 'running' so the next poll retries; only after
        # _MAX_TRANSIENT_POLL_FAILS consecutive failures do we give up.
        def _transient(reason: str) -> dict[str, Any]:
            n = self._poll_transient_fails.get(op_name, 0) + 1
            self._poll_transient_fails[op_name] = n
            if n >= _MAX_TRANSIENT_POLL_FAILS:
                self._poll_transient_fails.pop(op_name, None)
                logger.error("[Veo] poll gave up after %d transient fails op=%s: %s", n, op_name, reason)
                return {"status": "error", "error": f"Veo 轮询持续失败({n} 次，网络/代理/网关问题），已放弃：{reason}"}
            logger.warning("[Veo] transient poll fail %d/%d op=%s: %s (will retry)", n, _MAX_TRANSIENT_POLL_FAILS, op_name, reason)
            return {"status": "running"}

        try:
            resp = self._post(poll_url, headers=headers, json=body, timeout=_TIMEOUT)
        except requests.RequestException as exc:
            return _transient(f"poll request failed: {exc}")
        if not resp.ok:
            # 5xx / 429 = relay/网关瞬时;4xx = 真错(鉴权/参数/op 不存在)。
            if resp.status_code >= 500 or resp.status_code == 429:
                return _transient(f"poll HTTP {resp.status_code}: {resp.text[:150]}")
            logger.error("[Veo] poll HTTP %s op=%s body=%s", resp.status_code, op_name, resp.text[:500])
            return {"status": "error", "error": f"Veo poll HTTP {resp.status_code}: {resp.text[:200]}"}
        try:
            data = cast(dict[str, Any], resp.json())
        except ValueError as exc:
            # relay 返回 HTML 错误页(网关 502/503 常见) → 当瞬时重试,别炸 job。
            return _transient(f"poll JSON parse failed: {exc}")

        # Got a clean response — reset the transient-failure streak.
        self._poll_transient_fails.pop(op_name, None)

        if not bool(data.get("done")):
            return {"status": "running"}

        # Terminal states below.
        if "error" in data:
            err_obj = cast(dict[str, Any], data.get("error") or {})
            logger.error("[Veo] operation ended with error op=%s: %s", op_name, err_obj)
            return {"status": "error", "error": str(err_obj.get("message") or err_obj)}

        try:
            sample = _extract_video_sample(data)
        except VeoVideoGenError as exc:
            logger.error("[Veo] no video sample op=%s: %s | payload_keys=%s", op_name, exc, list(data.keys()))
            return {"status": "error", "error": str(exc)}

        try:
            if sample.kind == "inline":
                local_path = self._write_inline(sample.payload, op_name)
            else:  # "uri"
                local_path = self._download_authed(sample.payload, op_name)
        except VeoVideoGenError as exc:
            logger.error("[Veo] materialize failed op=%s kind=%s: %s", op_name, sample.kind, exc)
            return {"status": "error", "error": f"Veo video materialize failed: {exc}"}

        logger.info("[Veo] completed op=%s local=%s", op_name, local_path)

        result: dict[str, object] = {
            "status": "done",
            "video_url": local_path.as_uri(),
            "local_path": str(local_path),
        }
        # Surface user-visible warnings when the submit pipeline had to
        # downgrade any parameter to satisfy Veo's reference-mode quirks.
        # Collect all degradations into one toast so the user sees the
        # full picture. Clear tracking state on first report.
        warnings: list[str] = []
        if task_id in self._refs_stripped_ops:
            warnings.append(
                "Google Veo 拒绝了参考图，已退回纯文生视频（不含角色/场景一致性）"
            )
            self._refs_stripped_ops.discard(task_id)
        if task_id in self._aspect_downgraded_ops:
            warnings.append(
                "Veo 参考图模式当前只支持 16:9，已将 9:16 自动改为 16:9"
            )
            self._aspect_downgraded_ops.discard(task_id)
        if task_id in self._duration_downgraded_ops:
            warnings.append(
                "Veo 参考图模式当前只支持 8s，已将时长自动改为 8s"
            )
            self._duration_downgraded_ops.discard(task_id)
        if warnings:
            result["warning"] = "；".join(warnings) + "。"
        return result

    # ── Internals ─────────────────────────────────────────────────────────

    def _key(self) -> str:
        k = self._key_src()
        if not k:
            raise VeoVideoGenError(
                "未登录 — Veo 视频生成需要先登录账号（走 relay → Vertex AI 计费）。"
            )
        return k

    def _auth_headers(self) -> dict[str, str]:
        return {"x-goog-api-key": self._key()}

    def _submit(
        self,
        *,
        model: str,
        instances: list[dict[str, Any]],
        parameters: dict[str, Any],
        has_refs: bool = False,
        preserve_request: bool = False,
    ) -> str:
        url = f"{_BASE}/models/{model}:predictLongRunning"
        headers = {
            **self._auth_headers(),
            "Content-Type": "application/json",
        }
        body: dict[str, Any] = {"instances": instances, "parameters": parameters}

        last_exc: Exception | None = None
        refs_already_stripped = False
        aspect_downgraded = False
        duration_downgraded = False
        original_aspect = str(parameters.get("aspectRatio", ""))
        attempt_limit = 1 if preserve_request else _MAX_SUBMIT_RETRIES
        for attempt in range(1, attempt_limit + 1):
            try:
                logger.info(
                    "[Veo] submit model=%s attempt=%d/%d aspect=%s duration=%ss",
                    model, attempt, attempt_limit,
                    parameters.get("aspectRatio"), parameters.get("durationSeconds"),
                )
                resp = self._post(url, headers=headers, json=body, timeout=_TIMEOUT)
                if not resp.ok:
                    if preserve_request:
                        raise VeoVideoGenError(f"Veo submit HTTP {resp.status_code}: {resp.text[:300]}")
                    body_text = resp.text or ""
                    body_lower = body_text.lower()
                    # Targeted fallback chain for Veo 3.1's reference-mode
                    # quirks — Google changes these constraints frequently.
                    # Each fallback retries once, in priority order:
                    #   1. aspect 9:16 not accepted with refs → 16:9
                    #   2. duration 4s/6s not accepted with refs → 8s
                    #   3. referenceImages field not accepted → strip refs
                    if (
                        resp.status_code == 400
                        and has_refs
                        and not aspect_downgraded
                        and original_aspect == "9:16"
                        and ("aspect" in body_lower or "9:16" in body_text)
                    ):
                        logger.warning(
                            "[Veo] model %s rejected 9:16 with refs; retrying at 16:9. "
                            "API message: %s", model, body_text[:200],
                        )
                        parameters["aspectRatio"] = "16:9"
                        body = {"instances": instances, "parameters": parameters}
                        aspect_downgraded = True
                        continue
                    if (
                        resp.status_code == 400
                        and has_refs
                        and not duration_downgraded
                        and int(parameters.get("durationSeconds", 8)) != 8
                        and ("duration" in body_lower or "durationseconds" in body_lower)
                    ):
                        logger.warning(
                            "[Veo] model %s rejected duration with refs; retrying at 8s. "
                            "API message: %s", model, body_text[:200],
                        )
                        parameters["durationSeconds"] = 8
                        body = {"instances": instances, "parameters": parameters}
                        duration_downgraded = True
                        continue
                    # Final fallback: referenceImages itself not supported.
                    # Strip the field and retry — user gets video without
                    # character consistency rather than a hard error.
                    if (
                        resp.status_code == 400
                        and "referenceImages" in body_text
                        and not refs_already_stripped
                        and _has_reference_images(instances)
                    ):
                        logger.warning(
                            "[Veo] model %s rejected referenceImages; retrying without "
                            "character refs (video will lack character consistency). "
                            "API message: %s",
                            model, body_text[:200],
                        )
                        _strip_reference_images(instances)
                        body = {"instances": instances, "parameters": parameters}
                        refs_already_stripped = True
                        continue
                    # Google's catch-all "use case not supported" — 通常是 Veo
                    # 在用户 key 上没开通 / 区域限制 / paid tier 要求未满足
                    # 等 Google 不愿明说的拒绝。给用户清晰的人话错误而不是
                    # 把 Google 那条让人摸不到头脑的原文抛出去。
                    if (
                        resp.status_code == 400
                        and "use case" in body_lower
                        and "not supported" in body_lower
                    ):
                        logger.warning(
                            "[Veo] model %s rejected with generic 'use case not supported': %s",
                            model, body_text[:300],
                        )
                        raise VeoVideoGenError(
                            "Google Veo 拒绝请求（use case not supported）。\n\n"
                            "可能原因：\n"
                            "  1. relay 后端的 GCP 项目还没在所选区域开通 Veo 3.1\n"
                            "  2. 当前提示词或参考图触发了 use-case 级别的政策限制\n"
                            "  3. relay Worker 把请求降级到 AI Studio 路径（应该走 Vertex；通常意味着 JWT 没正确传入）\n\n"
                            "建议：先切换到 Doubao Seedance / 即梦 / dreamina 等其它模型；如持续出现可让管理员查 relay 日志。"
                            f"\n\n[Google 原始错误] {body_text[:200]}"
                        )
                    raise VeoVideoGenError(f"Veo submit HTTP {resp.status_code}: {resp.text[:300]}")
                payload = cast(dict[str, Any], resp.json())
                op_name = str(payload.get("name") or "")
                if not op_name:
                    raise VeoVideoGenError(f"Veo submit missing 'name': {payload!r}")
                logger.info(
                    "[Veo] submitted operation=%s aspect=%s duration=%s",
                    op_name, parameters.get("aspectRatio"), parameters.get("durationSeconds"),
                )
                # Record degraded submissions so status poll can surface a
                # user-visible warning alongside the finished video.
                if refs_already_stripped:
                    self._refs_stripped_ops.add(op_name)
                if aspect_downgraded:
                    self._aspect_downgraded_ops.add(op_name)
                if duration_downgraded:
                    self._duration_downgraded_ops.add(op_name)
                return op_name
            except VeoVideoGenError:
                raise
            except Exception as exc:
                last_exc = exc
                logger.warning("[Veo] submit attempt %d/%d failed: %s", attempt, attempt_limit, exc)
                if not preserve_request and attempt < _MAX_SUBMIT_RETRIES:
                    time.sleep(_RETRY_SLEEP * attempt)
        raise VeoVideoGenError(f"Veo submit failed after {attempt_limit} attempts: {last_exc}") from last_exc

    def _write_inline(self, b64_payload: str, op_name: str) -> Path:
        """Materialize an inline base64 MP4 to the cache dir.

        Vertex AI's Veo response (``response.videos[i].bytesBase64Encoded``)
        returns the entire MP4 inline rather than a gs:// URI when the
        ``storageUri`` parameter is not set on the submit. We write it
        straight to disk — no second HTTP fetch needed."""
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", op_name).strip("_") or "veo"
        out_path = self._cache_dir / f"{safe_stem[:80]}.mp4"
        if out_path.exists() and out_path.stat().st_size > 1024:
            return out_path
        try:
            data = base64.b64decode(b64_payload)
        except (ValueError, TypeError) as exc:
            raise VeoVideoGenError(f"invalid base64 video payload: {exc}") from exc
        if len(data) < 1024:
            raise VeoVideoGenError(f"inline payload too small ({len(data)} bytes)")
        tmp_path = out_path.with_suffix(".mp4.part")
        tmp_path.write_bytes(data)
        tmp_path.replace(out_path)
        logger.info("[Veo] wrote inline %s (%d bytes)", out_path.name, len(data))
        return out_path

    def _download_authed(self, uri: str, op_name: str) -> Path:
        """Stream the video URI to a cache file using the relay's auth.

        Two URI shapes coexist depending on which backend served the op:

        - ``gs://bucket/path/file.mp4`` (Vertex AI, current default):
          route to ``{relay}/v1/gcs/download?uri=...``. The Worker
          attaches its Vertex SA bearer token and proxies the GCS GET
          — backend never sees the GCS auth.
        - ``https://generativelanguage.googleapis.com/...`` (AI Studio
          legacy): direct GET with ``x-goog-api-key``.

        Cache path stable per-operation so repeated polls short-circuit
        to the existing file.
        """
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", op_name).strip("_") or "veo"
        out_path = self._cache_dir / f"{safe_stem[:80]}.mp4"
        if out_path.exists() and out_path.stat().st_size > 1024:
            return out_path

        if uri.startswith("gs://"):
            from urllib.parse import quote
            fetch_url = f"{_GEMINI_BASE}/v1/gcs/download?uri={quote(uri, safe='')}"
        else:
            fetch_url = uri

        tmp_path = out_path.with_suffix(".mp4.part")
        try:
            resp = self._get(fetch_url, headers=self._auth_headers(), timeout=_DOWNLOAD_TIMEOUT, stream=True)
        except requests.RequestException as exc:
            raise VeoVideoGenError(f"authed GET failed: {exc}") from exc
        if not resp.ok:
            raise VeoVideoGenError(f"authed GET HTTP {resp.status_code}: {resp.text[:200]}")
        written = 0
        with open(tmp_path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=256 * 1024):
                if chunk:
                    f.write(chunk)
                    written += len(chunk)
        if written < 1024:
            tmp_path.unlink(missing_ok=True)
            raise VeoVideoGenError(f"downloaded file too small ({written} bytes)")
        tmp_path.replace(out_path)
        logger.info("[Veo] downloaded %s (%d bytes)", out_path.name, written)
        return out_path


# ── helpers ────────────────────────────────────────────────────────────────


_REFERENCE_IMAGES_MAX = 3  # Per Veo 3.1 docs; API 400s on >3


def _has_reference_images(instances: list[dict[str, Any]]) -> bool:
    return bool(instances and instances[0].get("referenceImages"))


def _strip_reference_images(instances: list[dict[str, Any]]) -> None:
    for inst in instances:
        inst.pop("referenceImages", None)


def _model_supports_reference_images(model: str) -> bool:
    """Only Veo 3.1 and variants accept ``referenceImages``. veo-3.0-* and
    veo-2.0-* return 400 on the field, so drop it there."""
    return "3.1" in model


def _build_reference_images(
    material_paths: list[str] | None, model: str
) -> list[dict[str, Any]]:
    """Convert up to 3 local/http image paths into Veo's
    ``referenceImages`` array. Skips the model check's inverse (we log +
    drop rather than raising) so short-drama dispatch stays provider-
    agnostic when users flip models.
    """
    if not material_paths:
        return []
    if not _model_supports_reference_images(model):
        logger.warning(
            "[Veo] model %s doesn't accept referenceImages — dropping %d ref(s)",
            model, len(material_paths),
        )
        return []
    refs: list[dict[str, Any]] = []
    for path in material_paths[:_REFERENCE_IMAGES_MAX]:
        try:
            mime, b64 = _image_to_inline_data(path)
        except VeoVideoGenError as exc:
            logger.warning("[Veo] skipping ref image %s: %s", path, exc)
            continue
        # Google's generativelanguage API now rejects the ``inlineData``
        # shape for referenceImages.image (2026-04 regression):
        #   400 INVALID_ARGUMENT: "`inlineData` isn't supported by this
        #   model. Please remove it or refer to the Gemini API
        #   documentation for supported usage."
        # The Vertex AI ``bytesBase64Encoded`` form now works on the
        # Gemini endpoint too, so we switch to that unified shape.
        refs.append({
            "image": {"bytesBase64Encoded": b64, "mimeType": mime},
            # ``asset`` is the generic type shown in Veo docs — covers
            # characters, scenes, and props without guessing from filename.
            "referenceType": "asset",
        })
    return refs


def _build_parameters(duration: int, width: int, height: int) -> dict[str, Any]:
    """Map ADu's (duration_s, W, H) to Veo's parameters block.

    Veo preview accepts discrete durationSeconds (4/6/8) and a small set
    of resolutions. We snap inputs to the nearest supported value rather
    than error — so storyboard shots with unconventional sizes still go
    through.

    ``durationSeconds`` must be a JSON number — sending a string triggers
    ``INVALID_ARGUMENT: The value type for ``durationSeconds`` needs to
    be a number``. (Some Google docs show the value quoted; the REST API
    rejects that shape.)
    """
    dur = _snap_duration(duration)
    return {
        "aspectRatio": _to_aspect_ratio(width, height),
        "durationSeconds": dur,
        "resolution": _to_resolution(height),
    }


def _snap_duration(seconds: int) -> int:
    """Snap to {4, 6, 8}. Ties prefer the longer duration so the user's
    creative intent isn't silently trimmed (7s → 8s, not 6s). See the
    frontend ``snapDuration`` in lib/models.ts for the mirrored rule.
    """
    choices = (4, 6, 8)
    s = int(seconds)
    best = choices[0]
    best_diff = abs(best - s)
    for c in choices:
        d = abs(c - s)
        if d <= best_diff:
            best = c
            best_diff = d
    return best


def _to_aspect_ratio(width: int, height: int) -> str:
    if width <= 0 or height <= 0:
        return "16:9"
    # Veo preview supports 16:9 and 9:16 only — choose by orientation.
    return "9:16" if height > width else "16:9"


def _to_resolution(height: int) -> str:
    if height >= 2000:
        return "4k"
    if height >= 900:
        return "1080p"
    return "720p"


def _image_to_inline_data(src: str) -> tuple[str, str]:
    """Return (mimeType, base64-data) for a local or http(s) image.

    HTTP URLs are fetched first (we can't pass a URL to Veo — it only
    accepts inline base64). Local paths are read directly.
    """
    s = src.strip()
    if s.startswith('data:image/'):
        header, encoded = s.split(',', 1)
        mime = header.removeprefix('data:').removesuffix(';base64')
        if not header.endswith(';base64') or mime not in {'image/png', 'image/jpeg', 'image/webp'}:
            raise VeoVideoGenError('unsupported inline reference image')
        return mime, base64.b64encode(base64.b64decode(encoded, validate=True)).decode('ascii')
    if s.startswith(("http://", "https://")):
        r = requests.get(s, timeout=30)
        if not r.ok:
            raise VeoVideoGenError(f"failed to fetch reference image: HTTP {r.status_code}")
        mime = r.headers.get("Content-Type", "image/png").split(";")[0].strip() or "image/png"
        return mime, base64.b64encode(r.content).decode("ascii")

    if s.startswith("file://"):
        path = Path(local_path_from_file_url(s))
    else:
        path = Path(s)
    if not path.is_file():
        raise VeoVideoGenError(f"reference image not found: {src}")
    ext = path.suffix.lower()
    mime = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/webp" if ext == ".webp" else "image/png"
    return mime, base64.b64encode(path.read_bytes()).decode("ascii")


class _VideoSample:
    """Decoded video sample — either ``inline`` base64 bytes or a ``uri``
    (https / gs://) that callers must fetch with auth.

    Defined as a tiny class (not a dataclass) to keep this module free of
    extra deps for callers importing it during cold start.
    """

    __slots__ = ("kind", "payload")

    def __init__(self, kind: str, payload: str) -> None:
        # ``kind`` is one of "inline" | "uri".
        self.kind = kind
        self.payload = payload


def _extract_video_sample(operation_payload: dict[str, Any]) -> _VideoSample:
    """Dig a video sample out of a completed LRO payload.

    Two upstream shapes coexist depending on the backend:

    - **Vertex AI (current default)**: the relay routes JWT-authed Veo
      calls to ``aiplatform.googleapis.com``, which returns
      ``response.videos[i].bytesBase64Encoded`` (inline base64 MP4)
      plus ``mimeType``. When the submit specified ``storageUri`` the
      same slot carries ``gcsUri``: ``gs://bucket/path.mp4`` instead.
    - **AI Studio (legacy)**: ``response.generateVideoResponse``
      ``.generatedSamples[i].video.uri`` — an ``https://generative…``
      URL that needs ``x-goog-api-key`` to fetch.

    Camel/snake variation handled defensively for both.

    RAI safety filter case: when Veo's Responsible-AI classifier blocks
    the generation, the completed operation has no samples — just
    ``raiMediaFilteredCount`` + ``raiMediaFilteredReasons`` on the
    response (Vertex) or nested under ``generateVideoResponse`` (AI
    Studio). We surface the first reason verbatim so the UI shows
    something the user can act on.
    """
    response = cast(dict[str, Any], operation_payload.get("response") or {})
    # Pre-locate the AI-Studio nesting so the safety + sample checks can
    # share the same lookup. Treat as empty dict when absent (Vertex shape).
    gvr = cast(
        dict[str, Any],
        response.get("generateVideoResponse") or response.get("generate_video_response") or {},
    )

    # Safety filter short-circuit — check before we declare "no video".
    # Vertex places ``raiMediaFilteredCount`` on the response directly;
    # AI Studio nests it under generateVideoResponse. Check both.
    def _rai_count(d: dict[str, Any]) -> int:
        return int(d.get("raiMediaFilteredCount") or d.get("rai_media_filtered_count") or 0)

    def _rai_reasons(d: dict[str, Any]) -> list[str]:
        raw: Any = d.get("raiMediaFilteredReasons") or d.get("rai_media_filtered_reasons") or []
        return cast(list[str], raw if isinstance(raw, list) else [])

    filtered_count = max(_rai_count(response), _rai_count(gvr))
    reasons = _rai_reasons(response) or _rai_reasons(gvr)
    if filtered_count > 0 or reasons:
        first_reason = str(reasons[0]) if reasons else "unknown policy"
        lower = first_reason.lower()
        # Veo RAI classifier fires for distinct reasons — image-side vs
        # prompt-side. A celebrity-face hint is useless if we tell the user
        # to "edit the prompt"; a dialogue-audio hint is useless if we tell
        # them to "replace the reference image". Route to targeted advice.
        if "celebrity" in lower or "likeness" in lower or "public figure" in lower:
            hint = "Veo 检测到参考图包含名人/公众人物面孔。请更换参考图（用自定义或 AI 生成的非名人形象），或取消参考图改为纯文生视频。"
        elif "audio" in lower:
            hint = "Veo 的音轨安全过滤拦截（通常是对白/人名/敏感台词）。请移除或改写提示词中引号内台词、口型同步指令。"
        elif "child" in lower or "minor" in lower:
            hint = "Veo 拒绝生成未成年人相关素材。请移除涉及儿童的描述或参考图。"
        elif "violence" in lower or "gore" in lower or "weapon" in lower:
            hint = "Veo 安全过滤拦截了暴力/武器相关内容。请改写相关描述。"
        elif "sexual" in lower or "nudity" in lower:
            hint = "Veo 安全过滤拦截了裸露/性相关内容。请移除相关描述或参考图。"
        else:
            hint = "请尝试更换参考图或改写提示词（可能涉及名人、敏感对白、暴力或未成年人等）。"
        raise VeoVideoGenError(f"Veo 安全过滤拦截：{first_reason} {hint}")

    # Vertex shape first — ``response.videos[i]`` with either
    # ``bytesBase64Encoded`` (inline) or ``gcsUri``.
    vertex_videos_raw: Any = response.get("videos") or []
    vertex_videos = cast(
        list[dict[str, Any]],
        vertex_videos_raw if isinstance(vertex_videos_raw, list) else [],
    )
    for v in vertex_videos:
        inline_b64 = str(v.get("bytesBase64Encoded") or v.get("bytes_base64_encoded") or "")
        if inline_b64:
            return _VideoSample("inline", inline_b64)
        gcs_uri = str(v.get("gcsUri") or v.get("gcs_uri") or "")
        if gcs_uri:
            return _VideoSample("uri", gcs_uri)

    # AI-Studio shape — ``generateVideoResponse.generatedSamples[i].video.uri``.
    samples_raw: Any = gvr.get("generatedSamples") or gvr.get("generated_samples") or []
    samples = cast(list[dict[str, Any]], samples_raw if isinstance(samples_raw, list) else [])
    for sample in samples:
        video = cast(dict[str, Any], sample.get("video") or {})
        uri = str(video.get("uri") or "")
        if uri:
            return _VideoSample("uri", uri)
    raise VeoVideoGenError(f"completed Veo operation contained no video sample: {operation_payload!r}")


def _extract_model_from_op_name(op_name: str) -> str:
    """Pull the model id out of an LRO ``operation.name``.

    Both backends embed it as ``models/{M}/operations/{op_id}`` — Vertex
    just prefixes the whole thing with ``projects/{P}/locations/{L}/publishers/google/``.
    Returns empty string when the shape is unrecognized so callers can
    surface a clean error instead of guessing a default.
    """
    m = re.search(r"models/([^/]+)/operations/", op_name)
    return m.group(1) if m else ""


__all__ = ["VeoVideoGenService", "VeoVideoGenError"]
