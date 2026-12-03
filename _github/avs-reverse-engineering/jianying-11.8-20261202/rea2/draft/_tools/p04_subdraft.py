# -*- coding: utf-8 -*-
"""P04: subdraft draft_content.json (明文引擎体) + 其它草稿对照"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
L = []
def w(s=""): L.append(s)

SUB = os.path.join(SCR, "subdraft")
for sid in sorted(os.listdir(SUB)):
    p = os.path.join(SUB, sid, "draft_content.json")
    if not os.path.exists(p): continue
    d = json.load(open(p, "r", encoding="utf-8"))
    w("="*90)
    w("## subdraft %s  (%d B)" % (sid, os.path.getsize(p)))
    w("="*90)
    w("- 顶层键 (%d): %s" % (len(d.keys()), ", ".join(d.keys())))
    w("- duration=%s fps=%s canvas=%s" % (d.get("duration"), d.get("fps"),
        json.dumps(d.get("canvas_config"), ensure_ascii=False)))
    w("- id=%s draft_type=%s" % (d.get("id"), d.get("draft_type")))
    mat = d.get("materials", {})
    w("- materials 表 %d 张，非空: " % len(mat))
    for k in sorted(mat):
        if mat[k]:
            w("  - `%s`: %d 条, 首条键=%s" % (k, len(mat[k]), list(mat[k][0].keys())[:14]))
    trs = d.get("tracks", [])
    w("- tracks %d 条:" % len(trs))
    w("  | # | type | flag | attribute | is_default_name | name | segments |")
    w("  |---:|---|---:|---|---|---|---:|")
    for i, t in enumerate(trs):
        w("  | %d | `%s` | %s | %s | %s | %s | %d |" % (i, t.get("type"), t.get("flag"),
            t.get("attribute"), t.get("is_default_name"), t.get("name"), len(t.get("segments", []))))
    # speed values
    sp = collections.Counter()
    for m in mat.get("speeds", []):
        sp[m.get("speed")] += 1
    w("- speeds 表 speed 值分布: %s" % dict(sp))
    # per-track segment source/target
    w("- 每轨首段 time 结构:")
    for t in trs:
        if not t.get("segments"): continue
        s = t["segments"][0]
        w("  - `%s`.segments[0]: source=%s target=%s speed=%s material_id=%s extra=%s" % (
            t.get("type"), json.dumps(s.get("source_timerange")), json.dumps(s.get("target_timerange")),
            s.get("speed"), str(s.get("material_id"))[:8], json.dumps(s.get("extra_material_refs"))[:120]))
    # 引用去重
    w("- 引用去重:")
    for t in trs:
        segs = t.get("segments", [])
        if not segs: continue
        mids = collections.Counter(s.get("material_id") for s in segs)
        w("  - `%s`: %d segs / %d distinct material_id (top: %s)" % (
            t.get("type"), len(segs), len(mids),
            [(k[:8], v) for k, v in mids.most_common(3)]))
    w()

# 批量剪辑视频 draft_info.json
p2 = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_info.json"
if os.path.exists(p2):
    d2 = json.load(open(p2, "r", encoding="utf-8"))
    w("="*90); w("## 批量剪辑视频\\draft_info.json  (%d B)" % os.path.getsize(p2)); w("="*90)
    w("- 顶层键 (%d): %s" % (len(d2.keys()), ", ".join(d2.keys())))
    w("- duration=%s canvas=%s fps=%s" % (d2.get("duration"),
        json.dumps(d2.get("canvas_config"), ensure_ascii=False), d2.get("fps")))
    mat2 = d2.get("materials", {})
    w("- 非空材料表:")
    for k in sorted(mat2):
        if mat2[k]:
            w("  - `%s`: %d 条" % (k, len(mat2[k])))
    w("- tracks:")
    for i, t in enumerate(d2.get("tracks", [])):
        w("  - #%d type=%s flag=%s attribute=%s name=%r segs=%d 键=%s" % (
            i, t.get("type"), t.get("flag"), t.get("attribute"), t.get("name"),
            len(t.get("segments", [])), list(t.keys())))
    sp2 = collections.Counter(m.get("speed") for m in mat2.get("speeds", []))
    w("- speeds 值分布: %s" % dict(sp2))
    w()

# 11月24日 draft_content.json (小)
p3 = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\11月24日\draft_content.json"
try:
    d3 = json.load(open(p3, "r", encoding="utf-8"))
    w("## 11月24日\\draft_content.json (明文, %d B)" % os.path.getsize(p3))
    w("- 顶层键 (%d): %s" % (len(d3.keys()), ", ".join(d3.keys())))
    w("```json"); w(json.dumps(d3, ensure_ascii=False, indent=1)[:4000]); w("```")
except Exception as e:
    w("## 11月24日 draft_content 读取失败: %s" % e)

open(os.path.join(OUT, "04_subdraft.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))