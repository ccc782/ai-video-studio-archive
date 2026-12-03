# -*- coding: utf-8 -*-
"""出片适配层：把分镜提示词送到各家视频模型，拿回 mp4。

四家真实通道 + 一个本地 mock 通道：
  ark        火山方舟 Seedance / 即梦
  dashscope  通义万相 Wan
  minimax    MiniMax video-01
  kling      可灵（JWT 鉴权）
  mock       不联网，用 ffmpeg 在本地合成占位视频，整条流水线可以先跑通

统一接口：submit() 拿 task_id，poll() 拿结果，download() 落盘。
"""
import os, json, time, hmac, base64, hashlib, subprocess, shutil, urllib.request
import urllib.error
from urllib.parse import urlencode

TIMEOUT = 60
UA = {"User-Agent": "DirectorWorkbench/1.0"}


class ProviderError(RuntimeError):
    pass


def _http(url, method="GET", headers=None, data=None, timeout=TIMEOUT, raw=False):
    hd = dict(UA)
    hd.update(headers or {})
    body = None
    if data is not None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        hd["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, method=method, headers=hd)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            buf = r.read()
            if raw:
                return buf
            return json.loads(buf.decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            msg = e.read().decode("utf-8", "replace")
        except Exception:
            msg = ""
        raise ProviderError(f"HTTP {e.code} {url} :: {msg[:400]}")
    except urllib.error.URLError as e:
        raise ProviderError(f"网络错误 {url} :: {e.reason}")


def _need(cfg, *fields):
    missing = [f for f in fields if not (cfg.get("keys", {}).get(f) or "").strip()]
    if missing:
        raise ProviderError("缺 API Key：" + ", ".join(missing) + "（去「设置」里填）")


def _bearer(cfg, f="ark"):
    return {"Authorization": "Bearer " + cfg["keys"][f].strip()}


def download(url, dest, timeout=300):
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    headers = dict(UA)
    if url.startswith("http"):
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as r, open(dest, "wb") as f:
            shutil.copyfileobj(r, f)
    else:
        shutil.copyfile(url, dest)
    if not os.path.isfile(dest) or os.path.getsize(dest) < 1024:
        raise ProviderError("下载到的文件不完整：" + dest)
    return dest


# ---------------- 火山方舟 / Seedance ----------------
def ark_submit(cfg, model, prompt, negative, aspect, duration, image_url=None, **kw):
    _need(cfg, "ark")
    base = cfg["keys"].get("ark_base") or "https://ark.cn-beijing.volces.com/api/v3"
    text = prompt
    if negative:
        text += f"\n负面提示：{negative}"
    text += f"\n--ratio {aspect} --duration {int(round(duration))}"
    content = [{"type": "text", "text": text}]
    if image_url:
        content.append({"type": "image_url", "image_url": {"url": image_url}})
    d = _http(f"{base}/contents/generations/tasks", "POST", _bearer(cfg),
              {"model": model, "content": content})
    tid = d.get("id") or d.get("task_id")
    if not tid:
        raise ProviderError("方舟没返回任务号：" + json.dumps(d, ensure_ascii=False)[:300])
    return tid


def ark_poll(cfg, task_id):
    _need(cfg, "ark")
    base = cfg["keys"].get("ark_base") or "https://ark.cn-beijing.volces.com/api/v3"
    d = _http(f"{base}/contents/generations/tasks/{task_id}", "GET", _bearer(cfg))
    st = (d.get("status") or "").lower()
    if st in ("succeeded", "success"):
        url = (d.get("content") or {}).get("video_url") or d.get("video_url")
        return {"status": "done" if url else "failed", "url": url,
                "error": "" if url else "任务成功但没有视频地址"}
    if st in ("failed", "cancelled", "canceled"):
        return {"status": "failed", "error": json.dumps(d.get("error") or d, ensure_ascii=False)[:300]}
    return {"status": "running"}


# ---------------- 通义万相 ----------------
def ds_submit(cfg, model, prompt, negative, aspect, duration, image_url=None, height=1080, **kw):
    _need(cfg, "dashscope")
    w, h = _size_for(aspect, height)
    params = {"size": f"{w}*{h}", "duration": int(round(duration)), "prompt_extend": True}
    body = {"model": model, "input": {"prompt": prompt}, "parameters": params}
    if negative:
        body["input"]["negative_prompt"] = negative
    if image_url:
        body["input"]["img_url"] = image_url
    hd = dict(_bearer(cfg, "dashscope"))
    hd["X-DashScope-Async"] = "enable"
    d = _http("https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis",
              "POST", hd, body)
    tid = (d.get("output") or {}).get("task_id")
    if not tid:
        raise ProviderError("万相没返回任务号：" + json.dumps(d, ensure_ascii=False)[:300])
    return tid


def ds_poll(cfg, task_id):
    _need(cfg, "dashscope")
    d = _http(f"https://dashscope.aliyuncs.com/api/v1/tasks/{task_id}", "GET", _bearer(cfg, "dashscope"))
    o = d.get("output") or {}
    st = (o.get("task_status") or "").upper()
    if st == "SUCCEEDED":
        return {"status": "done" if o.get("video_url") else "failed", "url": o.get("video_url"),
                "error": "" if o.get("video_url") else "无视频地址"}
    if st in ("FAILED", "CANCELED", "UNKNOWN"):
        return {"status": "failed", "error": json.dumps(o, ensure_ascii=False)[:300]}
    return {"status": "running"}


# ---------------- MiniMax ----------------
def mm_submit(cfg, model, prompt, negative, aspect, duration, image_url=None, **kw):
    _need(cfg, "minimax", "minimax_group")
    body = {"model": model, "prompt": prompt, "duration": int(round(duration))}
    if image_url:
        body["first_frame_image"] = image_url
    d = _http("https://api.minimax.chat/v1/video_generation",
              "POST", _bearer(cfg, "minimax"), body)
    tid = (d.get("task_id") or d.get("data", {}).get("task_id"))
    if not tid:
        raise ProviderError("MiniMax 没返回任务号：" + json.dumps(d, ensure_ascii=False)[:300])
    return tid


def mm_poll(cfg, task_id):
    _need(cfg, "minimax", "minimax_group")
    d = _http("https://api.minimax.chat/v1/query/video_generation?task_id=" + str(task_id),
              "GET", _bearer(cfg, "minimax"))
    st = (d.get("status") or d.get("task_status") or "").lower()
    if st in ("success", "succeeded"):
        fid = d.get("file_id")
        if not fid:
            return {"status": "failed", "error": "成功但无 file_id"}
        f = _http("https://api.minimax.chat/v1/files/retrieve?file_id=" + str(fid),
                  "GET", _bearer(cfg, "minimax"))
        url = ((f.get("file") or {}).get("download_url"))
        return {"status": "done" if url else "failed", "url": url,
                "error": "" if url else "取不到下载地址"}
    if st in ("fail", "failed"):
        return {"status": "failed", "error": json.dumps(d, ensure_ascii=False)[:300]}
    return {"status": "running"}


# ---------------- 可灵 ----------------
def _jwt(ak, sk):
    def b64(b):
        return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    now = int(time.time())
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    pay = b64(json.dumps({"iss": ak, "exp": now + 1800, "nbf": now - 5},
                         separators=(",", ":")).encode())
    sign = f"{head}.{pay}"
    sig = b64(hmac.new(sk.encode(), sign.encode(), hashlib.sha256).digest())
    return f"{sign}.{sig}"


def kl_submit(cfg, model, prompt, negative, aspect, duration, image_url=None, **kw):
    _need(cfg, "kling_ak", "kling_sk")
    base = cfg["keys"].get("kling_base") or "https://api-singapore.klingai.com"
    hd = {"Authorization": "Bearer " + _jwt(cfg["keys"]["kling_ak"].strip(),
                                            cfg["keys"]["kling_sk"].strip())}
    body = {"model_name": model, "prompt": prompt,
            "duration": str(int(round(duration))), "aspect_ratio": aspect,
            "mode": "std", "cfg_scale": 0.5}
    if negative:
        body["negative_prompt"] = negative
    if image_url:
        body["image"] = image_url
    d = _http(f"{base}/v1/videos/text2video", "POST", hd, body)
    tid = (d.get("data") or {}).get("task_id")
    if not tid:
        raise ProviderError("可灵没返回任务号：" + json.dumps(d, ensure_ascii=False)[:300])
    return tid


def kl_poll(cfg, task_id):
    _need(cfg, "kling_ak", "kling_sk")
    base = cfg["keys"].get("kling_base") or "https://api-singapore.klingai.com"
    hd = {"Authorization": "Bearer " + _jwt(cfg["keys"]["kling_ak"].strip(),
                                            cfg["keys"]["kling_sk"].strip())}
    d = _http(f"{base}/v1/videos/text2video/{task_id}", "GET", hd)
    o = d.get("data") or {}
    st = (o.get("task_status") or "").lower()
    if st == "succeed":
        vids = (o.get("task_result") or {}).get("videos") or []
        url = vids[0].get("url") if vids else None
        return {"status": "done" if url else "failed", "url": url,
                "error": "" if url else "无视频地址"}
    if st == "failed":
        return {"status": "failed", "error": json.dumps(o, ensure_ascii=False)[:300]}
    return {"status": "running"}


# ---------------- 本地 mock ----------------
def _size_for(aspect, height):
    table = {"16:9": (16, 9), "9:16": (9, 16), "1:1": (1, 1), "4:5": (4, 5),
             "21:9": (21, 9), "4:3": (4, 3)}
    a, b = table.get(aspect, (16, 9))
    if a >= b:
        return int(round(height * a / b / 2)) * 2, int(round(height / 2)) * 2
    return int(round(height / 2)) * 2, int(round(height * b / a / 2)) * 2


def mock_clip(shot, out_mp4, aspect="16:9", height=720, fps=24, duration=None):
    """本地生成一段真实 mp4：占位帧 + 缓慢推镜，够跑通全链路。"""
    from . import render as R
    ff = R.find_ffmpeg()
    if not ff:
        raise ProviderError("mock 通道需要 ffmpeg")
    W, H = _size_for(aspect, height)
    d = float(duration or shot.get("duration") or 3)
    os.makedirs(os.path.dirname(out_mp4) or ".", exist_ok=True)
    png = os.path.join(os.path.dirname(out_mp4), f"_mock_{shot.get('idx', 0):03d}.png")
    if not R.placeholder_png(shot, png, W, H):
        raise ProviderError("生成占位帧失败（缺 Pillow）")
    frames = max(1, int(round(d * fps)))
    vf = (f"scale={W*2}:{H*2},zoompan=z='min(zoom+0.0010,1.12)':"
          f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={fps},"
          f"format=yuv420p")
    cmd = [ff, "-y", "-hide_banner", "-loglevel", "error", "-i", png,
           "-vf", vf, "-t", f"{d:.3f}", "-r", str(fps),
           "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", out_mp4]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise ProviderError("mock 合成失败：" + (r.stderr or "")[:300])
    return out_mp4


PROVIDERS = {
    "ark": (ark_submit, ark_poll),
    "dashscope": (ds_submit, ds_poll),
    "minimax": (mm_submit, mm_poll),
    "kling": (kl_submit, kl_poll),
}

REQUIRED = {
    "ark": ["ark"], "dashscope": ["dashscope"],
    "minimax": ["minimax", "minimax_group"], "kling": ["kling_ak", "kling_sk"], "mock": [],
}


def ready(cfg, provider):
    return all((cfg.get("keys", {}).get(k) or "").strip() for k in REQUIRED.get(provider, []))


def submit(cfg, provider, shot, aspect="16:9", duration=None, image_url=None, height=720):
    model = cfg.get("models", {}).get(provider, "")
    prompt = shot.get("prompt") or ""
    negative = shot.get("negative") or ""
    dur = duration or shot.get("duration") or 5
    if provider == "mock":
        return ("mock", shot, dur)
    fn, _ = PROVIDERS[provider]
    return fn(cfg, model, prompt, negative, aspect, dur,
              image_url=image_url, height=height)


def poll(cfg, provider, task_id):
    if provider == "mock":
        return {"status": "done", "url": None, "error": ""}
    _, fn = PROVIDERS[provider]
    return fn(cfg, task_id)


def run(shots, cfg, opts, on_log=None, outdir=None, should_stop=None):
    """批量出片：先全部提交，再轮询，最后下载落盘。就地改 shots 的 video_path。"""
    provider = opts.get("provider") or cfg.get("provider") or "mock"
    aspect = opts.get("aspect") or "16:9"
    height = int(opts.get("height") or 720)
    fps = int(opts.get("fps") or 24)
    only = set(opts.get("shot_ids") or [])
    max_par = int(opts.get("concurrency") or 3)
    timeout_s = int(opts.get("timeout") or 1800)
    log = on_log or (lambda m: None)
    outdir = outdir or "."

    targets = [s for s in shots
               if (not only or s.get("id") in only)
               and (opts.get("force") or not s.get("video_path"))]
    if not targets:
        log("[出片] 没有需要生成的镜头")
        return shots

    if provider != "mock" and not ready(cfg, provider):
        raise ProviderError(f"{provider} 还没配 Key，去「设置」里填，或先用 mock 通道跑通流程")

    log(f"[出片] 通道 {provider} · 模型 {cfg.get('models',{}).get(provider,'local')} · {len(targets)} 镜")

    if provider == "mock":
        for s in targets:
            if should_stop and should_stop():
                break
            out = os.path.join(outdir, f"clip_{s.get('idx', 0):03d}.mp4")
            try:
                mock_clip(s, out, aspect, height, fps)
                s["video_path"] = out
                s["status"] = "ready"
                log(f"[出片] 镜{s.get('idx')} 本地生成完成")
            except Exception as e:
                log(f"[出片失败] 镜{s.get('idx')}: {e}")
        return shots

    pending = {}
    queue = list(targets)
    while queue and len(pending) < max_par:
        s = queue.pop(0)
        try:
            tid = submit(cfg, provider, s, aspect, None, None, height)
            pending[s["id"]] = {"shot": s, "task": tid, "tries": 0}
            log(f"[提交] 镜{s.get('idx')} → {tid}")
        except Exception as e:
            log(f"[提交失败] 镜{s.get('idx')}: {e}")

    t0 = time.time()
    while pending:
        if should_stop and should_stop():
            log("[出片] 已取消")
            break
        if time.time() - t0 > timeout_s:
            log("[出片] 超时，剩下的不再等")
            break
        for sid, item in list(pending.items()):
            s = item["shot"]
            try:
                r = poll(cfg, provider, item["task"])
            except Exception as e:
                item["tries"] += 1
                log(f"[轮询失败] 镜{s.get('idx')}: {e}")
                if item["tries"] > 8:
                    pending.pop(sid, None)
                continue
            if r["status"] == "running":
                continue
            pending.pop(sid, None)
            if r["status"] == "failed" or not r.get("url"):
                log(f"[失败] 镜{s.get('idx')}: {r.get('error')}")
                continue
            try:
                out = os.path.join(outdir, f"clip_{s.get('idx', 0):03d}.mp4")
                download(r["url"], out)
                s["video_path"] = out
                s["status"] = "ready"
                log(f"[下载] 镜{s.get('idx')} 完成")
            except Exception as e:
                log(f"[下载失败] 镜{s.get('idx')}: {e}")
            while queue and len(pending) < max_par:
                nxt = queue.pop(0)
                try:
                    tid = submit(cfg, provider, nxt, aspect, None, None, height)
                    pending[nxt["id"]] = {"shot": nxt, "task": tid, "tries": 0}
                    log(f"[提交] 镜{nxt.get('idx')} → {tid}")
                except Exception as e:
                    log(f"[提交失败] 镜{nxt.get('idx')}: {e}")
        time.sleep(int(opts.get("interval") or 5))

    okc = sum(1 for s in targets if s.get("video_path"))
    log(f"[出片] 完成 {okc}/{len(targets)}")
    return shots


def test_key(cfg, provider):
    """轻量连通性检查：只校验字段齐全 + 能拼出鉴权头。"""
    if provider == "mock":
        return {"ok": True, "msg": "本地通道，无需 Key"}
    missing = [k for k in REQUIRED.get(provider, []) if not (cfg.get("keys", {}).get(k) or "").strip()]
    if missing:
        return {"ok": False, "msg": "缺：" + ", ".join(missing)}
    return {"ok": True, "msg": "字段齐全（未发请求校验额度）"}