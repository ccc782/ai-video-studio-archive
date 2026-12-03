import base64, os, itertools, math, collections

BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"

def dec(p):
    b = open(p, "rb").read()
    if b[:1] == b"{":
        return b, True
    s = b.strip()
    if s.startswith(b"Abc"):
        s = s[3:]
    return base64.b64decode(s), False

cands = []
for root, dirs, files in os.walk(BASE):
    for f in files:
        if f in ("draft_content.json", "draft_meta_info.json", "template-2.tmp", "draft_info.json"):
            p = os.path.join(root, f)
            if os.path.getsize(p) < 300: continue
            try:
                raw, plain = dec(p)
            except Exception as e:
                continue
            if plain: continue
            cands.append((p[len(BASE)+1:], raw))

print("cipher files:", len(cands))
for n, r in cands:
    ent = -sum((c/len(r))*math.log2(c/len(r)) for c in collections.Counter(r).values())
    print(f"{ent:.3f} {len(r):8d} {n}")

def printable(b):
    return sum(1 for c in b if 32 <= c < 127 or c in (9,10,13))/max(1,len(b))

print("\n--- pairwise XOR printable ratio (first min len) ---")
best = []
for (n1,r1),(n2,r2) in itertools.combinations(cands, 2):
    m = min(len(r1), len(r2), 8192)
    if m < 64: continue
    x = bytes(a^b for a,b in zip(r1[:m], r2[:m]))
    pr = printable(x)
    best.append((pr, n1, n2, x[:64]))
best.sort(reverse=True)
for pr,n1,n2,s in best[:6]:
    print(f"{pr:.3f}  {n1[:40]}  VS  {n2[:40]}")
    print("      ", s)