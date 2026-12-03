import json, os, glob
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft'
for d in sorted(os.listdir(base)):
    p=os.path.join(base,d)
    if not os.path.isdir(p): continue
    print('==', d)
    for f in ('draft_info.json','draft_content.json','template-2.tmp'):
        fp=os.path.join(p,f)
        if os.path.exists(fp):
            b=open(fp,'rb').read(16)
            print(f'   {f:22s} {os.path.getsize(fp):9d}  {b[:8]!r}')
    tl=glob.glob(os.path.join(p,'Timelines','*','draft_content.json'))
    for fp in tl:
        b=open(fp,'rb').read(8)
        print(f'   Timelines/{os.path.basename(os.path.dirname(fp))[:8]}/draft_content.json {os.path.getsize(fp):9d} {b!r}')
