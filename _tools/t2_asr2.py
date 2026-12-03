"""ASR 深挖：分片、上传、时间戳对齐。"""
import re

PR = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\project-runtime-BCRzPl9n.js"
src = open(PR, encoding="utf-8", errors="replace").read()

def show(pat, before=400, after=1800, limit=2, label=""):
    hits = list(re.finditer(pat, src))
    print("\n" + "=" * 70)
    print("### %s (%d)" % (label or pat, len(hits)))
    print("=" * 70)
    for m in hits[:limit]:
        i = m.start()
        print(src[max(0, i-before):i+after])
        print("-" * 50)

show(r"language-sample", after=1500, label="language sample")
show(r"audio\.ogg", after=1200, label="audio.ogg")
show(r"TRANSCRIPTION_ADMISSION_BATCH_SIZE", after=1500, label="batch size")
