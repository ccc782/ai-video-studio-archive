import re,base64
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\b64_cn_decoded.txt','w',encoding='utf-8')
def cn_ratio(b):
    try: t=b.decode('utf-8')
    except: return 0,None
    if not t: return 0,None
    n=sum(1 for c in t if '\u4e00'<=c<='\u9fff')
    return n/max(1,len(t)),t
found=0
for m in re.finditer(rb'[A-Za-z0-9+/]{40,}={0,2}',d):
    seg=m.group()
    for ph in range(4):
        s=seg[ph:]
        s=s[:len(s)//4*4]
        if len(s)<40: continue
        try: raw=base64.b64decode(s)
        except: continue
        r,t=cn_ratio(raw)
        if r>0.25 and len(t)>=12:
            found+=1
            f.write('=== @%d ph%d len%d ratio%.2f ===\n'%(m.start(),ph,len(t),r))
            f.write(t+'\n\n')
f.close(); print('segments found',found)
