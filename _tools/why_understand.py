"""追查：Agent 靠什么"看懂"视频。定位所有视频理解相关的工具与数据来源。"""
import json, os, re

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
FRA = os.path.join(RAW, "out", "main", "chunks", "file-ref-args-DuLev8h5.js")
PR = os.path.join(RAW, "out", "main", "chunks", "project-runtime-BCRzPl9n.js")
APP = os.path.join(RAW, "out", "main", "application-Buoe_VPC.js")

for name, p in [("file-ref-args", FRA), ("project-runtime", PR), ("application", APP)]:
    print("%-18s %s" % (name, os.path.getsize(p) if os.path.exists(p) else "MISS"))

fra = open(FRA, encoding="utf-8", errors="replace").read()
pr = open(PR, encoding="utf-8", errors="replace").read()
app = open(APP, encoding="utf-8", errors="replace").read()
ALL = fra + pr + app

# 1. 视觉理解相关关键词
KW = [
    "transcript", "transcription", "word", "speaker",
    "scene", "shot", "cut", "beat",
    "detect_people", "detect_scene", "detect_beats", "analyze_multicam",
    "frame", "thumbnail", "keyframe",
    "describe", "caption", "vision", "image", "screenshot",
    "inspect_asset", "inspect_item", "read_project", "preview_timeline",
    "visual_analysis", "multimodal", "attachment",
]
print("\n=== 关键词命中 ===")
for k in KW:
    n = len(re.findall(re.escape(k), ALL, re.IGNORECASE))
    if n:
        print("  %-24s %d" % (k, n))

# 2. 找 inspect_asset 的完整定义
print("\n=== inspect_asset 定义 ===")
for m in list(re.finditer(r'inspectAssetTool\s*=\s*\{', fra))[:1]:
    i = m.start()
    print(fra[i:i+3000])
