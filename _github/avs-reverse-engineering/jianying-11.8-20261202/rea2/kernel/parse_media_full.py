import re, io
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-help\_media.txt'
t=open(p,encoding='utf-8-sig').read()
out=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\media-domains.txt'
m=re.search(r'SUBCOMMANDS:(.*?)(?:\nWORKFLOW|\nEXAMPLES|\Z)', t, re.S)
io.open(out,'w',encoding='utf-8').write(m.group(1) if m else t)
print('ok', len(m.group(1)) if m else 0)
