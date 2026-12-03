import os, re, glob
roots=[r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config',
       r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft']
kw=re.compile(r'(magnet|snap|adhere|link|linkage|联动|磁吸|吸附|preview|zoom|marker|标记)', re.I)
found={}
for r in roots:
    for dp,dn,fn in os.walk(r):
        for f in fn:
            if not f.lower().endswith(('.ini','.json','.setting','.config')): continue
            p=os.path.join(dp,f)
            try:
                if os.path.getsize(p)>3_000_000: continue
                t=open(p,'r',encoding='utf-8',errors='ignore').read()
            except: continue
            hits=set()
            for m in re.finditer(r'^([A-Za-z_][\w\.]*)\s*=', t, re.M):
                k=m.group(1)
                if kw.search(k): hits.add(k)
            if hits: found[p]=sorted(hits)[:20]
for p,h in list(found.items())[:20]:
    print(os.path.basename(p), '->', ', '.join(h))
print('\n文件数:', len(found))
