import json, os, re, glob
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
print('顶层键:', sorted(j.keys()))
txt=json.dumps(j, ensure_ascii=False)
for k in ('marker','Marker','record','voice','Voice','beat','beat_points','link','magnet','snap'):
    n=txt.count('"%s"' % k)
    if n: print(f'  字段名 {k}: {n} 次')
print('\n=== materials 表名（45 张）===')
for k,v in (j.get('materials') or {}).items():
    print(f'  {k:38s} {len(v) if isinstance(v,list) else type(v).__name__}')
