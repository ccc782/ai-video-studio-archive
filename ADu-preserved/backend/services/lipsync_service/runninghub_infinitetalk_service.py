"""RunningHubInfiniteTalkService — 视频驱动对口型 via RunningHub InfiniteTalk。

实现与 ViduLipsyncService 相同的 ``LipsyncService`` 协议(音频 + 参考视频 → 驱动后
视频),但走 **RunningHub InfiniteTalk**(WanVideo2.1 + MultiTalk 视频驱动版):保留真实
footage、只重驱动嘴。是 Vidu 之外的第 3 个 lipsync provider —— RunningHub 有会员额度时
即可用(Vidu 没额度时的替代),双人口播主路也用它(逐轮驱动说话方)。

节点契约(免费查 `POST /api/openapi/getJsonApiFormat {workflowId}` 得,见
``scripts/runninghub_infinitetalk_verify.py``):
  • workflow `1967963475878248449`(KJ InfiniteTalk_Video)
  • 228 VHS_LoadVideo(video) / 125 LoadAudio(audio) / 159 AudioCrop(start/end_time)
  • 241 positive_prompt / 245 INTConstant 宽 / 246 INTConstant 高
本服务按**输入视频画幅自动**设 245/246(横屏 832×480 / 竖屏 480×832),无需调用方关心。

实测:30 RH币≈¥0.12 / 146s(比 Vidu 便宜、比 photo_avatar 快)。key 构造时传入,
NEVER serialized/logged。
"""

from __future__ import annotations

import json
import logging
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, cast

from services._proxy_bypass import DIRECT_OPENER, direct_download_to_file
from services._runninghub_shared import is_gpu_oom_failure, open_direct_with_retry
from services.lipsync_service.lipsync_service import (
    LipsyncError,
    LipsyncQuality,
    LipsyncResult,
)

_logger = logging.getLogger(__name__)

_BASE = "https://www.runninghub.cn"
_WORKFLOW_ID = "1967963475878248449"
_VIDEO_NODE = "228"
_AUDIO_NODE = "125"
_AUDIOCROP_NODE = "159"
_PROMPT_NODE = "241"
_WIDTH_NODE = "245"
_HEIGHT_NODE = "246"
_POLL_SEC = 8.0
_DEADLINE_SEC = 2400.0
_QUEUE_RETRY_SEC = 30.0
_QUEUE_MAX_RETRIES = 30
# 云端 GPU 显存溢出(805 + torch.OutOfMemoryError,平台机器抽签)→ 自动重试次数,
# 重试升级 instanceType="plus"(48G 显存)。与 photo_avatar 服务口径一致。
_OOM_MAX_RETRIES = 2
# 轮询期连续网络失败容忍(每次查询自带 3 连发);与 photo_avatar 服务口径一致。
_POLL_NET_MAX_CONSECUTIVE = 8


class RunningHubInfiniteTalkService:
    """RunningHub InfiniteTalk 视频驱动对口型(实现 LipsyncService 协议)。"""

    def __init__(self, *, api_key: str | None, default_prompt: str = "A person talking to the camera") -> None:
        self._key = (api_key or "").strip()
        self._default_prompt = default_prompt
        self._poll_sec = _POLL_SEC  # 实例级,便于测试调 0

    def is_configured(self) -> bool:
        return bool(self._key)

    def prepare(self, on_progress: "object | None" = None) -> None:
        del on_progress
        return None

    # ── HTTP 原语 ──────────────────────────────────────────────────────────
    def _req(self, method: str, path: str, *, json_body: Any = None,
             raw: bytes | None = None, headers: dict[str, str] | None = None,
             bearer: bool = True, timeout: float = 120.0) -> dict[str, Any]:
        h = {"Accept": "application/json", **(headers or {})}
        if bearer:
            h["Authorization"] = f"Bearer {self._key}"
        data: bytes | None = None
        if json_body is not None:
            data = json.dumps(json_body).encode("utf-8")
            h["Content-Type"] = "application/json"
        elif raw is not None:
            data = raw
        req = urllib.request.Request(f"{_BASE}{path}", data=data, headers=h, method=method)  # noqa: S310  CN 站强制直连
        try:
            # 瞬态网络错误(SSL EOF/连接重置/超时)自带 3 连发重试,与 photo_avatar 同约定。
            return json.loads(open_direct_with_retry(
                req, timeout=timeout, opener=DIRECT_OPENER).decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise LipsyncError(f"RunningHub HTTP {exc.code}: {exc.read().decode('utf-8','replace')[:200]}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise LipsyncError(f"RunningHub 网络错误: {exc}") from exc

    def _upload(self, path: Path) -> str:
        boundary = uuid.uuid4().hex
        body = bytearray()
        body += f"--{boundary}\r\n".encode()
        body += f'Content-Disposition: form-data; name="file"; filename="{path.name}"\r\n'.encode()
        body += b"Content-Type: application/octet-stream\r\n\r\n"
        body += path.read_bytes()
        body += f"\r\n--{boundary}--\r\n".encode()
        res = self._req("POST", "/openapi/v2/media/upload/binary", raw=bytes(body),
                        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
        data: dict[str, Any] = res.get("data") or {}
        fn = data.get("fileName")
        if not fn:
            raise LipsyncError(f"上传失败: {json.dumps(res, ensure_ascii=False)[:200]}")
        return str(fn)

    def _cancel(self, task_id: str) -> None:
        if not task_id:
            return
        try:
            self._req("POST", "/task/openapi/cancel", bearer=False,
                      json_body={"apiKey": self._key, "taskId": task_id}, timeout=30.0)
        except LipsyncError:
            _logger.warning("[infinitetalk] 取消任务 %s 失败", task_id)

    # ── LipsyncService.generate ────────────────────────────────────────────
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
        del quality  # InfiniteTalk 无 tier 旋钮
        if not self._key:
            raise LipsyncError("RunningHub api_key 未配置")
        if not audio_path.is_file():
            raise LipsyncError(f"audio missing: {audio_path}")
        if not reference_video_path.is_file():
            raise LipsyncError(f"reference video missing: {reference_video_path}")
        out_dir.mkdir(parents=True, exist_ok=True)

        w, h = _landscape_or_portrait(reference_video_path)
        vid_fn = self._upload(reference_video_path)
        aud_fn = self._upload(audio_path)
        node_info = [
            {"nodeId": _VIDEO_NODE, "fieldName": "video", "fieldValue": vid_fn},
            {"nodeId": _AUDIO_NODE, "fieldName": "audio", "fieldValue": aud_fn},
            {"nodeId": _AUDIOCROP_NODE, "fieldName": "start_time", "fieldValue": "0:00"},
            {"nodeId": _AUDIOCROP_NODE, "fieldName": "end_time", "fieldValue": "0:30"},
            {"nodeId": _PROMPT_NODE, "fieldName": "positive_prompt", "fieldValue": self._default_prompt},
            {"nodeId": _WIDTH_NODE, "fieldName": "value", "fieldValue": w},
            {"nodeId": _HEIGHT_NODE, "fieldName": "value", "fieldValue": h},
        ]
        # 云端 GPU 显存溢出自动重试:默认档 24G 共享卡偶发 WanVideoSampler OOM(805,
        # 与输入无关)→ 换 48G plus 机型重新提交(上传物复用)。其余失败直接抛。
        url = ""
        task_id = ""
        for attempt in range(_OOM_MAX_RETRIES + 1):
            instance_type = "default" if attempt == 0 else "plus"
            task_id = self._submit_with_retry(node_info, instance_type=instance_type)
            try:
                url = self._poll(task_id)
                break
            except LipsyncError as exc:
                self._cancel(task_id)
                if attempt < _OOM_MAX_RETRIES and is_gpu_oom_failure(str(exc)):
                    _logger.warning(
                        "[infinitetalk] 云端 GPU 显存溢出(第 %d 次),换 48G plus 机型重试: %s",
                        attempt + 1, str(exc)[:160],
                    )
                    continue
                raise
            except BaseException:
                self._cancel(task_id)
                raise
        target = out_dir / f"{basename}.mp4"
        try:
            # 生成已成功、只剩取回 —— 下载瞬断自动重试。
            direct_download_to_file(url, target, retries=3, timeout=300)
        except Exception as exc:  # noqa: BLE001 — 重试用尽,统一转业务错误
            raise LipsyncError(f"下载产物失败: {exc}") from exc
        return LipsyncResult(
            output_path=str(target.resolve()),
            duration_ms=audio_duration_ms or 0,
            provider_job_id=task_id,
        )

    def _submit_with_retry(self, node_info: list[dict[str, Any]], *, instance_type: str = "default") -> str:
        """提交 workflow;421 队列满重试抢槽。``instance_type="plus"`` = 48G 显存机型
        (OOM 重试用);plus 被拒 → 回落 default 再提交。"""
        for attempt in range(1, _QUEUE_MAX_RETRIES + 1):
            run = self._req("POST", f"/openapi/v2/run/workflow/{_WORKFLOW_ID}",
                            json_body={"addMetadata": True, "nodeInfoList": node_info,
                                       "instanceType": instance_type, "usePersonalQueue": True})
            data: dict[str, Any] = run.get("data") or {}
            task_id = str(data.get("taskId") or run.get("taskId") or "")
            if task_id:
                return task_id
            code = str(run.get("errorCode") or "")
            msg = str(run.get("errorMessage") or run.get("msg") or "")
            if code == "421" or "queue limit" in msg or "并发" in msg:
                _logger.info("[infinitetalk] 队列满 %d/%d,%ds 重试", attempt, _QUEUE_MAX_RETRIES, int(_QUEUE_RETRY_SEC))
                time.sleep(_QUEUE_RETRY_SEC)
                continue
            if instance_type != "default":
                _logger.warning("[infinitetalk] plus 机型提交被拒(%s),回落 default 档重试", msg[:120])
                return self._submit_with_retry(node_info, instance_type="default")
            raise LipsyncError(f"提交失败: {json.dumps(run, ensure_ascii=False)[:200]}")
        raise LipsyncError("队列持续满,重试用尽")

    def _poll(self, task_id: str) -> str:
        deadline = time.monotonic() + _DEADLINE_SEC
        net_fails = 0
        while time.monotonic() < deadline:
            time.sleep(self._poll_sec)
            try:
                q = self._req("POST", "/openapi/v2/query", json_body={"taskId": task_id})
            except LipsyncError as exc:
                # 轮询期网络瞬断 ≠ 任务失败:放弃会 cancel 掉还在跑的云端任务。
                if "网络错误" not in str(exc):
                    raise
                net_fails += 1
                if net_fails >= _POLL_NET_MAX_CONSECUTIVE:
                    raise
                _logger.warning("[infinitetalk] 轮询网络瞬断(连续 %d/%d),继续等云端任务: %s",
                                net_fails, _POLL_NET_MAX_CONSECUTIVE, str(exc)[:120])
                continue
            net_fails = 0
            data: dict[str, Any] = q if (q.get("status") or q.get("results")) else (q.get("data") or {})
            status = str(data.get("status") or "").upper()
            if "SUCCESS" in status:
                outs_raw = cast("list[Any]", data.get("results") or [])
                outs = [cast("dict[str, Any]", o) for o in outs_raw if isinstance(o, dict)]
                for o in outs:
                    u = str(o.get("url") or "")
                    if u.lower().split("?")[0].endswith((".mp4", ".webm", ".mov")):
                        return u
                if outs:
                    return str(outs[0].get("url", ""))
                raise LipsyncError("成功但无产物 url")
            if "FAIL" in status or "ERROR" in status:
                raise LipsyncError(f"生成失败: {json.dumps(data, ensure_ascii=False)[:200]}")
        raise LipsyncError(f"{int(_DEADLINE_SEC/60)}min 超时")


def _landscape_or_portrait(video: Path) -> tuple[int, int]:
    """按输入视频画幅返回 (width, height):横屏 832×480 / 竖屏 480×832(均可被 16 整除,
    InfiniteTalk 480p 档)。探测失败默认竖屏。"""
    try:
        out = subprocess.check_output(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", str(video)],
            stderr=subprocess.DEVNULL, timeout=30,
        ).decode().strip()
        w_s, h_s = out.split("x")[:2]
        return (832, 480) if int(w_s) >= int(h_s) else (480, 832)
    except Exception:
        return (480, 832)
