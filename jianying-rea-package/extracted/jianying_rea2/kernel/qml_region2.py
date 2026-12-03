import os, glob, collections, re, math
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
print('全 DLL 中 Adsorb 出现次数:', b.count(b'Adsorb'))
print('全 DLL 中 MainTimeLine 出现次数:', b.count(b'MainTimeLine'))
print('全 DLL 中 Timeline 出现次数:', b.count(b'Timeline'))
# 319 个提取文件的 import 分布
d=r'C:\AI Video Studio工程参考\jianying_rea2\qml-extracted'
files=glob.glob(os.path.join(d,'*.qml'))
imp=collections.Counter(); biz=0
for p in files:
    t=open(p,encoding='utf-8',errors='ignore').read()
    for m in re.finditer(r'^\s*import\s+([A-Za-z0-9_\.]+)', t, re.M):
        imp[m.group(1)]+=1
    if 'import VECreator' in t: biz+=1
print('\n提取文件 %d 个，含 "import VECreator" 的 %d 个' % (len(files), biz))
print('import 模块 top10:', imp.most_common(10))
# QML 明文区结构：分块熵
lo,hi=0x7e00000,0x9800000
print('\nQML 区 28MB 分块熵（每 2MB）:')
for off in range(lo,hi,2*1024*1024):
    seg=b[off:off+2*1024*1024]
    if not seg: break
    c=collections.Counter(seg)
    H=-sum(v/len(seg)*math.log2(v/len(seg)) for v in c.values())
    pr=sum(1 for x in seg if 32<=x<127 or x in (9,10,13))/len(seg)
    print('  0x%08x  H=%.2f  printable=%.1f%%' % (off,H,pr*100))
