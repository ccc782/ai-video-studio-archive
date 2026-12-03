"""验证 Python 打包的 REA 包能完整解出（含特殊 Unicode 文件名）。"""
import os, shutil, tarfile, zstandard as zstd

BASE = r"C:\AI Video Studio工程参考"
zst_path = os.path.join(BASE, "ChatCut逆向包-分卷", "13-工具-REA源码.tar.zst")
test = os.path.join(BASE, "_t13_py")

shutil.rmtree(test, ignore_errors=True)
os.makedirs(test)

print("用 Python 解压...")
dctx = zstd.ZstdDecompressor()
with open(zst_path, "rb") as fi:
    with dctx.stream_reader(fi) as reader:
        with tarfile.open(fileobj=reader, mode="r|") as tf:
            tf.extractall(test)

n = sum(len(f) for _, _, f in os.walk(test))
s = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(test) for f in fs)
print("解压: %d files, %.1f MB" % (n, s / 1048576))

# 检查那个特殊文件
special = os.path.join(test, "13-工具-REA源码", "tests", "fixtures", "android",
                       "jni-bindings", "src", "fixture", "jni", "原名𐐀.java")
print("特殊文件名文件存在:", os.path.exists(special))
print("原始文件数: 9317")
print("匹配:", n == 9317)
