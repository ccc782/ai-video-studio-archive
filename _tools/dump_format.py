"""用现有工程重新生成工程格式文档。"""
import json, os, glob

OUT = r"C:\AI Video Studio工程参考\chatcut_full_export"
P_ROOT = r"C:\Users\xinwang\AppData\Roaming\ChatCut\projects"

# 找有 timeline 的工程
chosen = None
for d in sorted(os.listdir(P_ROOT)):
    pp = os.path.join(P_ROOT, d, "project.chatcutproject")
    if not os.path.isdir(pp):
        continue
    tls = glob.glob(os.path.join(pp, "timelines", "*.json"))
    if tls and os.path.exists(os.path.join(pp, "project.json")):
        chosen = pp
        break

if not chosen:
    raise SystemExit("没找到工程")

print("使用工程:", chosen)
fmt = ["# ChatCut 工程文件格式", "",
       "样例来自本地工程，schemaVersion 48。", ""]

pj = os.path.join(chosen, "project.json")
data = json.load(open(pj, encoding="utf-8"))
fmt.append("## project.json 结构\n")
fmt.append("```json")
fmt.append(json.dumps(data, ensure_ascii=False, indent=1)[:12000])
fmt.append("```\n")

tls = sorted(glob.glob(os.path.join(chosen, "timelines", "*.json")))
if tls:
    d = json.load(open(tls[0], encoding="utf-8"))
    fmt.append("## timeline 顶层键与类型\n")
    struct = {}
    for k, v in d.items():
        if isinstance(v, list):
            struct[k] = "array[%d]" % len(v)
        elif isinstance(v, dict):
            struct[k] = "object{%d}" % len(v)
        else:
            struct[k] = "%s = %r" % (type(v).__name__, v)
    fmt.append("```json")
    fmt.append(json.dumps(struct, ensure_ascii=False, indent=1))
    fmt.append("```\n")

    fmt.append("## 各元素类型完整样例\n")
    for k in ["videoItems", "audioItems", "imageItems", "textItems",
              "motionGraphicItems", "pixelEffectItems", "pixelTransitionItems",
              "audioEffectItems", "audioTransitionItems",
              "tracks", "relations", "markers"]:
        v = d.get(k)
        if isinstance(v, list) and v:
            fmt.append("\n### %s（%d 个）\n" % (k, len(v)))
            fmt.append("```json")
            fmt.append(json.dumps(v[0], ensure_ascii=False, indent=1))
            fmt.append("```")

    cs = d.get("captionSettings")
    if cs:
        fmt.append("\n### captionSettings\n")
        fmt.append("```json")
        fmt.append(json.dumps(cs, ensure_ascii=False, indent=1))
        fmt.append("```")

open(os.path.join(OUT, "09-工程格式.md"), "w", encoding="utf-8").write("\n".join(fmt))
print("09-工程格式.md: %.1f KB" % (os.path.getsize(os.path.join(OUT, "09-工程格式.md"))/1024))
