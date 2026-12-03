import os, io, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\qml-boundary.txt'
def clean(x):
    return ''.join(chr(c) if (32<=c<127 or c in (9,10,13)) else '.' for c in x)
i=0x7edfce4
w=io.open(out,'w',encoding='ascii',errors='replace')
w.write('single file probe @0x%x\n\n' % i)
w.write(clean(b[i:i+1600]))
j=b.find(b'\x00', i); k=b.find(b'import ', i+10)
w.write('\n\n[first NUL +%s] [next import +%s]\n' % (j-i if j>0 else 'none', k-i if k>0 else 'none'))
starts=[m.start() for m in re.finditer(rb'import QtQuick', b)]
w.write('\nimport QtQuick total=%d\n' % len(starts))
for s in starts[:12]:
    w.write('0x%08x %s\n' % (s, clean(b[s:s+50])))
w.close()
print('written ascii ok')
