import os, io, re, hashlib, collections
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
st=[m.start() for m in re.finditer(rb'import QtQuick', b)]
print('import QtQuick 数', len(st), 'min 0x%x max 0x%x' % (min(st), max(st)))
# 分区直方图（每 4MB 一档）
h=collections.Counter(s//(4*1024*1024) for s in st)
for k in sorted(h): print('  %d-%d MB: %d' % (k*4, k*4+4, h[k]))
