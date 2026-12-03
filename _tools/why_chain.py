"""完整还原"看懂视频"的技术链路：抽帧 → 拼图 → 送模型 → 结构化事实。"""
import re, json, os

FRA = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\file-ref-args-DuLev8h5.js"
src = open(FRA, encoding="utf-8", errors="replace").read()

report = {}

# 1. 拼图布局算法
i = src.find("function computeStitchLayout")
print("=== computeStitchLayout ===")
print(src[i:i+1800])
print()

# 2. describeSheet（给模型的图注）
i2 = src.find("function describeSheet")
if i2 > 0:
    print("=== describeSheet ===")
    print(src[i2:i2+1500])
    print()

# 3. 常量：最大源数、最大帧数
for pat in ["INSPECT_ASSET_MAX_SOURCES", "INSPECT_ASSET_MAX_SOURCE_FRAMES",
            "FRAME_CAPTION_HEIGHT", "maxLongEdge"]:
    for m in list(re.finditer(r"(?:const|let)\s+%s\s*=\s*([^;\n]+)" % re.escape(pat), src))[:1]:
        print("%-32s = %s" % (pat, m.group(1).strip()))
    for m in list(re.finditer(r"%s\s*=\s*([^;\n]+)" % re.escape(pat), src))[:1]:
        pass

print()
# 4. 色值采样（不需要视觉模型的部分）
i3 = src.find("SAMPLES_COLOR_BASIS")
if i3 > 0:
    print("=== 色值采样说明 ===")
    print(src[max(0,i3-500):i3+800])
