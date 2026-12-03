import os, sys, mmap, re, json

ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
pats = [b"Abc", b"draft_content", b"draft_meta_info", b"AESCrypt", b"aes_", b"AES_", b"CryptEncrypt", b"BCryptEncrypt", b"EVP_EncryptInit"]
files = sys.argv[1:]

def ctx(buf, i, n=80):
    a = max(0, i-n); b = min(len(buf), i+n)
    seg = buf[a:b]
    return re.sub(rb"[^\x20-\x7e]", b".", seg)

for fn in files:
    p = fn if os.path.isabs(fn) else os.path.join(ROOT, fn)
    if not os.path.exists(p):
        print("MISSING", p); continue
    sz = os.path.getsize(p)
    with open(p, "rb") as f:
        mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        print(f"\n##### {os.path.basename(p)} size={sz}")
        for pat in pats:
            off = 0; hits = []
            while True:
                off = mm.find(pat, off)
                if off < 0: break
                hits.append(off); off += 1
                if len(hits) >= 6: break
            print(f"  [{pat!r}] count>= {len(hits)}")
            for o in hits:
                print(f"    @{o:#x} {ctx(mm,o).decode('latin1')}")
        mm.close()