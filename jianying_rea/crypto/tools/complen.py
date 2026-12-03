import zlib, gzip, lzma, bz2, os, base64
BASE = r"C:\AI Video Studio工程参考\jianying_rea\crypto\samples"
sp = os.path.join(BASE, "视频切片")
info = open(os.path.join(sp, "draft_info.json"), "rb").read()
print("draft_info.json bytes:", len(info), "head:", info[:60])
ct = base64.b64decode(open(os.path.join(sp, "draft_content.json"), "rb").read().strip())
print("draft_content decoded:", len(ct))
for lvl in (1, 6, 9):
    c = zlib.compress(info, lvl)
    print(f"zlib{lvl}: {len(c)}  diff={len(c)-len(ct)}")
print("gzip9:", len(gzip.compress(info, 9)))
print("zlib raw deflate:", len(zlib.compress(info, 9)[2:-4]))
print("bz2:", len(bz2.compress(info, 9)))
print("lzma:", len(lzma.compress(info)))
# also subdraft plaintext
for f in ["subdraft/697D288B-203F-4cef-8E40-F7742141E221/draft_content.json",
          "subdraft/D15F83FA-D315-4d91-9DFE-9B3DF757A6B9/draft_content.json"]:
    d = open(os.path.join(sp, f), "rb").read()
    print(f, len(d), "zlib9->", len(zlib.compress(d, 9)))