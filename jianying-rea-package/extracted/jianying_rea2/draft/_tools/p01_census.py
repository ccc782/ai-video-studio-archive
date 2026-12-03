# -*- coding: utf-8 -*-
"""P01: structure + census of draft_info.json (plaintext full draft)"""
import json, os, collections, sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch")
OUT = os.path.join(SCR, "out")
os.makedirs(OUT, exist_ok=True)
J = lambda p: json.load(open(os.path.join(SCR, p), "r", encoding="utf-8"))

d = J("draft_info.json")
L = []
def w(s=""):
    L.append(s)

w("# draft_info.json 概览")
w("顶层键数 = %d" % len(d))
w("顶层键: %s" % ", ".join(d.keys()))
w()
w("## 标量/关键字段")
for k in ["id","name","path","version","new_version","platform","draft_type","fps",
          "duration","create_time","update_time","canvas_config","color_space","config",
          "source","draft_fold_path","draft_root_path","draft_removable_storage_device"]:
    if k in d:
        v = d[k]
        if isinstance(v, (dict,list)):
            s = json.dumps(v, ensure_ascii=False)
            w("- `%s` = %s%s" % (k, s[:300], " …" if len(s) > 300 else ""))
        else:
            w("- `%s` = %r" % (k, v))
w()

mat = d.get("materials", {})
w("## materials 表清单 (共 %d 张)" % len(mat))
w()
w("| 表名 | 条数 | 首条键数 | id 前缀示例 |")
w("|---|---:|---:|---|")
for k in sorted(mat.keys()):
    v = mat[k]
    n = len(v) if isinstance(v, list) else -1
    nk = len(v[0]) if (n > 0 and isinstance(v[0], dict)) else 0
    idp = ""
    if n > 0 and isinstance(v[0], dict) and "id" in v[0]:
        idp = str(v[0]["id"])[:8] + "…"
    w("| `%s` | %d | %d | %s |" % (k, n, nk, idp))
w()

tracks = d.get("tracks", [])
w("## tracks (共 %d 条)" % len(tracks))
w()
w("| # | id | type | flag | attribute | name | segments |")
w("|---:|---|---|---:|---|---|---:|")
for i, t in enumerate(tracks):
    w("| %d | `%s` | `%s` | %s | %s | %s | %d |" % (
        i, t.get("id"), t.get("type"), t.get("flag"), t.get("attribute"), t.get("name"),
        len(t.get("segments", []))))
w()
w("### track 完整键集合")
seen = collections.OrderedDict()
for t in tracks:
    for k in t.keys():
        seen[k] = seen.get(k, 0) + 1
for k, c in seen.items():
    w("- `%s`: 出现 %d/%d 次" % (k, c, len(tracks)))
w()

w("## segment 类型分布")
w()
cnt = collections.Counter()
for t in tracks:
    for s in t.get("segments", []):
        cnt[(t.get("type"), "material_id" in s)] += 1
for (ty, has), c in sorted(cnt.items()):
    w("- track.type=`%s` has material_id=%s : %d" % (ty, has, c))
w()

w("## segment 键集合（按 track.type 汇总）")
w()
bytype = collections.defaultdict(collections.Counter)
nseg = collections.Counter()
for t in tracks:
    for s in t.get("segments", []):
        nseg[t.get("type")] += 1
        for k in s.keys():
            bytype[t.get("type")][k] += 1
for ty in bytype:
    w("### track.type=%s (%d segs)" % (ty, nseg[ty]))
    for k, c in sorted(bytype[ty].items(), key=lambda x: -x[1]):
        w("- `%s` %d/%d" % (k, c, nseg[ty]))
    w()

w("## 顶层其它结构键")
for k in d.keys():
    if k in ("materials","tracks","canvas_config","config"):
        continue
    v = d[k]
    if isinstance(v, list):
        w("- `%s`: list[%d] %s" % (k, len(v), json.dumps(v[:2], ensure_ascii=False)[:200]))
    elif isinstance(v, dict):
        w("- `%s`: dict keys=%s" % (k, list(v.keys())[:12]))

open(os.path.join(OUT, "01_census.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))