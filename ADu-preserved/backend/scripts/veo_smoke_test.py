"""Veo 烟测 — 验证账号 + key + 网络代理能跑通（默认走 relay → Vertex AI）。

3 步流程：
  1. POST {base}/v1beta/models/{model}:predictLongRunning
        → 拿 operation name
  2. POST {base}/v1beta/models/{model}:fetchPredictOperation
        body {"operationName": "..."}  ← Vertex LRO 的轮询形状
        → done=true 时含视频
  3. 解码 ``response.videos[i].bytesBase64Encoded`` 直接落地 mp4
     （Vertex 默认 inline；若 storageUri 被设过则是 gcsUri，需要走
      relay 的 ``/v1/gcs/download`` 鉴权代理）

跑法:
  GEMINI_API_KEY=<user JWT> uv run python -m scripts.veo_smoke_test \\
      --prompt "中国古代少爷站在书房窗前，长袍束发，眼神忧郁" \\
      --model veo-3.1-generate-001 \\
      --duration 8 \\
      --aspect 9:16

支持的 model id（GA on Vertex AI，2026-05+）：
  • veo-3.1-generate-001            ← Veo 3.1 standard
  • veo-3.1-fast-generate-001       ← Veo 3.1 fast
  • veo-3.0-generate-001            ← Veo 3.0 standard
  • veo-3.0-fast-generate-001       ← Veo 3.0 fast
（旧的 ``-preview`` 后缀在 Vertex 上 404；保留以兼容直连 AI Studio 的场景）

不需要登录后端、不动 popcut 状态。输出 mp4 落到 ``--out`` 目录。
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path
from typing import Any, cast

import requests


_DEFAULT_BASE = "https://relay.openaicut.com"  # 仓库的 Gemini 中转域名
_TIMEOUT = (15, 120)
_DOWNLOAD_TIMEOUT = (15, 300)
_POLL_MAX_SECONDS = 600   # Veo 3.1 通常 60-180s；给到 10min 兜底
_POLL_INTERVAL = 5.0


def main() -> None:
    ap = argparse.ArgumentParser(description="Veo 3.1 smoke test")
    ap.add_argument("--prompt", required=True, help="文生视频 prompt")
    ap.add_argument("--model", default="veo-3.1-generate-001",
                    help="Veo model id（Vertex GA: -001 后缀；旧 -preview 仅 AI Studio 直连可用）")
    ap.add_argument("--duration", type=int, default=8, choices=[4, 6, 8],
                    help="时长（秒，Veo 3.1 仅接受 4/6/8）")
    ap.add_argument("--aspect", default="9:16", choices=["16:9", "9:16"],
                    help="画幅")
    ap.add_argument("--resolution", default="720p", choices=["720p", "1080p"],
                    help="分辨率（lite 仅支持 1080p 以下）")
    ap.add_argument("--out", default="/tmp/veo_smoke_out", help="输出目录")
    ap.add_argument("--base", default=os.environ.get("GEMINI_BASE_URL", _DEFAULT_BASE),
                    help="Gemini base URL（默认走仓库 relay）")
    args = ap.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        sys.exit("ERROR: set GEMINI_API_KEY env var")
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    base = args.base.rstrip("/")
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}

    print(f"[veo] base={base}")
    print(f"[veo] model={args.model}")
    print(f"[veo] prompt={args.prompt[:80]}")
    print(f"[veo] aspect={args.aspect} duration={args.duration}s resolution={args.resolution}")

    # ── Step 1: submit ──────────────────────────────────────────────
    submit_url = f"{base}/v1beta/models/{args.model}:predictLongRunning"
    body: dict[str, Any] = {
        "instances": [{"prompt": args.prompt}],
        "parameters": {
            "aspectRatio": args.aspect,
            "durationSeconds": args.duration,
            "resolution": args.resolution,
        },
    }
    print(f"\n[veo] POST {submit_url}")
    t0 = time.time()
    try:
        resp = requests.post(submit_url, headers=headers, json=body, timeout=_TIMEOUT)
    except requests.RequestException as exc:
        sys.exit(f"submit network error: {exc}")
    print(f"[veo] submit status={resp.status_code} elapsed={time.time() - t0:.1f}s")
    if not resp.ok:
        print(f"[veo] error body: {resp.text[:600]}")
        if resp.status_code == 400 and "use case" in resp.text.lower():
            print("\n💡 'Your use case is currently not supported' 通常说明：")
            print("    1. 你的 Gemini key 没开通 Veo 3.1 preview allowlist")
            print("    2. 或者账号区域不在 Veo 支持范围")
            print("    3. 或者免费 tier 不含 Veo")
            print("\n   解决：在 Google AI Studio 申请 paid tier + Veo allowlist；")
            print("        或换成 stable model: --model veo-3.0-generate-001")
        sys.exit(1)

    payload = cast(dict[str, Any], resp.json())
    op_name = str(payload.get("name") or "")
    if not op_name:
        sys.exit(f"submit ok but no operation name: {payload!r}")
    print(f"[veo] operation={op_name}")

    # ── Step 2: poll until done ─────────────────────────────────────
    # Vertex LRO 用 ``POST {model}:fetchPredictOperation`` 形状轮询，
    # body 是 ``{"operationName": "..."}``. 旧 AI Studio 用 GET op_name。
    # 走 relay 时统一发 POST — relay 的路径改写到 Vertex；走 AI Studio 直
    # 连时此脚本仍只支持 Vertex 形状（GA 默认）。
    poll_url = f"{base}/v1beta/models/{args.model}:fetchPredictOperation"
    poll_start = time.time()
    inline_b64: str = ""
    remote_uri: str = ""
    while True:
        if time.time() - poll_start > _POLL_MAX_SECONDS:
            sys.exit(f"poll timeout after {_POLL_MAX_SECONDS}s")
        try:
            poll_resp = requests.post(
                poll_url, headers=headers, json={"operationName": op_name}, timeout=_TIMEOUT,
            )
        except requests.RequestException as exc:
            print(f"[veo] poll network error (will retry): {exc}")
            time.sleep(_POLL_INTERVAL)
            continue
        if not poll_resp.ok:
            sys.exit(f"poll HTTP {poll_resp.status_code}: {poll_resp.text[:300]}")
        op = cast(dict[str, Any], poll_resp.json())
        elapsed = int(time.time() - poll_start)
        if op.get("done"):
            print(f"[veo] DONE after {elapsed}s")
            response = cast(dict[str, Any], op.get("response") or {})
            # Vertex shape: response.videos[i].(bytesBase64Encoded|gcsUri)
            videos_raw: Any = response.get("videos") or []
            videos = cast(
                list[dict[str, Any]],
                videos_raw if isinstance(videos_raw, list) else [],
            )
            if not videos:
                # Fall back to legacy AI Studio shape for completeness.
                gvr = cast(dict[str, Any], response.get("generateVideoResponse") or {})
                samples_raw: Any = gvr.get("generatedSamples") or []
                samples = cast(
                    list[dict[str, Any]],
                    samples_raw if isinstance(samples_raw, list) else [],
                )
                if samples:
                    remote_uri = str(cast(dict[str, Any], samples[0].get("video", {})).get("uri", ""))
                if not remote_uri:
                    sys.exit(f"done but no videos / samples: {op!r}")
            else:
                first = videos[0]
                inline_b64 = str(first.get("bytesBase64Encoded") or "")
                if not inline_b64:
                    remote_uri = str(first.get("gcsUri") or "")
                if not inline_b64 and not remote_uri:
                    sys.exit(f"done but video[0] has no bytes/uri: {op!r}")
            break
        progress = cast(dict[str, Any], op.get("metadata") or {})
        state = str(progress.get("state") or progress.get("status") or "")
        print(f"[veo] polling... elapsed={elapsed}s state={state}")
        time.sleep(_POLL_INTERVAL)

    # ── Step 3: materialize ─────────────────────────────────────────
    out_path = out_dir / f"veo_{int(time.time())}.mp4"
    t1 = time.time()
    if inline_b64:
        import base64
        print(f"\n[veo] inline base64 → {out_path}")
        try:
            data = base64.b64decode(inline_b64)
        except Exception as exc:
            sys.exit(f"base64 decode failed: {exc}")
        out_path.write_bytes(data)
        written = len(data)
    else:
        # gs:// → relay's authed GCS proxy; https:// → direct with API key
        from urllib.parse import quote
        if remote_uri.startswith("gs://"):
            fetch_url = f"{base}/v1/gcs/download?uri={quote(remote_uri, safe='')}"
        else:
            fetch_url = remote_uri
        print(f"\n[veo] download {remote_uri} → {out_path}")
        try:
            dl_resp = requests.get(fetch_url, headers={"x-goog-api-key": api_key},
                                     timeout=_DOWNLOAD_TIMEOUT, stream=True)
        except requests.RequestException as exc:
            sys.exit(f"download network error: {exc}")
        if not dl_resp.ok:
            sys.exit(f"download HTTP {dl_resp.status_code}: {dl_resp.text[:300]}")
        written = 0
        with open(out_path, "wb") as f:
            for chunk in dl_resp.iter_content(chunk_size=256 * 1024):
                if chunk:
                    f.write(chunk)
                    written += len(chunk)
    elapsed_dl = time.time() - t1
    size_mb = written / 1024 / 1024
    print(f"[veo] saved {size_mb:.2f}MB in {elapsed_dl:.1f}s")

    # ── 总结 ────────────────────────────────────────────────────────
    total = time.time() - t0
    print("\n=== ✅ 总结 ===")
    print(f"  submit:    {1:>3d}s")
    print(f"  poll:      {int(time.time() - poll_start):>3d}s")
    print(f"  download:  {int(elapsed_dl):>3d}s ({size_mb:.2f}MB)")
    print(f"  端到端:    {int(total)}s")
    print(f"\n  视频路径: {out_path}")
    print(f"  打开:    open {out_path}")


if __name__ == "__main__":
    main()
