import os, mmap, sys

ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
PAT = sys.argv[1].encode() if len(sys.argv) > 1 else b"draft_content.json"
LIMIT = int(sys.argv[2]) if len(sys.argv) > 2 else 10**12

for root, dirs, files in os.walk(ROOT):
    for f in files:
        p = os.path.join(root, f)
        try:
            sz = os.path.getsize(p)
        except OSError:
            continue
        if sz < 200000 or sz > LIMIT: continue
        if not f.lower().endswith((".dll", ".exe", ".node", ".so", ".dylib")): continue
        try:
            with open(p, "rb") as fh:
                mm = mmap.mmap(fh.fileno(), 0, access=mmap.ACCESS_READ)
                n = 0; first = -1; off = 0
                while True:
                    off = mm.find(PAT, off)
                    if off < 0: break
                    n += 1
                    if first < 0: first = off
                    off += 1
                mm.close()
        except Exception as e:
            print("ERR", p, e); continue
        if n:
            print(f"{n:4d}  @{first:#010x}  {sz:>10d}  {p[len(ROOT)+1:]}")