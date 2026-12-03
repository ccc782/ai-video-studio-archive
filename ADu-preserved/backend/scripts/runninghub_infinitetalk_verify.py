"""视频驱动对口型(RunningHub InfiniteTalk)POC 验证器。

InfiniteTalk = WanVideo2.1 + MultiTalk 的**视频驱动**版:喂**一段视频**+**一条音频**,
重驱动视频里人物的嘴(**保留真实 footage**,不像 I2V 从一帧重生)。比对口型(Vidu)强在
保真+多人;比照片数字人(photo_avatar I2V)强在保留真人画面。双人口播主路候选。

与照片数字人(`runninghub_avatar_verify.py`,image→video)的区别:这里是 **video→video**,
workflow / 节点不同。节点契约(免费查 `POST /api/openapi/getJsonApiFormat {workflowId}` 得):
  • workflow `1967963475878248449`(KJ InfiniteTalk_Video)
  • 节点 228 `VHS_LoadVideo`  field=video  ← 驱动用的视频
  • 节点 125 `LoadAudio`      field=audio  ← 驱动用的音频(mp3)
  • 节点 159 `AudioCrop`      start_time/end_time ← 默认从 0:02 起裁,覆盖 0:00 用全段
  • 节点 241 `WanVideoTextEncodeCached` positive_prompt ← 残留"欧洲女歌手",改成描述本人
  • 节点 245 `INTConstant`=480(宽) / 246 `INTConstant`=832(高) ← **写死竖屏!**
    `--landscape` 覆盖成 832×480 横屏(都可被 16 整除)。

实测(2026-06-25):单人模型(节点120 InfiniteTalk-Single),30 RH币≈¥0.12 / 146s,
比 photo_avatar(60币/297s)便宜快。默认输出 480×832 竖屏,`--landscape` 出 832×480。

跑法:
    uv run python scripts/runninghub_infinitetalk_verify.py \
        --key <rh-key> --video clip.mp4 --audio voice.mp3 --out out.mp4 [--landscape]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any

_BASE = "https://www.runninghub.cn"
_WORKFLOW_ID = "1967963475878248449"
_VIDEO_NODE = "228"
_AUDIO_NODE = "125"
_AUDIOCROP_NODE = "159"
_PROMPT_NODE = "241"
_WIDTH_NODE = "245"   # INTConstant → ImageResizeKJv2 width
_HEIGHT_NODE = "246"  # INTConstant → ImageResizeKJv2 height
_POLL_SEC = 8.0
_DEADLINE_SEC = 2400.0
_QUEUE_RETRY_SEC = 30.0
_QUEUE_MAX_RETRIES = 30


def _req(method: str, path: str, key: str, *, json_body: Any = None,
         raw: bytes | None = None, headers: dict[str, str] | None = None,
         timeout: float = 120.0) -> dict[str, Any]:
    h = {"Authorization": f"Bearer {key}", "Accept": "application/json", **(headers or {})}
    data: bytes | None = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        h["Content-Type"] = "application/json"
    elif raw is not None:
        data = raw
    req = urllib.request.Request(f"{_BASE}{path}", data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
        return json.loads(resp.read().decode("utf-8"))


def _upload(path: Path, key: str) -> str:
    boundary = uuid.uuid4().hex
    body = bytearray()
    body += f"--{boundary}\r\n".encode()
    body += f'Content-Disposition: form-data; name="file"; filename="{path.name}"\r\n'.encode()
    body += b"Content-Type: application/octet-stream\r\n\r\n"
    body += path.read_bytes()
    body += f"\r\n--{boundary}--\r\n".encode()
    res = _req("POST", "/openapi/v2/media/upload/binary", key, raw=bytes(body),
               headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    fn = (res.get("data") or {}).get("fileName")
    if not fn:
        raise RuntimeError(f"upload failed: {json.dumps(res)[:300]}")
    return str(fn)


def _cancel(task_id: str, key: str) -> None:
    """中断/失败时取消云端任务止损 + 释放并发槽(v1 端点,apiKey 放 body)。"""
    if not task_id:
        return
    try:
        data = json.dumps({"apiKey": key, "taskId": task_id}).encode("utf-8")
        req = urllib.request.Request(
            f"{_BASE}/task/openapi/cancel", data=data,
            headers={"Content-Type": "application/json", "Accept": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=30) as resp:  # noqa: S310
            print(f"  [cancel] {task_id}: {resp.read().decode()[:120]}")
    except Exception as exc:  # noqa: BLE001
        print(f"  [cancel] {task_id} 失败: {exc}", file=sys.stderr)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--key", required=True)
    ap.add_argument("--video", required=True, help="驱动用视频(人物口播,可先打码非说话方)")
    ap.add_argument("--audio", required=True, help="驱动用音频(mp3)")
    ap.add_argument("--out", default="/tmp/infinitetalk_out.mp4")
    ap.add_argument("--landscape", action="store_true", help="覆盖 245/246 为 832×480 横屏(默认竖屏 480×832)")
    ap.add_argument("--prompt", default="A person talking to the camera, indoor studio",
                    help="覆盖节点 241 positive_prompt(描述视频里的人,默认通用)")
    args = ap.parse_args()
    vid, aud = Path(args.video), Path(args.audio)
    if not vid.is_file() or not aud.is_file():
        print(f"[FAIL] 文件不存在: video={vid.is_file()} audio={aud.is_file()}", file=sys.stderr)
        return 2

    print(f"=== 上传 video={vid.name} audio={aud.name} ===")
    t0 = time.monotonic()
    vid_fn = _upload(vid, args.key)
    aud_fn = _upload(aud, args.key)
    print(f"  上传 OK,耗时 {time.monotonic() - t0:.1f}s")

    w, h = (832, 480) if args.landscape else (480, 832)
    node_info = [
        {"nodeId": _VIDEO_NODE, "fieldName": "video", "fieldValue": vid_fn},
        {"nodeId": _AUDIO_NODE, "fieldName": "audio", "fieldValue": aud_fn},
        {"nodeId": _AUDIOCROP_NODE, "fieldName": "start_time", "fieldValue": "0:00"},
        {"nodeId": _AUDIOCROP_NODE, "fieldName": "end_time", "fieldValue": "0:30"},
        {"nodeId": _PROMPT_NODE, "fieldName": "positive_prompt", "fieldValue": args.prompt},
        {"nodeId": _WIDTH_NODE, "fieldName": "value", "fieldValue": w},
        {"nodeId": _HEIGHT_NODE, "fieldName": "value", "fieldValue": h},
    ]
    print(f"=== 提交 InfiniteTalk(分辨率 {w}×{h}{'横屏' if args.landscape else '竖屏'}) ===")
    task_id = ""
    for attempt in range(1, _QUEUE_MAX_RETRIES + 1):
        run = _req("POST", f"/openapi/v2/run/workflow/{_WORKFLOW_ID}", args.key,
                   json_body={"addMetadata": True, "nodeInfoList": node_info,
                              "instanceType": "default", "usePersonalQueue": True})
        data = run.get("data") or {}
        task_id = str(data.get("taskId") or run.get("taskId") or "")
        if task_id:
            break
        code = str(run.get("errorCode") or "")
        msg = str(run.get("errorMessage") or run.get("msg") or "")
        if code == "421" or "queue limit" in msg or "并发" in msg:
            print(f"  队列满(第 {attempt}/30 次),30s 后重试…")
            time.sleep(_QUEUE_RETRY_SEC)
            continue
        print(f"[FAIL] 提交失败: {json.dumps(run, ensure_ascii=False)[:400]}", file=sys.stderr)
        return 1
    if not task_id:
        print("[FAIL] 队列持续满,重试用尽", file=sys.stderr)
        return 1
    print(f"  taskId={task_id}, 轮询中…")

    t_gen = time.monotonic()
    deadline = t_gen + _DEADLINE_SEC
    result_url = ""
    coins = None
    try:
        while time.monotonic() < deadline:
            time.sleep(_POLL_SEC)
            q = _req("POST", "/openapi/v2/query", args.key, json_body={"taskId": task_id})
            data = q if (q.get("status") or q.get("results")) else (q.get("data") or {})
            status = str(data.get("status") or "").upper()
            if "SUCCESS" in status:
                usage = data.get("usage") or {}
                coins = usage.get("consumeCoins")
                outs = data.get("results") or []
                for o in (outs if isinstance(outs, list) else []):
                    u = str(o.get("url") or "")
                    if u.lower().split("?")[0].endswith((".mp4", ".webm", ".mov")):
                        result_url = u
                        break
                if not result_url and isinstance(outs, list) and outs:
                    result_url = outs[0].get("url", "")
                break
            if "FAIL" in status or "ERROR" in status:
                print(f"[FAIL] 生成失败: {json.dumps(data, ensure_ascii=False)[:400]}", file=sys.stderr)
                return 1
            print(f"  … {status or '(running)'} 已 {time.monotonic()-t_gen:.0f}s")
    except (KeyboardInterrupt, SystemExit):
        print("\n[中断] 取消云端任务止损…", file=sys.stderr)
        _cancel(task_id, args.key)
        raise
    gen_sec = time.monotonic() - t_gen
    if not result_url:
        print(f"[FAIL] {_DEADLINE_SEC/60:.0f}min 内未拿到结果", file=sys.stderr)
        _cancel(task_id, args.key)
        return 1

    out = Path(args.out)
    with urllib.request.urlopen(result_url, timeout=300) as resp:  # noqa: S310
        out.write_bytes(resp.read())
    print("\n[OK] InfiniteTalk 视频驱动对口型成功 ✅")
    print(f"  生成耗时 : {gen_sec:.0f}s  消耗 : {coins} RH币")
    print(f"  产物     : {out}  ({out.stat().st_size/1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
