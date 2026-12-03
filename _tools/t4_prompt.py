"""任务4：32 KB 系统提示词逐段拆解。"""
import json, os, re

PR = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\project-runtime-BCRzPl9n.js"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
src = open(PR, encoding="utf-8", errors="replace").read()

i = src.find("const agentSystemPromptText = ")
if i < 0:
    print("未找到")
    raise SystemExit

# 找字符串结束（单引号包裹的长字符串，转义了 \n）
start = src.find("'", i) + 1
# 逐字符找未转义的结束单引号
j = start
while j < len(src):
    if src[j] == "\\":
        j += 2
        continue
    if src[j] == "'":
        break
    j += 1
raw = src[start:j]
# 反转义
text = raw.replace("\\n", "\n").replace("\\'", "'").replace('\\"', '"').replace("\\\\", "\\")

print("提示词长度: %d 字符" % len(text))
open(os.path.join(OUT, "system-prompt.txt"), "w", encoding="utf-8").write(text)

# 按 ## / # 标题分段
sections = []
cur_title = "(开头)"
cur_lines = []
for line in text.split("\n"):
    m = re.match(r"^(#{1,3})\s+(.+)$", line)
    if m:
        if cur_lines:
            sections.append({"title": cur_title, "level": 0, "text": "\n".join(cur_lines).strip()})
        cur_title = m.group(2).strip()
        cur_lines = []
    else:
        cur_lines.append(line)
if cur_lines:
    sections.append({"title": cur_title, "level": 0, "text": "\n".join(cur_lines).strip()})

print("\n=== 章节 %d 个 ===" % len(sections))
for s in sections:
    print("  %-58s %5d 字符" % (s["title"][:58], len(s["text"])))

json.dump(sections, open(os.path.join(OUT, "system-prompt-sections.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote system-prompt.txt + system-prompt-sections.json")
