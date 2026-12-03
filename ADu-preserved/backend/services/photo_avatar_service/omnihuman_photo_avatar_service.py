"""OmniHumanPhotoAvatarService — 照片+音频 → 数字人口播,经**火山引擎 OmniHuman1.5**。

国内直连无代理 + 中文口型强。**鉴权 = 火山 AK/SK 的 V4 HMAC-SHA256 签名**(智能视觉服务/CV,
非方舟 Ark 的单 API Key —— 是两套独立密钥体系)。契约按官方文档(docs/85621/1829013 +
公共参数 docs/6369/67268,2025-05 版)逐字实现:

  • Endpoint ``https://visual.volcengineapi.com/?Action=<A>&Version=2022-08-31``,POST JSON。
  • 鉴权:Header ``Authorization: HMAC-SHA256 Credential={AK}/{YYYYMMDD}/cn-north-1/cv/request,
    SignedHeaders=content-type;host;x-content-sha256;x-date, Signature={sig}`` + ``X-Date`` + ``X-Content-Sha256``。
  • 提交:``CVSubmitTask`` body ``{req_key, image_url, audio_url, mask_url?, prompt?, output_resolution?,
    pe_fast_mode?}`` → ``data.task_id``(code==10000 才有)。
  • 查询:``CVGetResult`` body ``{req_key, task_id}`` → ``data.status∈{processing,in_queue,generating,
    done,not_found,expired}``,完成(code==10000 且 status==done)``data.video_url``(有效期 1h)。
  • req_key 固定 ``jimeng_realman_avatar_picture_omni_v15``。mask **可选**(单主体免检测,直接提交)。
  • ⚠️ 音频 **<60s**(建议 ≤15s,超 15s 效果劣化)。

输入要公网 URL → 先经 ``_public_upload``。火山国内站 → ``direct_requests_post`` 直连绕代理。
密钥 NEVER serialized/logged(日志只打 AK 前 6 位)。
"""
from __future__ import annotations

import hashlib
import hmac as hmac_module
import json
import logging
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, cast

import requests

from services._proxy_bypass import direct_download_to_file, direct_requests_post
from services._public_upload import PublicUploadError, upload_to_public_url
from services.photo_avatar_service.photo_avatar_service import (
    PhotoAvatarError,
    PhotoAvatarResult,
    PhotoAvatarService,
)

_logger = logging.getLogger(__name__)

_HOST = "visual.volcengineapi.com"
_REGION = "cn-north-1"
_SERVICE = "cv"
_VERSION = "2022-08-31"
_REQ_KEY = "jimeng_realman_avatar_picture_omni_v15"
_POLL_SEC = 4.0
_DEADLINE_SEC = 600.0  # OmniHuman 分钟级;给足排队+生成余量


class OmniHumanPhotoAvatarService(PhotoAvatarService):
    def __init__(self, *, access_key: str, secret_key: str, fast: bool = False) -> None:
        self._ak = access_key.strip()
        self._sk = secret_key.strip()
        # fast=True → 720p + pe_fast_mode(更快、效果略降);否则 1080p。
        self._fast = fast

    def is_configured(self) -> bool:
        return bool(self._ak and self._sk)

    # ── 火山 V4 HMAC-SHA256 签名 POST(国内直连绕代理)──────────────────────
    def _signed_post(self, action: str, body: dict[str, Any]) -> dict[str, Any]:
        canonical_qs = urllib.parse.urlencode(sorted(
            {"Action": action, "Version": _VERSION}.items()))
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        payload_hash = hashlib.sha256(payload).hexdigest()
        signed_headers = "content-type;host;x-content-sha256;x-date"
        url = f"https://{_HOST}/?{canonical_qs}"

        def _h(key: bytes, msg: str) -> bytes:
            return hmac_module.new(key, msg.encode("utf-8"), hashlib.sha256).digest()

        # 50430 = API 并发上限(火山账号同时只允许 N 个任务/请求;双人两侧会撞)。遇到就退避
        # 重试,最多 ~3 分钟(等前一个任务腾出并发名额)。签名按 X-Date 每次重算。
        deadline = time.monotonic() + 180.0
        attempt = 0
        while True:
            attempt += 1
            now = datetime.now(timezone.utc)
            date_stamp = now.strftime("%Y%m%d")
            amz_date = now.strftime("%Y%m%dT%H%M%SZ")
            canonical_headers = (
                f"content-type:application/json\nhost:{_HOST}\n"
                f"x-content-sha256:{payload_hash}\nx-date:{amz_date}\n")
            canonical_request = "\n".join([
                "POST", "/", canonical_qs, canonical_headers, signed_headers, payload_hash])
            credential_scope = f"{date_stamp}/{_REGION}/{_SERVICE}/request"
            string_to_sign = "\n".join([
                "HMAC-SHA256", amz_date, credential_scope,
                hashlib.sha256(canonical_request.encode("utf-8")).hexdigest()])
            k = _h(self._sk.encode("utf-8"), date_stamp)
            k = _h(_h(k, _REGION), _SERVICE)
            signing_key = _h(k, "request")
            signature = hmac_module.new(
                signing_key, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()
            headers = {
                "Content-Type": "application/json", "Host": _HOST,
                "X-Date": amz_date, "X-Content-Sha256": payload_hash,
                "Authorization": (f"HMAC-SHA256 Credential={self._ak}/{credential_scope}, "
                                  f"SignedHeaders={signed_headers}, Signature={signature}"),
            }
            _logger.info("[omnihuman] %s AK=%s… body=%dB", action, self._ak[:6], len(payload))
            try:
                r = direct_requests_post(url, headers=headers, data=payload, timeout=120)
            except requests.RequestException as exc:
                # 网络/SSL 瞬断 → 退避重试(海外/CN 线路偶发 UNEXPECTED_EOF)。
                if time.monotonic() < deadline:
                    _logger.warning("[omnihuman] %s 网络瞬断(%s),重试…", action, str(exc)[:100])
                    time.sleep(min(10.0, 3.0 * attempt))
                    continue
                raise PhotoAvatarError(f"OmniHuman {action} 网络错误: {exc}") from exc
            try:
                result = cast("dict[str, Any]", r.json())
            except ValueError:
                raise PhotoAvatarError(f"OmniHuman HTTP {r.status_code}: {r.text[:300]}") from None
            code = result.get("code")
            if code == 10000:
                return result
            if code == 50430 and time.monotonic() < deadline:
                wait = min(15.0, 4.0 * attempt)
                _logger.info("[omnihuman] %s 撞并发上限 50430,%.0fs 后重试(第%d次)", action, wait, attempt)
                time.sleep(wait)
                continue
            msg = str(result.get("message") or "")
            # 内容风控类(音频/文案审核没过)→ 给人话提示,告诉用户怎么改。
            if code in (50413, 50514) or "Risk Not Pass" in msg:
                what = "音频(配音内容)" if (code == 50514 or "Audio" in msg) else "文案(台词内容)"
                raise PhotoAvatarError(
                    f"火山内容审核未通过:{what}被风控拦了(code={code})。这段台词看着没问题的话,"
                    f"多半是①风控误判(可重试)②或克隆音色被当合成音频拦——可换个非克隆音色试,"
                    f"或微调台词措辞再重试。原始信息:{msg}")
            raise PhotoAvatarError(
                f"OmniHuman {action} 失败 code={code}: {msg or str(result)[:200]}")

    def generate(
        self,
        *,
        photo_path: Path,
        audio_path: Path,
        out_dir: Path,
        basename: str,
        audio_duration_ms: int | None = None,
    ) -> PhotoAvatarResult:
        if not (self._ak and self._sk):
            raise PhotoAvatarError("OmniHuman AK/SK 未配置(火山智能视觉 Access Key + Secret Key)")
        if not photo_path.is_file():
            raise FileNotFoundError(f"photo missing: {photo_path}")
        if not audio_path.is_file():
            raise FileNotFoundError(f"audio missing: {audio_path}")
        out_dir.mkdir(parents=True, exist_ok=True)

        # ① 本地图/音 → 公网 URL(火山只收 URL)
        try:
            image_url = upload_to_public_url(photo_path)
            audio_url = upload_to_public_url(audio_path)
        except PublicUploadError as exc:
            raise PhotoAvatarError(f"OmniHuman 输入上传失败: {exc}") from exc

        # ② 提交任务(单主体免 mask 检测,直接提交;mask 可选)
        submit_body: dict[str, Any] = {
            "req_key": _REQ_KEY, "image_url": image_url, "audio_url": audio_url,
            "output_resolution": 720 if self._fast else 1080,
            "pe_fast_mode": bool(self._fast),
        }
        sresp = self._signed_post("CVSubmitTask", submit_body)
        task_id = str(cast("dict[str, Any]", sresp.get("data") or {}).get("task_id") or "")
        if not task_id:
            raise PhotoAvatarError(f"OmniHuman 提交无 task_id: {str(sresp)[:300]}")

        # ③ 轮询到 done(瞬断重试,API 错误直接抛)
        video_url = ""
        deadline = time.monotonic() + _DEADLINE_SEC
        while time.monotonic() < deadline:
            time.sleep(_POLL_SEC)
            try:
                qresp = self._signed_post("CVGetResult", {"req_key": _REQ_KEY, "task_id": task_id})
            except requests.RequestException:
                continue  # 网络瞬断,下次轮询再试
            qdata = cast("dict[str, Any]", qresp.get("data") or {})
            status = str(qdata.get("status") or "").lower()
            if status == "done":
                video_url = str(qdata.get("video_url") or "")
                break
            if status in ("expired", "not_found"):
                raise PhotoAvatarError(f"OmniHuman 任务 {status} —— 请重试")
        if not video_url:
            raise PhotoAvatarError(f"{int(_DEADLINE_SEC / 60)}min 内未拿到结果(超时)")

        # 缓存远程成片 URL:生成已成功,下载瞬断时「重试」只重下载、不重新生成(driver 先查)。
        # 火山 video_url 有效期 1h,过期则 driver 落回重生。
        try:
            (out_dir / f"{basename}.video_url").write_text(video_url, encoding="utf-8")
        except OSError:
            pass
        # ④ 下载产物(直连 + 瞬断重试)
        target = out_dir / f"{basename}.mp4"
        try:
            direct_download_to_file(video_url, target, retries=3, timeout=300)
        except Exception as exc:  # noqa: BLE001
            raise PhotoAvatarError(f"OmniHuman 下载产物失败(重试3次): {exc}") from exc

        return PhotoAvatarResult(
            output_path=str(target),
            duration_ms=int(audio_duration_ms or 0),
            provider_job_id=task_id or None,
            consume_coins=None,
        )
