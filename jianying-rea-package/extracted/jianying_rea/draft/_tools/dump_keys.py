# -*- coding: utf-8 -*-
import json, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
P = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\draft_info.json"
d = json.load(open(P, encoding='utf-8'))
mats = d['materials']

print("VIDEO SEG KEYS:", json.dumps(list(d['tracks'][0]['segments'][0].keys()), ensure_ascii=False))
print("TEXT SEG KEYS:", json.dumps(list(d['tracks'][1]['segments'][0].keys()), ensure_ascii=False))
print()
print("VIDEOS[0]:", json.dumps(mats['videos'][0], ensure_ascii=False, indent=1))
print()
print("TABLES:", json.dumps({k: len(v) for k, v in mats.items() if isinstance(v, list)}, ensure_ascii=False))
print()
print("TOTAL TABLES:", len(mats))
print("TRACK KEYS:", json.dumps(list(d['tracks'][0].keys()), ensure_ascii=False))
print("ALL TOP KEYS:", json.dumps(list(d.keys()), ensure_ascii=False))
print()
print("texts content parsed:", json.dumps(json.loads(mats['texts'][0]['content']), ensure_ascii=False, indent=1))