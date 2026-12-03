import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
print('top keys:', len(j))
print('canvas:', j.get('canvas_config'), 'fps:', j.get('fps'), 'duration(us):', j.get('duration'), '=', round((j.get('duration') or 0)/1e6,2),'s')
print('version:', j.get('version'), j.get('new_version'), 'id:', j.get('id'))
mats=j.get('materials') or {}
print('materials tables:', len(mats))
seg_total=0
for t in j.get('tracks') or []:
    n=len(t.get('segments') or [])
    seg_total+=n
    print(f"  track type={t.get('type'):10s} name={t.get('name','')!r:20s} segments={n}")
print('segments total:', seg_total)
print('material counts (top):', sorted(((k,len(v)) for k,v in mats.items() if isinstance(v,list)), key=lambda x:-x[1])[:8])
