"""把 _node24 和 _rea 补进逆向包，作为 12/13 分类。"""
import os, shutil

BASE = r"C:\AI Video Studio工程参考"
PKG = os.path.join(BASE, "ChatCut逆向包")

JOBS = [
    (os.path.join(BASE, "_node24"), os.path.join(PKG, "12-工具-Node24.22.3")),
    (os.path.join(BASE, "_rea"),    os.path.join(PKG, "13-工具-REA源码")),
]

for src, dst in JOBS:
    if not os.path.isdir(src):
        print("MISS:", src)
        continue
    if os.path.exists(dst):
        shutil.rmtree(dst, ignore_errors=True)
    # _rea 排除 .git（体积大且无用）
    def ignore(d, names):
        return [n for n in names if n == ".git"] if d == src else []
    shutil.copytree(src, dst, ignore=ignore)
    n = sum(len(f) for _, _, f in os.walk(dst))
    s = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(dst) for f in fs)
    print("  %-30s %6d files %8.1f MB" % (os.path.basename(dst), n, s / 1048576))
