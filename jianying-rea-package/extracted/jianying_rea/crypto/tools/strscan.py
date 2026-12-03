import mmap, re, sys, os
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
p = sys.argv[1]
if not os.path.isabs(p): p = os.path.join(ROOT, p)
pats = [b'bcrypt', b'BCrypt', b'crypt32', b'libcrypto', b'SHA256', b'rc4', b'RC4',
        b'xxtea', b'XXTEA', b'base64', b'Base64', b'CryptString', b'CryptBinary']
f = open(p, 'rb'); mm = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
print("size", len(mm))
for pat in pats:
    o = 0; c = 0; first = -1
    while True:
        o = mm.find(pat, o)
        if o < 0: break
        c += 1
        if first < 0: first = o
        o += 1
    print(pat.decode(), "count=", c, "first=", hex(first) if first >= 0 else "-")
    if c and c <= 12:
        o = 0
        for _ in range(min(c, 4)):
            o = mm.find(pat, o)
            print("   ", hex(o), re.sub(rb'[^\x20-\x7e]', b'.', mm[max(0,o-70):o+70]).decode('latin1'))
            o += 1