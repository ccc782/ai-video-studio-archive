import os, re, glob
base=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config'
cands=[os.path.join(base,f) for f in os.listdir(base) if os.path.isfile(os.path.join(base,f))]
for p in cands:
    sz=os.path.getsize(p)
    if sz<100 or sz>200000: continue
    b=open(p,'rb').read(400)
    ismmkv = b'MMKV' in b or b[:4] in (b'\x00\x00\x00\x00',)
    name=os.path.basename(p)
    if b'MMKV' in b:
        print(f'{name:45s} {sz:7d}  MMKV 魔数命中  head={b[:40]!r}')
print('\n=== 含 MMKV 字样或无扩展名文件抽样 ===')
for p in cands:
    name=os.path.basename(p)
    if '.' in name: continue
    sz=os.path.getsize(p)
    b=open(p,'rb').read(64)
    print(f'{name:45s} {sz:7d}  {b[:32]!r}')
