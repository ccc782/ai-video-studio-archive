"""生成 REA source-paths 选择清单：只挑核心业务代码，排除 node_modules 和第三方。"""
import json, os

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
os.makedirs(OUT, exist_ok=True)

selected = []
for root, dirs, files in os.walk(os.path.join(RAW, "out")):
    for fn in files:
        if not fn.endswith((".js", ".mjs")):
            continue
        p = os.path.join(root, fn)
        rel = os.path.relpath(p, RAW).replace("\\", "/")
        size = os.path.getsize(p)
        # 排除：pdf worker、第三方 bundle（pdf.js）、图标资源
        if "pdf.worker" in fn or "pdf-" in fn:
            continue
        if "icon-nodes" in fn:
            continue
        selected.append({"path": rel, "bytes": size})

selected.sort(key=lambda x: -x["bytes"])
total = sum(s["bytes"] for s in selected)
print("selected files:", len(selected))
print("total bytes:", total, "(%.1f MB)" % (total / 1048576))
print()
for s in selected[:20]:
    print("  %10d  %s" % (s["bytes"], s["path"]))

paths = [s["path"] for s in selected]
json.dump(paths, open(os.path.join(OUT, "source-paths.json"), "w", encoding="utf-8"), indent=1)
print("\nwrote source-paths.json (%d paths)" % len(paths))

# 按目录分组统计
groups = {}
for s in selected:
    parts = s["path"].split("/")
    key = "/".join(parts[:3])
    g = groups.setdefault(key, {"count": 0, "bytes": 0})
    g["count"] += 1
    g["bytes"] += s["bytes"]
print("\n== 按目录 ==")
for k in sorted(groups, key=lambda x: -groups[x]["bytes"]):
    print("  %-46s %3d files %10d B" % (k, groups[k]["count"], groups[k]["bytes"]))
