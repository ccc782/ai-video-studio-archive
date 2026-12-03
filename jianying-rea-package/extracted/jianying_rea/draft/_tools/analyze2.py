# -*- coding: utf-8 -*-
"""深度分析两份明文草稿：段落键集合、素材表键集合、时间单位、取值样例。"""
import json, sys, io, collections

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
BASE = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"

def load(name):
    return json.load(open(BASE + "\\" + name + r"\draft_info.json", encoding='utf-8'))

for proj in ["1.飘柔直接宣告倒闭_八卦线", "视频切片"]:
    d = load(proj)
    print("=" * 70)
    print("PROJECT:", proj)
    print("version=", d.get('version'), "new_version=", d.get('new_version'),
          "fps=", d.get('fps'), "duration=", d.get('duration'),
          "color_space=", d.get('color_space'))
    print("canvas_config=", json.dumps(d.get('canvas_config'), ensure_ascii=False))
    print("config keys=", list(d.get('config', {}).keys()))
    print("\n-- tracks --")
    for t in d.get('tracks', []):
        print(" type=%-8s name=%-20s render_index=%s attribute=%s flag=%s segs=%d" % (
            t.get('type'), t.get('name'), t.get('attribute'), t.get('flag'),
            (t.get('segments') or [None])[0] and '?', len(t.get('segments', []))))
        print("   track keys=", list(t.keys()))
    mats = d.get('materials', {})
    print("\n-- non-empty material tables --")
    for k, v in mats.items():
        if isinstance(v, list) and v:
            print(" %-26s len=%d  keys=%s" % (k, len(v), list(v[0].keys()) if isinstance(v[0], dict) else type(v[0]).__name__))
    # segment key union per track type
    print("\n-- segment key union --")
    per = collections.defaultdict(set)
    for t in d.get('tracks', []):
        for s in t.get('segments', []):
            per[t.get('type')].update(s.keys())
    for k, v in per.items():
        print(" ", k, len(v))
        print("   ", sorted(v))
    # material id -> table
    print("\n-- material_id table lookup check --")
    tables = {}
    for mk, mv in mats.items():
        if isinstance(mv, list):
            for m in mv:
                if isinstance(m, dict) and m.get('id'):
                    tables[m.get('id')] = mk
    for t in d.get('tracks', []):
        for s in t.get('segments', [])[:3]:
            print("  track=%s seg.material_id -> table=%s" % (t.get('type'), tables.get(s.get('material_id'))))
            for r in s.get('extra_material_refs', []):
                print("     extra_material_refs -> %s" % tables.get(r))
    # 单位推断
    print("\n-- time unit inference --")
    vids = mats.get('videos', [])
    if vids:
        print("  videos[0].duration(us?)=", vids[0].get('duration'), "=%.3fs" % (vids[0].get('duration', 0) / 1e6))
    if d.get('tracks'):
        s0 = d['tracks'][0]['segments'][0] if d['tracks'][0]['segments'] else None
        if s0:
            print("  seg target_timerange=", s0.get('target_timerange'), "-> %.3fs" % (s0['target_timerange']['duration'] / 1e6))
            print("  seg source_timerange=", s0.get('source_timerange'))
    print("  draft.duration=", d.get('duration'), "= %.3fs" % (d.get('duration', 0) / 1e6))