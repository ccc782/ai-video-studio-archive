"""追查 inspect_asset 的抽帧逻辑与返回结构。"""
import re, os

FRA = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\file-ref-args-DuLev8h5.js"
src = open(FRA, encoding="utf-8", errors="replace").read()

# 完整 inspectAssetTool 定义
i = src.find("inspectAssetTool = {")
j = src.find("\nconst ", i + 100)
seg = src[i:j if j > 0 else i + 30000]
print("inspectAssetTool 长度:", len(seg))

# 抽帧相关
for pat in ["sourceFrameCount", "sourceTimes", "frames", "imageContent",
            "base64", "mimeType", "ImageContent", "type: \"image\""]:
    hits = list(re.finditer(re.escape(pat), seg))
    print("\n### %s -> %d" % (pat, len(hits)))
    for m in hits[:2]:
        k = m.start()
        print("   ", seg[max(0, k-300):k+400].replace("\n", " ")[:700])
