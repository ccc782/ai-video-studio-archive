# -*- coding: utf-8 -*-
"""只读分析 draft_info.json 结构，输出键名/样例值摘要。"""
import json, sys, io, collections

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
BASE = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"

def summarize(v, depth=0, maxdepth=2):
    if isinstance(v, dict):
        out = {}
        for k in list(v.keys())[:40]:
            if depth < maxdepth:
                out[k] = summarize(v[k], depth+1, maxdepth)
            else:
                out[k] = type(v[k]).__name__
        return out
    if isinstance(v, list):
        if not v:
            return []
        return [summarize(v[0], depth+1, maxdepth), "len=%d" % len(v)]
    if isinstance(v, str) and len(v) > 80:
        return v[:80] + "..."
    return v

p = BASE + r"\视频切片\draft_info.json"
d = json.load(open(p, encoding='utf-8'))
print("=== TOP-LEVEL KEYS ===")
for k, v in d.items():
    print(f"{k:32s} {type(v).__name__:8s} len={len(v) if isinstance(v,(dict,list,str)) else ''}")

print("\n=== canvas_config ===")
print(json.dumps(d.get('canvas_config'), ensure_ascii=False, indent=1))

print("\n=== tracks overview ===")
for i, t in enumerate(d.get('tracks', [])):
    print(i, "type=", t.get('type'), "id=", t.get('id'), "segs=", len(t.get('segments', [])), "keys=", list(t.keys()))

print("\n=== segment material_id distribution by track type ===")
cnt = collections.Counter()
for t in d.get('tracks', []):
    for s in t.get('segments', []):
        cnt[(t.get('type'), s.get('material_id'))] += 1
for (ty, mid), c in list(cnt.items())[:20]:
    print(ty, mid, c)

print("\n=== material tables ===")
mats = d.get('materials', {})
for k, v in mats.items():
    print(f"{k:28s} len={len(v) if isinstance(v,list) else 'n/a'}")

print("\n=== first segment of each kind (video/audio/text/sticker) ===")
seen = set()
for t in d.get('tracks', []):
    for s in t.get('segments', []):
        mat = None
        mid = s.get('material_id')
        for mk, mv in mats.items():
            if isinstance(mv, list):
                for m in mv:
                    if isinstance(m, dict) and m.get('id') == mid:
                        mat = (mk, m)
        key = mat[0] if mat else '?'
        if key in seen:
            continue
        seen.add(key)
        print("\n---- track=", t.get('type'), "material_table=", key, "----")
        print("SEGMENT:", json.dumps(s, ensure_ascii=False)[:3000])
        if mat:
            print("MATERIAL:", json.dumps(mat[1], ensure_ascii=False)[:3000])
        if len(seen) >= 8:
            break
    if len(seen) >= 8:
        break