"""ASR 第三层：上传、分片、时间戳映射。"""
import re

PR = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\project-runtime-BCRzPl9n.js"
src = open(PR, encoding="utf-8", errors="replace").read()

# 找上传函数
for pat in [r"uploadTranscription", r"transcription.*upload", r"uploaded",
            r"ADMISSION_BATCH", r"batchSize", r"slice", r"subarray"]:
    hits = list(re.finditer(pat, src, re.I))
    if not hits: continue
    print("\n### %s (%d)" % (pat, len(hits)))
    for m in hits[:2]:
        i = m.start()
        print(src[max(0,i-350):i+700].replace("\n"," ")[:900])
