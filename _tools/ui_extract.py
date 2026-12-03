"""只抽取 renderer（UI 层）代码，供界面逆向分析。"""
import json, os, struct, sys

ASAR = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\app.asar"
DST = r"C:\AI Video Studio工程参考\chatcut_ui"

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

with open(ASAR, "rb") as f:
    header, json_len, b = read_header(f)
    data_start = 8 + b
    entries = {}
    collect(header, "", entries)

# 抽取范围
WANT = ("out/renderer/", "out/preload/", "out/main/")
picked = {k: v for k, v in entries.items() if k.startswith(WANT) and not v.get("unpacked")}
print("to extract:", len(picked))

written = 0
total = 0
for rel, meta in sorted(picked.items()):
    target = os.path.join(DST, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    size = int(meta["size"])
    with open(ASAR, "rb") as f:
        f.seek(data_start + int(meta["offset"]))
        blob = f.read(size)
    with open(target, "wb") as o:
        o.write(blob)
    written += 1
    total += size

print("extracted:", written, "files,", total, "bytes")
print("dest:", DST)

# 列出最大的 UI 文件
rows = sorted(picked.items(), key=lambda kv: -int(kv[1]["size"]))[:20]
print("\n最大的 UI 文件:")
for rel, meta in rows:
    print("  %12d  %s" % (int(meta["size"]), rel))
