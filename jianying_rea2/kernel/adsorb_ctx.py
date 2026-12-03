import os, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
b=open(os.path.join(app,'VECreator.dll'),'rb').read()
def clean(x):
    return ''.join(chr(c) if 32<=c<127 else '.' for c in x)
offs=[m.start() for m in re.finditer(rb'Adsorb', b)]
print('Adsorb 命中 %d 处\n' % len(offs))
for i in offs[:40]:
    print('0x%08x  %s' % (i, clean(b[max(0,i-90):i+110])))
