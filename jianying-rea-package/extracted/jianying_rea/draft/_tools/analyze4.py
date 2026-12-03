# -*- coding: utf-8 -*-
import json, sys, io, collections
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
BASE = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片"
d = json.load(open(BASE + r"\draft_info.json", encoding='utf-8'))
mats = d['materials']

print("=== config ===")
print(json.dumps(d['config'], ensure_ascii=False, indent=1)[:2500])
print("\n=== platform / last_modified_platform ===")
print(json.dumps(d['platform'], ensure_ascii=False))
print(json.dumps(d['last_modified_platform'], ensure_ascii=False))
print("\n=== keyframes ===")
print(json.dumps(d['keyframes'], ensure_ascii=False)[:500])

print("\n=== text material 键交集/并集 ===")
sets = [set(t.keys()) for t in mats['texts']]
inter = set.intersection(*sets); union = set.union(*sets)
print("共同键(%d):" % len(inter), sorted(inter))
print("仅部分有(%d):" % len(union - inter), sorted(union - inter))

print("\n=== text material 内容样式族（前 5 个不同样式） ===")
seen = set()
for t in mats['texts']:
    c = json.loads(t['content'])
    key = json.dumps(sorted(c.keys()), ensure_ascii=False) + "|styles=" + str(len(c.get('styles', [])))
    if key in seen: continue
    seen.add(key)
    print(key, "| text=", c.get('text', '')[:40])
    if len(seen) > 4: break
print("  不同 content 结构种类:", len(seen))

print("\n=== 是否有 emphasized/keyword 字段 ===")
allkeys = set()
for t in mats['texts']:
    c = json.loads(t['content'])
    allkeys |= set(c.keys())
    for s in c.get('styles', []):
        allkeys |= {'style.' + k for k in s.keys()}
print(sorted(allkeys))

print("\n=== 文字片段 clip 取值分布 ===")
cnt = collections.Counter()
for s in d['tracks'][1]['segments']:
    cnt[json.dumps(s.get('clip'), ensure_ascii=False)] += 1
for k, v in cnt.most_common(5):
    print(v, k)

print("\n=== 视频片段取值分布（关键字段） ===")
for f in ['volume', 'speed', 'render_index', 'track_render_index', 'visible', 'reverse']:
    cnt = collections.Counter(s.get(f) for s in d['tracks'][0]['segments'])
    print(f, dict(cnt))

print("\n=== 文字片段 render_index / track_render_index 分布 ===")
for f in ['render_index', 'track_render_index', 'state', 'source', 'template_scene']:
    cnt = collections.Counter(s.get(f) for s in d['tracks'][1]['segments'])
    print(f, dict(list(cnt.items())[:5]))

print("\n=== 轨道属性 ===")
for t in d['tracks']:
    print(t['type'], "id=", t['id'], "attribute=", t['attribute'], "flag=", t['flag'], "name=", t['name'], "is_default_name=", t['is_default_name'])

print("\n=== speeds 表与 extra_material_refs 的关系抽样 ===")
speed_ids = {s['id'] for s in mats['speeds']}
n_ref = sum(1 for s in d['tracks'][0]['segments'] if s['extra_material_refs'] and s['extra_material_refs'][0] in speed_ids)
print("  视频段共", len(d['tracks'][0]['segments']), "其中首 ref 命中 speeds 表:", n_ref)
anim_ids = {a['id'] for a in mats['material_animations']}
n_tref = sum(1 for s in d['tracks'][1]['segments'] if s['extra_material_refs'] and s['extra_material_refs'][0] in anim_ids)
print("  文字段共", len(d['tracks'][1]['segments']), "其中首 ref 命中 material_animations:", n_tref)

print("\n=== 时间线连续性中的帧对齐 ===")
print("  fps=30 帧长(us)=", 1000000/30)
for s in d['tracks'][0]['segments'][:5]:
    print("  dur=", s['target_timerange']['duration'], "= %.3f 帧" % (s['target_timerange']['duration']/(1000000/30)))