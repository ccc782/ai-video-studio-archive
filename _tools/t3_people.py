"""找 detect_people / detect_scene_cuts / detect_beats 的实现与模型。"""
import json, os, re

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"
PR = os.path.join(RAW, "out", "main", "chunks", "project-runtime-BCRzPl9n.js")
FRA = os.path.join(RAW, "out", "main", "chunks", "file-ref-args-DuLev8h5.js")

pr = open(PR, encoding="utf-8", errors="replace").read()
fra = open(FRA, encoding="utf-8", errors="replace").read()
ALL = pr + fra

# 模型定义文件可能在 flux 里
print("=== 搜索模型定义 ===")
for k in ["person-segmentation", "face-analysis", "face-tracking", "pose-analysis",
          "beauty-analysis", "portrait-matte", "object-tracking", "depth-detection",
          "model-definitions", "ModelDefinition", "modelFile"]:
    n = len(re.findall(re.escape(k), ALL, re.I))
    if n: print("  %-28s %d" % (k, n))

# detect_people 定义
print("\n=== detect_people ===")
for m in list(re.finditer(r'detect_people', ALL))[:3]:
    i = m.start()
    print("  ...", ALL[max(0,i-400):i+900].replace("\n", " ")[:1200])
    print()

# 模型下载/准备
print("=== prepareModels / modelRequirements ===")
for m in list(re.finditer(r'prepareModels|modelRequirements', ALL))[:2]:
    i = m.start()
    print("  ...", ALL[max(0,i-300):i+600].replace("\n", " ")[:900])
    print()
