import os, io, re, hashlib
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
outdir=r'C:\AI Video Studio工程参考\jianying_rea2\qml-extracted'
os.makedirs(outdir, exist_ok=True)
starts=[]
pat=re.compile(rb'(?:\x00|\A)((?:import|pragma)\s+[A-Za-z])')
for m in pat.finditer(b):
    starts.append(m.start(1))
print('候选起点', len(starts))
saved=0; total=0; seen=set(); idx_lines=[]
for s in starts:
    e=b.find(b'\x00', s)
    if e<0: continue
    chunk=b[s:e]
    if len(chunk)<40 or len(chunk)>400000: continue
    # 可打印率
    pr=sum(1 for c in chunk if 32<=c<127 or c in (9,10,13))
    if pr/len(chunk) < 0.97: continue
    if b'{' not in chunk: continue
    try: txt=chunk.decode('utf-8')
    except: continue
    h=hashlib.sha256(chunk).hexdigest()[:12]
    if h in seen: continue
    seen.add(h)
    name='qml_%08x_%s.qml' % (s, h)
    with io.open(os.path.join(outdir,name),'w',encoding='utf-8') as f:
        f.write(txt)
    saved+=1; total+=len(chunk)
    # 猜名字：内容里 imports / 类型注册
    idx_lines.append((s,len(chunk),h))
print('saved', saved, 'files, %.1f MB' % (total/1048576))
# 索引
with io.open(os.path.join(outdir,'_INDEX.txt'),'w',encoding='ascii') as f:
    for s,ln,h in idx_lines:
        f.write('0x%08x %7d %s\n' % (s,ln,h))
