import os, io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\security\PRESIGN-DIFF.md'
names=[l.strip() for l in open(os.path.join(app,'preSign.dat'),encoding='utf-8',errors='ignore').read().split('\n') if l.strip()]
rel=set(); base=set()
for dp,dn,fn in os.walk(app):
    for f in fn:
        if f.lower().endswith(('.dll','.exe','.node')):
            r=os.path.relpath(os.path.join(dp,f),app).replace('/','\\')
            rel.add(r.lower()); base.add(f.lower())
w=io.open(out,'w',encoding='utf-8')
w.write('# preSign.dat 白名单 vs 磁盘（修正：按相对路径匹配）\n\n')
w.write('白名单 %d 项；磁盘可执行文件 %d 个\n\n' % (len(names), len(rel)))
miss=[n for n in names if n.lower() not in rel and os.path.basename(n).lower() not in base]
w.write('## 名单里有、磁盘真没有（%d）\n\n```\n' % len(miss))
for n in miss: w.write(n+'\n')
w.write('```\n\n')
extra=sorted(x for x in rel if x not in set(n.lower() for n in names) and os.path.basename(x) not in set(os.path.basename(n).lower() for n in names))
w.write('## 磁盘有、名单没有（%d）——校验非全覆盖的证据\n\n```\n' % len(extra))
for n in extra[:70]: w.write(n+'\n')
w.write('```\n')
w.close()
print('miss=%d extra=%d' % (len(miss), len(extra)))
print(open(out,encoding='utf-8').read()[:1200])
