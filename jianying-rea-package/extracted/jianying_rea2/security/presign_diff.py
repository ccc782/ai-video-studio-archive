import os, io
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
out=r'C:\AI Video Studio工程参考\jianying_rea2\security\PRESIGN-DIFF.md'
names=[l.strip() for l in open(os.path.join(app,'preSign.dat'),encoding='utf-8',errors='ignore').read().split('\n') if l.strip()]
on_disk=set()
for dp,dn,fn in os.walk(app):
    for f in fn:
        if f.lower().endswith(('.dll','.exe','.node')):
            on_disk.add(f.lower())
listed=set(n.lower() for n in names)
w=io.open(out,'w',encoding='utf-8')
w.write('# preSign.dat 白名单 vs 磁盘实际文件\n\n')
w.write('白名单 %d 项，磁盘可执行文件 %d 个\n\n' % (len(names), len(on_disk)))
miss=[n for n in names if n.lower() not in on_disk]
w.write('## 名单里有、磁盘上没有（%d）\n\n```\n' % len(miss))
for n in miss: w.write(n+'\n')
w.write('```\n\n')
extra=sorted(x for x in on_disk if x not in listed)
w.write('## 磁盘上有、名单里没有（%d，说明校验非全覆盖）\n\n```\n' % len(extra))
for n in extra[:80]: w.write(n+'\n')
w.write('```\n')
w.close()
print(open(out,encoding='utf-8').read()[:1800])
