import re, io
p=r'C:\AI Video Studio工程参考\jianying_rea2\kernel\_scratch\lyra-material\material-search.txt'
t=open(p,encoding='utf-8-sig').read()
m=re.search(r'SUPPORTED SEARCH TYPES(.*?)(?:\n[A-Z][A-Z ]{4,}:|\Z)', t, re.S)
print('=== 支持的素材类型 ===')
print((m.group(1) if m else '(无)')[:1500])
