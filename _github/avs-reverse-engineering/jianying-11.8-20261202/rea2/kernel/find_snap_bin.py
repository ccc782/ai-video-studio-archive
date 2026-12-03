import os, re
root=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
pats=[b'SnapPoint', b'snap_point', b'SnapLine', b'Magnet', b'magnet', b'adhere', b'SNAP_', b'\xe5\x90\xb8\xe9\x99\x84']  # 最后一个是 UTF-8 "吸附"
exts=('.exe','.dll','.node','.so')
hits=[]
for dp,dn,fn in os.walk(root):
    for f in fn:
        if not f.lower().endswith(exts): continue
        p=os.path.join(dp,f)
        try: sz=os.path.getsize(p)
        except: continue
        if sz<200000: continue
        try:
            b=open(p,'rb').read()
        except: continue
        c=sum(b.count(x) for x in pats)
        if c: hits.append((c, sz, p.replace(root+'\\','')))
for c,sz,p in sorted(hits, reverse=True)[:15]:
    print(f'{c:6d} hits  {sz/1048576:7.1f} MB  {p}')
