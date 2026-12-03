import json, os, glob
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
j=json.load(open(os.path.join(base,'root_meta_info.json'),encoding='utf-8'))
print('root_meta 记录:')
for e in j['all_draft_store']:
    print('  ', e.get('draft_id'), '|', str(e.get('draft_fold_path')).replace('\\','/').split('/')[-1], '| json_file:', str(e.get('draft_json_file')).split('/')[-1])
for d in ('批量剪辑视频','snaptest','11月24日'):
    p=os.path.join(base,d)
    if not os.path.isdir(p): print('\n==',d,'(missing)'); continue
    print('\n==', d)
    tl=os.path.join(p,'timeline_layout.json')
    if os.path.exists(tl):
        try: print('   timeline_layout:', open(tl,encoding='utf-8').read()[:200])
        except Exception as e: print('   tl err', e)
    for f in sorted(glob.glob(os.path.join(p,'Timelines','*','draft_content.json'))):
        print('   Timelines/%s/draft_content.json  %d B' % (os.path.basename(os.path.dirname(f))[:12], os.path.getsize(f)))
    for f in ('draft_content.json','draft_info.json','draft_virtual_store.json'):
        fp=os.path.join(p,f)
        if os.path.exists(fp): print('   %s %d B' % (f, os.path.getsize(fp)))
