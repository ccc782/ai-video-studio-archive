import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\snaptest\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
print('snaptest/draft_info.json (未被子代理/lyra 改动):')
print('  size keys:', len(j), 'duration:', j.get('duration'), 'fps:', j.get('fps'))
for t in j.get('tracks') or []:
    if t.get('segments'): print('  track', t.get('type'), 'segments=', len(t['segments']))
# 与引擎视图对照
print('\n对照: 引擎(lyra full) video 节点数 = 1（64.033 s，split 前）')
