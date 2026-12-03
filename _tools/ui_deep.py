"""UI 深挖二：编辑器布局骨架、Jotai atom 表、IPC 桥接调用面。"""
import json, os, re, collections

UI = r"C:\AI Video Studio工程参考\chatcut_ui\out\renderer"
OUT = r"C:\AI Video Studio工程参考\chatcut_ui\_analysis"
assets = os.path.join(UI, "assets")
ed = open(os.path.join(assets, "editor-B6cWT3tK.js"), encoding="utf-8", errors="replace").read()
idx = open(os.path.join(assets, "index-B3mT3MQl.js"), encoding="utf-8", errors="replace").read()
lay = open(os.path.join(assets, "app-layout-DcAoVnas.js"), encoding="utf-8", errors="replace").read()

report = {}

# 1. 编辑器主布局：找 return jsx 里的骨架
print("== 编辑器主布局骨架 ==")
m = re.search(r'function EditorShell|function EditorLayout|function EditorRoot', ed)
if m:
    i = m.start()
    print(ed[i:i+2500])
else:
    # 找最大的返回结构
    for name in ["EditorWorkspace", "EditorBody", "EditorMain", "Editor"]:
        mm = re.search(r'function %s\s*\(' % name, ed)
        if mm:
            print("found", name, "@", mm.start())
            print(ed[mm.start():mm.start()+1800])
            break

# 2. Jotai atoms
atoms = sorted(set(re.findall(r'(?:const|let)\s+(\w*[Aa]tom\w*)\s*=\s*atom\(', ed + idx + lay)))
print("\n== Jotai atoms (%d) ==" % len(atoms))
for a in atoms[:40]:
    print("  ", a)

# 3. 面板注册表（workspace layout）
layouts = sorted(set(re.findall(r'"(?:default|generate|script|media|portrait)"', lay)))
print("\n== workspace layouts ==", layouts)

# 4. 渲染层调 preload 的 API 面
calls = collections.Counter()
for src in (ed, idx, lay):
    for m2 in re.finditer(r'window\.chatcut\.([a-zA-Z]+)', src):
        calls[m2.group(1)] += 1
print("\n== window.chatcut.* 调用 (%d 个命名空间) ==" % len(calls))
for k, v in calls.most_common(30):
    print("  %-28s %d" % (k, v))

report["atoms"] = atoms
report["bridgeCalls"] = dict(calls)

json.dump(report, open(os.path.join(OUT, "ui-deep.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote ui-deep.json")
