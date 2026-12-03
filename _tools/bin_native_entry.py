"""找 flux 原生引擎的真实调用入口（新版无 .node，改走什么）。"""
import json, os, re

PKG = r"C:\AI Video Studio工程参考\chatcut_flux_pkg"
OUT = r"C:\AI Video Studio工程参考\chatcut_binary"

# 1. package.json
pkgj = os.path.join(PKG, "package.json")
if os.path.exists(pkgj):
    d = json.load(open(pkgj, encoding="utf-8"))
    print("=== flux package.json ===")
    print(json.dumps(d, ensure_ascii=False, indent=1)[:2500])

# 2. 找 native 加载逻辑
print("\n=== native 相关文件 ===")
nat = os.path.join(PKG, "dist", "native")
if os.path.isdir(nat):
    for fn in sorted(os.listdir(nat)):
        p = os.path.join(nat, fn)
        if os.path.isfile(p):
            print("  %-42s %8d" % (fn, os.path.getsize(p)))

# 3. bindings 目录
print("\n=== bindings 目录 ===")
b = os.path.join(PKG, "dist", "bindings")
if os.path.isdir(b):
    for fn in sorted(os.listdir(b)):
        p = os.path.join(b, fn)
        if os.path.isfile(p):
            print("  %-42s %8d" % (fn, os.path.getsize(p)))

# 4. 搜 .node 引用
print("\n=== 搜 .node / require 原生 ===")
hits = []
for root, dirs, fns in os.walk(PKG):
    for fn in fns:
        if not fn.endswith(".js"):
            continue
        p = os.path.join(root, fn)
        try:
            src = open(p, encoding="utf-8", errors="replace").read()
        except Exception:
            continue
        for m in re.finditer(r'[^\n]*\.node[^\n]*', src):
            line = m.group(0).strip()
            if len(line) < 200:
                hits.append((os.path.relpath(p, PKG), line))
for rel, line in hits[:15]:
    print("  %-40s %s" % (rel, line[:120]))
print("  共 %d 处" % len(hits))

# 5. 搜 child_process / spawn 引擎
print("\n=== 搜 spawn / execFile 引擎启动 ===")
for root, dirs, fns in os.walk(PKG):
    for fn in fns:
        if not fn.endswith(".js"):
            continue
        p = os.path.join(root, fn)
        src = open(p, encoding="utf-8", errors="replace").read()
        if "spawn" in src and ("flux" in src.lower() or "native" in src.lower()):
            rel = os.path.relpath(p, PKG)
            for m in list(re.finditer(r'[^\n]*(?:spawn|execFile)[^\n]*', src))[:2]:
                print("  %-40s %s" % (rel, m.group(0).strip()[:110]))
