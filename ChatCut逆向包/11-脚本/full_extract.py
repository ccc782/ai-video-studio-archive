"""ChatCut 完整解包：asar 全量 + flux 契约层，按功能分类到 _full 目录。"""
import json, os, struct, sys, time

ASAR = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\app.asar"
FLUX = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux-runtime"
BIN = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux-runtime\node_modules\@chatcut\flux-win32-x64\bin"
SKILLS = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills"
DST = r"C:\AI Video Studio工程参考\chatcut_full"

def read_header(f):
    raw = f.read(16)
    a, b, c, d = struct.unpack("<4I", raw)
    return json.loads(f.read(d).decode("utf-8")), d, b

def collect(node, prefix, out):
    for name, meta in node.get("files", {}).items():
        rel = (prefix + "/" + name).lstrip("/")
        if "files" in meta:
            collect(meta, rel, out)
        else:
            out[rel] = meta

t0 = time.time()
with open(ASAR, "rb") as f:
    header, json_len, b = read_header(f)
    data_start = 8 + b
    entries = {}
    collect(header, "", entries)

print("asar entries:", len(entries))
unpacked = [k for k, v in entries.items() if v.get("unpacked")]
print("unpacked entries (skip):", len(unpacked))

# ---- 1. 全量解包到 _raw ----
raw_dir = os.path.join(DST, "_raw")
written = 0
total = 0
for rel, meta in sorted(entries.items()):
    if meta.get("unpacked"):
        continue
    target = os.path.join(raw_dir, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    size = int(meta["size"])
    with open(ASAR, "rb") as f:
        f.seek(data_start + int(meta["offset"]))
        blob = f.read(size)
    with open(target, "wb") as o:
        o.write(blob)
    written += 1
    total += size

print("extracted %d files, %d bytes (%.1f MB) in %.1fs" % (
    written, total, total / 1048576, time.time() - t0))

# ---- 2. flux 契约层（.d.ts + dist js）----
flux_src = os.path.join(FLUX, "node_modules", "@chatcut", "flux")
flux_dst = os.path.join(DST, "_raw", "flux-contracts")
n = 0
if os.path.isdir(flux_src):
    for root, dirs, fns in os.walk(flux_src):
        for fn in fns:
            if not fn.endswith((".d.ts", ".js", ".json")):
                continue
            p = os.path.join(root, fn)
            rel = os.path.relpath(p, flux_src)
            t = os.path.join(flux_dst, rel)
            os.makedirs(os.path.dirname(t), exist_ok=True)
            with open(p, "rb") as a, open(t, "wb") as o:
                o.write(a.read())
            n += 1
print("flux contracts copied:", n)

# ---- 3. 内置素材清单 ----
builtin_dst = os.path.join(DST, "_raw", "flux-builtins")
os.makedirs(builtin_dst, exist_ok=True)
n2 = 0
if os.path.isdir(BIN):
    for fn in os.listdir(BIN):
        if fn.startswith("builtin-") and fn.endswith(".json"):
            src = os.path.join(BIN, fn)
            with open(src, "rb") as a, open(os.path.join(builtin_dst, fn), "wb") as o:
                o.write(a.read())
            n2 += 1
print("builtin catalogs copied:", n2)

# ---- 4. Skills ----
skills_dst = os.path.join(DST, "_raw", "skills")
n3 = 0
if os.path.isdir(SKILLS):
    for root, dirs, fns in os.walk(SKILLS):
        for fn in fns:
            p = os.path.join(root, fn)
            rel = os.path.relpath(p, SKILLS)
            t = os.path.join(skills_dst, rel)
            os.makedirs(os.path.dirname(t), exist_ok=True)
            with open(p, "rb") as a, open(t, "wb") as o:
                o.write(a.read())
            n3 += 1
print("skills copied:", n3)

print("\nDONE. dest:", DST)
