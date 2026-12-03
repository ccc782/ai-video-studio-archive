import re, base64
p = r'C:\AI Video Studio工程参考\unpacked\core.dec.bin'
d = open(p, 'rb').read()
lines = open(r'C:\AI Video Studio工程参考\unpacked\core_strings.txt', encoding='utf-8').read().split('\n')

# 1) the big base64-looking blob at line 2174
blob = lines[2173].strip()
print('blob len', len(blob))
# try to find valid base64 substrings and decode
decoded_chunks = []
for m in re.finditer(r'[A-Za-z0-9+/]{8,}={0,2}', blob):
    s = m.group()
    try:
        raw = base64.b64decode(s + '=' * (-len(s) % 4))
        txt = raw.decode('utf-8')
        if any('\u4e00' <= c <= '\u9fff' for c in txt):
            decoded_chunks.append((s[:30], txt))
    except Exception:
        pass
print('chunks with CJK:', len(decoded_chunks))
for s, t in decoded_chunks[:200]:
    print(repr(s), '=>', t[:200])
out = '\n'.join(t for _, t in decoded_chunks)
open(r'C:\AI Video Studio工程参考\unpacked\core_b64_decoded.txt', 'w', encoding='utf-8').write(out)

# 2) improved UTF-16LE CJK extraction from raw bytecode
res = []
i = 0
n = len(d)
while i < n - 1:
    # count consecutive UTF-16LE code units that are printable ASCII or CJK/punct
    j = i
    chars = []
    while j < n - 1 and len(chars) < 20000:
        cp = d[j] | (d[j+1] << 8)
        ok = (0x20 <= cp <= 0x7e) or (0x4e00 <= cp <= 0x9fff) or (cp in (0x3000,0x3001,0x3002,0xff0c,0xff1a,0xff1b,0xff1f,0xff01,0x201c,0x201d,0x2018,0x2019,0x300a,0x300b,0xff08,0xff09,0x2014,0x2026,0xa,0xd,0x9))
        if not ok:
            break
        chars.append(chr(cp))
        j += 2
    if len(chars) >= 6 and any('\u4e00' <= c <= '\u9fff' for c in chars):
        res.append(''.join(chars))
        i = j
    else:
        i += 1
print('utf16 CJK strings:', len(res))
open(r'C:\AI Video Studio工程参考\unpacked\core_u16_cjk.txt', 'w', encoding='utf-8').write('\n'.join(res))
for s in res[:30]:
    print('U16:', s[:150])
