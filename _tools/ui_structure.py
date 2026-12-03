"""UI 层逆向：组件树、路由、状态管理、样式体系。"""
import json, os, re

UI = r"C:\AI Video Studio工程参考\chatcut_ui\out\renderer"
OUT = r"C:\AI Video Studio工程参考\chatcut_ui\_analysis"
os.makedirs(OUT, exist_ok=True)

report = {}

# 1. index.html 结构
html = open(os.path.join(UI, "index.html"), encoding="utf-8").read()
report["indexHtml"] = {
    "bytes": len(html),
    "scripts": re.findall(r'<script[^>]*src="([^"]+)"', html),
    "styles": re.findall(r'<link[^>]*href="([^"]+)"', html),
    "bodyIds": re.findall(r'<div[^>]*id="([^"]+)"', html),
    "meta": re.findall(r'<meta[^>]+>', html)[:10],
}
print("== index.html ==")
print("  bytes:", len(html))
print("  scripts:", report["indexHtml"]["scripts"])
print("  styles:", report["indexHtml"]["styles"])
print("  bodyIds:", report["indexHtml"]["bodyIds"])

# 2. 主 bundle 统计
assets = os.path.join(UI, "assets")
js = []
css = []
for fn in os.listdir(assets):
    p = os.path.join(assets, fn)
    if fn.endswith(".js"):
        js.append((fn, os.path.getsize(p)))
    elif fn.endswith(".css"):
        css.append((fn, os.path.getsize(p)))

js.sort(key=lambda x: -x[1])
css.sort(key=lambda x: -x[1])
report["bundles"] = {"js": js, "css": css}
print("\n== JS bundles (%d) ==" % len(js))
for fn, sz in js[:14]:
    print("  %10d  %s" % (sz, fn))
print("\n== CSS (%d) ==" % len(css))
for fn, sz in css[:10]:
    print("  %10d  %s" % (sz, fn))

# 3. 路由 / 页面
main = os.path.join(assets, "index-B3mT3MQl.js")
src = open(main, encoding="utf-8", errors="replace").read()
report["mainBundleBytes"] = len(src)

routes = sorted(set(re.findall(r'path:\s*"([^"]{1,60})"', src)))
print("\n== 路由 (%d) ==" % len(routes))
for r in routes[:30]:
    print("  ", r)

# 4. 状态管理
for pat in ["atom(", "createStore", "useAtomValue", "useSetAtom", "jotai",
            "createContext", "useReducer", "zustand", "redux"]:
    report.setdefault("stateMgmt", {})[pat] = len(re.findall(re.escape(pat), src))
print("\n== 状态管理 ==")
print(json.dumps(report["stateMgmt"], indent=1))

json.dump(report, open(os.path.join(OUT, "ui-structure.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote ui-structure.json")
