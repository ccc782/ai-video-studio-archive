"""RunningHubVoiceCloneService — (文本 + 参考音频) → 克隆音色配音,经 RunningHub 云 ComfyUI。

跑已发布的 IndexTTS2 零样本克隆 workflow(``1965717630348886018``):上传参考音频 →
覆盖音色参考节点 + 文本节点 → 跑 workflow → 轮询 → 下载**中性**输出。实测验证见
本会话(记忆 [[account_bound_voice_profiles]])。把脚本里的血泪固化成可复用实现:

  • **两个 LoadAudio 必须都覆盖**:workflow 有音色参考(节点 13)+ 情绪参考(节点 5),
    只覆盖一个 → 另一个仍指向作者 demo 音频(API 任务里不存在)→ errorCode 805 失败。
    本服务把上传到的同一个 fileName 同时塞给 13 和 5。
  • **取中性输出**:workflow 一次出 4 个情绪变体(base/生气/情绪向量/emo_audio),
    必须按 ``nodeId == "14"``(节点 1 base 的 SaveAudio)取中性那条,否则随手抓第一个
    = 生气变体 = 听着"不像"。
  • **API 并发=1**:errorCode 421 队列满要按间隔重试抢槽(同 photo_avatar)。
  • **杀本地进程不停云端任务**:失败/超时/取消必须显式 cancel,否则继续跑、占槽、计费。
  • **成本**从 query 的 ``usage.consumeCoins`` 精确读(RH币),settle 对账用。
  • RunningHub 只返回音频,无字幕 → 本服务自己写一条整段 SRT 满足 TtsResult 同形契约。

Key handling: ``api_key`` 构造时传入,NEVER serialized/logged/written to disk。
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

from services._proxy_bypass import DIRECT_OPENER
from services.voice_clone_service.voice_clone_synth_service import (
    VoiceCloneSynthError,
    VoiceCloneSynthResult,
    VoiceCloneSynthService,
)

_logger = logging.getLogger(__name__)

_BASE = "https://www.runninghub.cn"
# 已发布的 IndexTTS2 零样本克隆 workflow。音色参考节点 13、情绪参考节点 5
# (都吃 field ``audio``)、文本节点 6(field ``prompt``)、中性输出 SaveAudio 节点 14
# (= IndexTTS2Run 节点 1 base)。换 workflow / 节点号只改这几个常量。
_CLONE_WORKFLOW_ID = "1965717630348886018"
_NODE_TONE_REF = "13"      # LoadAudio 音色参考
_NODE_EMO_REF = "5"        # LoadAudio 情绪参考(塞同一个参考音频,避开作者 demo → 805)
_NODE_PROMPT = "6"         # CR Prompt Text 文本
_NEUTRAL_NODE_ID = "14"    # SaveAudio of 节点 1(中性 base 变体)
_ANGRY_NODE_ID = "8"       # SaveAudio of 节点 2(生气变体)
# IndexTTS2 workflow 一次出 4 变体,只有 中性/生气 两条干净可用 → 情绪→输出节点映射。
_EMOTION_NODE = {"neutral": _NEUTRAL_NODE_ID, "angry": _ANGRY_NODE_ID}

_POLL_SEC = 5.0
_DEADLINE_SEC = 1200.0          # 单条克隆最长等 20min
_QUEUE_RETRY_SEC = 30.0
_QUEUE_MAX_RETRIES = 30


def _build_clone_node_info(*, ref_file_name: str, text: str) -> list[dict[str, Any]]:
    """构造 nodeInfoList。**音色参考(13)和情绪参考(5)必须都设成同一个上传文件**,
    否则未覆盖的那个 LoadAudio 指向作者 demo → errorCode 805。纯函数,可单测。"""
    return [
        {"nodeId": _NODE_TONE_REF, "fieldName": "audio", "fieldValue": ref_file_name},
        {"nodeId": _NODE_EMO_REF, "fieldName": "audio", "fieldValue": ref_file_name},
        {"nodeId": _NODE_PROMPT, "fieldName": "prompt", "fieldValue": text},
    ]


class RunningHubVoiceCloneService(VoiceCloneSynthService):
    def __init__(
        self,
        *,
        api_key: str,
        workflow_id: str = _CLONE_WORKFLOW_ID,
        use_personal_queue: bool = False,
    ) -> None:
        self._key = api_key.strip()
        self._workflow_id = workflow_id
        self._use_personal_queue = use_personal_queue

    def is_configured(self) -> bool:
        return bool(self._key)

    # ── HTTP 原语(同 RunningHubPhotoAvatarService) ───────────────────────────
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
        req = urllib.request.Request(f"{_BASE}{path}", data=data, headers=h, method=method)
        try:
            with DIRECT_OPENER.open(req, timeout=timeout) as resp:  # noqa: S310  CN 站强制直连
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")[:300]
            raise VoiceCloneSynthError(f"RunningHub HTTP {exc.code}: {body}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise VoiceCloneSynthError(f"RunningHub 网络错误: {exc}") from exc

    def _upload(self, path: Path) -> str:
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
            raise VoiceCloneSynthError(f"上传失败: {json.dumps(res, ensure_ascii=False)[:300]}")
        return str(fn)

    def _cancel(self, task_id: str) -> None:
        if not task_id:
            return
        try:
            self._req(
                "POST", "/task/openapi/cancel", bearer=False,
                json_body={"apiKey": self._key, "taskId": task_id}, timeout=30.0,
            )
        except VoiceCloneSynthError:
            _logger.warning("[voice_clone] 取消任务 %s 失败(可能已结束)", task_id)

    # ── 主流程 ─────────────────────────────────────────────────────────────
    def synthesize_clone(
        self,
        *,
        text: str,
        reference_audio_path: Path,
        out_dir: Path,
        basename: str,
        emotion: str | None = None,
    ) -> VoiceCloneSynthResult:
        if not self._key:
            raise VoiceCloneSynthError("RunningHub api_key 未配置")
        if not text.strip():
            raise VoiceCloneSynthError("克隆合成文本为空")
        if not reference_audio_path.is_file():
            raise FileNotFoundError(f"reference audio missing: {reference_audio_path}")
        out_dir.mkdir(parents=True, exist_ok=True)

        # 情绪 → 输出变体节点(中性14 / 生气8)。
        want_node = _EMOTION_NODE.get(_emotion_variant(emotion), _NEUTRAL_NODE_ID)
        ref_fn = self._upload(reference_audio_path)
        node_info = _build_clone_node_info(ref_file_name=ref_fn, text=text.strip())
        task_id = self._submit_with_queue_retry(node_info)
        try:
            return self._poll_and_download(task_id, text.strip(), out_dir, basename, want_node=want_node)
        except BaseException:
            self._cancel(task_id)
            raise

    def _submit_with_queue_retry(self, node_info: list[dict[str, Any]]) -> str:
        for attempt in range(1, _QUEUE_MAX_RETRIES + 1):
            run = self._req(
                "POST", f"/openapi/v2/run/workflow/{self._workflow_id}",
                json_body={
                    "addMetadata": True, "nodeInfoList": node_info,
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
                    "[voice_clone] 队列满(第 %d/%d 次),%ds 后重试",
                    attempt, _QUEUE_MAX_RETRIES, int(_QUEUE_RETRY_SEC),
                )
                time.sleep(_QUEUE_RETRY_SEC)
                continue
            raise VoiceCloneSynthError(f"提交失败: {json.dumps(run, ensure_ascii=False)[:300]}")
        raise VoiceCloneSynthError("队列持续满,重试用尽仍拿不到槽位")

    def _poll_and_download(
        self, task_id: str, text: str, out_dir: Path, basename: str,
        *, want_node: str = _NEUTRAL_NODE_ID,
    ) -> VoiceCloneSynthResult:
        deadline = time.monotonic() + _DEADLINE_SEC
        result_url = ""
        consume_coins: int | None = None
        while time.monotonic() < deadline:
            time.sleep(_POLL_SEC)
            q = self._req("POST", "/openapi/v2/query", json_body={"taskId": task_id})
            data: dict[str, Any] = q if (q.get("status") or q.get("results")) else (q.get("data") or {})
            status = str(data.get("status") or data.get("taskStatus") or "").upper()
            if "SUCCESS" in status:
                usage: dict[str, Any] = data.get("usage") or {}
                raw_coins = usage.get("consumeCoins")
                try:
                    consume_coins = int(raw_coins) if raw_coins else None
                except (TypeError, ValueError):
                    consume_coins = None
                result_url = _pick_variant_audio_url(
                    data.get("results") or data.get("outputs") or [], want_node)
                break
            if "FAIL" in status or "ERROR" in status:
                raise VoiceCloneSynthError(
                    f"克隆合成失败: {json.dumps(data, ensure_ascii=False)[:300]}")
        if not result_url:
            raise VoiceCloneSynthError(f"{int(_DEADLINE_SEC / 60)}min 内未拿到结果(超时)")

        # 产物可能是 flac/wav/mp3 —— 按 url 后缀落盘,再统一转 mp3 让下游一致。
        ext = (result_url.lower().split("?")[0].rsplit(".", 1) + ["flac"])[1]
        raw_target = out_dir / f"{basename}.{ext}"
        try:
            with DIRECT_OPENER.open(result_url, timeout=300) as resp:  # noqa: S310  CN 站强制直连
                raw_target.write_bytes(resp.read())
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise VoiceCloneSynthError(f"下载产物失败: {exc}") from exc
        audio_target = out_dir / f"{basename}.mp3"
        if raw_target.suffix.lower() != ".mp3":
            _to_mp3(raw_target, audio_target)
        else:
            audio_target = raw_target
        duration_ms = _probe_duration_ms(audio_target) or 0

        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(
            f"1\n00:00:00,000 --> {_format_srt_ts(duration_ms)}\n{text}\n",
            encoding="utf-8",
        )
        return VoiceCloneSynthResult(
            audio_path=str(audio_target.resolve()),
            caption_path=str(caption_path.resolve()),
            duration_ms=duration_ms,
            provider_job_id=task_id,
            consume_coins=consume_coins,
        )


def _emotion_variant(emotion: str | None) -> str:
    """情绪 → RunningHub 克隆声变体('neutral' | 'angry')。workflow 只有这两条干净变体:
    情绪预设 key "angry" 用生气变体,其余(其它预设 key、自由文本语气)一律中性。"""
    return "angry" if (emotion or "").strip() == "angry" else "neutral"


def _pick_variant_audio_url(outs: object, want_node: str = _NEUTRAL_NODE_ID) -> str:
    """从 results 数组里挑指定变体那条(中性 ``nodeId=="14"`` / 生气 ``"8"``)。找不到目标
    节点 → 退回中性(若有)→ 退回第一条音频并告警(防 workflow 节点号变动时静默发错变体)。"""
    items = cast("list[Any]", outs) if isinstance(outs, list) else []
    audio_exts = (".flac", ".mp3", ".wav", ".m4a", ".ogg")
    first_audio = ""
    neutral_audio = ""
    want_audio = ""
    for raw in items:
        if not isinstance(raw, dict):
            continue
        o = cast("dict[str, Any]", raw)
        u = o.get("url") or o.get("fileUrl")
        if not (isinstance(u, str) and u and any(u.lower().split("?")[0].endswith(e) for e in audio_exts)):
            continue
        if not first_audio:
            first_audio = u
        nid = str(o.get("nodeId") or "")
        if nid == want_node:
            want_audio = u
        if nid == _NEUTRAL_NODE_ID:
            neutral_audio = u
    if want_audio:
        return want_audio
    if neutral_audio:
        if want_node != _NEUTRAL_NODE_ID:
            _logger.warning("[voice_clone] 未找到变体节点 %s,退回中性 %s", want_node, _NEUTRAL_NODE_ID)
        return neutral_audio
    if first_audio:
        _logger.warning("[voice_clone] 未找到目标/中性输出节点,退回第一条音频")
    return first_audio


def _to_mp3(src: Path, dst: Path) -> None:
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(src), "-codec:a", "libmp3lame", "-q:a", "2", str(dst)],
            check=True, capture_output=True, timeout=120,
        )
    except Exception as exc:  # noqa: BLE001
        raise VoiceCloneSynthError(f"转码 mp3 失败: {exc}") from exc


def _probe_duration_ms(path: Path) -> int | None:
    try:
        out = subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            stderr=subprocess.DEVNULL,
        )
        return int(float(out.decode().strip()) * 1000)
    except Exception:
        return None


def _format_srt_ts(ms: int) -> str:
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms_part = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms_part:03d}"
