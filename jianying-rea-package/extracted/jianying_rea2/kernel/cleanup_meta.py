import json, io, os, shutil, time
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
p=os.path.join(base,'root_meta_info.json')
raw=open(p,'rb').read()
j=json.loads(raw.decode('utf-8'))
before=len(j.get('all_draft_store') or [])
def is_dead(e):
    fp=str(e.get('draft_fold_path') or '').replace('\\','/').rstrip('/')
    name=fp.split('/')[-1]
    return name in ('adsorbtest',) and not os.path.isdir(os.path.join(base,name))
j['all_draft_store']=[e for e in j['all_draft_store'] if not is_dead(e)]
removed=before-len(j['all_draft_store'])
bak=p+'.bak-cleanup2-'+time.strftime('%Y%m%d%H%M%S')
shutil.copy2(p,bak)
io.open(p,'w',encoding='utf-8').write(json.dumps(j,ensure_ascii=False))
print('removed %d dead entries, store now %d, backup %s' % (removed, len(j['all_draft_store']), os.path.basename(bak)))
for e in j['all_draft_store']:
    print('  ', str(e.get('draft_fold_path')).replace('\\','/').split('/')[-1])
