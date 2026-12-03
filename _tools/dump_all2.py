"""全量导出：工具定义源码、API 端点、数据库 schema、工程格式。"""
import json, os, re, sqlite3

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_full_export"
FRA = os.path.join(RAW, "out", "main", "chunks", "file-ref-args-DuLev8h5.js")
PR = os.path.join(RAW, "out", "main", "chunks", "project-runtime-BCRzPl9n.js")
APP = os.path.join(RAW, "out", "main", "application-Buoe_VPC.js")

fra = open(FRA, encoding="utf-8", errors="replace").read()
pr = open(PR, encoding="utf-8", errors="replace").read()
app = open(APP, encoding="utf-8", errors="replace").read()
ALL = fra + pr + app

# ========== 1. 工具描述全文（从源码提取 description 常量）==========
lines = ["# ChatCut 工具描述原文", "",
         "从打包代码提取的工具 description 与 schema 定义。", ""]

# 找所有 name: "xxx" 与相邻的 description
pat = re.compile(r'name:\s*"([a-z_][a-z0-9_]*)"')
seen = set()
for m in pat.finditer(fra):
    name = m.group(1)
    if name in seen:
        continue
    seen.add(name)
    # 往前找 3000 字符里的 description
    ctx = fra[max(0, m.start()-3000):m.start()+200]
    d = re.search(r'description:\s*[`\'"]([\s\S]{30,4000}?)[`\'"]\s*,\s*\n?\s*name:', ctx)
    if not d:
        d = re.search(r'description:\s*description\$?[a-zA-Z0-9]*', ctx)
    lines.append("\n## %s\n" % name)
    if d:
        txt = d.group(1) if d.groups() else "(description 常量引用)"
        lines.append(txt.replace("\\n", "\n")[:3000])
    else:
        lines.append("(未提取到内联描述)")
    lines.append("")

open(os.path.join(OUT, "06-工具描述原文.md"), "w", encoding="utf-8").write("\n".join(lines))
print("06-工具描述原文.md: %d 个工具" % len(seen))

# ========== 2. API 端点全表 ==========
ep_lines = ["# ChatCut 后端 API 端点全表", ""]
eps = set()
for m in re.finditer(r'["\'`](/api/[A-Za-z0-9/_\-\.\$\{\}]+)["\'`]', ALL):
    eps.add(m.group(1))
for m in re.finditer(r'["\'`](/(?:generation|payment|desktop-workflows|agent-skills|skill-workflows)/[A-Za-z0-9/_\-\.\$\{\}]*)["\'`]', ALL):
    eps.add(m.group(1))

ep_lines.append("共 %d 个端点\n" % len(eps))
ep_lines.append("| 端点 |")
ep_lines.append("|---|")
for e in sorted(eps):
    ep_lines.append("| `%s` |" % e)
open(os.path.join(OUT, "07-API端点全表.md"), "w", encoding="utf-8").write("\n".join(ep_lines))
print("07-API端点全表.md: %d 个端点" % len(eps))

# ========== 3. 数据库 schema ==========
db_lines = ["# ChatCut 本地数据库 Schema", ""]
R = r"C:\Users\xinwang\AppData\Roaming\ChatCut"
for db in ["local-assets.db", "scheduled-tasks.db", "skill-workflows.db"]:
    p = os.path.join(R, db)
    if not os.path.exists(p):
        continue
    db_lines.append("\n## %s\n" % db)
    try:
        c = sqlite3.connect("file:" + p.replace("\\", "/") + "?mode=ro", uri=True)
        for (sql,) in c.execute("select sql from sqlite_master where type='table' and sql is not null"):
            db_lines.append("```sql")
            db_lines.append(sql)
            db_lines.append("```\n")
        c.close()
    except Exception as e:
        db_lines.append("读取失败: %s\n" % e)
open(os.path.join(OUT, "08-数据库Schema.md"), "w", encoding="utf-8").write("\n".join(db_lines))
print("08-数据库Schema.md")

# ========== 4. 工程格式说明 ==========
P = r"C:\Users\xinwang\AppData\Roaming\ChatCut\projects\65f2dfcb-6fe5-4bd0-a2cd-f507b311b7f5\project.chatcutproject"
fmt = ["# ChatCut 工程文件格式", ""]
pj = os.path.join(P, "project.json")
if os.path.exists(pj):
    fmt.append("## project.json\n")
    fmt.append("```json")
    fmt.append(open(pj, encoding="utf-8").read())
    fmt.append("```\n")
tl = os.path.join(P, "timelines", "abb9ddce-a266-4949-bc32-6f868910bfc3.json")
if os.path.exists(tl):
    d = json.load(open(tl, encoding="utf-8"))
    fmt.append("## timeline 顶层结构\n")
    fmt.append("```json")
    fmt.append(json.dumps({k: (type(v).__name__ + ("[%d]" % len(v) if isinstance(v, list) else ""))
                           for k, v in d.items()}, ensure_ascii=False, indent=1))
    fmt.append("```\n")
    # 每类元素的完整样例
    fmt.append("## 各元素类型完整样例\n")
    for k in ["videoItems", "audioItems", "pixelEffectItems", "audioTransitionItems",
              "pixelTransitionItems", "motionGraphicItems", "tracks", "relations", "markers"]:
        v = d.get(k)
        if isinstance(v, list) and v:
            fmt.append("\n### %s\n" % k)
            fmt.append("```json")
            fmt.append(json.dumps(v[0], ensure_ascii=False, indent=1))
            fmt.append("```")
open(os.path.join(OUT, "09-工程格式.md"), "w", encoding="utf-8").write("\n".join(fmt))
print("09-工程格式.md")
