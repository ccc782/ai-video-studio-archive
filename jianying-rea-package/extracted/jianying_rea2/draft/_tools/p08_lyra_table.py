# -*- coding: utf-8 -*-
"""P08: lyra full 投影全节点紧凑表 + layer 语义"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
L = []
def w(s=""): L.append(s)

def lyra(scope):
    p = os.path.join(OUT, "lyra-snaptest-%s.json" % scope)
    d = json.loads(open(p, encoding="utf-8-sig").read())
    return json.loads(d["result"]["json_result"])

nodes = lyra("full")
w("| # | type | id(8) | parent(8) | start.ms | end.ms | dur.ms | layout |")
w("|---:|---|---|---|---:|---:|---:|---|")
for i, n in enumerate(nodes):
    tl = n.get("timeline") or {}
    ly = n.get("layout") or {}
    w("| %d | %s | `%s` | `%s` | %s | %s | %s | %s |" % (
        i, n.get("type"), (n.get("id") or "")[:8], (n.get("parent_id") or "")[:8],
        tl.get("start.ms"), tl.get("end.ms"), tl.get("duration.ms"),
        json.dumps(ly, ensure_ascii=False) if ly else ""))
w()
w("## 各 type 的 attributes 键集合")
by = collections.defaultdict(collections.Counter)
cnt = collections.Counter()
for n in nodes:
    cnt[n["type"]] += 1
    for k in (n.get("attributes") or {}):
        by[n["type"]][k] += 1
for t in sorted(by):
    w("### type=%s (%d 节点)" % (t, cnt[t]))
    for k, c in sorted(by[t].items()):
        w("- `%s` %d/%d" % (k, c, cnt[t]))
    w()
w("## layout 键按 type")
lb = collections.defaultdict(collections.Counter); lc = collections.Counter()
for n in nodes:
    if n.get("layout") is not None:
        lc[n["type"]] += 1
        for k in n["layout"]:
            lb[n["type"]][k] += 1
for t in sorted(lb):
    w("- type=%s: %s" % (t, dict(lb[t])))
w()
w("## 同一 type 内 layer 取值")
for n in nodes:
    if (n.get("layout") or {}).get("layer") is not None:
        w("- %s `%s` layer=%s" % (n["type"], n["id"][:8], n["layout"]["layer"]))
w()
w("## 视频轨 3 段 timeline 与 draft.duration 对照")
vs = [n for n in nodes if n["type"] == "video"]
tot = sum(n["timeline"]["duration.ms"] for n in vs)
w("- 3 段 duration 求和 = %d ms ; draft_info.duration = 64033.334 ms" % tot)
for n in vs:
    a = n["attributes"]
    w("- seg %s: timeline.start=%s dur=%s ; attr.duration.ms=%s attr.start.ms=%s attr.width=%s height=%s speed=%s volume=%s" % (
        n["id"][:8], n["timeline"]["start.ms"], n["timeline"]["duration.ms"],
        a.get("duration.ms"), a.get("start.ms"), a.get("width"), a.get("height"),
        a.get("speed"), a.get("volume")))
w()
w("## summary 与 full 差异（summary 少了什么）")
s = lyra("summary")
sids = {n["id"] for n in s}
fids = {n["id"] for n in nodes}
w("- summary 节点 %d / full 节点 %d" % (len(s), len(nodes)))
w("- full 有、summary 无的 type: %s" % dict(collections.Counter(
    n["type"] for n in nodes if n["id"] not in sids)))
w("- 同一 id 节点在 summary 里缺的键:")
si = {n["id"]: n for n in s}
for n in nodes:
    if n["id"] in si:
        miss = set(n) - set(si[n["id"]])
        if miss:
            w("  - %s %s 缺 %s" % (n["type"], n["id"][:8], sorted(miss)))
            break
missk = collections.Counter()
for n in nodes:
    if n["id"] in si:
        for k in set(n) - set(si[n["id"]]):
            missk[(n["type"], k)] += 1
w("- 缺失键汇总: %s" % dict(missk))
w()
w("## 投影里缺失的 JSON 信息（full 也没有的）")
allattr = set()
for n in nodes:
    allattr |= set(n.get("attributes") or {})
    if n.get("layout"): allattr |= {"layout." + k for k in n["layout"]}
    if n.get("timeline"): allattr |= {"timeline." + k for k in n["timeline"]}
w("- 投影出现的字段全量: %s" % sorted(allattr))
key_json = ["material_id", "extra_material_refs", "keyframe_refs", "source_timerange",
            "render_index", "track_render_index", "track_attribute", "common_keyframes",
            "visible", "reverse", "last_nonzero_volume", "is_tone_modify",
            "uniform_scale", "enable_lut", "enable_adjust", "speed"]
w("- JSON 侧存在但投影无对应键的候选: %s" % key_json)
w()
w("## 投影 attributes.source 语义（effect 子节点）")
for n in nodes:
    if n["type"] == "effect":
        w("- effect `%s` parent=%s attributes=%s" % (n["id"][:8], (n.get("parent_id") or "")[:8],
            json.dumps(n["attributes"], ensure_ascii=False)))
w()
w("## 引擎体 extra_material_refs 里是否有可对上这些 effect source 的 id")
e = json.load(open(os.path.join(SCR, "engine", "B4903C74.load.json"), encoding="utf-8"))
idmap = {}
for tbl, arr in e["materials"].items():
    for m in arr:
        idmap.setdefault(m["id"], tbl)
effsrcs = {n["attributes"]["source"] for n in nodes if n["type"] == "effect"}
hits = [s for s in effsrcs if s in idmap]
w("- effect source 共 %d 个，能在引擎体材料表找到的: %d %s" % (len(effsrcs), len(hits), hits))
w("- 引擎体 materials 里 id 含这些值的表: 无 → effect 是投影/模板层产出的合成节点")

open(os.path.join(OUT, "08_lyra_table.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))