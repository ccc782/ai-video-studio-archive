"""Flux 2.0.6 运行时分析：manifest、内置素材、渲染 runtime 结构。"""
import json, os

FLUX = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
os.makedirs(OUT, exist_ok=True)

report = {}

# 1. manifest
mf = os.path.join(FLUX, "flux.manifest.json")
if os.path.exists(mf):
    m = json.load(open(mf, encoding="utf-8"))
    files = m.get("files", [])
    report["manifest"] = {
        "schemaVersion": m.get("schemaVersion"),
        "packageName": m.get("packageName"),
        "version": m.get("version"),
        "platform": m.get("platform"),
        "gitSha": m.get("gitSha"),
        "onnxRuntime": m.get("onnxRuntime"),
        "fileCount": len(files),
        "totalBytes": sum(f.get("bytes", 0) for f in files),
    }
    # 按目录聚合
    dirs = {}
    for f in files:
        p = f.get("path", "")
        top = p.split("/")[0] if "/" in p else "(root)"
        d = dirs.setdefault(top, {"count": 0, "bytes": 0})
        d["count"] += 1
        d["bytes"] += f.get("bytes", 0)
    report["manifest"]["byDir"] = dict(sorted(dirs.items(), key=lambda x: -x[1]["bytes"]))

print("== flux.manifest ==")
print(json.dumps(report["manifest"], ensure_ascii=False, indent=1)[:2500])

# 2. 内置素材
for fn, key in [("builtin-audio-effects.json", "audioEffects"),
                ("builtin-audio-transitions.json", "audioTransitions"),
                ("builtin-pixel-transitions.json", "pixelTransitions"),
                ("builtin-pixel-effects.json", "pixelEffects")]:
    p = os.path.join(FLUX, fn)
    if not os.path.exists(p):
        continue
    d = json.load(open(p, encoding="utf-8"))
    items = d.get(key, [])
    report[key] = [{"id": it.get("id"), "name": it.get("name"),
                    "props": len(it.get("properties") or [])} for it in items]
    print("\n== %s: %d ==" % (key, len(items)))
    for it in report[key][:8]:
        print("  %-44s %s (%d props)" % (it["id"], it["name"], it["props"]))

# 3. runtime 文件清单
runtimes = []
for fn in sorted(os.listdir(FLUX)):
    if fn.endswith("-runtime.js"):
        runtimes.append({"name": fn, "bytes": os.path.getsize(os.path.join(FLUX, fn))})
report["runtimes"] = runtimes
print("\n== 渲染 runtime ==")
for r in runtimes:
    print("  %10d  %s" % (r["bytes"], r["name"]))

json.dump(report, open(os.path.join(OUT, "flux-2.0.6.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote flux-2.0.6.json")
