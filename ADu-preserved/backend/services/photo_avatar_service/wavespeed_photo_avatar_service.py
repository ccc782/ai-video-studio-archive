"""WaveSpeedPhotoAvatarService — 照片+音频 → 数字人口播,经 WaveSpeedAI。

跑**和 RunningHub 同款模型**(InfiniteTalk / MultiTalk,即 WanVideo2.1+MultiTalk),但
WaveSpeed 是专业推理加速平台:端到端 ~2 分钟(InfiniteTalk ~113s / MultiTalk ~152s),
比 RunningHub 的 15-30min **快 8-15 倍**、无冷启动。是 RunningHub 太慢的快速替代。

契约(官方 docs-api,见 docs/TALKING_HEAD_PROVIDERS.md):
  • 提交 POST ``/api/v3/wavespeed-ai/{model}``,``Authorization: Bearer <key>``,body 传
    **公网 URL**(image/audio)+ resolution/seed → 返回 ``data.id`` + ``data.urls.get``
  • 轮询 GET ``data.urls.get``(或 ``/predictions/{id}/result``)→ ``data.status``
    ∈ {created,processing,completed,failed},完成时视频在 ``data.outputs[0]``

⚠️ 输入要**公网 URL**(非本地直传)→ 先经 ``_public_upload`` 上传到东京 VM 拿 URL。
✅ WaveSpeed 虽是海外平台,但**国内直连可达**(实测端到端 163s 出片,2026-06-28)。走
   ``direct_requests``(绕代理直连)—— backend 的 HTTPS_PROXY 指向的 v2ray 常关,走代理反而
   ProxyError(实测踩过)。见 [[cn_services_bypass_proxy]]。

Key handling: ``api_key`` 构造时传入,NEVER serialized/logged/written to disk。
"""
from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Any, cast

import requests

from services._proxy_bypass import (
    direct_download_to_file,
    direct_requests_get,
    direct_requests_post,
)
from services._public_upload import PublicUploadError, upload_to_public_url
from services.photo_avatar_service.photo_avatar_service import (
    PhotoAvatarError,
    PhotoAvatarResult,
    PhotoAvatarService,
)

_logger = logging.getLogger(__name__)

_BASE = "https://api.wavespeed.ai/api/v3"
_DEFAULT_MODEL = "wavespeed-ai/infinitetalk"  # 单人;多人对话可换 wavespeed-ai/multitalk
_POLL_SEC = 3.0
_DEADLINE_SEC = 900.0  # WaveSpeed 输出封顶 10min;给足排队+生成余量


class WaveSpeedPhotoAvatarService(PhotoAvatarService):
    def __init__(
        self,
        *,
        api_key: str,
        model: str = _DEFAULT_MODEL,
        resolution: str = "720p",   # 原 480p 输出偏糊;720p 清晰度明显更好(用户反馈模糊)
    ) -> None:
        self._key = api_key.strip()
        self._model = model
        self._resolution = resolution

    def is_configured(self) -> bool:
        return bool(self._key)

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self._key}", "Content-Type": "application/json"}

    def generate(
        self,
        *,
        photo_path: Path,
        audio_path: Path,
        out_dir: Path,
        basename: str,
        audio_duration_ms: int | None = None,
    ) -> PhotoAvatarResult:
        if not self._key:
            raise PhotoAvatarError("WaveSpeed api_key 未配置")
        if not photo_path.is_file():
            raise FileNotFoundError(f"photo missing: {photo_path}")
        if not audio_path.is_file():
            raise FileNotFoundError(f"audio missing: {audio_path}")
        out_dir.mkdir(parents=True, exist_ok=True)

        # ① 本地图/音 → 公网 URL(WaveSpeed 只收 URL)
        try:
            image_url = upload_to_public_url(photo_path)
            audio_url = upload_to_public_url(audio_path)
        except PublicUploadError as exc:
            raise PhotoAvatarError(f"WaveSpeed 输入上传失败: {exc}") from exc

        # ② 提交(国内直连可达,绕代理 — 见文件头)。海外线路 SSL 偶发被重置(UNEXPECTED_EOF),
        # **瞬断重试 3 次**(提交失败=连接没成,重试不会双重计费)。
        submit_body = {
            "image": image_url, "audio": audio_url,
            "resolution": self._resolution, "seed": -1,
        }
        sresp = None
        _last: Exception | None = None
        for _att in range(3):
            try:
                sresp = direct_requests_post(
                    f"{_BASE}/{self._model}", headers=self._headers(),
                    json=submit_body, timeout=120)
                break
            except requests.RequestException as exc:
                _last = exc
                _logger.warning("[wavespeed] 第%d次提交失败(%s),重试…", _att + 1, str(exc)[:120])
                time.sleep(2.0 * (_att + 1))
        if sresp is None:
            raise PhotoAvatarError(f"WaveSpeed 网络错误(提交,重试3次): {_last}") from _last
        if sresp.status_code >= 400:
            raise PhotoAvatarError(f"WaveSpeed HTTP {sresp.status_code}: {sresp.text[:300]}")
        sdata = cast("dict[str, Any]", cast("dict[str, Any]", sresp.json()).get("data") or {})
        job_id = str(sdata.get("id") or "")
        _urls = cast("dict[str, Any]", sdata.get("urls") or {})
        result_url = str(_urls.get("get") or "")
        if not result_url:
            if not job_id:
                raise PhotoAvatarError(f"WaveSpeed 提交无 id: {sresp.text[:300]}")
            result_url = f"{_BASE}/predictions/{job_id}/result"

        # ③ 轮询到 completed
        video_url = ""
        deadline = time.monotonic() + _DEADLINE_SEC
        while time.monotonic() < deadline:
            time.sleep(_POLL_SEC)
            try:
                qresp = direct_requests_get(result_url, headers=self._headers(), timeout=60)
            except requests.RequestException:
                continue  # 瞬断,下次轮询再试
            if qresp.status_code >= 400:
                continue
            qdata = cast("dict[str, Any]", cast("dict[str, Any]", qresp.json()).get("data") or {})
            status = str(qdata.get("status") or "").lower()
            if status == "completed":
                _outputs = cast("list[Any]", qdata.get("outputs") or [])
                video_url = str(_outputs[0]) if _outputs else ""
                break
            if status == "failed":
                raise PhotoAvatarError(
                    f"WaveSpeed 生成失败: {qdata.get('error') or qresp.text[:300]}")
        if not video_url:
            raise PhotoAvatarError(f"{int(_DEADLINE_SEC / 60)}min 内未拿到结果(超时)")

        # 缓存远程成片 URL:生成已成功(已扣费),下载瞬断时「重试」可**只重下载、不重新生成**
        # (driver 会先查这个 sidecar)。WaveSpeed 输出 URL 有效期较短,过期则 driver 落回重生。
        try:
            (out_dir / f"{basename}.video_url").write_text(video_url, encoding="utf-8")
        except OSError:
            pass
        # ④ 下载产物(直连 + 瞬断重试 —— 海外线路偶发 RemoteDisconnected,用户实测)
        target = out_dir / f"{basename}.mp4"
        try:
            direct_download_to_file(video_url, target, retries=3, timeout=300)
        except Exception as exc:  # noqa: BLE001
            raise PhotoAvatarError(f"WaveSpeed 下载产物失败(重试3次): {exc}") from exc

        return PhotoAvatarResult(
            output_path=str(target),
            duration_ms=int(audio_duration_ms or 0),
            provider_job_id=job_id or None,
            consume_coins=None,
        )
