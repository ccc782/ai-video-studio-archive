"""用 Python zstandard 压缩 REA 源码 tar。"""
import os, zstandard as zstd

OUTDIR = r"C:\AI Video Studio工程参考\ChatCut逆向包-分卷"
tar_path = os.path.join(OUTDIR, "13-工具-REA源码.tar")
zst_path = os.path.join(OUTDIR, "13-工具-REA源码.tar.zst")

if not os.path.exists(tar_path):
    raise SystemExit("tar 不存在")

# 清掉之前用 tar 套娃压出来的
nested = os.path.join(OUTDIR, "13-工具-REA源码.tar.zst")
if os.path.exists(nested):
    os.remove(nested)

print("压缩 %.1f MB ..." % (os.path.getsize(tar_path) / 1048576))
cctx = zstd.ZstdCompressor(level=19, threads=-1)
with open(tar_path, "rb") as fi, open(zst_path, "wb") as fo:
    cctx.copy_stream(fi, fo, size=os.path.getsize(tar_path))

print("输出: %.1f MB" % (os.path.getsize(zst_path) / 1048576))

# 校验
dctx = zstd.ZstdDecompressor()
with open(zst_path, "rb") as f:
    total = 0
    while True:
        chunk = dctx.decompressobj().decompress(f.read(1 << 20)) if False else None
        break
# 简单校验：能解出 tar 头
with open(zst_path, "rb") as f:
    head = dctx.stream_reader(f).read(512)
print("解压校验: 首 512 字节可读 =", len(head) == 512)
print("tar 魔数:", head[:8])
