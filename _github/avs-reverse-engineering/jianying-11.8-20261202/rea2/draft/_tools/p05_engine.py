# -*- coding: utf-8 -*-
"""P05: 引擎体（.load.bak 解密明文）结构 + 三视图对照"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ENG = os.path.join(SCR, "engine")
L = []
def w(s=""): L.append(s)

e = json.load(open(os.path.join(ENG, "B4903C74.load.json"), "r", encoding="utf-8"))
d = json.load(open(os.path.join(ENG, "snaptest_draft_info.json"), "r", encoding="utf-8"))
tpl = json.load(open(os.path.join(ENG, "template.tmp"), "r", encoding="utf-8"))

w("# 引擎体 (B4903C74.load.bak, 明文) 结构")
w("- 顶层键 (%d): %s" % (len(e), ", ".join(e.keys())))
w("- duration=%s canvas=%s fps=%s color_space=%s version=%s new_version=%s" % (
    e.get("duration"), e.get("canvas_config"), e.get("fps"), e.get("color_space"),
    e.get("version"), e.get("new_version")))
w("- config=%s" % json.dumps(e.get("config"), ensure_ascii=False))
w()
w("## 引擎体 tracks")
w("| # | id | type | flag | attribute | is_default_name | segs |")
w("|---:|---|---|---:|---|---|---:|")
for i, t in enumerate(e["tracks"]):
    w("| %d | `%s` | `%s` | %s | %s | %s | %d |" % (i, t.get("id"), t.get("type"),
        t.get("flag"), t.get("attribute"), t.get("is_default_name"), len(t.get("segments", []))))
w()
w("## 引擎体 materials 非空表")
for k in sorted(e["materials"]):
    if e["materials"][k]:
        w("- `%s`: %d 条" % (k, len(e["materials"][k])))
w()
w("## videos 表（引擎体, %d 条）" % len(e["materials"]["videos"]))
for m in e["materials"]["videos"]:
    w("- id=%s name=%r duration=%s w=%s h=%s path=%s" % (
        m.get("id"), m.get("material_name"), m.get("duration"), m.get("width"),
        m.get("height"), (m.get("path") or "")[:90]))
w()
w("## 引擎体 首段 video segment 全字段")
w("```json"); w(json.dumps(e["tracks"][0]["segments"][0], ensure_ascii=False, indent=1)); w("```")
w()
w("## 引擎体 vs draft_info：轨道/段/材料计数")
def census(x, tag):
    trs = x["tracks"]
    r = {"tracks": len(trs), "segs": sum(len(t.get("segments", [])) for t in trs),
         "mat_nonempty": sum(1 for k in x["materials"] if x["materials"][k]),
         "mat_total": len(x["materials"])}
    w("- %s: %s ; 每轨类型=%s" % (tag, r, collections.Counter(t.get("type") for t in trs)))
    mids = collections.Counter()
    for t in trs:
        for s in t.get("segments", []):
            mids[(t.get("type"), s.get("material_id"))] += 1
    for (ty, mid), c in sorted(mids.items()):
        w("    - `%s` material_id=%s × %d" % (ty, (mid or "")[:8], c))
census(e, "引擎体")
census(d, "draft_info")
w()
w("## 空模板 template.tmp（新建草稿骨架）")
w("- 顶层键 (%d): %s" % (len(tpl), ", ".join(tpl.keys())))
w("- materials 表数 = %d" % len(tpl["materials"]))
w("- 表名: %s" % ", ".join(sorted(tpl["materials"].keys())))
w("- tracks=%s duration=%s canvas=%s new_version=%s version=%s" % (
    tpl["tracks"], tpl["duration"], tpl["canvas_config"], tpl["new_version"], tpl["version"]))
w("- 顶层键集合 == 引擎体顶层键集合 ? %s" % (set(tpl.keys()) == set(e.keys())))
w("- 模板有而引擎体无: %s" % sorted(set(tpl.keys()) - set(e.keys())))
w("- 引擎体有而模板无: %s" % sorted(set(e.keys()) - set(tpl.keys())))
w()
w("## 表集合三方差集")
tw = set(tpl["materials"]); ew = set(e["materials"]); dw = set(d["materials"])
w("- 模板 %d / 引擎体 %d / draft_info %d" % (len(tw), len(ew), len(dw)))
w("- 引擎体 有、模板 无: %s" % sorted(ew - tw))
w("- 模板 有、引擎体 无: %s" % sorted(tw - ew))
w("- draft_info 有、模板 无: %s" % sorted(dw - tw))
w("- 模板 有、draft_info 无: %s" % sorted(tw - dw))
w()

w("## 引擎体 segment 字段稀疏性（哪些默认值被省略）")
for ty in ("video", "audio", "text"):
    t = next((x for x in e["tracks"] if x.get("type") == ty and x.get("segments")), None)
    if not t: continue
    s = t["segments"][0]
    w("### `%s` (引擎体第 %d 轨首段) 键=%s" % (ty, e["tracks"].index(t), sorted(s.keys())))
    w("```json"); w(json.dumps(s, ensure_ascii=False, indent=1)); w("```")
    # 与 draft_info 同类型段对照
    t2 = next((x for x in d["tracks"] if x.get("type") == ty and x.get("segments")), None)
    if t2:
        s2 = t2["segments"][0]
        w("- draft_info 同类型段键 (%d): %s" % (len(s2), sorted(s2.keys())))
        w("- 引擎体缺、draft_info 有: %s" % sorted(set(s2.keys()) - set(s.keys())))
        w("- 引擎体有、draft_info 缺: %s" % sorted(set(s.keys()) - set(s2.keys())))
    w()

w("## 引擎体 track 键")
for t in e["tracks"]:
    w("- type=%s keys=%s flag=%s attribute=%s" % (t.get("type"), sorted(t.keys()), t.get("flag"), t.get("attribute")))
w()
w("## draft_info track 键")
for t in d["tracks"]:
    w("- type=%s keys=%s flag=%s attribute=%s" % (t.get("type"), sorted(t.keys()), t.get("flag"), t.get("attribute")))

open(os.path.join(OUT, "05_engine.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))