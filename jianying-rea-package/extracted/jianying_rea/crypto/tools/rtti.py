import mmap, re, os, sys
p = sys.argv[1]
with open(p, "rb") as f:
    mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    pats = b"CryptoPP"
    offs = []
    o = 0
    while True:
        o = mm.find(pats, o)
        if o < 0: break
        offs.append(o); o += 1
    print("CryptoPP hits:", len(offs))
    if offs:
        lo, hi = min(offs)-0x4000, max(offs)+0x4000
        blob = mm[lo:hi]
        names = set()
        for m in re.finditer(rb"[?@]A?[VU]?[A-Za-z0-9_@?$<>:]{2,80}@CryptoPP@@", blob):
            names.add(m.group(0).decode("latin1"))
        for m in re.finditer(rb"[\x20-\x7e]{6,}", blob):
            s = m.group(0).decode("latin1")
            if "CryptoPP" in s:
                names.add(s)
        for n in sorted(names):
            print("  ", n)
    mm.close()