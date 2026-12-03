import os, io, glob, re
d=r'C:\AI Video Studio工程参考\jianying_rea2\qml-extracted'
files=sorted(glob.glob(os.path.join(d,'*.qml')))
print('文件数', len(files))
kw=re.compile(r'(Adsorb|adsorb|吸附|Snap|snap|Magnet|align)', re.I)
hits=[]
for p in files:
    t=open(p,encoding='utf-8',errors='ignore').read()
    if kw.search(t):
        hits.append((len(t), os.path.basename(p), t))
print('含吸附/对齐关键字的文件:', len(hits))
for sz,n,t in sorted(hits, reverse=True)[:10]:
    print('\n=== %s (%d B)' % (n, sz))
    for ln in t.split('\n'):
        if kw.search(ln): print('   ', ln.strip()[:110])
