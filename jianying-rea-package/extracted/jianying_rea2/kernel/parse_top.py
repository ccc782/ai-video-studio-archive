import re
t=open(r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-help\_top.txt',encoding='utf-8-sig').read()
m=re.search(r'SUBCOMMANDS:(.*?)(?:\n[A-Z][A-Z ]{4,}:|\Z)', t, re.S)
print(m.group(1).strip()[:1500] if m else t[:1200])
