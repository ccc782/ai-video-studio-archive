"""detect_people 具体实现：调用哪个 native 能力。"""
import re, os

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
PR = os.path.join(RAW, "out", "main", "chunks", "project-runtime-BCRzPl9n.js")
FRA = os.path.join(RAW, "out", "main", "chunks", "file-ref-args-DuLev8h5.js")
pr = open(PR, encoding="utf-8", errors="replace").read()
fra = open(FRA, encoding="utf-8", errors="replace").read()

# 完整 detect_people 描述
print("=== detect_people 完整描述 ===")
i = fra.find('name: "detect_people"')
print(fra[max(0,i-2500):i+100])

# 找 native processing 调用
print("\n\n=== face / person 处理能力 ===")
for k in ["faceAnalysis", "personSegmentation", "face-detection", "faceDetection",
          "analyzeFace", "detectFaces", "person-detection", "detectPeople"]:
    for src_name, src in [("pr", pr), ("fra", fra)]:
        hits = list(re.finditer(re.escape(k), src, re.I))
        if hits:
            print("  %-24s [%s] %d" % (k, src_name, len(hits)))
            for m in hits[:1]:
                j = m.start()
                print("     ...", src[max(0,j-250):j+400].replace("\n"," ")[:600])
