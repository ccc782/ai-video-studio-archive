# -*- coding: utf-8 -*-
"""P07: lyra extract 投影树 与 JSON 对照"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
L = []
def w(s=""): L.append(s)

def lyra(scope):
    p = os.path.join(OUT, "lyra-snaptest-%s.json" % scope)
    d = json.loads(open(p, encoding="utf-8-sig").read())
    return json.loads(d["result"]["json_result"])

for sc in ("summary", "full", "timeline"):
    nodes = lyra(sc)
    w("="*90); w("## lyra extract --scope %s : %d 节点" % (sc, len(nodes))); w("="*90)
    w("- 节点类型分布: %s" % dict(collections.Counter(n.get("type") for n in nodes)))
    w("- 顶层键分布:")
    kc = collections.Counter()
    for n in nodes:
        for k in n.keys():
            kc[k] += 1
    w("  %s" % dict(kc))
    w()

nodes = lyra("full")
w("="*90); w("## full 投影：draft 根节点"); w("="*90)
w("```json"); w(json.dumps(nodes[0], ensure_ascii=False, indent=1)); w("```")
w()
w("## full 投影：全部 track 节点")
for n in nodes:
    if n.get("type") == "track":
        w("- id=%s parent=%s attributes=%s" % (n["id"], n.get("parent_id"),
            json.dumps(n.get("attributes"), ensure_ascii=False)))
w()
w("## full 投影：track_index / flag 对照（track 节点 vs draft_info.tracks）")
d = json.load(open(os.path.join(SCR, "engine", "snaptest_draft_info.json"), encoding="utf-8"))
tl = [n for n in nodes if n.get("type") == "track"]
for i, (n, t) in enumerate(zip(tl, d["tracks"])):
    w("- #%d lyra: track_index=%s flag=%s id=%s | draft_info: flag=%s attribute=%s type=%s segs=%d" % (
        i, n["attributes"].get("track_index"), n["attributes"].get("flag"), n["id"],
        t.get("flag"), t.get("attribute"), t.get("type"), len(t["segments"])))
    w("   - lyra segments(%d) 首3=%s" % (len(n["attributes"].get("segments") or []),
        (n["attributes"].get("segments") or [])[:3]))
    w("   - draft_info segs 首3=%s" % [s["id"] for s in t["segments"][:3]])
w()
w("## full 投影：段节点 与 属性子节点 的关系")
bypar = collections.defaultdict(list)
for n in nodes:
    if n.get("parent_id"):
        bypar[n["parent_id"]].append(n)
segtypes = {"video", "image", "audio", "sound", "text", "subtitle", "sticker", "filter", "effect"}
for n in nodes:
    if n.get("type") in segtypes:
        kids = bypar.get(n["id"], [])
        w("- seg `%s` type=%s timeline=%s attrs=%s" % (
            n["id"][:8], n["type"], json.dumps(n.get("timeline")), json.dumps(n.get("attributes"), ensure_ascii=False)[:220]))
        w("  - layout=%s" % json.dumps(n.get("layout"), ensure_ascii=False)[:200])
        w("  - 子节点(%d): %s" % (len(kids), [(k.get("type"), k.get("id","")[:8]) for k in kids]))
        break
w()
w("### 所有段节点的子节点类型汇总")
for n in nodes:
    if n.get("type") in segtypes:
        kids = bypar.get(n["id"], [])
        if kids:
            w("- segtype=%s 子节点: %s" % (n["type"], collections.Counter(k.get("type") for k in kids)))
w()

w("## 一个 video 段及其所有属性子节点全量")
for n in nodes:
    if n.get("type") == "video":
        w("```json"); w(json.dumps(n, ensure_ascii=False, indent=1)); w("```")
        for k in bypar.get(n["id"], []):
            w("```json"); w(json.dumps(k, ensure_ascii=False, indent=1)); w("```")
        break
w("## 一个 text 段及子节点")
for n in nodes:
    if n.get("type") == "text":
        w("```json"); w(json.dumps(n, ensure_ascii=False, indent=1)); w("```")
        for k in bypar.get(n["id"], []):
            w("```json"); w(json.dumps(k, ensure_ascii=False, indent=1)); w("```")
        break

open(os.path.join(OUT, "07_lyra.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))