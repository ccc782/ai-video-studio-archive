"""用 Python tarfile + zstd 打包 REA 源码，绕开 bsdtar 崩溃。"""
import os, subprocess, sys, tarfile

BASE = r"C:\AI Video Studio工程参考"
PKG = os.path.join(BASE, "ChatCut逆向包")
OUTDIR = os.path.join(BASE, "ChatCut逆向包-分卷")

src = os.path.join(PKG, "13-工具-REA源码")
tar_path = os.path.join(OUTDIR, "13-工具-REA源码.tar")
zst_path = tar_path + ".zst"

for p in (tar_path, zst_path):
    if os.path.exists(p):
        os.remove(p)

print("打包:", src)
count = 0
with tarfile.open(tar_path, "w", format=tarfile.PAX_FORMAT) as tf:
    for root, dirs, files in os.walk(src):
        # 相对路径，以包名开头
        rel_root = os.path.relpath(root, PKG).replace("\\", "/")
        try:
            tf.add(root, arcname=rel_root, recursive=False)
        except Exception as e:
            print("  dir skip:", rel_root, e)
            continue
        for fn in files:
            fp = os.path.join(root, fn)
            arc = rel_root + "/" + fn
            try:
                tf.add(fp, arcname=arc)
                count += 1
            except Exception as e:
                print("  skip:", arc, type(e).__name__, str(e)[:80])
        if count % 2000 == 0 and count:
            print("  ...", count)

print("写入文件数:", count)
print("tar 大小: %.1f MB" % (os.path.getsize(tar_path) / 1048576))

# zstd 压缩
print("zstd 压缩...")
r = subprocess.run(["zstd", "-19", "-T0", "--rm", tar_path, "-o", zst_path],
                   capture_output=True)
if r.returncode != 0:
    # 回退到 zstd 默认
    r = subprocess.run(["zstd", "--rm", tar_path, "-o", zst_path], capture_output=True)
    if r.returncode != 0:
        print("zstd 失败:", (r.stderr or b"").decode("utf-8", "replace")[:300])
        print("保留未压缩 tar:", tar_path)
        sys.exit(1)

print("zst 大小: %.1f MB" % (os.path.getsize(zst_path) / 1048576))
