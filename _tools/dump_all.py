"""全量导出：系统提示词全文、工具 schema、IPC、插件 SDK 类型。"""
import json, os, re

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_full_export"
os.makedirs(OUT, exist_ok=True)

# ========== 1. 系统提示词全文（带章节标注）==========
APP = os.path.join(RAW, "out", "main", "application-Buoe_VPC.js")
src = open(APP, encoding="utf-8", errors="replace").read()
i = src.find("const agentSystemPromptText = ")
start = src.find("'", i) + 1
j = start
while j < len(src):
    if src[j] == "\\":
        j += 2
        continue
    if src[j] == "'":
        break
    j += 1
text = src[start:j].replace("\\n", "\n").replace("\\'", "'").replace('\\"', '"').replace("\\\\", "\\")

lines = ["# ChatCut 系统提示词全文", "",
         "长度 %d 字符 / %d 行" % (len(text), text.count("\n")), ""]
lines.append(text)
open(os.path.join(OUT, "01-系统提示词全文.md"), "w", encoding="utf-8").write("\n".join(lines))
print("01-系统提示词全文.md: %d 字符" % len(text))

# ========== 2. 全部工具 schema ==========
POC_REA = r"C:\AI Video Studio工程参考\chatcut_rea"
tools = json.load(open(os.path.join(POC_REA, "tool-schemas.json"), encoding="utf-8")) \
    if os.path.exists(os.path.join(POC_REA, "tool-schemas.json")) else {}

# 从 mcp-tools-cache 拿完整清单
cache = r"C:\Users\xinwang\AppData\Roaming\ChatCut\mcp-tools-cache.json"
if os.path.exists(cache):
    c = json.load(open(cache, encoding="utf-8"))
    tools = {t["name"]: t for t in c.get("tools", [])}

tl = ["# ChatCut MCP 工具全表", "", "共 %d 个工具" % len(tools), ""]
for name in sorted(tools):
    t = tools[name]
    tl.append("\n---\n")
    tl.append("## %s\n" % name)
    tl.append("**surfaces**: %s\n" % t.get("surfaces"))
    desc = (t.get("description") or "").strip()
    tl.append(desc + "\n")
    schema = t.get("inputSchema") or {}
    props = schema.get("properties") or {}
    req = schema.get("required") or []
    if props:
        tl.append("### 参数\n")
        tl.append("| 参数 | 类型 | 必填 | 说明 |")
        tl.append("|---|---|---|---|")
        for k, v in props.items():
            typ = v.get("type") or ("enum" if "enum" in v else
                                    ("oneOf" if "oneOf" in v else "any"))
            d = (v.get("description") or "").replace("\n", " ").replace("|", "\\|")[:200]
            tl.append("| `%s` | %s | %s | %s |" % (k, typ, "是" if k in req else "", d))
        tl.append("")
open(os.path.join(OUT, "02-工具全表.md"), "w", encoding="utf-8").write("\n".join(tl))
print("02-工具全表.md: %d 工具" % len(tools))

# ========== 3. IPC 全表 ==========
ipc = json.load(open(os.path.join(POC_REA, "ipc-full.json"), encoding="utf-8"))
il = ["# ChatCut IPC 全表", "",
      "%d 条记录 / %d 个唯一通道" % (ipc["totalRecords"], ipc["uniqueChannels"]), ""]
il.append("| 通道 | main | renderer | 文件 |")
il.append("|---|---|---|---|")
for name, meta in sorted(ipc["channels"].items()):
    files = "<br>".join(meta["files"])
    il.append("| `%s` | %d | %d | %s |" % (name, meta["main"], meta["renderer"], files))
open(os.path.join(OUT, "03-IPC全表.md"), "w", encoding="utf-8").write("\n".join(il))
print("03-IPC全表.md: %d 通道" % len(ipc["channels"]))

# ========== 4. 内置素材全表 ==========
FLUX = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\flux"
fl = ["# ChatCut 内置素材全表", ""]
for fn, key in [("builtin-pixel-effects.json", "pixelEffects"),
                ("builtin-pixel-transitions.json", "pixelTransitions"),
                ("builtin-audio-effects.json", "audioEffects"),
                ("builtin-audio-transitions.json", "audioTransitions")]:
    p = os.path.join(FLUX, fn)
    if not os.path.exists(p):
        continue
    d = json.load(open(p, encoding="utf-8"))
    items = d.get(key, [])
    fl.append("\n## %s (%d)\n" % (key, len(items)))
    fl.append("| ID | 名称 | 属性数 | 说明 |")
    fl.append("|---|---|---|---|")
    for it in items:
        fl.append("| `%s` | %s | %d | %s |" % (
            it.get("id"), it.get("name"),
            len(it.get("properties") or []),
            (it.get("description") or "").replace("\n", " ").replace("|", "\\|")[:150]))
    fl.append("")
open(os.path.join(OUT, "04-内置素材全表.md"), "w", encoding="utf-8").write("\n".join(fl))
print("04-内置素材全表.md")

# ========== 5. 插件 SDK 类型全文 ==========
KIT = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills\plugin-authoring\kit"
sl = ["# ChatCut 插件 SDK 完整类型定义", ""]
kitjson = json.load(open(os.path.join(KIT, "authoring-kit.json"), encoding="utf-8"))
sl.append("## 元信息\n")
sl.append("```json")
sl.append(json.dumps({k: v for k, v in kitjson.items() if k != "resolutions"},
                     ensure_ascii=False, indent=1)[:3000])
sl.append("```\n")

types_dir = os.path.join(KIT, "types")
files = sorted(os.listdir(types_dir), key=lambda f: -os.path.getsize(os.path.join(types_dir, f)))
sl.append("## 类型文件（按体积排序）\n")
for fn in files:
    fp = os.path.join(types_dir, fn)
    content = open(fp, encoding="utf-8", errors="replace").read()
    sl.append("\n### %s (%.1f KB)\n" % (fn, len(content)/1024))
    sl.append("```typescript")
    sl.append(content[:80000])
    sl.append("```")
open(os.path.join(OUT, "05-插件SDK类型.md"), "w", encoding="utf-8").write("\n".join(sl))
print("05-插件SDK类型.md: %.0f KB" % (os.path.getsize(os.path.join(OUT, "05-插件SDK类型.md"))/1024))
