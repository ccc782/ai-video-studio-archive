"""从 application-Buoe_VPC.js 提取系统提示词并分章。"""
import json, os, re

APP = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\application-Buoe_VPC.js"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
src = open(APP, encoding="utf-8", errors="replace").read()

i = src.find("const agentSystemPromptText = ")
print("位置:", i)
start = src.find("'", i) + 1
j = start
while j < len(src):
    if src[j] == "\\":
        j += 2
        continue
    if src[j] == "'":
        break
    j += 1
raw = src[start:j]
text = raw.replace("\\n", "\n").replace("\\'", "'").replace('\\"', '"').replace("\\\\", "\\")

print("提示词长度: %d 字符" % len(text))
open(os.path.join(OUT, "system-prompt.txt"), "w", encoding="utf-8").write(text)

sections = []
cur_title = "(开头)"
cur_lines = []
for line in text.split("\n"):
    m = re.match(r"^(#{1,3})\s+(.+)$", line)
    if m:
        if cur_lines:
            sections.append({"title": cur_title, "text": "\n".join(cur_lines).strip()})
        cur_title = m.group(2).strip()
        cur_lines = []
    else:
        cur_lines.append(line)
if cur_lines:
    sections.append({"title": cur_title, "text": "\n".join(cur_lines).strip()})

print("\n=== 章节 %d 个 ===" % len(sections))
total = 0
for s in sections:
    print("  %-56s %5d" % (s["title"][:56], len(s["text"])))
    total += len(s["text"])
print("\n正文合计: %d 字符" % total)

json.dump(sections, open(os.path.join(OUT, "system-prompt-sections.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("wrote system-prompt.txt + sections.json")
