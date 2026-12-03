import os, io, re
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent\app\static\js'
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\calltypes.md'
names=set()
pat=re.compile(rb'callType\s*[:=]\s*"([A-Za-z0-9_\.\-]{3,60})"')
pat2=re.compile(rb'_invoke\("([A-Za-z0-9_\.\-]{3,60})"')
pat3=re.compile(rb'Capcut\.JSBridge\.[A-Za-z]+\("([A-Za-z0-9_\.\-]{3,60})"')
files=0
for dp,dn,fn in os.walk(base):
    for f in fn:
        if not f.endswith('.js'): continue
        p=os.path.join(dp,f); files+=1
        b=open(p,'rb').read()
        for m in pat.finditer(b): names.add(m.group(1).decode())
        for m in pat2.finditer(b): names.add(m.group(1).decode())
        for m in pat3.finditer(b): names.add(m.group(1).decode())
w=io.open(out,'w',encoding='utf-8')
w.write('# JSBridge callType 清单（扫描 %d 个 js，去重 %d 个）\n\n```\n' % (files, len(names)))
for n in sorted(names): w.write(n+'\n')
w.write('```\n')
w.close()
print('files=%d names=%d' % (files, len(names)))
print('\n'.join(sorted(names)[:60]))
