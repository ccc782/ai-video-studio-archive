"""抽取 asar 内的 @chatcut/flux 完整包（591 个 JS 源文件）。"""
import json, os, struct

A = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\app.asar"
DST = r"C:\AI Video Studio工程参考\chatcut_flux_pkg"

with open(A, "rb") as f:
    raw = f.read(16)
    a, b, c, d = struct.unpack("<4I", raw)
    hdr = json.loads(f.read(d).decode())
    data_start = 8 + b

def walk(n, p, out):
    for k, v in n.get("files", {}).items():
        r = (p + "/" + k).lstrip("/")
        if "files" in v:
            walk(v, r, out)
        else:
            out[r] = v
    return out

entries = walk(hdr, "", {})
prefix = "node_modules/@chatcut/flux/"
flux = {k: v for k, v in entries.items() if k.startswith(prefix)}

print("抽取 %d 个文件..." % len(flux))
written = 0
total = 0
for rel, meta in sorted(flux.items()):
    if meta.get("unpacked"):
        continue
    sub = rel[len(prefix):]
    target = os.path.join(DST, sub.replace("/", os.sep))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    size = int(meta["size"])
    with open(A, "rb") as f:
        f.seek(data_start + int(meta["offset"]))
        blob = f.read(size)
    with open(target, "wb") as o:
        o.write(blob)
    written += 1
    total += size

print("完成: %d 文件 / %.1f MB" % (written, total / 1048576))
print("目标:", DST)

# 列出关键模块
print("\n=== dist 顶层模块 ===")
dist = os.path.join(DST, "dist")
if os.path.isdir(dist):
    for fn in sorted(os.listdir(dist)):
        p = os.path.join(dist, fn)
        if os.path.isfile(p):
            print("  %-42s %8d" % (fn, os.path.getsize(p)))
    print("\n=== dist 子目录 ===")
    for fn in sorted(os.listdir(dist)):
        p = os.path.join(dist, fn)
        if os.path.isdir(p):
            n = sum(len(f) for _, _, f in os.walk(p))
            s = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(p) for f in fs)
            print("  %-42s %4d files %8.1f KB" % (fn, n, s / 1024))
