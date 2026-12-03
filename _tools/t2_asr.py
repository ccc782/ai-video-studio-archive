"""任务2：ASR 链路。云端接口、分片策略、时间戳对齐。"""
import json, os, re

RAW = r"C:\AI Video Studio工程参考\chatcut_full\_raw"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"

# 找转写相关代码
targets = [
    ("out/main/application-Buoe_VPC.js", "application"),
    ("out/main/chunks/project-runtime-BCRzPl9n.js", "project-runtime"),
    ("out/main/chunks/file-ref-args-DuLev8h5.js", "file-ref-args"),
]
ALL = {}
for rel, name in targets:
    p = os.path.join(RAW, rel.replace("/", os.sep))
    if os.path.exists(p):
        ALL[name] = open(p, encoding="utf-8", errors="replace").read()

print("=== 文件大小 ===")
for k, v in ALL.items():
    print("  %-18s %d" % (k, len(v)))

# 1. 转写 API 端点
print("\n=== 转写相关 API 路径 ===")
for name, src in ALL.items():
    for m in re.finditer(r'["\'`](/api/[a-z0-9/_-]*(?:transcri|asr|speech)[a-z0-9/_-]*)["\'`]', src, re.I):
        print("  %-18s %s" % (name, m.group(1)))

# 2. 关键词
print("\n=== 关键词命中 ===")
KW = ["transcription", "transcribe", "whisper", "deepgram", "assemblyai",
      "gemini", "chunk", "segment", "language-sample", "languageSample",
      "audio.ogg", "opus", "16000", "sampleRate"]
for name, src in ALL.items():
    hits = []
    for k in KW:
        n = len(re.findall(re.escape(k), src, re.I))
        if n: hits.append("%s=%d" % (k, n))
    print("  %-18s %s" % (name, " ".join(hits[:12])))
