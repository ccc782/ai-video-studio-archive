"""UI 层深挖：React 组件名、页面组件、编辑器面板结构。"""
import json, os, re, collections

UI = r"C:\AI Video Studio工程参考\chatcut_ui\out\renderer"
OUT = r"C:\AI Video Studio工程参考\chatcut_ui\_analysis"
assets = os.path.join(UI, "assets")

report = {}

def load(fn):
    p = os.path.join(assets, fn)
    if not os.path.exists(p):
        return ""
    return open(p, encoding="utf-8", errors="replace").read()

# 1. 所有 jsx 组件函数名（function Xxx({...}) 后接 jsx 调用）
COMP_RE = re.compile(r'function ([A-Z][A-Za-z0-9_]{2,40})\s*\(')
comp = collections.Counter()
per_file = {}
for fn in os.listdir(assets):
    if not fn.endswith(".js"):
        continue
    src = load(fn)
    if not src:
        continue
    names = COMP_RE.findall(src)
    if names:
        per_file[fn] = len(names)
        for n in names:
            comp[n] += 1

report["componentCount"] = len(comp)
report["perFile"] = dict(sorted(per_file.items(), key=lambda x: -x[1])[:20])
print("== React 组件函数 %d 个 ==" % len(comp))
print("\n各 bundle 组件数:")
for k, v in sorted(per_file.items(), key=lambda x: -x[1])[:12]:
    print("  %-44s %d" % (k, v))

# 2. 编辑器相关组件（名字含关键词）
KEYWORDS = ["Timeline", "Track", "Clip", "Item", "Caption", "Effect", "Transition",
            "Inspector", "Panel", "Preview", "Viewer", "Toolbar", "Menu", "Dialog",
            "Modal", "Popover", "Drawer", "Sidebar", "Asset", "Library", "Marker",
            "Keyframe", "Animation", "Color", "Mask", "Audio", "Video", "Export"]
grouped = collections.defaultdict(list)
for n in comp:
    for k in KEYWORDS:
        if k.lower() in n.lower():
            grouped[k].append(n)
            break

print("\n== 按功能分组的组件 ==")
for k in KEYWORDS:
    if grouped[k]:
        print("  %-12s %2d 个: %s" % (k, len(grouped[k]),
              ", ".join(sorted(grouped[k])[:6]) + ("..." if len(grouped[k]) > 6 else "")))

report["grouped"] = {k: sorted(v) for k, v in grouped.items() if v}

# 3. 编辑器主面板
ed = load("editor-B6cWT3tK.js")
print("\n== editor bundle %d 字节 ==" % len(ed))
panels = sorted(set(re.findall(r'function ([A-Z][A-Za-z0-9_]*(?:Panel|Section|View|Editor))\s*\(', ed)))
print("面板/视图组件 (%d):" % len(panels))
for p in panels[:40]:
    print("  ", p)

report["editorPanels"] = panels

json.dump(report, open(os.path.join(OUT, "ui-components.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote ui-components.json")
