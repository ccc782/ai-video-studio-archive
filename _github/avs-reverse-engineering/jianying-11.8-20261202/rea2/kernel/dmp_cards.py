import io, os, re
app=r'C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
cands=[f for f in os.listdir(app) if f.endswith('.dmp')]
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\dmp-cards.txt'
w=io.open(out,'w',encoding='utf-8')
kw='粗剪素材'
for f in sorted(cands)[:4]:
    p=os.path.join(app,f)
    b=open(p,'rb').read()
    i=b.find(kw.encode('utf-8'))
    w.write(f'\n===== {f} {len(b)} B  hit@{i}\n')
    if i<0: continue
    s=max(0,i-2500); e=min(len(b), i+3500)
    chunk=b[s:e]
    # 只保留可打印 + UTF-8 中文
    txt=chunk.decode('utf-8', errors='replace')
    txt=''.join(ch if (ch.isprintable() or ch in '\r\n\t') else '.' for ch in txt)
    w.write(txt[:5000]+'\n')
w.close()
print('ok', os.path.getsize(out))
