import os, io, hashlib
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
outdir=r'C:\AI Video Studio工程参考\jianying_rea2\qml-extracted'
os.makedirs(outdir, exist_ok=True)
lo, hi = 0x7e00000, 0x9800000
seg=b[lo:hi]
chunks=[]
pos=lo
for part in seg.split(b'\x00'):
    chunks.append((pos, part))
    pos+=len(part)+1
saved=0; total=0; seen=set(); idx=[]
for off,ch in chunks:
    if len(ch)<60 or len(ch)>500000: continue
    pr=sum(1 for c in ch if 32<=c<127 or c in (9,10,13))
    if pr/len(ch) < 0.95: continue
    if b'{' not in ch: continue
    if not (b'import ' in ch or b'pragma ' in ch): continue
    try: txt=ch.decode('utf-8')
    except: continue
    h=hashlib.sha256(ch).hexdigest()[:12]
    if h in seen: continue
    seen.add(h)
    name='qml_%08x_%s.qml' % (off, h)
    io.open(os.path.join(outdir,name),'w',encoding='utf-8').write(txt)
    saved+=1; total+=len(ch)
    idx.append((off,len(ch),h))
print('saved %d files, %.2f MB' % (saved, total/1048576))
with io.open(os.path.join(outdir,'_INDEX.txt'),'w',encoding='ascii') as f:
    f.write('# offset size hash12\n')
    for o,l,h in idx: f.write('0x%08x %8d %s\n' % (o,l,h))
