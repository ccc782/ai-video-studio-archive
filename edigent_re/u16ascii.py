import re
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\u16_ascii.txt','w',encoding='utf-8')
res=set()
for off in (0,1):
    s=d[off:].decode('utf-16le',errors='ignore')
    for m in re.finditer(r'[ -~]{25,}',s):
        t=m.group()
        if len(t)>=25: res.add(t)
for t in sorted(res,key=lambda x:-len(x)): f.write(t+'\n')
f.close(); print('count',len(res))
