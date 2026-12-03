import os, re
d=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-algo'
for n in ('mask','mask-add','deform-apply'):
    p=os.path.join(d,n+'.txt')
    if not os.path.exists(p): continue
    t=open(p,encoding='utf-8-sig').read()
    print('\n'+'='*16, n, '='*16)
    # 只打印 SUBCOMMANDS + OPTIONS 段
    for seg in ('SUBCOMMANDS:','OPTIONS:'):
        m=re.search(re.escape(seg)+r'(.*?)(?:\n[A-Z][A-Z ]{4,}:|\Z)', t, re.S)
        if m: print(seg, m.group(1).strip()[:1600])
