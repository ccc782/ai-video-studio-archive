"""照片 + 音频 → 数字人(RunningHub Wan)POC 验证器。

实测 RunningHub 数字人能力的成本/耗时/质量,决定是否正式接 voiceover 的 `photo_avatar`
source_kind。复用晓文交付包里已发布的数字人 workflow(任意 key 可跑):
  workflow 2001277763602575362,image 节点 180,audio 节点 6(见其 .env.example)。

跑法:
    uv run python scripts/runninghub_avatar_verify.py --image face.jpg --audio voice.mp3
key 优先读 RUNNINGHUB_API_KEY，也可用 ADUDIR_USER_ACCESS_TOKEN / 受控
ADMIN_SERVICE_TOKEN 从后台内存加载，或用 --key 临时覆盖；不会写磁盘缓存。

输出:上传耗时 / 生成耗时 / 产物路径+大小。RH 币成本另在 RunningHub 控制台对账(API 不直接返)。
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts.credential_loader import resolve_provider_key  # noqa: E402

_BASE = "https://www.runninghub.cn"
_AVATAR_WORKFLOW_ID = "2001277763602575362"
_IMAGE_NODE_ID = "180"
_AUDIO_NODE_ID = "6"
_POLL_SEC = 5.0
_DEADLINE_SEC = 1800.0


def _req(method: str, path: str, key: str, *, json_body: Any = None,
         raw: bytes | None = None, headers: dict[str, str] | None = None,
         timeout: float = 120.0) -> dict[str, Any]:
    url = f"{_BASE}{path}"
    h = {"Authorization": f"Bearer {key}", "Accept": "application/json", **(headers or {})}
    data: bytes | None = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        h["Content-Type"] = "application/json"
    elif raw is not None:
        data = raw
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _cancel(task_id: str, key: str) -> None:
    """取消云端任务(止损 + 释放 API 并发槽)。v1 端点,apiKey 放 body。

    关键教训:杀本地 python 进程**不会**停掉 RunningHub 云端任务,它会继续跑、占
    着账号唯一 API 并发槽、并持续计费。中断时必须显式 cancel。
    """
    if not task_id:
        return
    try:
        data = json.dumps({"apiKey": key, "taskId": task_id}).encode("utf-8")
        req = urllib.request.Request(
            f"{_BASE}/task/openapi/cancel", data=data,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST")
        with urllib.request.urlopen(req, timeout=30) as resp:
            print(f"  [cancel] taskId={task_id}: {resp.read().decode()[:120]}")
    except Exception as exc:  # noqa: BLE001
        print(f"  [cancel] taskId={task_id} 取消失败: {exc}", file=sys.stderr)


def _upload(path: Path, key: str) -> str:
    """multipart 上传 → 返回服务端 fileName(后续 workflow 引用它)。"""
    boundary = uuid.uuid4().hex
    body = bytearray()
    body += f"--{boundary}\r\n".encode()
    body += f'Content-Disposition: form-data; name="file"; filename="{path.name}"\r\n'.encode()
    body += b"Content-Type: application/octet-stream\r\n\r\n"
    body += path.read_bytes()
    body += f"\r\n--{boundary}--\r\n".encode()
    res = _req("POST", "/openapi/v2/media/upload/binary", key, raw=bytes(body),
               headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    fn = (res.get("data") or {}).get("fileName") or (res.get("data") or {}).get("download_url")
    if not fn:
        raise RuntimeError(f"upload failed: {json.dumps(res)[:300]}")
    return str(fn)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", required=True, help="人物照片(真实人脸)")
    ap.add_argument("--audio", required=True, help="配音音频(mp3/wav)")
    ap.add_argument("--key", default="", help="覆盖 runninghub key(默认从环境/认证后台加载)")
    ap.add_argument("--out", default="/tmp/rh_avatar_out.mp4")
    ap.add_argument("--personal-queue", action="store_true",
                    help="走会员专属队列(usePersonalQueue=True);公共队列长期 421 时用它")
    args = ap.parse_args()
    key = args.key.strip() or resolve_provider_key("runninghub-api-key")
    if not key:
        print(
            "[FAIL] 没拿到 runninghub-api-key（设 RUNNINGHUB_API_KEY、"
            "ADUDIR_USER_ACCESS_TOKEN / ADMIN_SERVICE_TOKEN，或 --key）",
            file=sys.stderr,
        )
        return 2
    img, aud = Path(args.image), Path(args.audio)
    if not img.is_file() or not aud.is_file():
        print(f"[FAIL] 文件不存在: image={img.is_file()} audio={aud.is_file()}", file=sys.stderr)
        return 2

    print(f"=== 上传 image={img.name} audio={aud.name} ===")
    t0 = time.monotonic()
    img_fn = _upload(img, key)
    aud_fn = _upload(aud, key)
    print(f"  上传 OK,耗时 {time.monotonic() - t0:.1f}s")

    print(f"=== 提交数字人 workflow {_AVATAR_WORKFLOW_ID}(img 节点 {_IMAGE_NODE_ID}, audio 节点 {_AUDIO_NODE_ID}) ===")
    node_info = [
        {"nodeId": _IMAGE_NODE_ID, "fieldName": "image", "fieldValue": img_fn},
        {"nodeId": _AUDIO_NODE_ID, "fieldName": "audio", "fieldValue": aud_fn},
    ]
    # 队列满(errorCode 421 / "queue limit" / "并发")→ 每 30s 重试,最多 30 次(借鉴晓文
    # submitWithQueueRetry)。数字人 40s 要跑十几分钟,常占满账号并发,得等槽位。
    task_id = ""
    for attempt in range(1, 31):
        run = _req("POST", f"/openapi/v2/run/workflow/{_AVATAR_WORKFLOW_ID}", key,
                   json_body={"addMetadata": True, "nodeInfoList": node_info,
                              "instanceType": "default",
                              "usePersonalQueue": bool(args.personal_queue)})
        task_id = str((run.get("data") or {}).get("taskId") or run.get("taskId") or "")
        if task_id:
            break
        msg = str(run.get("errorMessage") or run.get("msg") or "")
        if "421" in str(run.get("errorCode") or "") or "queue limit" in msg or "并发" in msg:
            print(f"  队列满(第 {attempt}/30 次),30s 后重试…")
            time.sleep(30)
            continue
        print(f"[FAIL] 提交失败: {json.dumps(run, ensure_ascii=False)[:400]}", file=sys.stderr)
        return 1
    if not task_id:
        print("[FAIL] 队列一直满,30 次重试后仍拿不到槽位", file=sys.stderr)
        return 1
    print(f"  taskId={task_id}, 轮询中(每 {_POLL_SEC:.0f}s, 上限 {_DEADLINE_SEC/60:.0f}min)…")

    t_gen = time.monotonic()
    deadline = t_gen + _DEADLINE_SEC
    result_url = ""
    try:
      while time.monotonic() < deadline:
        time.sleep(_POLL_SEC)
        q = _req("POST", "/openapi/v2/query", key, json_body={"taskId": task_id})
        # /openapi/v2/query 的成功响应是**扁平**的(status/results/usage 在顶层),
        # 不像 run 那样裹 data。兼容两种:顶层优先,回落 data 包裹。
        data = q if (q.get("status") or q.get("results")) else (q.get("data") or {})
        status = str(data.get("status") or data.get("taskStatus") or "").upper()
        if "SUCCESS" in status:
            usage = data.get("usage") or {}
            coins = usage.get("consumeCoins")
            cost_s = usage.get("taskCostTime")
            if coins or cost_s:
                print(f"  [usage] 消耗 {coins} RH币, GPU 计时 {cost_s}s")
            outs = data.get("results") or data.get("outputs") or []
            for o in (outs if isinstance(outs, list) else []):
                u = o.get("url") or o.get("fileUrl") or ""
                if any(u.lower().split("?")[0].endswith(e) for e in (".mp4", ".webm", ".mov")):
                    result_url = u
                    break
            if not result_url and isinstance(outs, list) and outs:
                result_url = outs[0].get("url", "")
            break
        if "FAIL" in status or "ERROR" in status:
            print(f"[FAIL] 生成失败: {json.dumps(data, ensure_ascii=False)[:400]}", file=sys.stderr)
            return 1
        print(f"  … status={status or '(running)'} 已 {time.monotonic()-t_gen:.0f}s")
    except (KeyboardInterrupt, SystemExit):
        print(f"\n[中断] 取消云端任务以止损 + 释放并发槽…", file=sys.stderr)
        _cancel(task_id, key)
        raise
    gen_sec = time.monotonic() - t_gen
    if not result_url:
        print(f"[FAIL] {_DEADLINE_SEC/60:.0f}min 内未拿到结果", file=sys.stderr)
        return 1

    out = Path(args.out)
    with urllib.request.urlopen(result_url, timeout=300) as resp:  # noqa: S310
        out.write_bytes(resp.read())
    size = out.stat().st_size
    print("\n[OK] 数字人生成成功 ✅")
    print(f"  生成耗时 : {gen_sec:.0f}s ({gen_sec/60:.1f}min)")
    print(f"  产物     : {out}  ({size/1024:.0f} KB)")
    print(f"  口型/真实度请人工试看;RH 币成本在 https://www.runninghub.cn 控制台对账。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
