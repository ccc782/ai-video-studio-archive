"""Flux 平台层分析：electron / mobile / browser 三端架构。"""
import json, os, re

PKG = r"C:\AI Video Studio工程参考\chatcut_flux_pkg"
OUT = r"C:\AI Video Studio工程参考\chatcut_binary"

def tree(rel, maxdepth=3):
    base = os.path.join(PKG, rel)
    if not os.path.isdir(base):
        print("MISS:", rel)
        return
    print("\n=== %s ===" % rel)
    for root, dirs, fns in os.walk(base):
        depth = root[len(base):].count(os.sep)
        if depth >= maxdepth:
            dirs[:] = []
        indent = "  " * depth
        for d in sorted(dirs):
            print("%s%s/" % (indent, d))
        for fn in sorted(fns):
            p = os.path.join(root, fn)
            print("%s%-42s %8d" % (indent, fn, os.path.getsize(p)))

tree("dist/platforms")
tree("dist/runtime")
tree("dist/bindings")
tree("dist/native")
