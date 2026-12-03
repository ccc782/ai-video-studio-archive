"""ViduLipsyncService — calls Vidu (https://platform.vidu.cn) /ent/v2/lip-sync.

Provider docs:
  • Lip-sync submit:  https://platform.vidu.cn/docs/lip-sync
  • Task query:       https://platform.vidu.cn/docs/search-task-api

Auth & key handling
-------------------
API key is read from ``VIDU_API_KEY`` at construction time. NEVER serialized,
NEVER logged, never written to disk by this module. If the env var is missing,
``is_configured()`` returns False so the handler can surface a "configure
api key" prompt.

File access model
-----------------
Vidu's submit endpoint only accepts URLs (``video_url`` + ``audio_url`` —
no multipart upload). Local files must therefore be hosted somewhere
publicly fetchable before submitting.

Upload paths (tried in order):
  1. ``LIPSYNC_TOKYO_UPLOAD_BASE`` + ``LIPSYNC_TOKYO_UPLOAD_TOKEN`` env
     (preferred — adudir-uploader on the Tokyo GCP VM, reachable from
     mainland-China services like Vidu). POST multipart to ``<base>/``
     with ``X-Upload-Token`` header; response JSON's ``url`` is what
     we hand to Vidu. 1h TTL enforced server-side by a cron cleanup.
  2. ``LIPSYNC_PRESIGNED_BASE`` env (when set — typically a Cloudflare
     R2 / AWS S3 bucket the user owns). We PUT to ``<base>/<basename>``
     and pass the same URL to Vidu.
  Neither configured → the job fails with a plain message (audit A10, 11-12: it used to fall back to a public
  anonymous file host, litterbox.catbox.moe — the person's media out in the open for an hour, and Vidu's mainland
  servers could not even fetch it).


Polling
-------
``generate()`` blocks until the Vidu task reaches ``success`` / ``failed``,
polling every 4s with a 10-minute timeout. Returns LipsyncResult with the
downloaded output mp4 path.
"""

from __future__ import annotations

import logging
import mimetypes
import os
import time
from pathlib import Path
from typing import Any, cast

import requests

from services.lipsync_service.lipsync_service import (
    LipsyncError,
    LipsyncQuality,
    LipsyncResult,
    LipsyncService,
)

_logger = logging.getLogger(__name__)

# Quality tier → Vidu voice/model choice. Vidu's lip-sync endpoint doesn't
# expose a model tier the way Sync.so does; quality is a single uniform
# mode. We keep the param in the signature for Protocol compatibility but
# ignore it. (Future: pass a different ``voice_id`` per tier when Vidu
# adds tiered SLAs.)
_BASE_URL = "https://api.vidu.cn/ent/v2"
_POLL_INTERVAL_SEC = 4
_POLL_TIMEOUT_SEC = 600  # 10 minutes
# Per-file budget for the temp upload: we cap at 50MB to keep upload fast and avoid surprising the user with a
# multi-minute lipsync ref upload. Larger references get auto-shrunk
# via ffmpeg (mirrors SyncSoLipsyncService).
_MAX_UPLOAD_BYTES = 50 * 1024 * 1024
# Lipsync ref clip cap — Vidu only samples landmarks/voice from the
# reference; 10s is plenty. Mirrors Sync.so behavior.
_LIPSYNC_REF_MAX_SECONDS = 10


class ViduLipsyncService(LipsyncService):
    """Vidu /ent/v2/lip-sync client. Construct with explicit ``api_key``
    for tests; production wiring should use ``from_env()``."""

    def __init__(
        self,
        *,
        api_key: str | None,
        presigned_base: str | None = None,
        tokyo_upload_base: str | None = None,
        tokyo_upload_token: str | None = None,
        timeout_sec: int = _POLL_TIMEOUT_SEC,
    ) -> None:
        self._api_key = api_key
        self._presigned_base = presigned_base
        self._tokyo_upload_base = (tokyo_upload_base or "").rstrip("/") or None
        self._tokyo_upload_token = tokyo_upload_token
        self._timeout_sec = timeout_sec

    @classmethod
    def from_env(cls) -> "ViduLipsyncService":
        """Construct from env. ``VIDU_API_KEY`` is required for real
        generation. ``LIPSYNC_TOKYO_UPLOAD_BASE`` +
        ``LIPSYNC_TOKYO_UPLOAD_TOKEN`` together activate the Tokyo
        uploader path (preferred for Vidu since China can reach our
        Tokyo VM but not catbox). ``LIPSYNC_PRESIGNED_BASE`` is an
        alternative (R2/S3 PUT).

        Never reads from settings.json / persistent state — keys stay
        process-env-scoped so they don't leak into project dumps."""
        return cls(
            api_key=os.environ.get("VIDU_API_KEY"),
            presigned_base=os.environ.get("LIPSYNC_PRESIGNED_BASE"),
            tokyo_upload_base=os.environ.get("LIPSYNC_TOKYO_UPLOAD_BASE"),
            tokyo_upload_token=os.environ.get("LIPSYNC_TOKYO_UPLOAD_TOKEN"),
        )

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def generate(
        self,
        *,
        audio_path: Path,
        reference_video_path: Path,
        out_dir: Path,
        basename: str,
        quality: LipsyncQuality = "standard",
        audio_duration_ms: int | None = None,
    ) -> LipsyncResult:
        del quality  # Vidu doesn't expose a tier knob today (see module doc).
        if not self._api_key:
            raise LipsyncError(
                "VIDU_API_KEY not configured — set it in backend/.env and "
                "restart backend."
            )
        out_dir.mkdir(parents=True, exist_ok=True)
        target = out_dir / f"{basename}.mp4"

        if not audio_path.is_file():
            raise LipsyncError(f"audio file missing: {audio_path}")
        if not reference_video_path.is_file():
            raise LipsyncError(f"reference video missing: {reference_video_path}")

        # Auto-shrink ref-video if it's bigger than the temp-host cap.
        ref_video = self._prepare_reference_video(reference_video_path)

        # 1) Upload both inputs to a public URL so Vidu can fetch them.
        video_url = self._upload_to_public(ref_video, kind_hint="video")
        audio_url = self._upload_to_public(audio_path, kind_hint="audio")

        # 2) Submit the lip-sync task.
        try:
            sub = requests.post(
                f"{_BASE_URL}/lip-sync",
                headers={
                    "Authorization": f"Token {self._api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "video_url": video_url,
                    "audio_url": audio_url,
                },
                timeout=60,
            )
        except requests.RequestException as exc:
            raise LipsyncError(f"vidu submit failed: {exc}") from exc
        if sub.status_code >= 400:
            raise LipsyncError(
                f"vidu submit returned {sub.status_code}: {_safe_text(sub)}"
            )
        sub_body = cast(dict[str, Any], sub.json())
        task_id = str(sub_body.get("task_id") or "")
        if not task_id:
            raise LipsyncError(f"vidu submit returned no task_id: {sub_body}")
        _logger.info("[lipsync] vidu submitted task_id=%s", task_id)

        # 3) Poll until done.
        output_url: str | None = None
        started_at = time.monotonic()
        while True:
            if time.monotonic() - started_at > self._timeout_sec:
                raise LipsyncError(
                    f"vidu task {task_id} timed out after {self._timeout_sec}s"
                )
            time.sleep(_POLL_INTERVAL_SEC)
            try:
                pr = requests.get(
                    f"{_BASE_URL}/tasks/{task_id}/creations",
                    headers={"Authorization": f"Token {self._api_key}"},
                    timeout=30,
                )
            except requests.RequestException as exc:
                _logger.warning("[lipsync] vidu poll transient error: %s — retrying", exc)
                continue
            if pr.status_code >= 400:
                raise LipsyncError(
                    f"vidu poll returned {pr.status_code}: {_safe_text(pr)}"
                )
            pbody = cast(dict[str, Any], pr.json())
            state = str(pbody.get("state") or "").lower()
            if state == "success":
                creations_raw: object = pbody.get("creations") or []
                if isinstance(creations_raw, list) and creations_raw:
                    first_dict = cast(dict[str, Any], creations_raw[0])
                    candidate = first_dict.get("url") or first_dict.get("watermarked_url")
                    if isinstance(candidate, str) and candidate:
                        output_url = candidate
                if not output_url:
                    raise LipsyncError(
                        f"vidu task {task_id} success but no creations[0].url: {pbody}"
                    )
                break
            if state == "failed":
                err = pbody.get("err_code") or pbody.get("error") or pbody
                raise LipsyncError(f"vidu task {task_id} failed: {err}")
            # ``created`` / ``queueing`` / ``processing`` — keep polling.

        # 4) Download output to ``target``.
        try:
            with requests.get(output_url, stream=True, timeout=180) as r:
                if r.status_code >= 400:
                    raise LipsyncError(
                        f"output download returned {r.status_code}: {_safe_text(r)}"
                    )
                with open(target, "wb") as f:
                    for chunk in r.iter_content(chunk_size=1024 * 1024):
                        if chunk:
                            f.write(chunk)
        except requests.RequestException as exc:
            raise LipsyncError(f"output download failed: {exc}") from exc

        return LipsyncResult(
            output_path=str(target.resolve()),
            duration_ms=audio_duration_ms or 0,
            provider_job_id=task_id,
        )

    # ── Internals ────────────────────────────────────────────────────────

    def _upload_to_public(self, path: Path, *, kind_hint: str) -> str:
        """Return a publicly fetchable URL for ``path``.

        Path order:
          (1) Tokyo uploader (``LIPSYNC_TOKYO_UPLOAD_BASE`` +
              ``LIPSYNC_TOKYO_UPLOAD_TOKEN`` both set) → POST to
              ``<base>/`` and return the JSON ``url`` field. Reachable
              from Vidu's mainland servers.
          (2) ``LIPSYNC_PRESIGNED_BASE`` env set → PUT to <base>/<filename>
              and return the same URL. Use this for user-owned R2/S3.
          Neither → refused (audit A10: never a public anonymous host).
        """
        del kind_hint
        if self._tokyo_upload_base and self._tokyo_upload_token:
            return self._upload_via_tokyo(path)
        if self._presigned_base:
            return self._upload_via_presigned(path)
        raise LipsyncError("对口型的素材上传线路还没有配置，这次没有上传，也没有扣费。")

    def _upload_via_tokyo(self, path: Path) -> str:
        """POST multipart to the adudir-uploader on the Tokyo VM. Returns
        the public URL (``url`` field in the response JSON). Token auth
        via ``X-Upload-Token`` header; 50 MB body cap mirrors the cap on
        the presigned path."""
        if path.stat().st_size > _MAX_UPLOAD_BYTES:
            raise LipsyncError(
                f"file {path.name} is {path.stat().st_size} bytes "
                f"(over the {_MAX_UPLOAD_BYTES}-byte cap)."
            )
        _logger.info(
            "[lipsync] uploading %s (%d bytes) to Tokyo uploader (1h public URL)…",
            path.name, path.stat().st_size,
        )
        try:
            with open(path, "rb") as f:
                resp = requests.post(
                    f"{self._tokyo_upload_base}/",
                    headers={"X-Upload-Token": self._tokyo_upload_token or ""},
                    files={"file": (path.name, f, _mime_for(path))},
                    timeout=300,
                )
        except requests.RequestException as exc:
            raise LipsyncError(f"Tokyo upload failed: {exc}") from exc
        if resp.status_code >= 400:
            raise LipsyncError(
                f"Tokyo upload returned {resp.status_code}: {_safe_text(resp)}"
            )
        try:
            body = cast(dict[str, Any], resp.json())
        except ValueError as exc:
            raise LipsyncError(f"Tokyo upload returned non-JSON: {_safe_text(resp)}") from exc
        url = body.get("url")
        if not isinstance(url, str) or not url.startswith("http"):
            raise LipsyncError(f"Tokyo upload returned no url: {body}")
        _logger.info("[lipsync] uploaded → %s", url)
        return url

    def _upload_via_presigned(self, path: Path) -> str:
        """PUT to ``<LIPSYNC_PRESIGNED_BASE>/<filename>`` and return the
        same URL. Caller is responsible for ensuring the base URL grants
        anonymous GET (typical R2 / S3 public-bucket setup)."""
        base = (self._presigned_base or "").rstrip("/")
        put_url = f"{base}/{path.name}"
        try:
            with open(path, "rb") as f:
                resp = requests.put(
                    put_url, data=f, timeout=300,
                    headers={"Content-Type": _mime_for(path)},
                )
        except requests.RequestException as exc:
            raise LipsyncError(f"presigned PUT failed: {exc}") from exc
        if resp.status_code >= 400:
            raise LipsyncError(
                f"presigned PUT returned {resp.status_code}: {_safe_text(resp)}"
            )
        return put_url

    def _prepare_reference_video(self, source: Path) -> Path:
        """Pick the file to upload as the lipsync reference.

        If the original is within the temp-host cap → use it directly.
        Otherwise auto-shrink to a cached ``<stem>.lipsync_ref.mp4`` at
        720p / 1Mbps / max 10s (mirrors SyncSoLipsyncService).
        """
        if source.stat().st_size <= _MAX_UPLOAD_BYTES:
            return source
        shrunk = self._ensure_lipsync_reference(source)
        if shrunk is None or not shrunk.is_file():
            raise LipsyncError(
                f"reference video {source.name} is {source.stat().st_size} bytes "
                f"(over the {_MAX_UPLOAD_BYTES}-byte temp-upload cap) and ffmpeg "
                "auto-shrink failed. Make sure ffmpeg is on PATH."
            )
        if shrunk.stat().st_size > _MAX_UPLOAD_BYTES:
            raise LipsyncError(
                f"shrunk reference still {shrunk.stat().st_size} bytes "
                f"(over the {_MAX_UPLOAD_BYTES}-byte cap). Try a shorter opening."
            )
        return shrunk

    @staticmethod
    def _ensure_lipsync_reference(source: Path) -> Path | None:
        """Auto-shrink an oversize reference video. H.264 1080p (longest
        edge) at CRF 22 / 4 Mbps cap, 10s cap, faststart. Cached on
        disk so the pipeline only pays the transcode cost once per
        project.

        Resolution + bitrate picked empirically against Vidu's URL-fetch
        budget: 8 Mbps / ~8 MB reference reproducibly trips
        ``ImageDownloadFailure`` (Vidu's mainland servers can't pull
        that much across the Tokyo→CN border in their fixed timeout),
        4 Mbps / ~3 MB succeeds. Quality at 4 Mbps is visibly better
        than the previous 720p / 1 Mbps build (1.7 MB output vs
        277 KB; 1920×1080 vs 720×406).

        ``scale=1920:1920:force_original_aspect_ratio=decrease`` caps
        the LONGEST edge at 1920 — works for both landscape phones
        (3840×2160 → 1920×1080) and portrait selfies (2160×3840 →
        1080×1920). ``pad=ceil(iw/2)*2:ceil(ih/2)*2`` rounds odd
        dimensions to even so libx264 (which requires even W×H) doesn't
        choke on weird source aspect ratios.
        """
        import subprocess
        target = source.parent / f"{source.stem}.lipsync_ref.mp4"
        if target.is_file() and target.stat().st_size <= _MAX_UPLOAD_BYTES:
            return target
        _logger.info(
            "[lipsync] reference %s is %d bytes — transcoding to %s",
            source.name, source.stat().st_size, target.name,
        )
        try:
            subprocess.run(
                [
                    "ffmpeg", "-y", "-i", str(source),
                    "-vf",
                    "scale=1920:1920:force_original_aspect_ratio=decrease,"
                    "pad=ceil(iw/2)*2:ceil(ih/2)*2",
                    "-r", "30",
                    "-t", str(_LIPSYNC_REF_MAX_SECONDS),
                    "-c:v", "libx264", "-preset", "medium", "-crf", "22",
                    "-maxrate", "4000k", "-bufsize", "6000k",
                    "-c:a", "aac", "-b:a", "128k",
                    "-movflags", "+faststart",
                    "-hide_banner", "-loglevel", "error",
                    str(target),
                ],
                check=True, capture_output=True, timeout=300,
            )
        except FileNotFoundError:
            _logger.warning("[lipsync] ffmpeg not on PATH — cannot auto-shrink reference")
            return None
        except subprocess.CalledProcessError as exc:
            _logger.warning(
                "[lipsync] ffmpeg shrink failed: %s",
                exc.stderr.decode("utf-8", errors="replace")[:500] if exc.stderr else exc,
            )
            return None
        except subprocess.TimeoutExpired:
            _logger.warning("[lipsync] ffmpeg shrink timed out after 180s")
            return None
        if target.is_file():
            _logger.info(
                "[lipsync] transcode complete: %s is %d bytes",
                target.name, target.stat().st_size,
            )
            return target
        return None


def _safe_text(resp: "requests.Response") -> str:
    try:
        return resp.text[:500]
    except Exception:  # noqa: BLE001
        return "(unreadable response body)"


def _mime_for(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in (".wav",):
        return "audio/wav"
    if ext in (".mp3",):
        return "audio/mpeg"
    if ext in (".m4a", ".aac"):
        return "audio/mp4"
    if ext in (".ogg",):
        return "audio/ogg"
    if ext in (".mov", ".qt"):
        return "video/quicktime"
    if ext in (".webm",):
        return "video/webm"
    if ext in (".mp4",):
        return "video/mp4"
    # Fallback — let stdlib guess
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed or "application/octet-stream"
