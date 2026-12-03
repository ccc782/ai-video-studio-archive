"""任务1：33 个 SKILL.md 全文方法论提取。"""
import json, os, re

SK = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"

report = {}
rows = []
for name in sorted(os.listdir(SK)):
    d = os.path.join(SK, name)
    if not os.path.isdir(d):
        continue
    md = os.path.join(d, "SKILL.md")
    if not os.path.exists(md):
        continue
    txt = open(md, encoding="utf-8", errors="replace").read()
    # 提取 frontmatter description
    desc = ""
    m = re.search(r"description:\s*(.+?)(?:\n\w+:|\n---)", txt, re.S)
    if m:
        desc = m.group(1).strip()[:300]
    # 章节标题
    heads = re.findall(r"^#{1,3}\s+(.+)$", txt, re.M)
    rows.append({
        "name": name,
        "bytes": len(txt),
        "lines": txt.count("\n"),
        "description": desc,
        "headings": heads[:25],
        "headingCount": len(heads),
    })

rows.sort(key=lambda x: -x["bytes"])
print("=== %d 个 SKILL.md ===" % len(rows))
print("%-26s %8s %6s %6s" % ("name", "bytes", "lines", "heads"))
for r in rows:
    print("%-26s %8d %6d %6d" % (r["name"], r["bytes"], r["lines"], r["headingCount"]))

total = sum(r["bytes"] for r in rows)
print("\n总计 %d 字节 (%.0f KB)" % (total, total / 1024))

json.dump(rows, open(os.path.join(OUT, "skills-index.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("wrote skills-index.json")
