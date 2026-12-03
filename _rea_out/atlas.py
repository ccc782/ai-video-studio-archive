# -*- coding: utf-8 -*-
"""全量符号图谱：Python 后端 + ESM 引擎。输出 atlas.json + 可读索引。"""
import ast, os, re, json, collections

APP = r"C:\Users\xinwang\AppData\Local\Programs\ADu Director\resources"
BACKEND = os.path.join(APP, "backend")
ENGINE = os.path.join(APP, "motion-studio", "src")
OUT = r"C:\AI Video Studio工程参考\_rea_out"

def doc_first(node):
    d = ast.get_docstring(node) or ""
    return re.sub(r"\s+", " ", d).strip()

def sig(fn):
    a = fn.args
    parts = []
    n_def = len(a.args) - len(a.defaults)
    for i, arg in enumerate(a.args):
        if arg.arg in ("self", "cls"):
            continue
        parts.append(arg.arg if i < n_def else f"{arg.arg}={ast.unparse(a.defaults[i - n_def])[:24]}")
    if a.vararg: parts.append("*" + a.vararg.arg)
    if a.kwarg: parts.append("**" + a.kwarg.arg)
    return f"{fn.name}({', '.join(parts)})"

py = []
for dirpath, dirnames, files in os.walk(BACKEND):
    dirnames[:] = [d for d in dirnames if d != "__pycache__"]
    for fn in sorted(files):
        if not fn.endswith(".py"): continue
        path = os.path.join(dirpath, fn)
        rel = os.path.relpath(path, BACKEND).replace("\\", "/")
        src = open(path, "r", encoding="utf-8", errors="replace").read()
        try: tree = ast.parse(src)
        except SyntaxError: continue
        mod_doc = doc_first(tree)
        classes, funcs = [], []
        for node in tree.body:
            if isinstance(node, ast.ClassDef):
                methods = [sig(n) for n in node.body
                           if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))
                           and not n.name.startswith("_")]
                classes.append({"name": node.name, "doc": doc_first(node)[:160],
                                "methods": methods[:14], "n_methods": len(methods)})
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                if node.name.startswith("_"): continue
                funcs.append({"sig": sig(node), "doc": doc_first(node)[:120]})
        py.append({"path": rel, "loc": len(src.splitlines()),
                   "doc": mod_doc[:220], "classes": classes, "funcs": funcs})

routes = []
for r in py:
    src = open(os.path.join(BACKEND, r["path"].replace("/", os.sep)), encoding="utf-8", errors="replace").read()
    for m in re.finditer(r'@\w+\.(get|post|put|patch|delete)\(\s*["\']([^"\']+)["\']', src):
        routes.append({"file": r["path"], "method": m.group(1).upper(), "path": m.group(2)})

esm = []
for dirpath, dirnames, files in os.walk(ENGINE):
    dirnames[:] = [d for d in dirnames if d not in ("vendor", "node_modules", "__pycache__")]
    for fn in sorted(files):
        if not fn.endswith(".mjs"): continue
        path = os.path.join(dirpath, fn)
        rel = os.path.relpath(path, ENGINE).replace("\\", "/")
        src = open(path, "r", encoding="utf-8", errors="replace").read()
        head = re.match(r'\s*/\*\*(.*?)\*/', src, re.S)
        doc = re.sub(r"\s*\*\s?", " ", head.group(1)).strip()[:220] if head else ""
        exp = sorted(set(re.findall(r"export\s+(?:async\s+)?function\s+(\w+)", src)
                         + re.findall(r"export\s+const\s+(\w+)", src)
                         + re.findall(r"export\s+class\s+(\w+)", src)))
        imps = sorted(set(re.findall(r"from\s+['\"]\./([\w./-]+)['\"]", src)))
        esm.append({"path": rel, "bytes": len(src), "loc": len(src.splitlines()),
                    "doc": doc, "exports": exp[:24], "n_exports": len(exp), "imports": imps[:20]})

atlas = {"python": py, "routes": routes, "engine": esm}
json.dump(atlas, open(os.path.join(OUT, "atlas.json"), "w", encoding="utf-8"), ensure_ascii=False)

print(f"Python 模块 {len(py)}  ESM 模块 {len(esm)}  路由 {len(routes)}")
print(f"类 {sum(len(m['classes']) for m in py)}  公开函数 {sum(len(m['funcs']) for m in py)}")
print(f"atlas.json {os.path.getsize(os.path.join(OUT,'atlas.json'))/1048576:.1f} MB")

# 有 docstring 的模块比例
with_doc = sum(1 for m in py if m["doc"])
print(f"Python 有模块说明的 {with_doc}/{len(py)}")
print("\n=== 无 docstring 的模块（信息黑洞）===")
for m in py:
    if not m["doc"]:
        print(f"  {m['loc']:5d}  {m['path']}")