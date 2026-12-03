# -*- coding: utf-8 -*-
"""提取视频切片草稿的关键样例：speeds / material_animations / texts / 时间换算。"""
import json, sys, io, collections

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
BASE = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片"
d = json.load(open(BASE + r"\draft_info.json", encoding='utf-8'))
mats = d['materials']

print("draft keys:")
print(json.dumps({k: (v if not isinstance(v, (list, dict)) else ('%s len=%d' % (type(v).__name__, len(v)))) for k, v in d.items()}, ensure_ascii=False, indent=1))

print("\n=== speeds[0..2] ===")
for s in mats['speeds'][:3]:
    print(json.dumps(s, ensure_ascii=False))

print("\n=== material_animations[0..2] ===")
for s in mats['material_animations'][:3]:
    print(json.dumps(s, ensure_ascii=False))

print("\n=== oldest/newest text material keys ===")
t0 = mats['texts'][0]
print(json.dumps(t0, ensure_ascii=False)[:1500])

print("\n=== video segment 0 (full) ===")
seg = d['tracks'][0]['segments'][0]
print(json.dumps(seg, ensure_ascii=False, indent=1))

print("\n=== 主轨拼接连续性检查 ===")
prev_end = 0
bad = 0
tot = 0
for s in d['tracks'][0]['segments']:
    tr = s['target_timerange']
    tot += tr['duration']
    if tr['start'] != prev_end:
        bad += 1
        if bad < 5:
            print("  gap/overlap at", tr['start'], "expected", prev_end)
    prev_end = tr['start'] + tr['duration']
print("  段数=%d 累计=%d (%.3fs) draft.duration=%d (%.3fs) 不连续处=%d" % (
    len(d['tracks'][0]['segments']), tot, tot / 1e6, d['duration'], d['duration'] / 1e6, bad))

print("\n=== source_timerange 与 materials.videos.duration 对比 ===")
vid = mats['videos'][0]
print("  video.duration=", vid['duration'], " path=", vid['path'])
last = d['tracks'][0]['segments'][-1]
print("  last seg source_timerange=", last['source_timerange'], "speed=", last['speed'])
src = last['source_timerange']
print("  源区间末点=%d 是否<=素材时长=%s" % (src['start'] + src['duration'], src['start'] + src['duration'] <= vid['duration']))
print("  width/height=", vid['width'], vid['height'], "check_flag=", vid['check_flag'])

print("\n=== 文字片段 target_timerange 与 texts 样例 ===")
ts = d['tracks'][1]['segments'][:3]
for s in ts:
    print("  seg", s['id'], "target=", s['target_timerange'], "clip=", json.dumps(s.get('clip'), ensure_ascii=False))

print("\n=== key_value.json ===")
try:
    kv = json.load(open(BASE + r"\key_value.json", encoding='utf-8'))
    print(json.dumps(kv, ensure_ascii=False)[:1200])
except Exception as e:
    print("err", e)

print("\n=== draft_meta_info.json (前 2000 字符) ===")
try:
    mi = open(BASE + r"\draft_meta_info.json", encoding='utf-8').read()
    print(mi[:2000])
except Exception as e:
    print("err", e)

print("\n=== timeline_layout.json ===")
try:
    print(open(BASE + r"\timeline_layout.json", encoding='utf-8').read()[:600])
except Exception as e:
    print("err", e)