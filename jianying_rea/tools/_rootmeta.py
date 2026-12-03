import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\root_meta_info.json'
raw=open(p,'rb').read()
print('bytes', len(raw), 'head', raw[:60])
try:
    j=json.loads(raw.decode('utf-8'))
    print('top keys:', list(j))
    s=j.get('all_draft_store')
    print('all_draft_store type:', type(s).__name__, 'len', len(s) if s is not None else None)
    if isinstance(s, list):
        for e in s[:6]:
            print('  -', e.get('draft_id'), '|', str(e.get('draft_fold_path'))[-40:])
except Exception as e:
    print('parse error:', e)
