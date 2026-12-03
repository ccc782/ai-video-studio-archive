# -*- coding: utf-8 -*-
"""后端静态建图：模块清单 / 类与函数 / 包级依赖 / 公开符号。"""
import ast, os, sys, json, collections

ROOT = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources\backend"
OUT = []

def walk(py):
    with open(py, "rb") as f:
        src = f.read()
    try:
        return ast.parse(src)
    except SyntaxError:
        return None

rows = []
imports = collections.defaultdict(set)
total_loc = 0

for dirpath, dirnames, files in os.walk(ROOT):
    dirnames[:] = [d for d in dirnames if d != "__pycache__"]
    for fn in files:
        if not fn.endswith(".py"):
            continue
        path = os.path.join(dirpath, fn)
        rel = os.path.relpath(path, ROOT).replace("\\", "/")
        tree = walk(path)
        if tree is None:
            rows.append({"path": rel, "loc": 0, "error": "parse"})
            continue
        loc = len(open(path, "r", encoding="utf-8", errors="replace").read().splitlines())
        total_loc += loc
        classes, funcs, routes = [], [], []
        pkg = rel.split("/")[0] if "/" in rel else "(root)"
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef):
                classes.append(node.name)
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if not node.name.startswith("_"):
                    funcs.append(node.name)
            elif isinstance(node, ast.Import):
                for a in node.names:
                    top = a.name.split(".")[0]
                    if top in ("popcut","motion","vlog","services","state","timeline_ai",
                               "video_reverse","voices","sfx","handlers","_routes","runtime_config"):
                        imports[pkg].add(top)
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                top = node.module.split(".")[0]
                if top in ("popcut","motion","vlog","services","state","timeline_ai",
                           "video_reverse","voices","sfx","handlers","_routes","runtime_config"):
                    imports[pkg].add(top)
            elif isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                if node.func.attr in ("get","post","put","patch","delete") and node.args:
                    a0 = node.args[0]
                    if isinstance(a0, ast.Constant) and isinstance(a0.value, str) and a0.value.startswith("/"):
                        routes.append(f"{node.func.attr.upper()} {a0.value}")
        rows.append({"path": rel, "loc": loc, "pkg": pkg,
                     "classes": classes, "funcs": funcs, "routes": routes})

print(f"模块数 {len(rows)}  总行数 {total_loc:,}")
print("\n=== 包规模 ===")
agg = collections.defaultdict(lambda: [0,0])
for r in rows:
    p = r.get("pkg") or "(root)"
    agg[p][0] += 1
    agg[p][1] += r["loc"]
for p,(n,l) in sorted(agg.items(), key=lambda x:-x[1][1])[:14]:
    print(f"  {p:16s} {n:4d} 文件  {l:7,d} 行")

print("\n=== 包级依赖 ===")
for p, deps in sorted(imports.items()):
    if deps:
        print(f"  {p:16s} -> {', '.join(sorted(deps))}")

big = sorted([r for r in rows if r.get("loc")], key=lambda r:-r["loc"])[:18]
print("\n=== 最大的模块 ===")
for r in big:
    print(f"  {r['loc']:6,d} {r['path']}")

json.dump(rows, open(r"C:\AI Video Studio工程参考\_rea_out\backend_map.json","w",encoding="utf-8"),
          ensure_ascii=False)
print("\nwrote backend_map.json")