"""ChatCut 插件 SDK 分析：authoring-kit.json 能力清单 + 类型定义索引。"""
import json, os, re

KIT = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills\plugin-authoring\kit"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
os.makedirs(OUT, exist_ok=True)

report = {}

# 1. authoring-kit.json
p = os.path.join(KIT, "authoring-kit.json")
if os.path.exists(p):
    d = json.load(open(p, encoding="utf-8"))
    report["authoringKit"] = {
        "topKeys": sorted(d.keys()),
        "bytes": os.path.getsize(p),
    }
    print("== authoring-kit.json 顶层 ==")
    for k in sorted(d.keys()):
        v = d[k]
        t = type(v).__name__
        n = len(v) if isinstance(v, (list, dict)) else ""
        print("  %-32s %-8s %s" % (k, t, n))
    report["authoringKitDetail"] = {k: (len(v) if isinstance(v, (list, dict)) else v)
                                    for k, v in d.items()}

# 2. references 目录（官方示例代码）
refs = os.path.join(KIT, "references")
if os.path.isdir(refs):
    print("\n== references（官方示例）==")
    items = []
    for fn in sorted(os.listdir(refs)):
        fp = os.path.join(refs, fn)
        if os.path.isfile(fp):
            items.append({"name": fn, "bytes": os.path.getsize(fp)})
            print("  %8d  %s" % (os.path.getsize(fp), fn))
    report["references"] = items

# 3. types 索引：按大小排序，找最大的几个（核心 API）
types = os.path.join(KIT, "types")
if os.path.isdir(types):
    files = []
    for fn in os.listdir(types):
        fp = os.path.join(types, fn)
        files.append((fn, os.path.getsize(fp)))
    files.sort(key=lambda x: -x[1])
    print("\n== types 最大 12 个 ==")
    top = []
    for fn, sz in files[:12]:
        # 读首行看声明了什么
        head = open(os.path.join(types, fn), encoding="utf-8", errors="replace").read(400)
        first = head.split("\n")[0][:100]
        print("  %8d  %s" % (sz, fn))
        print("             %s" % first)
        top.append({"file": fn, "bytes": sz, "head": first})
    report["typesTop"] = top
    report["typesCount"] = len(files)
    report["typesBytes"] = sum(s for _, s in files)

# 4. 模板
tpl = os.path.join(KIT, "..", "templates")
if os.path.isdir(tpl):
    print("\n== templates ==")
    for fn in os.listdir(tpl):
        fp = os.path.join(tpl, fn)
        if os.path.isfile(fp):
            print("  %8d  %s" % (os.path.getsize(fp), fn))

json.dump(report, open(os.path.join(OUT, "plugin-sdk.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote plugin-sdk.json")
