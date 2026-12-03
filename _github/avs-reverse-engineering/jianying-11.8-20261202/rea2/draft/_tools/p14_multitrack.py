# -*- coding: utf-8 -*-
"""P14: 多轨草稿的 render_index 语义 + duration 漂移 + 素材去重键"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
RC = os.path.join(ROOT, ".recycle_bin")
L = []
def w(s=""): L.append(s)

cand = []
for dp, dn, fn in os.walk(ROOT):
    if "旧稿归档" in dp: continue
    if "draft_info.json" in fn:
        p = os.path.join(dp, "draft_info.json")
        try:
            if open(p, "rb").read(1) != b"{": continue
            d = json.load(open(p, encoding="utf-8"))
        except Exception:
            continue
        cand.append((p, d))

w("# 1) 找 video+text+text+audio+text 的草稿，逐轨 dump")
for p, d in cand:
    sig = tuple(t.get("type") for t in d["tracks"])
    if sig == ("video", "text", "text", "audio", "text"):
        w("## %s" % p)
        w("- duration=%s" % d.get("duration"))
        mat = d["materials"]
        w("- 非空材料表: %s" % {k: len(v) for k, v in mat.items() if v})
        for i, t in enumerate(d["tracks"]):
            segs = t["segments"]
            w("- track#%d type=%s flag=%s attribute=%s name=%r id=%s segs=%d" % (
                i, t.get("type"), t.get("flag"), t.get("attribute"), t.get("name"),
                t.get("id", "")[:8], len(segs)))
            w("  - render_index: %s" % dict(collections.Counter(s.get("render_index") for s in segs)))
            w("  - track_render_index: %s" % dict(collections.Counter(s.get("track_render_index") for s in segs)))
            w("  - track_attribute: %s" % dict(collections.Counter(s.get("track_attribute") for s in segs)))
            mid = collections.Counter(s.get("material_id") for s in segs)
            w("  - material_id 去重数: %d / %d 段" % (len(mid), len(segs)))
            w("  - extra_material_refs 长度: %s" % dict(collections.Counter(
                len(s.get("extra_material_refs") or []) for s in segs)))
            ids_ = [s["id"] for s in segs]
            w("  - 段 id 重复: %s" % ("无" if len(set(ids_)) == len(ids_) else "有"))
        w()

w("# 2) 2.陪玩乱玩梗直接飞升：294 视频段 / 294 videos 行 —— 去重键检查")
p = os.path.join(RC, "2.陪玩乱玩梗直接飞升", "draft_info.json")
d = json.load(open(p, encoding="utf-8"))
v = d["materials"]["videos"]
w("- videos 行数=%d, 不同 id=%d, 不同 path=%d, 不同 material_name=%d" % (
    len(v), len({m.get("id") for m in v}), len({m.get("path") for m in v}),
    len({m.get("material_name") for m in v})))
w("- 视频段数=%d, 不同 material_id=%d" % (
    len(d["tracks"][0]["segments"]), len({s["material_id"] for s in d["tracks"][0]["segments"]})))
w("- duration=%s 主轨求和=%d 差=%d" % (
    d.get("duration"),
    sum(s["target_timerange"]["duration"] for s in d["tracks"][0]["segments"]),
    (d.get("duration") or 0) - sum(s["target_timerange"]["duration"] for s in d["tracks"][0]["segments"])))
w("- transitions 表条数: %d" % len(d["materials"].get("transitions") or []))
w("- 主轨相邻段 gap 分布: %s" % dict(collections.Counter(
    d["tracks"][0]["segments"][i+1]["target_timerange"]["start"] -
    (d["tracks"][0]["segments"][i]["target_timerange"]["start"] +
     d["tracks"][0]["segments"][i]["target_timerange"]["duration"])
    for i in range(len(d["tracks"][0]["segments"]) - 1))))
w("- 每段 target.duration 种类数=%d ; source.duration 种类数=%d" % (
    len({s["target_timerange"]["duration"] for s in d["tracks"][0]["segments"]}),
    len({(s.get("source_timerange") or {}).get("duration") for s in d["tracks"][0]["segments"]})))
w("- transition 样本: %s" % json.dumps((d["materials"].get("transitions") or [])[:2], ensure_ascii=False)[:400])
w("- 段里是否有 extra 指向 transitions: %s" % collections.Counter(
    len(s.get("extra_material_refs") or []) for s in d["tracks"][0]["segments"]))
w()

w("# 3) 各草稿 videos 行 id 唯一性 + 段-材料基数")
for p, d in cand:
    nm = os.path.basename(os.path.dirname(p))
    v = d["materials"].get("videos") or []
    segs = d["tracks"][0]["segments"] if d["tracks"] else []
    ids = [m.get("id") for m in v]
    w("- `%s`: videos=%d (唯一 id %d) 视频段=%d 不同 material_id=%d" % (
        nm, len(v), len(set(ids)), len(segs), len({s.get("material_id") for s in segs})))

open(os.path.join(OUT, "14_multitrack.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))