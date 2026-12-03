"""深挖 contact sheet：抽帧如何拼图、如何送模型。"""
import re

FRA = r"C:\AI Video Studio工程参考\chatcut_full\_raw\out\main\chunks\file-ref-args-DuLev8h5.js"
src = open(FRA, encoding="utf-8", errors="replace").read()

for pat in ["contact sheet", "contactSheet", "sheet", "tile", "grid",
            "imageBase64", "imageBytesBase64", "samplesText", "still"]:
    hits = list(re.finditer(re.escape(pat), src))
    print("### %-22s %d" % (pat, len(hits)))
    for m in hits[:2]:
        k = m.start()
        print("   ", src[max(0, k-250):k+350].replace("\n", " ")[:600])
    print()
