import mmap, re, sys, os
p = sys.argv[1]
with open(p, "rb") as f:
    mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    blob = mm[:]
    print("size", len(blob))
    # printable ASCII strings >= 5 chars
    out = []
    for m in re.finditer(rb"[\x20-\x7e]{5,200}", blob):
        out.append((m.start(), m.group(0).decode("latin1")))
    print("total strings:", len(out))
    kw = sys.argv[2].lower() if len(sys.argv) > 2 else None
    for off, s in out:
        if kw is None or kw in s.lower():
            print(f"{off:#08x} {s}")
    mm.close()