import re
for n in ('_material','_media'):
    p=rf'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-help\{n}.txt'
    t=open(p,encoding='utf-8-sig').read()
    m=re.search(r'SUBCOMMANDS:(.*?)(?:\n[A-Z][A-Z ]{4,}:|\Z)', t, re.S)
    print('\n'+'='*16, n, '='*16)
    print(m.group(1).strip()[:2000] if m else t[:1500])
