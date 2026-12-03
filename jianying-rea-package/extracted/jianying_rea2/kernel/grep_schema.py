import io
p=r'C:\AI Video Studio工程参考\jianying_rea\draft\XML-SCHEMA.md'
t=open(p,encoding='utf-8').read()
kw=['round','圆角','mix_mode','混合','stroke','描边','shadow','阴影','align','对齐','corner','四角','blend']
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\schema-enums.txt'
w=io.open(out,'w',encoding='utf-8')
for i,ln in enumerate(t.split('\n'),1):
    low=ln.lower()
    if any(k.lower() in low for k in kw) and len(ln.strip())>4:
        w.write(f'{i}: {ln.strip()[:200]}\n')
w.close()
print('written')
