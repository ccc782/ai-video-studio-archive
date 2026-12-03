import os, io, re, collections
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qmltypes.md'
pat=re.compile(rb'([A-Za-z][A-Za-z0-9_]{2,40})_QMLTYPE_(\d+)')
pat2=re.compile(rb'([A-Za-z][A-Za-z0-9_]{2,40})_QML_\d+')
found=collections.defaultdict(set)
files=[]
for dp,dn,fn in os.walk(app):
    for f in fn:
        if not f.lower().endswith(('.exe','.dll','.node')): continue
        p=os.path.join(dp,f)
        try:
            if os.path.getsize(p)<200000: continue
            b=open(p,'rb').read()
        except: continue
        ms=list(pat.finditer(b))
        if ms:
            for m in ms:
                found[os.path.relpath(p,app)].add((m.group(1).decode(), int(m.group(2))))
w=io.open(out,'w',encoding='utf-8')
total=set()
for f,items in sorted(found.items(), key=lambda x:-len(x[1])):
    names=sorted(set(n for n,_ in items))
    total|=set(names)
    w.write('\n## %s  %d 个 QML 类型\n```\n' % (f, len(names)))
    w.write(' '.join(names[:120]))
    w.write('\n```\n')
w.write('\n# 汇总去重后共 %d 个 QML 类型名\n' % len(total))
w.close()
print('files with qmltypes:', len(found), 'unique names:', len(total))
for f,items in sorted(found.items(), key=lambda x:-len(x[1]))[:3]:
    print('\n==', f, len(items))
    print(' '.join(sorted(set(n for n,_ in items))[:60]))
