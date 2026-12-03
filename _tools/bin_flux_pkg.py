"""检查 asar 内的 @chatcut/flux 包（新版变成纯 JS + 类型声明）。"""
import json, os, struct

A = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\app.asar"
OUT = r"C:\AI Video Studio工程参考\chatcut_binary"
os.makedirs(OUT, exist_ok=True)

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

# 统计 flux 包
flux = {k: v for k, v in entries.items() if k.startswith("node_modules/@chatcut/flux/")}
print("=== @chatcut/flux 包 ===")
print("文件数:", len(flux))
total = sum(int(v.get("size", 0)) for v in flux.values())
print("总大小: %.1f MB" % (total / 1048576))

# 按目录
dirs = {}
for k, v in flux.items():
    parts = k.split("/")
    top = "/".join(parts[3:5]) if len(parts) > 5 else "/".join(parts[3:])
    dd = dirs.setdefault(top, [0, 0])
    dd[0] += 1
    dd[1] += int(v.get("size", 0))
print("\n按目录:")
for k in sorted(dirs, key=lambda x: -dirs[x][1])[:25]:
    print("  %-40s %4d files %8.1f MB" % (k, dirs[k][0], dirs[k][1] / 1048576))

# .d.ts 统计
dts = {k: v for k, v in flux.items() if k.endswith(".d.ts")}
print("\n=== .d.ts 类型声明 ===")
print("数量:", len(dts))
print("大小: %.1f MB" % (sum(int(v.get("size", 0)) for v in dts.values()) / 1048576))

# 关键文件
KEY = ["native/protocol.d.ts", "native/addon.d.ts", "contracts/render-operations.d.ts",
       "state/timeline-change.d.ts", "index.d.ts", "package.json"]
print("\n=== 关键文件 ===")
for k in sorted(flux):
    for key in KEY:
        if k.endswith(key):
            print("  %-72s %8d" % (k, int(flux[k].get("size", 0))))

json.dump({k: {"size": int(v.get("size", 0)), "unpacked": v.get("unpacked", False)}
           for k, v in flux.items()},
          open(os.path.join(OUT, "flux-package-files.json"), "w", encoding="utf-8"), indent=1)
print("\nwrote flux-package-files.json")
