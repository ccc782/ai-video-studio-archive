import os, time, glob
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
for d in ('批量剪辑视频','11月24日','snaptest'):
    p=os.path.join(base,d)
    if not os.path.isdir(p): continue
    print('==', d)
    items=[('draft_info.json',), ('draft_content.json',), ('template-2.tmp',), ('draft_meta_info.json',)]
    for (f,) in items:
        fp=os.path.join(p,f)
        if os.path.exists(fp):
            print('   %-22s %9d  %s' % (f, os.path.getsize(fp), time.strftime('%m-%d %H:%M:%S', time.localtime(os.path.getmtime(fp)))))
    for fp in glob.glob(os.path.join(p,'Timelines','*','draft_content.json')):
        print('   Timeline/%-10s %9d  %s' % (os.path.basename(os.path.dirname(fp))[:8], os.path.getsize(fp), time.strftime('%m-%d %H:%M:%S', time.localtime(os.path.getmtime(fp)))))
