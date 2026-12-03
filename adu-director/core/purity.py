# -*- coding: utf-8 -*-
"""确定性校验：同一个 t 必须画同一张图。

这是整条「约束系统」的地基。所有东西都建立在它上面：
  · 能 scrub      → 因为 frame(t) 不依赖"画到第几帧"
  · 能并行渲染    → 因为不同 t 互不干扰
  · 能只重渲一镜  → 因为单镜结果与上下文无关
  · 能比对          → 因为同一输入必有同一输出

我们的实现不是 page-based，而是媒体取帧。所以校验方式是：
用两种取帧方式（入口 seek / 精确 seek）取同一时刻，比图。
差异过大 → 这一帧不稳定（VFR 源、关键帧错位、滤镜依赖历史）。
"""
import os
import subprocess

try:
    from PIL import Image, ImageChops
    HAS_PIL = True
except Exception:
    HAS_PIL = False

from . import render as R


def _extract(ff, src, t, out, fast=True):
    """fast=True 用 -ss 前置（快，停在关键帧再解），False 用精确解码。"""
    if fast:
        cmd = [ff, "-y", "-hide_banner", "-loglevel", "error",
               "-ss", f"{t:.3f}", "-i", src, "-frames:v", "1",
               "-vf", "scale=64:36", out]
    else:
        cmd = [ff, "-y", "-hide_banner", "-loglevel", "error",
               "-i", src, "-vf", f"scale=64:36", "-ss", f"{t:.3f}",
               "-frames:v", "1", out]
    r = subprocess.run(cmd, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    return os.path.isfile(out) and os.path.getsize(out) > 0, (r.stderr or "")


def frame_diff(a, b):
    """两张同尺寸灰度图的平均绝对差（0–255）。"""
    if not HAS_PIL:
        return None
    ia, ib = Image.open(a).convert("L"), Image.open(b).convert("L")
    if ia.size != ib.size:
        return 255.0
    d = ImageChops.difference(ia, ib)
    hist = d.histogram()
    total = sum(i * h for i, h in enumerate(hist))
    px = sum(hist) or 1
    return round(total / px, 3)


def verify_frame(src, t, work_dir, tol=6.0):
    """取同一时刻两次，比差异。"""
    ff = R.find_ffmpeg()
    if not ff:
        return {"ok": False, "why": "没有 ffmpeg"}
    if not (src and os.path.isfile(src)):
        return {"ok": False, "why": "素材不存在"}
    if not HAS_PIL:
        return {"ok": False, "why": "没有 Pillow"}
    os.makedirs(work_dir, exist_ok=True)
    a = os.path.join(work_dir, "_pf_a.png")
    b = os.path.join(work_dir, "_pf_b.png")
    ok1, e1 = _extract(ff, src, t, a, fast=True)
    ok2, e2 = _extract(ff, src, t, b, fast=False)
    if not (ok1 and ok2):
        return {"ok": False, "why": (e1 or e2 or "取帧失败")[:200], "t": t}
    d = frame_diff(a, b)
    for p in (a, b):
        try:
            os.remove(p)
        except OSError:
            pass
    return {"ok": d is not None and d <= tol, "t": round(t, 3), "diff": d, "tol": tol,
            "why": "" if d is not None and d <= tol else f"同 t 两次取帧差 {d}（阈值 {tol}）"}


def verify_shot(shot, work_dir, samples=2, tol=6.0):
    """一镜测几个时刻。"""
    src = shot.get("video_path") or shot.get("image_path")
    if not src:
        return {"idx": shot.get("idx"), "skipped": True, "why": "无素材"}
    d = float(shot.get("duration") or 3)
    ts = [round(d * k / (samples + 1), 3) for k in range(1, samples + 1)]
    results = [verify_frame(src, t, work_dir, tol) for t in ts]
    return {"idx": shot.get("idx"), "skipped": False,
            "ok": all(r["ok"] for r in results),
            "frames": results}


def verify_project(shots, work_dir, limit=20, samples=2, tol=6.0, on_log=None):
    """整片抽检。只测有素材的镜，最多 limit 个。"""
    log = on_log or (lambda m: None)
    media = [s for s in shots if s.get("video_path") or s.get("image_path")][:limit]
    if not media:
        log("[确定性] 没有素材可测（占位帧在渲染时是纯函数，不做取帧校验）")
        return {"checked": 0, "unstable": 0, "items": [], "ok": True}

    items, bad = [], 0
    for s in media:
        r = verify_shot(s, work_dir, samples, tol)
        items.append(r)
        if not r.get("ok"):
            bad += 1
            log(f"[确定性] 镜 {r['idx']} 不稳定：{r.get('why') or r['frames']}")
        else:
            log(f"[确定性] 镜 {r['idx']} 一致")
    log(f"[确定性] {len(media)} 镜抽检，{bad} 个不稳定")
    return {"checked": len(media), "unstable": bad, "items": items, "ok": bad == 0}