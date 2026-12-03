import re
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
dst=open(r'C:\AI Video Studio工程参考\edigent_re\u16_中文段落.txt','w',encoding='utf-8')
pat=re.compile(r'[\u4e00-\u9fff][\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\w\s，。！？、：；·“”‘’（）【】/\\.\-]{3,}')
seen=set()
for off in (0,1):
    s=d[off:].decode('utf-16le',errors='ignore')
    for m in pat.finditer(s):
        t=m.group().strip()
        if len(t)<4 or t in seen: continue
        seen.add(t)
        dst.write(t+'\n')
dst.close()
print('done')
