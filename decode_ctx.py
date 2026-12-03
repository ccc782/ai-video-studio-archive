d = open(r'C:\AI Video Studio工程参考\unpacked\core.dec.bin', 'rb').read()

def decode_around(center, enc='utf-16le', maxlen=4000):
    # try all 2 alignments, extend outward while chars are CJK/ASCII/punct
    def ok(cp):
        return (0x4e00 <= cp <= 0x9fff) or (0x3400 <= cp <= 0x4dbf) or \
               (0x3000 <= cp <= 0x303f) or (0xff00 <= cp <= 0xffef) or \
               (0x20 <= cp <= 0x7e) or cp in (0x0a, 0x0d, 0x09)
    for start in range(center - 2, center - 4000, -2):
        pass
    # walk backward from center by 2-byte units
    results = []
    for align in (center % 2,):
        i = center - center % 2 + align
        # move back to a valid start
        left = []
        j = i
        while j > 0 and len(left) < 2000:
            cp = d[j-2] | d[j-1] << 8
            if not ok(cp):
                break
            left.insert(0, chr(cp))
            j -= 2
        right = []
        j = i
        while j < len(d) - 1 and len(right) < 2000:
            cp = d[j] | d[j+1] << 8
            if not ok(cp):
                break
            right.append(chr(cp))
            j += 2
        results.append(''.join(left) + ''.join(right))
    return results

# find all "视频" positions and decode around
pos = 0
seen = set()
while True:
    idx = d.find('视频'.encode('utf-16le'), pos)
    if idx < 0:
        break
    s = decode_around(idx)[0]
    # trim to biggest CJK run containing 视频
    k = s.find('视频')
    if k >= 0:
        seen.add(s[max(0, k-300):k+300])
    pos = idx + 1
print('unique contexts around 视频:', len(seen))
with open(r'C:\AI Video Studio工程参考\unpacked\ctx_shipin.txt', 'w', encoding='utf-8') as f:
    for s in sorted(seen):
        f.write(s + '\n\n---\n\n')
for s in sorted(seen)[:20]:
    print('CTX:', s[:400].replace('\n', '\\n'))
