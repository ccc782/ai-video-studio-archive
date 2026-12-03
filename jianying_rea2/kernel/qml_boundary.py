import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-boundary.md'
w=io.open(out,'w',encoding='utf-8')
i=0x7edfce4
w.write('# 单文件边界探测 @0x%x\n\n## 正文 1800 字节\n```\n' % i)
w.write(b[i:i+1800].decode('utf-8','replace'))
w.write('\n```\n')
j=b.find(b'\x00', i)
k=b.find(b'import ', i+10)
w.write('\n第一个 \\x00 相对偏移 %s；下一个 "import " 相对偏移 %s\n' % (j-i if j>0 else 'none', k-i if k>0 else 'none'))
w.write('\n## import QtQuick 全量起点（前 20 个）\n')
starts=[m.start() for m in re.finditer(rb'import QtQuick', b)]
w.write('总数 %d\n```\n' % len(starts))
for s in starts[:20]:
    w.write('0x%08x  %r\n' % (s, b[s:s+60]))
w.write('```\n')
w.close()
print(open(out,encoding='utf-8').read()[:2800])
