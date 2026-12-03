import re
d = open(r'C:\AI Video Studio工程参考\unpacked\core.dec.bin', 'rb').read()

def is_ok(cp):
    return (0x4e00 <= cp <= 0x9fff) or (0x3400 <= cp <= 0x4dbf) or \
           (0x3000 <= cp <= 0x303f) or (0xff00 <= cp <= 0xffef) or \
           (0x20 <= cp <= 0x7e) or cp in (0x0a, 0x0d, 0x09)

# scan at even byte offsets; find long runs with high CJK density
runs = []
i = 0
n = len(d)
while i < n - 1:
    if not (0x4e00 <= (d[i] | d[i+1]<<8) <= 0x9fff):
        i += 1
        continue
    j = i
    cps = []
    while j < n - 1 and len(cps) < 30000:
        cp = d[j] | d[j+1] << 8
        if not is_ok(cp):
            break
        cps.append(cp)
        j += 2
    s = ''.join(chr(c) for c in cps)
    cjk = sum('\u4e00' <= c <= '\u9fff' for c in s)
    if cjk >= 4:
        runs.append((i, cjk, len(s), s))
    i += 1  # allow overlapping starts

# dedupe by substring containment, keep longest
runs.sort(key=lambda x: -x[2])
kept = []
for off, cjk, ln, s in runs:
    if any(s in k[3] for k in kept):
        continue
    kept.append((off, cjk, ln, s))
print('total runs', len(runs), 'kept', len(kept))
with open(r'C:\AI Video Studio工程参考\unpacked\core_cjk_runs.txt', 'w', encoding='utf-8') as f:
    for off, cjk, ln, s in kept:
        f.write('=== @%d cjk=%d len=%d ===\n%s\n\n' % (off, cjk, ln, s))
for off, cjk, ln, s in kept[:15]:
    print('\n=== @%d cjk=%d len=%d ===' % (off, cjk, ln))
    print(s[:300])
