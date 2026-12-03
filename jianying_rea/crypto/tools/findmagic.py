import os, mmap, sys
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
pats = [b"Abc\x00", b"A\x00b\x00c\x00"]
import re
def ctx(buf,i,n=70):
    return re.sub(rb"[^\x20-\x7e]", b".", buf[max(0,i-n):i+n]).decode("latin1")

for root, dirs, files in os.walk(ROOT):
    for f in files:
        p = os.path.join(root, f)
        try: sz = os.path.getsize(p)
        except OSError: continue
        if sz < 10000: continue
        if not (f.lower().endswith((".dll",".exe",".node",".bin",".dat",".json",".js"))): continue
        try:
            with open(p,"rb") as fh:
                mm = mmap.mmap(fh.fileno(),0,access=mmap.ACCESS_READ)
                for pat in pats:
                    o=0; hits=[]
                    while True:
                        o = mm.find(pat,o)
                        if o<0 or len(hits)>=3: break
                        hits.append(o); o+=1
                    if hits:
                        print(f"{p[len(ROOT)+1:]}  [{pat!r}] {len(hits)}")
                        for h in hits:
                            print("   ", hex(h), ctx(mm,h))
                mm.close()
        except Exception as e:
            pass