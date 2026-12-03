"""短剧工程「生产进度 + 数据分析」—— 控制台对接就绪的统计核心。

与 ``seedance_lint`` 同样是**可复用引擎**:CLI ``adudir project stats`` 现在用,
控制台 §9.4 仪表盘 HTTP 端点(未来)也用同一个 ``compute_production_stats``,语义零分叉。

只读 popcut(.adudir manifest 或 live dump),算出**控制台自己算不出**的生产侧数据:
逐镜状态、出片率、重试次数、模型/分辨率分布、按 console stage 的进度、待办镜清单。
成本不在这里(在 admin-panel settle 账,控制台自有);本模块给"产能/良率/返工"维度。
"""

from __future__ import annotations

from popcut._json_typing import JsonDict, as_str, dict_list

# 与 frontend GenStatus 对齐:pending | waiting | queued | generating | done | error
_DONE = "done"
_ERROR = "error"
_INFLIGHT = ("waiting", "queued", "generating")


def _episodes(pc: JsonDict) -> list[tuple[int, list[JsonDict]]]:
    eps = dict_list(pc.get("episodes"))
    if eps:
        return [(i + 1, dict_list(e.get("shotCards"))) for i, e in enumerate(eps)]
    return [(1, dict_list(pc.get("shotCards")))]


def _status_bucket(status: str) -> str:
    """6 态归 4 桶,便于仪表盘:done/error/inflight/pending。"""
    if status == _DONE:
        return "done"
    if status == _ERROR:
        return "error"
    if status in _INFLIGHT:
        return "inflight"
    return "pending"


def _console_stage(card: JsonDict) -> str:
    """把一镜映射到 console drama stage(粗粒度,供 §9.4 各阶段进度)。
    资产/分镜在工程层不分镜统计,这里只判镜级可达的 draftframe/video/done。"""
    img = as_str(card.get("imageStatus")) or "pending"
    vid = as_str(card.get("videoStatus")) or "pending"
    if vid == _DONE:
        return "done"
    if vid in _INFLIGHT or vid == _ERROR:
        return "video"
    if img == _DONE:
        return "video"          # 静帧好了,等出片
    return "draftframe"         # 还没静帧


def compute_production_stats(pc: JsonDict, *, ep_filter: int = 0) -> JsonDict:
    """返回控制台对接就绪的进度+分析字典。``ep_filter>0`` 只统计该集。"""
    eps = [(n, cards) for n, cards in _episodes(pc) if not ep_filter or n == ep_filter]

    img_buckets = {"done": 0, "error": 0, "inflight": 0, "pending": 0}
    vid_buckets = {"done": 0, "error": 0, "inflight": 0, "pending": 0}
    stage_counts: dict[str, int] = {"draftframe": 0, "video": 0, "done": 0}
    models: dict[str, int] = {}
    resolutions: dict[str, int] = {}
    total_takes = 0
    shots_with_takes = 0
    max_takes = 0
    done_shot_takes = 0       # 仅"已出片镜"的 take 数(算"几次抽卡才出一条可用"用,口径干净)
    planned = 0
    todo: list[JsonDict] = []
    eps_out: list[JsonDict] = []

    for ep_num, cards in eps:
        ep_planned = len(cards)
        ep_video_done = 0
        for c in cards:
            planned += 1
            img_s = as_str(c.get("imageStatus")) or "pending"
            vid_s = as_str(c.get("videoStatus")) or "pending"
            img_buckets[_status_bucket(img_s)] += 1
            vb = _status_bucket(vid_s)
            vid_buckets[vb] += 1
            stage_counts[_console_stage(c)] = stage_counts.get(_console_stage(c), 0) + 1
            if vb == "done":
                ep_video_done += 1

            takes = dict_list(c.get("videoHistory"))
            if takes:
                shots_with_takes += 1
                total_takes += len(takes)
                max_takes = max(max_takes, len(takes))
                if vb == "done":
                    done_shot_takes += len(takes)
                for t in takes:
                    m = as_str(t.get("model"))
                    if m:
                        models[m] = models.get(m, 0) + 1
                    r = as_str(t.get("resolution"))
                    if r:
                        resolutions[r] = resolutions.get(r, 0) + 1

            if vb in ("pending", "error"):
                todo.append({"ref": f"E{ep_num}#{c.get('order')}", "id": c.get("id"),
                             "videoStatus": vid_s, "imageStatus": img_s,
                             "why": "出片失败" if vb == "error" else ("待出片" if img_s == _DONE else "待静帧")})

        eps_out.append({
            "episode": ep_num, "shots": ep_planned, "videoDone": ep_video_done,
            "yield": round(ep_video_done / ep_planned, 3) if ep_planned else 0.0,
        })

    video_done = vid_buckets["done"]
    # 出片率(§9.4):已验收出片镜 / 计划镜。返工:每"已出片镜"平均抽卡次数(只算已出片镜
    # 自己的 takes,口径干净,不会出现 avg>max)。
    avg_takes = round(done_shot_takes / video_done, 2) if video_done else 0.0
    return {
        "module": "drama",
        "project": as_str(pc.get("name")) or as_str(pc.get("title")),
        "videoGenModel": as_str(pc.get("videoGenModel")),
        "aspectRatio": as_str(pc.get("aspectRatio")),
        "totals": {"episodes": len(eps), "shots": planned},
        "image": img_buckets,
        "video": vid_buckets,
        "yield": {"videoDone": video_done, "planned": planned,
                  "rate": round(video_done / planned, 3) if planned else 0.0},
        "retries": {"shotsWithTakes": shots_with_takes, "totalTakes": total_takes,
                    "avgTakesPerDoneShot": avg_takes, "maxTakes": max_takes},
        "models": models,
        "resolutions": resolutions,
        "stageProgress": stage_counts,
        "shotsNeedingWork": todo,
        "episodes": eps_out,
        "note": "成本不在此(见 admin-panel settle/Finance);本表给产能/出片率/返工维度",
    }


def render_stats(s: JsonDict) -> str:
    """人读摘要(CLI 默认)。"""
    out: list[str] = ["=" * 60]
    out.append(f"生产进度 · {s.get('project') or '(未命名)'} · {s.get('module')} · {s.get('videoGenModel') or '?'}")
    out.append("=" * 60)
    t = s.get("totals", {})
    y = s.get("yield", {})
    r = s.get("retries", {})
    out.append(f"  集数 {t.get('episodes')} · 计划镜 {t.get('shots')}")
    out.append(f"  出片率 {y.get('rate', 0) * 100:.1f}%  ({y.get('videoDone')}/{y.get('planned')} 已出片)")
    img = s.get("image", {}); vid = s.get("video", {})
    out.append(f"  静帧: done {img.get('done')} · 进行 {img.get('inflight')} · 待 {img.get('pending')} · 错 {img.get('error')}")
    out.append(f"  出片: done {vid.get('done')} · 进行 {vid.get('inflight')} · 待 {vid.get('pending')} · 错 {vid.get('error')}")
    out.append(f"  返工: 已出片镜平均 {r.get('avgTakesPerDoneShot')} 次抽卡 · 最多 {r.get('maxTakes')} 次")
    if s.get("models"):
        out.append("  模型分布: " + ", ".join(f"{k}×{v}" for k, v in s["models"].items()))
    todo = s.get("shotsNeedingWork", [])
    if todo:
        out.append(f"  待办 {len(todo)} 镜:")
        for w in todo[:8]:
            out.append(f"    · {w['ref']}  {w['why']}")
        if len(todo) > 8:
            out.append(f"    …… 还有 {len(todo) - 8} 镜")
    out.append("=" * 60)
    return "\n".join(out)


__all__ = ["compute_production_stats", "render_stats"]
