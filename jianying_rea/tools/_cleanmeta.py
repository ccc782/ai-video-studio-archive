import json, shutil, time, os
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\root_meta_info.json'
raw=open(p,'rb').read()
j=json.loads(raw.decode('utf-8'))
def is_probe(e):
    fp=str(e.get('draft_fold_path') or '').replace('\\','/')
    return fp.rstrip('/').endswith('plain_probe_tp')
before=len(j['all_draft_store'])
j['all_draft_store']=[e for e in j['all_draft_store'] if not is_probe(e)]
removed=before-len(j['all_draft_store'])
ids=j.get('draft_ids')
if isinstance(ids,list):
    # drop ids not present in store
    keep={e.get('draft_id') for e in j['all_draft_store']}
    j['draft_ids']=[i for i in ids if i in keep]
bak=p+'.bak-cleanup-'+time.strftime('%Y%m%d%H%M%S')
shutil.copy2(p,bak)
open(p,'w',encoding='utf-8').write(json.dumps(j,ensure_ascii=False))
print('removed entries:', removed, '| store now:', len(j['all_draft_store']), '| backup:', os.path.basename(bak))
for e in j['all_draft_store']:
    print('  -', e.get('draft_id'), str(e.get('draft_fold_path'))[-30:])
