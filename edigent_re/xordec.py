import re,base64
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
f=open(r'C:\AI Video Studio工程参考\edigent_re\obfu_decoded.txt','w',encoding='utf-8')
def try_xor(raw):
    # 中文 UTF-8 三字节序列首字节 E4-E9, 次/三 80-BF. 找 XOR key 让 decode('utf-8') 成功
    for k in range(256):
        x=bytes(b^k for b in raw)
        try:
            t=x.decode('utf-8')
        except: continue
        n=sum(1 for c in t if '\u4e00'<=c<='\u9fff')
        if n>=8 and n/max(1,len(t))>0.15:
            return k,t
    return None,None
for m in re.finditer(rb'[A-Za-z0-9+/]{300,}={0,2}',d):
    seg=m.group()
    s=seg[:len(seg)//4*4]
    try: raw=base64.b64decode(s)
    except: continue
    k,t=try_xor(raw)
    if t:
        f.write('=== @%d XOR 0x%02x len %d ===\n'%(m.start(),k,len(t)))
        f.write(t[:4000]+'\n\n')
f.close(); print('done')
