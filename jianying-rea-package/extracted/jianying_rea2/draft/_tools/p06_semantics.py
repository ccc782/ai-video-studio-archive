# -*- coding: utf-8 -*-
"""P06: 引擎体重复材料 / render_index / track flag 语义"""
import json, os, collections, hashlib

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ENG = os.path.join(SCR, "engine")
L = []
def w(s=""): L.append(s)

e = json.load(open(os.path.join(ENG, "B4903C74.load.json"), "r", encoding="utf-8"))
d = json.load(open(os.path.join(ENG, "snaptest_draft_info.json"), "r", encoding="utf-8"))

def h(o):
    return hashlib.md5(json.dumps(o, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:10]

w("## 引擎体里重复 id 的材料（同 id 多条）是否逐条相同？")
for tbl in ("videos", "canvases", "material_colors", "placeholder_infos",
            "sound_channel_mappings", "vocal_separations", "speeds", "audios", "texts"):
    arr = e["materials"].get(tbl) or []
    if not arr: continue
    ids = collections.Counter(m.get("id") for m in arr)
    dup = {k: v for k, v in ids.items() if v > 1}
    hs = collections.Counter(h(m) for m in arr)
    w("- `%s`: %d 条 / %d 个不同 id / %d 种不同内容 ; 重复 id: %s" % (
        tbl, len(arr), len(ids), len(hs), [(k[:8], v) for k, v in list(dup.items())[:4]]))
    if dup:
        # 取第一个重复 id 的各条对比
        k = list(dup)[0]
        variants = [m for m in arr if m.get("id") == k]
        w("  - 该 id 的 %d 条内容是否全等: %s ; 不同内容种类=%d" % (
            len(variants), len(set(h(x) for x in variants)) == 1, len(set(h(x) for x in variants))))
        if len(set(h(x) for x in variants)) > 1:
            a, b = variants[0], variants[1]
            diff = {kk: (a.get(kk), b.get(kk)) for kk in set(a) | set(b) if a.get(kk) != b.get(kk)}
            w("  - 差异字段: %s" % list(diff)[:12])
w()

w("## extra_material_refs 顺序语义（引擎体 video seg[0] 6 个 ref 分别落在哪个表）")
idmap = {}
for tbl, arr in e["materials"].items():
    for m in arr:
        idmap.setdefault(m.get("id"), []).append(tbl)
refs = e["tracks"][0]["segments"][0]["extra_material_refs"]
for i, r in enumerate(refs):
    w("- [%d] `%s` -> %s" % (i, r, idmap.get(r)))
w()
w("## 全库 extra_material_refs 位置 -> 表 的对应（引擎体）")
pos = collections.defaultdict(collections.Counter)
lens = collections.Counter()
for t in e["tracks"]:
    for s in t.get("segments", []):
        rr = s.get("extra_material_refs") or []
        lens[(t.get("type"), len(rr))] += 1
        for i, r in enumerate(rr):
            tabs = idmap.get(r) or ["<UNRESOLVED>"]
            pos[(t.get("type"), i)][tabs[0]] += 1
for k in sorted(lens):
    w("- track=`%s` refs 长度 %d : %d 段" % (k[0], k[1], lens[k]))
for k in sorted(pos):
    w("- track=`%s` refs[%d] -> %s" % (k[0], k[1], dict(pos[k])))
w()

w("## render_index / track_render_index 语义")
for tag, x in (("引擎体", e), ("draft_info", d)):
    w("### %s" % tag)
    for ti, t in enumerate(x["tracks"]):
        vals = [(s.get("render_index"), s.get("track_render_index"), s.get("track_attribute"),
                 s.get("id", "")[:8], (s.get("target_timerange") or {}).get("start")) for s in t["segments"]]
        w("- track#%d type=%s (flag=%s attribute=%s): %d 段" % (
            ti, t.get("type"), t.get("flag"), t.get("attribute"), len(vals)))
        for v in vals[:6]:
            w("    - render_index=%s track_render_index=%s track_attribute=%s id=%s start=%s" % v)
        ri = collections.Counter(v[0] for v in vals)
        tri = collections.Counter(v[1] for v in vals)
        w("    - render_index 分布: %s" % dict(ri))
        w("    - track_render_index 分布: %s" % dict(tri))
    w()

w("## 段顺序 vs target.start 顺序（引擎体主轨是否按 start 排序存储）")
for ti, t in enumerate(e["tracks"]):
    if t.get("type") != "video": continue
    st = [(s.get("target_timerange") or {}).get("start", 0) for s in t["segments"]]
    cum = 0; calc = []
    for s in t["segments"]:
        calc.append(cum)
        cum += (s.get("target_timerange") or {}).get("duration", 0)
    w("- 主轨 %d 段：显式 start 全缺省? %s" % (len(st), all(
        "start" not in (s.get("target_timerange") or {}) for s in t["segments"])))
    w("- 按 duration 累加推出的 start 序列前 10: %s" % calc[:10])
    w("- 累加总长 = %d ; draft.duration(引擎体) = %d" % (cum, e.get("duration")))
w()

w("## audios/texts 主表条数 vs 段数")
for tbl in ("audios", "texts", "videos", "speeds"):
    arr = e["materials"].get(tbl) or []
    nids = len(set(m.get("id") for m in arr))
    w("- `%s`: 条数 %d, 不同 id %d" % (tbl, len(arr), nids))
w()

w("## 引擎体 speeds 表取值")
sp = collections.Counter(json.dumps({k: v for k, v in m.items() if k != "id"}, sort_keys=True)
                          for m in e["materials"]["speeds"])
for k, v in sp.items():
    w("- %s × %d" % (k, v))
w()
w("## 引擎体 sound_channel_mappings 首条 + vocal_separations 首条 + canvases 首条 + material_colors 首条")
for tbl in ("sound_channel_mappings", "vocal_separations", "canvases", "material_colors", "placeholder_infos"):
    arr = e["materials"].get(tbl) or []
    if arr:
        w("- `%s`[0]: %s" % (tbl, json.dumps(arr[0], ensure_ascii=False)[:400]))
w()

w("## draft_info 里这些表为何为空 (对照)")
for tbl in ("canvases", "material_colors", "sound_channel_mappings", "vocal_separations", "placeholder_infos"):
    w("- draft_info.materials.`%s` = %s" % (tbl, json.dumps(d["materials"].get(tbl))))

open(os.path.join(OUT, "06_semantics.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))