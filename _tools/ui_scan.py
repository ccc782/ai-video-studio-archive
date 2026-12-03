import json, os, struct, sys

ASAR = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\app.asar"

def read_header(f):
    raw = f.read(16)
    a, b, c, d = struct.unpack("<4I", raw)
    return json.loads(f.read(d).decode("utf-8")), d, b

with open(ASAR, "rb") as f:
    header, json_len, b = read_header(f)
    data_start = 8 + b

print("asar size:", os.path.getsize(ASAR))
print("header json len:", json_len, "data start:", data_start)
print("has integrity:", "integrity" in header)

# 收集 renderer 相关条目
def collect(node, prefix, out):
    for name, meta in node.get("files", {}).items():
        rel = (prefix + "/" + name).lstrip("/")
        if "files" in meta:
            collect(meta, rel, out)
        else:
            out[rel] = meta

entries = {}
collect(header, "", entries)
print("total entries:", len(entries))

# 顶层结构
top = {}
for rel in entries:
    parts = rel.split("/")
    top.setdefault(parts[0], 0)
    top[parts[0]] += 1
print("\ntop-level dirs:")
for k, v in sorted(top.items(), key=lambda x: -x[1]):
    print("  %-20s %d" % (k, v))

# renderer 细分
rend = {k: v for k, v in entries.items() if k.startswith("out/renderer/")}
print("\nrenderer entries:", len(rend))
sub = {}
for rel in rend:
    parts = rel.split("/")
    key = "/".join(parts[:3]) if len(parts) > 3 else "/".join(parts[:3])
    sub.setdefault(key, [0, 0])
    sub[key][0] += 1
    sub[key][1] += int(entries[rel].get("size", 0))
for k in sorted(sub):
    print("  %-46s %4d files %12d B" % (k, sub[k][0], sub[k][1]))
