# -*- coding: utf-8 -*-
"""P02: reference model — segment <-> materials tables"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
d = json.load(open(os.path.join(SCR, "draft_info.json"), "r", encoding="utf-8"))
mat = d["materials"]; tracks = d["tracks"]
idmap = {}
for tbl, arr in mat.items():
    for m in arr:
        idmap.setdefault(m.get("id"), []).append(tbl)

L = []
def w(s=""): L.append(s)

vt = tracks[0]; tt = tracks[1]
vsegs = vt["segments"]; tsegs = tt["segments"]

w("## 1. videos 表（全量）")
for m in mat["videos"]:
    w("```json")
    w(json.dumps(m, ensure_ascii=False, indent=1))
    w("```")
w()

w("## 2. 视频段 -> material_id 去重")
vids = collections.Counter(s["material_id"] for s in vsegs)
w("- 视频段总数: %d" % len(vsegs))
w("- 不同 material_id 数: %d" % len(vids))
for k, c in vids.most_common():
    w("  - `%s` 被 %d 个 segment 引用, 所属表=%s" % (k, c, idmap.get(k)))
w()

w("## 3. 视频段 -> extra_material_refs 表命中统计")
refcnt = collections.Counter()
refarr_len = collections.Counter()
for s in vsegs:
    refs = s.get("extra_material_refs") or []
    refarr_len[len(refs)] += 1
    for r in refs:
        refcnt[idmap.get(r, ["<UNRESOLVED>"])[0]] += 1
w("- extra_material_refs 长度分布: %s" % dict(refarr_len))
w("- 被引用的表: %s" % dict(refcnt))
w()

w("## 4. 逐表引用计数（引用该材料的 segment 数）")
rev = collections.defaultdict(collections.Counter)
for t in tracks:
    for s in t.get("segments", []):
        rev[s["material_id"]][idmap.get(s["material_id"], ["<UNRESOLVED>"])[0]] += 1
        for r in (s.get("extra_material_refs") or []):
            rev[r][idmap.get(r, ["<UNRESOLVED>"])[0]] += 1
for tbl in sorted(mat):
    arr = mat[tbl]
    if not arr: continue
    counts = [rev[m["id"]][tbl] for m in arr]
    zero = sum(1 for c in counts if c == 0)
    w("- `%s`: 条数=%d 引用次数 min/median/max = %d/%d/%d, 零引用=%d" % (
        tbl, len(arr), min(counts), sorted(counts)[len(counts)//2], max(counts), zero))
w()

w("## 5. 孤儿材料检查（在表里但无任何 segment 引用）")
for tbl in sorted(mat):
    arr = mat[tbl]
    if not arr: continue
    orph = [m["id"] for m in arr if rev[m["id"]][tbl] == 0]
    if orph:
        w("- `%s`: %d 个孤儿: %s" % (tbl, len(orph), [o[:8] for o in orph[:5]]))
w()

w("## 6. 悬空引用检查（segment 引用了不存在的 id）")
dang = collections.Counter()
for t in tracks:
    for s in t.get("segments", []):
        if s["material_id"] not in idmap: dang["material_id"] += 1
        for r in (s.get("extra_material_refs") or []):
            if r not in idmap: dang["extra"] += 1
        for k in (s.get("keyframe_refs") or []):
            if k not in idmap: dang["keyframe"] += 1
w("- %s" % (dict(dang) if dang else "无悬空引用"))
w()

w("## 7. keyframe_refs 分析")
kf = collections.Counter()
kftype = collections.Counter()
for t in tracks:
    for s in t.get("segments", []):
        krs = s.get("keyframe_refs") or []
        kf[len(krs)] += 1
        for k in krs:
            kftype[idmap.get(k, ["<UNRESOLVED>"])[0]] += 1
w("- keyframe_refs 长度分布: %s" % dict(kf))
w("- 指向的表: %s" % dict(kftype))
w("- 顶层 keyframes 键: %s" % d["keyframes"].keys())
w("- 顶层 keyframes 各数组长度: %s" % {k: len(v) for k, v in d["keyframes"].items()})
w()

w("## 8. speeds 表（前 3 条 + 值分布）")
for m in mat["speeds"][:3]:
    w("```json"); w(json.dumps(m, ensure_ascii=False)); w("```")
sp = collections.Counter()
for m in mat["speeds"]:
    sp[json.dumps({k: v for k, v in m.items() if k != "id"}, sort_keys=True)] += 1
w("- speeds 表内 (去 id) 取值种类: %s" % dict(sp))
segsp = collections.Counter(s["speed"] for s in vsegs)
w("- segment.speed 取值分布: %s" % dict(segsp))
w()

w("## 9. texts 表（首条全量）")
w("```json")
w(json.dumps(mat["texts"][0], ensure_ascii=False, indent=1))
w("```")
w()
w("## 10. material_animations 首条")
w("```json")
w(json.dumps(mat["material_animations"][0], ensure_ascii=False, indent=1))
w("```")

open(os.path.join(OUT, "02_refs.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))