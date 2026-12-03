import os, mmap, re, sys

ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
pats = [b"Abc", b"aes-128", b"AES-128", b"AES128", b"aes_128", b"draft_content.json", b"EncryptDraft", b"encrypt_draft", b"DecryptDraft"]

def ctx(buf, i, n=60):
    a = max(0, i-n); b = min(len(buf), i+n)
    return re.sub(rb"[^\x20-\x7e]", b".", buf[a:b]).decode("latin1")

for fn in sys.argv[1:]:
    p = fn if os.path.isabs(fn) else os.path.join(ROOT, fn)
    if not os.path.exists(p):
        print("MISSING", p); continue
    print(f"\n##### {os.path.basename(p)} size={os.path.getsize(p)}")
    with open(p, "rb") as f:
        mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
        for pat in pats:
            off = 0; hits = []
            while True:
                off = mm.find(pat, off)
                if off < 0 or len(hits) >= 5: break
                hits.append(off); off += 1
            print(f"  [{pat.decode()}] hits_shown={len(hits)}")
            for o in hits:
                print(f"    @{o:#010x} {ctx(mm,o)}")
        mm.close()