# -*- coding: utf-8 -*-
"""把 atlas.json 渲染成可读的全量清单 Markdown。"""
import json, os, collections

OUT = r"C:\AI Video Studio工程参考\_rea_out"
A = json.load(open(os.path.join(OUT, "atlas.json"), encoding="utf-8"))
L = []

def w(s=""):
    L.append(s)

w("# ADu Director 全量符号清单")
w()
w(f"- Python 模块 **{len(A['python'])}** 个")
w(f"- 渲染引擎 ESM 模块 **{len(A['engine'])}** 个")
w(f"- HTTP 路由 **{len(A['routes'])}** 条")
w(f"- 类 **{sum(len(m['classes']) for m in A['python'])}** 个，公开函数 **{sum(len(m['funcs']) for m in A['python'])}** 个")
w()

# ---------- 1. 路由总表 ----------
w("## 1. 后端路由总表")
w()
byfile = collections.defaultdict(list)
for r in A["routes"]:
    byfile[r["file"]].append(r)
for f in sorted(byfile, key=lambda k: -len(byfile[k])):
    w(f"### `{f}` — {len(byfile[f])} 条")
    w()
    w("| 方法 | 路径 |")
    w("|---|---|")
    for r in sorted(byfile[f], key=lambda x: (x["path"], x["method"])):
        w(f"| {r['method']} | `{r['path']}` |")
    w()

# ---------- 2. 包索引 ----------
w("## 2. 模块索引（按目录）")
w()
bypkg = collections.defaultdict(list)
for m in A["python"]:
    parts = m["path"].split("/")
    pkg = parts[0] if len(parts) > 1 else "(root)"
    if pkg == "services" and len(parts) > 2:
        pkg = "services/" + parts[1]
    bypkg[pkg].append(m)

for pkg in sorted(bypkg):
    mods = sorted(bypkg[pkg], key=lambda m: m["path"])
    w(f"### `{pkg}` — {len(mods)} 模块 / {sum(m['loc'] for m in mods):,} 行")
    w()
    for m in mods:
        d = m["doc"] or "（无说明）"
        w(f"- **`{m['path']}`** ({m['loc']} 行) — {d}")
        if m["classes"]:
            cl = "、".join(c["name"] for c in m["classes"][:8])
            more = f" …共{len(m['classes'])}" if len(m["classes"]) > 8 else ""
            w(f"  - 类：{cl}{more}")
    w()

# ---------- 3. 引擎 ----------
w("## 3. 渲染引擎模块")
w()
for e in sorted(A["engine"], key=lambda x: x["path"]):
    w(f"### `{e['path']}` — {e['loc']} 行 / {e['bytes']:,} B")
    if e["doc"]:
        w(f"> {e['doc']}")
    if e["exports"]:
        ex = "、".join(f"`{x}`" for x in e["exports"])
        more = f" …共 {e['n_exports']} 个导出" if e["n_exports"] > len(e["exports"]) else ""
        w(f"导出：{ex}{more}")
    if e["imports"]:
        w(f"依赖：{', '.join(e['imports'][:10])}")
    w()

p = os.path.join(r"C:\AI Video Studio工程参考", "ADu逆向-全量清单.md")
open(p, "w", encoding="utf-8").write("\n".join(L))
print("wrote", p, f"{os.path.getsize(p)/1024:.0f} KB, {len(L)} 行")