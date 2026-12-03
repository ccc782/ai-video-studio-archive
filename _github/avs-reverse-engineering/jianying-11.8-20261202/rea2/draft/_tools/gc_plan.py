# -*- coding: utf-8 -*-
"""
gc_plan.py —— 删段回收计划器（只读，不动草稿）

用法:
    python gc_plan.py <draft.json> --drop <seg_id> [--drop <seg_id> ...]
    python gc_plan.py <draft.json> --drop-index video:0,5,9
    python gc_plan.py <draft.json> --dry-empty-track     # 只列空轨

实现 DRAFT-MODEL.md 1.6 节的回收规则:
  - 宿主材料（material_id）: refcount>1 保留；==1 回收
  - 附属材料（extra_material_refs）: 设计上 1:1，段删即回收
  - 关键帧（keyframe_refs + 顶层 keyframes.*）: 按 id 反向清
  - 轨道: 段全删则整轨移除，后续轨 render_index 需重排（这里只报告，不改）
  - draft.duration: 全轨最大 end，重算而不是相减
悬空引用（1.7 节的实测情况）一律按"不存在"跳过，不抛异常。
"""
import json, sys, argparse


def build_idx(materials):
    idx = {}
    for tbl, arr in (materials or {}).items():
        for m in (arr or []):
            if isinstance(m, dict) and "id" in m:
                idx.setdefault(m["id"], tbl)
    return idx


def refs_of(seg):
    out = []
    if seg.get("material_id"):
        out.append(("material_id", seg["material_id"]))
    for r in (seg.get("extra_material_refs") or []):
        out.append(("extra_material_refs", r))
    for r in (seg.get("keyframe_refs") or []):
        out.append(("keyframe_refs", r))
    for r in (seg.get("common_keyframes") or []):
        if isinstance(r, str):
            out.append(("common_keyframes", r))
    return out


def plan(d, drop_ids):
    idx = build_idx(d.get("materials"))
    total = {}
    rows = {}
    for ti, t in enumerate(d.get("tracks") or []):
        for s in (t.get("segments") or []):
            for kind, rid in refs_of(s):
                total[rid] = total.get(rid, 0) + 1
                rows.setdefault(rid, []).append((ti, s.get("id"), kind))

    reap, keep, missing = [], [], []
    seen = set()
    for ti, t in enumerate(d.get("tracks") or []):
        for s in (t.get("segments") or []):
            if s.get("id") not in drop_ids:
                continue
            for kind, rid in refs_of(s):
                if rid in seen:
                    continue
                seen.add(rid)
                tbl = idx.get(rid)
                if tbl is None:
                    missing.append((rid, kind, "引用了不存在的材料"))
                    continue
                left = total.get(rid, 0) - sum(
                    1 for x in rows.get(rid, []) if x[1] in drop_ids)
                (reap if left <= 0 else keep).append((rid, tbl, kind, left))

    drop_tracks = []
    for ti, t in enumerate(d.get("tracks") or []):
        segs = t.get("segments") or []
        if segs and all(s.get("id") in drop_ids for s in segs):
            drop_tracks.append((ti, t.get("type"), len(segs)))

    after = []
    newmax = 0
    for ti, t in enumerate(d.get("tracks") or []):
        mx = 0
        n = 0
        for s in (t.get("segments") or []):
            if s.get("id") in drop_ids:
                continue
            n += 1
            tg = s.get("target_timerange") or {}
            mx = max(mx, tg.get("start", 0) + tg.get("duration", 0))
        after.append((ti, t.get("type"), n, mx))
        newmax = max(newmax, mx)

    old_dur = d.get("duration") or 0
    dur_used = set()
    for ti, t in enumerate(d.get("tracks") or []):
        for s in (t.get("segments") or []):
            tg = s.get("target_timerange") or {}
            if tg.get("start", 0) + tg.get("duration", 0) == old_dur:
                dur_used.add(ti)

    return dict(reap=reap, keep=keep, missing=missing, drop_tracks=drop_tracks,
                after=after, old_dur=old_dur, new_dur=newmax,
                dur_owners=sorted(dur_used))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("draft")
    ap.add_argument("--drop", action="append", default=[])
    ap.add_argument("--drop-index", default=None,
                    help="形如 video:0,5,9 —— 按轨道类型 + 段下标删")
    ap.add_argument("--dry-empty-track", action="store_true")
    a = ap.parse_args()

    d = json.load(open(a.draft, encoding="utf-8"))
    drops = set(a.drop)

    if a.drop_index:
        ty, idxs = a.drop_index.split(":", 1)
        want = {int(x) for x in idxs.split(",") if x.strip()}
        for t in (d.get("tracks") or []):
            if t.get("type") != ty:
                continue
            for i, s in enumerate(t.get("segments") or []):
                if i in want:
                    drops.add(s["id"])

    if not drops:
        print("空轨检查：")
        for i, t in enumerate(d.get("tracks") or []):
            if not (t.get("segments") or []):
                print("  tracks[%d] type=%s 为空轨" % (i, t.get("type")))
        return 0

    p = plan(d, drops)
    print("=" * 78)
    print("DROP %d 段  →  %s" % (len(drops), sorted(x[:8] for x in drops)))
    print("=" * 78)

    print("\n[回收] %d 条材料" % len(p["reap"]))
    for rid, tbl, kind, left in p["reap"][:40]:
        print("  - %-26s %s  (%s, 删后剩 %d 个引用)" % (tbl, rid[:12], kind, left))
    if len(p["reap"]) > 40:
        print("  … 共 %d 条" % len(p["reap"]))

    print("\n[保留] %d 条材料（还有别的段在用）" % len(p["keep"]))
    for rid, tbl, kind, left in p["keep"][:20]:
        print("  - %-26s %s  (%s, 删后剩 %d 个引用)" % (tbl, rid[:12], kind, left))
    if len(p["keep"]) > 20:
        print("  … 共 %d 条" % len(p["keep"]))

    if p["missing"]:
        print("\n[悬空] %d 条——引用指向不存在的材料，按不存在跳过" % len(p["missing"]))
        for rid, kind, why in p["missing"][:10]:
            print("  - %s  (%s) %s" % (rid[:12], kind, why))

    if p["drop_tracks"]:
        print("\n[整轨回收] %d 条（段全删）" % len(p["drop_tracks"]))
        for ti, ty, n in p["drop_tracks"]:
            print("  - tracks[%d] type=%s 原 %d 段" % (ti, ty, n))
        print("  → 删除后所有轨道的 render_index 需要重排（INV-15）")

    print("\n[剩余轨道]")
    for ti, ty, n, mx in p["after"]:
        print("  tracks[%d] type=%-6s segs=%-4d end=%d" % (ti, ty, n, mx))

    print("\n[duration]")
    print("  旧值 = %d µs" % p["old_dur"])
    print("  重算 = %d µs  (全轨最大 end，不是相减)" % p["new_dur"])
    print("  Δ    = %d µs" % (p["new_dur"] - p["old_dur"]))
    if p["new_dur"] != p["old_dur"]:
        print("  决定 duration 的轨道下标: %s" % p["dur_owners"])
    return 0


if __name__ == "__main__":
    sys.exit(main())