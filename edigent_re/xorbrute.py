import re,base64
d=open(r'C:\AI Video Studio工程参考\edigent_re\core.bin.cached','rb').read()
# 找 len>=300 的 base64 段, 试所有 XOR key 0-255, 看结果是否 utf8 中文比例高
def score(t):
    return sum(1 for c in t if '\u4e00'<=c<='\u9fff')
res=[]
for m in re.finditer(rb'[A-Za-z0-9+/]{300,}={0,2}',d):
    seg=m.group()[:m.group().__len__()//4*4]
    try: raw=base64.b64decode(seg)
    except: continue
    for k in range(256):
        x=bytes(b^k for b in raw)
        for enc in ('utf-8',):
            try: t=x.decode(enc)
            except: continue
            s=score(t)
            if s>50 and s/max(1,len(t))>0.15:
                res.append((s,k,m.start(),len(t),t))
res.sort(reverse=True)
f=open(r'C:\AI Video Studio工程参考\edigent_re\xor_cn.txt','w',encoding='utf-8')
print('hits',len(res))
for s,k,pos,l,t in res[:15]:
    print('score',s,'key',hex(k),'pos',pos,'len',l)
    f.write('=== pos%d key0x%02x score%d ===\n'%(pos,k,s)+t[:3000]+'\n\n')
f.close()
