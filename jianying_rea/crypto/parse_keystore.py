import zlib, re, sys
p = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\crypto_key_store.dat"
d = open(p, "rb").read()
print("header:", d[:4].hex(), "size:", len(d))
raw = zlib.decompress(d[4:])
print("decompressed:", len(raw))
open(r"C:\AI Video Studio工程参考\jianying_rea\crypto\keystore_raw.bin", "wb").write(raw)
# printable dump
txt = raw.decode("latin1")
# show structure skeleton: every \x03<name>\x00
out = []
i = 0
while i < len(raw):
    if raw[i] == 0x03:
        j = i + 1
        while j < len(raw) and 0x20 <= raw[j] < 0x7f:
            j += 1
        tok = raw[i+1:j].decode()
        if tok and raw[j] == 0:
            out.append((i, tok))
            i = j + 1
            continue
    i += 1
for off, tok in out:
    print(f"{off:6d} {tok}")
