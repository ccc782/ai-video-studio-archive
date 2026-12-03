# -*- coding: utf-8 -*-
"""asar 解析器：列目录 / 选择性解包。Electron asar 格式是
uint32 头 + JSON 目录树 + 数据区，文件带 offset/size。
"""
import json, os, struct, sys

def read_header(asar):
    with open(asar, "rb") as f:
        head = f.read(16)
        a, b, c, d = struct.unpack("<4I", head)
        # d = JSON 字节长度
        raw = f.read(d)
        tree = json.loads(raw.decode("utf-8"))
        data_start = 16 + d
        # 数据区按 4 字节对齐
        pad = (4 - data_start % 4) % 4
        return tree, data_start + pad

def walk(tree, prefix=""):
    for name, node in tree.get("files", {}).items():
        p = (prefix + "/" + name) if prefix else name
        if "files" in node:
            yield from walk(node, p)
        else:
            yield p, node

def cmd_ls(asar, pattern=None):
    tree, base = read_header(asar)
    rows = []
    for p, n in walk(tree):
        if pattern and pattern.lower() not in p.lower():
            continue
        rows.append((int(n.get("size", 0)), p))
    rows.sort(key=lambda x: -x[0])
    total = sum(r[0] for r in rows)
    print(f"{len(rows)} files, {total/1048576:.1f} MB")
    for sz, p in rows[:int(os.environ.get("TOP", "60"))]:
        print(f"{sz:>12,}  {p}")

def cmd_get(asar, want, outdir):
    tree, base = read_header(asar)
    idx = {p: n for p, n in walk(tree)}
    hit = [p for p in idx if want.lower() in p.lower()]
    if not hit:
        print("no match:", want); return
    with open(asar, "rb") as f:
        for p in hit:
            n = idx[p]
            if "offset" not in n:
                continue
            off = int(n["offset"]); size = int(n["size"])
            dest = os.path.join(outdir, p.replace("/", os.sep))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            f.seek(base + off)
            with open(dest, "wb") as o:
                o.write(f.read(size))
            print(f"{size:>12,}  {p}")

if __name__ == "__main__":
    asar = sys.argv[1]
    mode = sys.argv[2] if len(sys.argv) > 2 else "ls"
    if mode == "ls":
        cmd_ls(asar, sys.argv[3] if len(sys.argv) > 3 else None)
    elif mode == "get":
        cmd_get(asar, sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "_out")