"""补齐 ASR 与多机位的量化参数。"""
import re, json, os

PR = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\project-runtime-BCRzPl9n.js"
src = open(PR, encoding="utf-8", errors="replace").read()
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"

report = {}

# ASR 参数常量
CONSTS = [
    "POLL_INTERVAL_MS", "MAX_CONCURRENT_RUNS", "MAX_NETWORK_FAILURES",
    "TRANSCRIPTION_ADMISSION_BATCH_SIZE", "CLOSE_PROJECT_TIMEOUT_MS",
    "TRANSCRIPTION_WAVEFORM_PEAKS_PER_SECOND",
]
print("=== ASR 常量 ===")
for c in CONSTS:
    for m in list(re.finditer(r"(?:const|let)\s+%s\s*=\s*([^;\n]+)" % re.escape(c), src))[:1]:
        print("  %-46s = %s" % (c, m.group(1).strip()))
        report[c] = m.group(1).strip()

# 波形峰值
for m in list(re.finditer(r"transcriptionWaveformPeakCount", src))[:1]:
    i = m.start()
    print("\n=== transcriptionWaveformPeakCount ===")
    print(src[max(0,i-100):i+500])

# 语言采样时长
print("\n=== 语言采样 ===")
for m in list(re.finditer(r"languageSample|language-sample", src))[:4]:
    i = m.start()
    print("  ...", src[max(0,i-250):i+350].replace("\n"," ")[:520])

# 重试策略
print("\n=== 重试 ===")
i = src.find("function isTransientTranscriptionRequestError")
if i > 0:
    print(src[i:i+800])

json.dump(report, open(os.path.join(OUT, "asr-params.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("\nwrote asr-params.json")
