"""RunningHubPhotoAvatarService — 照片+音频 → 数字人口播,经 RunningHub 云 ComfyUI。

跑已发布的 WanVideo2.1 multitalk workflow:上传图(节点 180)+ 音(节点 6)→ 提交
workflow → 轮询 → 下载产物(节点 151)。实测验证见 ``scripts/runninghub_avatar_verify.py``
与记忆 [[xiaowen-digital-human-study]]。本服务把脚本里的血泪固化成可复用实现:

  • **API 并发=1**(开会员也是):errorCode 421「API 并发数已达上限」= 账号唯一槽
    被占。提交失败要按间隔重试抢槽。``usePersonalQueue`` true/false 都吃这限制。
  • **杀本地进程不停云端任务**!失败/超时/取消时必须显式 cancel,否则它继续跑、
    占槽、持续计费。cancel 端点是 v1 风格:``POST /task/openapi/cancel``,apiKey 放
    body(**不是** Bearer),成功回 ``{code:0}``。
  • **query 响应是扁平的**:``/openapi/v2/query`` 成功体 ``status/results/usage`` 在
    **顶层**,不裹 ``data``(只有 run 提交才裹)。
  • **成本**可从 query 的 ``usage.consumeCoins`` 精确读到(RH币),settle 对账用。

Key handling: ``api_key`` 构造时传入,NEVER serialized/logged/written to disk。
"""

from __future__ import annotations

import json
import logging
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, cast

from services._proxy_bypass import DIRECT_OPENER, direct_download_to_file
from services._runninghub_shared import is_gpu_oom_failure, open_direct_with_retry
from services.photo_avatar_service.photo_avatar_service import (
    PhotoAvatarError,
    PhotoAvatarResult,
    PhotoAvatarService,
)

_logger = logging.getLogger(__name__)

_BASE = "https://www.runninghub.cn"
# 已发布的数字人 workflow(WanVideo2.1 multitalk)。image 节点 180、audio 节点 6、
# 输出 mp4 在节点 151。换 workflow / 节点号只改这几个常量。
_AVATAR_WORKFLOW_ID = "2001277763602575362"
_IMAGE_NODE_ID = "180"
_AUDIO_NODE_ID = "6"

_POLL_SEC = 5.0
# 单任务最长等待。WanVideo2.1 multitalk 是重型 workflow,正常单人 ~15-25min,但 RunningHub
# 服务端负载高时会更久。30min 偏紧(实测 driving 阶段会卡到超时失败),放宽到 50min 给足余量
# (排队 + 生成)。任务真挂时 RunningHub query 会回 FAIL/ERROR 提前中止,不会干等满。
_DEADLINE_SEC = 3000.0
_QUEUE_RETRY_SEC = 30.0         # 421 队列满,每 30s 重试抢槽
_QUEUE_MAX_RETRIES = 30
# 云端 GPU 显存溢出(805 + torch.OutOfMemoryError,平台机器抽签问题)→ 自动重试次数。
# 重试一律升级 instanceType="plus"(48G 显存)从根上消除 OOM;其余 805 不重试。
_OOM_MAX_RETRIES = 2
# 轮询期连续网络失败容忍次数:云端任务在正常跑,本地一次 SSL 抖动不该 cancel 掉它。
# 每次查询自身已带 3 连发重试;连续 8 次(≈几分钟断网)仍不通才放弃。
_POLL_NET_MAX_CONSECUTIVE = 8


class RunningHubPhotoAvatarService(PhotoAvatarService):
    def __init__(
        self,
        *,
        api_key: str,
        workflow_id: str = _AVATAR_WORKFLOW_ID,
        image_node_id: str = _IMAGE_NODE_ID,
        audio_node_id: str = _AUDIO_NODE_ID,
        use_personal_queue: bool = False,
    ) -> None:
        self._key = api_key.strip()
        self._workflow_id = workflow_id
        self._image_node = image_node_id
        self._audio_node = audio_node_id
        self._use_personal_queue = use_personal_queue
        self._poll_sec = _POLL_SEC  # 实例级,便于测试调 0

    def is_configured(self) -> bool:
        return bool(self._key)

    # ── HTTP 原语 ──────────────────────────────────────────────────────────
    def _req(
        self, method: str, path: str, *, json_body: Any = None,
        raw: bytes | None = None, headers: dict[str, str] | None = None,
        bearer: bool = True, timeout: float = 120.0,
    ) -> dict[str, Any]:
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
            # 瞬态网络错误(SSL EOF/连接重置/超时)自带 3 连发重试 —— 单发裸调会让
            # 一次线路抖动干掉跑了几十分钟的云端任务(用户实测)。
            return json.loads(open_direct_with_retry(
                req, timeout=timeout, opener=DIRECT_OPENER).decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")[:300]
            raise PhotoAvatarError(f"RunningHub HTTP {exc.code}: {body}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise PhotoAvatarError(f"RunningHub 网络错误: {exc}") from exc

    def _upload(self, path: Path) -> str:
        """multipart 上传 → 返回服务端 fileName(workflow 引用它)。"""
        boundary = uuid.uuid4().hex
        body = bytearray()
        body += f"--{boundary}\r\n".encode()
        body += f'Content-Disposition: form-data; name="file"; filename="{path.name}"\r\n'.encode()
        body += b"Content-Type: application/octet-stream\r\n\r\n"
        body += path.read_bytes()
        body += f"\r\n--{boundary}--\r\n".encode()
        res = self._req(
            "POST", "/openapi/v2/media/upload/binary", raw=bytes(body),
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        data: dict[str, Any] = res.get("data") or {}
        fn = data.get("fileName") or data.get("download_url")
        if not fn:
            raise PhotoAvatarError(f"上传失败: {json.dumps(res, ensure_ascii=False)[:300]}")
        return str(fn)

    def _cancel(self, task_id: str) -> None:
        """取消云端任务(止损 + 释放并发槽)。v1 端点,apiKey 放 body。best-effort。"""
        if not task_id:
            return
        try:
            self._req(
                "POST", "/task/openapi/cancel", bearer=False,
                json_body={"apiKey": self._key, "taskId": task_id}, timeout=30.0,
            )
        except PhotoAvatarError:
            _logger.warning("[photo_avatar] 取消任务 %s 失败(可能已结束)", task_id)

    # ── 主流程 ─────────────────────────────────────────────────────────────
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
            raise PhotoAvatarError("RunningHub api_key 未配置")
        if not photo_path.is_file():
            raise FileNotFoundError(f"photo missing: {photo_path}")
        if not audio_path.is_file():
            raise FileNotFoundError(f"audio missing: {audio_path}")
        out_dir.mkdir(parents=True, exist_ok=True)

        img_fn = self._upload(photo_path)
        aud_fn = self._upload(audio_path)
        node_info = [
            {"nodeId": self._image_node, "fieldName": "image", "fieldValue": img_fn},
            {"nodeId": self._audio_node, "fieldName": "audio", "fieldValue": aud_fn},
        ]
        # 云端 GPU 显存溢出自动重试:默认档跑 24G 共享卡,同机负载高时 WanVideoSampler
        # 偶发 torch.OutOfMemoryError(805,与输入无关)。检测到 OOM → 换 48G plus 机型
        # 重新提交(已上传的图/音直接复用,不重传)。其余失败保持原样直接抛。
        for attempt in range(_OOM_MAX_RETRIES + 1):
            instance_type = "default" if attempt == 0 else "plus"
            task_id = self._submit_with_queue_retry(node_info, instance_type=instance_type)
            try:
                return self._poll_and_download(
                    task_id, out_dir, basename, audio_duration_ms,
                )
            except PhotoAvatarError as exc:
                # 任何失败 → 取消云端任务止损(FAILED 任务 cancel 是幂等 best-effort)。
                self._cancel(task_id)
                if attempt < _OOM_MAX_RETRIES and is_gpu_oom_failure(str(exc)):
                    _logger.warning(
                        "[photo_avatar] 云端 GPU 显存溢出(第 %d 次),换 48G plus 机型重试: %s",
                        attempt + 1, str(exc)[:160],
                    )
                    continue
                raise
            except BaseException:
                # 中断/取消等 → 取消云端任务(它不会因本进程退出而停)。
                self._cancel(task_id)
                raise
        raise PhotoAvatarError("生成失败:显存溢出重试用尽")  # pragma: no cover — 循环内必 return/raise

    def _submit_with_queue_retry(
        self, node_info: list[dict[str, Any]], *, instance_type: str = "default",
    ) -> str:
        """提交 workflow;遇 421 队列满每 30s 重试抢槽,最多 30 次。返回 taskId。

        ``instance_type="plus"`` = 48G 显存机型(OOM 重试用);若账号/工作流不支持
        plus 被拒,回落 default 再提交(至少保住一次普通重试)。"""
        for attempt in range(1, _QUEUE_MAX_RETRIES + 1):
            run = self._req(
                "POST", f"/openapi/v2/run/workflow/{self._workflow_id}",
                json_body={
                    "addMetadata": True, "nodeInfoList": node_info,
                    "instanceType": instance_type,
                    "usePersonalQueue": self._use_personal_queue,
                },
            )
            data: dict[str, Any] = run.get("data") or {}
            task_id = str(data.get("taskId") or run.get("taskId") or "")
            if task_id:
                return task_id
            code = str(run.get("errorCode") or "")
            msg = str(run.get("errorMessage") or run.get("msg") or "")
            if code == "421" or "queue limit" in msg or "并发" in msg:
                _logger.info(
                    "[photo_avatar] 队列满(第 %d/%d 次),%ds 后重试",
                    attempt, _QUEUE_MAX_RETRIES, int(_QUEUE_RETRY_SEC),
                )
                time.sleep(_QUEUE_RETRY_SEC)
                continue
            if instance_type != "default":
                _logger.warning(
                    "[photo_avatar] plus 机型提交被拒(%s),回落 default 档重试", msg[:120])
                return self._submit_with_queue_retry(node_info, instance_type="default")
            raise PhotoAvatarError(f"提交失败: {json.dumps(run, ensure_ascii=False)[:300]}")
        raise PhotoAvatarError("队列持续满,重试用尽仍拿不到槽位")

    def _poll_and_download(
        self, task_id: str, out_dir: Path, basename: str,
        audio_duration_ms: int | None,
    ) -> PhotoAvatarResult:
        deadline = time.monotonic() + _DEADLINE_SEC
        result_url = ""
        consume_coins: int | None = None
        net_fails = 0
        while time.monotonic() < deadline:
            time.sleep(self._poll_sec)
            try:
                q = self._req("POST", "/openapi/v2/query", json_body={"taskId": task_id})
            except PhotoAvatarError as exc:
                # 轮询期网络瞬断 ≠ 任务失败:云端任务还在跑,放弃会 cancel 掉它整侧报废。
                # 连续多次(每次已含 3 连发)仍不通才判死;HTTP 语义错误(taskId 无效等)直接抛。
                if "网络错误" not in str(exc):
                    raise
                net_fails += 1
                if net_fails >= _POLL_NET_MAX_CONSECUTIVE:
                    raise
                _logger.warning("[photo_avatar] 轮询网络瞬断(连续 %d/%d),继续等云端任务: %s",
                                net_fails, _POLL_NET_MAX_CONSECUTIVE, str(exc)[:120])
                continue
            net_fails = 0
            # query 成功体扁平(status/results/usage 在顶层),兼容裹 data 的形态。
            data: dict[str, Any] = q if (q.get("status") or q.get("results")) else (q.get("data") or {})
            status = str(data.get("status") or data.get("taskStatus") or "").upper()
            if "SUCCESS" in status:
                usage: dict[str, Any] = data.get("usage") or {}
                raw_coins = usage.get("consumeCoins")
                try:
                    consume_coins = int(raw_coins) if raw_coins else None
                except (TypeError, ValueError):
                    consume_coins = None
                result_url = _pick_video_url(data.get("results") or data.get("outputs") or [])
                break
            if "FAIL" in status or "ERROR" in status:
                raise PhotoAvatarError(
                    f"生成失败: {json.dumps(data, ensure_ascii=False)[:300]}")
        if not result_url:
            raise PhotoAvatarError(f"{int(_DEADLINE_SEC / 60)}min 内未拿到结果(超时)")

        # 成片 URL 先落 sidecar:万一下载彻底失败,重试可只重下载、不重新生成/扣费
        # (dual _BilledDriver 认这个缓存;与 wavespeed/omnihuman 服务同约定)。
        try:
            (out_dir / f"{basename}.video_url").write_text(result_url, encoding="utf-8")
        except OSError:
            pass
        target = out_dir / f"{basename}.mp4"
        try:
            # 生成已成功、只剩取回 —— 下载瞬断自动重试,别让最后一步毁掉整次生成。
            direct_download_to_file(result_url, target, retries=3, timeout=300)
        except Exception as exc:  # noqa: BLE001 — 重试用尽,统一转业务错误
            raise PhotoAvatarError(f"下载产物失败: {exc}") from exc
        duration_ms = audio_duration_ms or 0
        return PhotoAvatarResult(
            output_path=str(target.resolve()),
            duration_ms=duration_ms,
            provider_job_id=task_id,
            consume_coins=consume_coins,
        )


def _pick_video_url(outs: object) -> str:
    """从 results 数组里挑视频 url(优先 .mp4/.webm/.mov,否则取第一个的 url)。"""
    items = cast("list[Any]", outs) if isinstance(outs, list) else []
    urls: list[str] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        o = cast("dict[str, Any]", raw)
        u = o.get("url") or o.get("fileUrl")
        if isinstance(u, str) and u:
            urls.append(u)
    for u in urls:
        if any(u.lower().split("?")[0].endswith(e) for e in (".mp4", ".webm", ".mov")):
            return u
    return urls[0] if urls else ""
