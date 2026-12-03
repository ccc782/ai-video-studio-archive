"""补齐：文字稿如何喂给 Agent，以及自动粗剪的决策依据。"""
import re, os, json

FRA = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\file-ref-args-DuLev8h5.js"
SK = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\skill-DDj7cNYA.js"
PR = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\project-runtime-BCRzPl9n.js"

fra = open(FRA, encoding="utf-8", errors="replace").read()
sk = open(SK, encoding="utf-8", errors="replace").read() if os.path.exists(SK) else ""
pr = open(PR, encoding="utf-8", errors="replace").read()

# 1. 文字稿工具
print("=== 文字稿相关工具 ===")
for name in ["manage_transcript", "find_transcript", "trigger_transcript", "read_captions"]:
    n = len(re.findall(re.escape(name), fra))
    print("  %-24s %d" % (name, n))

# 2. find_transcript 定义
i = fra.find("findTranscript")
if i > 0:
    print("\n=== findTranscript ===")
    print(fra[i:i+2200])

# 3. 粗剪相关：silence / filler / pause
print("\n=== 粗剪关键词 ===")
ALL = fra + sk + pr
for k in ["silence", "filler", "pause", "dead air", "tighten", "rough cut",
          "auto cut", "remove silence", "deadair"]:
    n = len(re.findall(re.escape(k), ALL, re.IGNORECASE))
    if n: print("  %-22s %d" % (k, n))
