# -*- coding: utf-8 -*-
"""
draft_stats.py —— 剪映草稿数据模型统计器（只读）

用法:
    python draft_stats.py <draft_info.json> [--json out.json]

输出:
    - 顶层 schema / materials 表台账 / tracks 台账
    - 引用图统计：每个 material 被多少 segment 引用（引用计数）
    - 时间模型：主轨累计 vs draft.duration，source/target 不变式
    - 素材去重效率：videos 行数 vs 视频段数 vs 不同 path

只读，不写任何草稿文件。
"""
import json, os, sys, collections

UNIT = "\u00b5s"


def load(p):
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def build_index(materials):
    """id -> [表名, ...]（同一 id 理论上只能落一张表）"""
    idx = {}
    for tbl, arr in materials.items():
        for m in (arr or []):
            if isinstance(m, dict) and "id" in m:
                idx.setdefault(m["id"], []).append(tbl)
    return idx


def collect_refs(d):
    """返回 [(track_idx, track_type, seg, ref_kind, ref_id)]"""
    out = []
    for ti, t in enumerate(d.get("tracks") or []):
        for s in (t.get("segments") or []):
            if s.get("material_id"):
                out.append((ti, t.get("type"), s, "material_id", s["material_id"]))
            for r in (s.get("extra_material_refs") or []):
                out.append((ti, t.get("type"), s, "extra_material_refs", r))
            for r in (s.get("keyframe_refs") or []):
                out.append((ti, t.get("type"), s, "keyframe_refs", r))
            for r in (s.get("common_keyframes") or []):
                if isinstance(r, str):
                    out.append((ti, t.get("type"), s, "common_keyframes", r))
    return out


def refcount(d):
    idx = build_index(d.get("materials") or {})
    rc = collections.defaultdict(lambda: collections.Counter())
    dangling = collections.Counter()
    slot = collections.defaultdict(collections.Counter)
    for ti, ty, seg, kind, rid in collect_refs(d):
        tabs = idx.get(rid)
        if not tabs:
            dangling[kind] += 1
            continue
        rc[rid][tabs[0]] += 1
        if kind == "extra_material_refs":
            i = (seg.get("extra_material_refs") or []).index(rid)
            slot[(ty, i)][tabs[0]] += 1
    return idx, rc, dangling, slot


def time_report(d):
    """时间模型：主轨累计 / 全轨最大 end / source vs target"""
    r = {}
    trs = d.get("tracks") or []
    main = trs[0] if trs else None
    segs = (main or {}).get("segments") or []
    r["canvas"] = d.get("canvas_config")
    r["fps"] = d.get("fps")
    r["duration"] = d.get("duration")
    r["main_type"] = (main or {}).get("type")
    r["main_segs"] = len(segs)

    tot = 0
    cont = True
    cur = 0
    srcviol = 0
    for s in segs:
        tg = s.get("target_timerange") or {}
        st, du = tg.get("start", 0), tg.get("duration", 0)
        tot += du
        if st != cur:
            cont = False
        cur = st + du
        sr = s.get("source_timerange") or {}
        sp = s.get("speed", 1) or 1
        if sr and sr.get("duration") is not None:
            if abs(sr["duration"] - du * sp) > 1e-6:
                srcviol += 1
    r["main_sum"] = tot
    r["main_sum_minus_duration"] = (d.get("duration") or 0) - tot
    r["main_contiguous"] = cont

    allmax = 0
    per_track = []
    for t in trs:
        mx = 0
        for s in (t.get("segments") or []):
            tg = s.get("target_timerange") or {}
            mx = max(mx, tg.get("start", 0) + tg.get("duration", 0))
        per_track.append({"type": t.get("type"), "name": t.get("name"), "end": mx,
                          "segs": len(t.get("segments") or [])})
        allmax = max(allmax, mx)
    r["tracks"] = per_track
    r["all_track_max_end"] = allmax
    r["duration_minus_all_max_end"] = (d.get("duration") or 0) - allmax
    r["source_target_violations"] = srcviol

    # 素材时长越界
    matdur = {}
    for tbl in ("videos", "audios"):
        for m in (d.get("materials", {}).get(tbl) or []):
            matdur[m.get("id")] = m.get("duration")
    over = 0
    worst = None
    for t in trs:
        for s in (t.get("segments") or []):
            sr = s.get("source_timerange") or {}
            md = matdur.get(s.get("material_id"))
            if not sr or md is None:
                continue
            end = sr.get("start", 0) + sr.get("duration", 0)
            if end > md:
                over += 1
                if worst is None or end - md > worst[1]:
                    worst = (s.get("id"), end - md)
    r["source_overflow"] = over
    r["source_overflow_worst"] = worst
    return r


def dedup_report(d):
    mat = d.get("materials") or {}
    trs = d.get("tracks") or []
    v = mat.get("videos") or []
    mvs = next((t for t in trs if t.get("type") == "video"), None)
    nseg = len((mvs or {}).get("segments") or [])
    segmats = {(s.get("material_id") if s else None) for s in ((mvs or {}).get("segments") or [])}
    return {
        "videos_rows": len(v),
        "videos_unique_id": len({m.get("id") for m in v}),
        "videos_unique_path": len({m.get("path") for m in v}),
        "videos_unique_name": len({m.get("material_name") for m in v}),
        "video_segments": nseg,
        "video_segments_unique_material": len(segmats),
        "fanout": (nseg / len(v)) if v else None,
    }


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    p = sys.argv[1]
    d = load(p)
    mat = d.get("materials") or {}
    trs = d.get("tracks") or []
    idx, rc, dangling, slot = refcount(d)

    print("=" * 78)
    print("DRAFT: %s" % p)
    print("=" * 78)
    print("顶层键 %d / materials 表 %d / tracks %d" % (len(d), len(mat), len(trs)))
    print()

    print("-- materials 非空表台账 " + "-" * 40)
    for tbl in sorted(mat):
        arr = mat[tbl] or []
        if not arr:
            continue
        counts = [sum(rc[m["id"]].values()) for m in arr if isinstance(m, dict) and "id" in m]
        counts = [c for c in counts if c is not None]
        print("  %-26s 条数=%-5d 引用次数 min/med/max = %s/%s/%s 零引用=%d" % (
            tbl, len(arr),
            min(counts) if counts else "-",
            sorted(counts)[len(counts) // 2] if counts else "-",
            max(counts) if counts else "-",
            sum(1 for c in counts if c == 0)))
    print()

    print("-- tracks 台账 " + "-" * 47)
    for i, t in enumerate(trs):
        segs = t.get("segments") or []
        ris = collections.Counter(s.get("render_index") for s in segs)
        tris = collections.Counter(s.get("track_render_index") for s in segs)
        print("  #%d type=%-6s name=%-8r flag=%s attribute=%s segs=%d render_index=%s tri=%s" % (
            i, t.get("type"), t.get("name"), t.get("flag"), t.get("attribute"),
            len(segs), dict(ris), dict(tris)))
    print()

    print("-- 引用槽位（extra_material_refs 位置 -> 表）" + "-" * 14)
    for k in sorted(slot):
        print("  track=%-6s refs[%d] -> %s" % (k[0], k[1], dict(slot[k])))
    print()

    print("-- 悬空引用 " + "-" * 49)
    print("  %s" % (dict(dangling) if dangling else "无"))
    print()

    print("-- 时间模型 " + "-" * 49)
    tr = time_report(d)
    for k in ("duration", "main_sum", "main_sum_minus_duration", "all_track_max_end",
              "duration_minus_all_max_end", "main_contiguous", "source_target_violations",
              "source_overflow", "source_overflow_worst"):
        print("  %-28s = %s" % (k, tr[k]))
    for t in tr["tracks"]:
        print("  track %-6s end=%-12d segs=%d name=%r" % (t["type"], t["end"], t["segs"], t["name"]))
    print()

    print("-- 素材去重 " + "-" * 49)
    dd = dedup_report(d)
    for k, v in dd.items():
        print("  %-30s = %s" % (k, v))

    if "--json" in sys.argv:
        out = sys.argv[sys.argv.index("--json") + 1]
        payload = {"time": tr, "dedup": dd,
                   "refcount": {k: dict(v) for k, v in rc.items()},
                   "dangling": dict(dangling),
                   "slot": {"%s[%d]" % k: dict(v) for k, v in slot.items()}}
        with open(out, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=1)
        print("\n[wrote] %s" % out)
    return 0


if __name__ == "__main__":
    sys.exit(main())