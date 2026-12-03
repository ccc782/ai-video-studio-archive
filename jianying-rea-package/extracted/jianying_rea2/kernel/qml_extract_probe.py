import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
p=os.path.join(app,'VECreator.dll')
b=open(p,'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-extract-probe.md'
w=io.open(out,'w',encoding='utf-8')
w.write('# VECreator.dll QML 资源提取探测\n\n')
# 1) 资源魔数
for pat in (b'qres', b'QRES', b'QResource', b'qmlcache', b'QV4::'):
    w.write('%-12s count=%d\n' % (pat.decode(), b.count(pat)))
# 2) UTF-16 形式的路径
name='MainTimeLine.qml'
for enc in ('utf-16-le','utf-16-be','utf-8'):
    t=name.encode(enc)
    c=b.count(t)
    w.write('\n%s [%s] count=%d\n' % (name, enc, c))
    if c:
        i=b.find(t)
        w.write('  first@0x%x  ctx=%r\n' % (i, b[max(0,i-60):i+80]))
# 3) QML 源码特征：找 "import QtQuick" 的三种编码
for enc in ('utf-8','utf-16-le'):
    t='import QtQuick'.encode(enc)
    c=b.count(t)
    w.write('\nimport QtQuick [%s] count=%d\n' % (enc, c))
    if c:
        i=b.find(t)
        w.write('  first@0x%x\n  %r\n' % (i, b[i:i+300]))
# 4) Qt 资源树特征：QResource 名字表通常是 UTF-16 数组 + 4字节哈希
#    看 Area 1/2/3 结构：以 '/' 开头的 UTF-16 单字符
slash_le=('/' ).encode('utf-16-le')
w.write('\nUTF-16 "/" count=%d\n' % b.count(slash_le))
w.close()
print(open(out,encoding='utf-8').read()[:2200])
