# -*- coding: utf-8 -*-
"""打印 videoeditor.dll 中 key_store / 加密模块的连续字符串区（只读）"""
import re

DLL = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
d = open(DLL, "rb").read()

RANGES = [(0x31e5a80, 0x31e6220), (0x31e6500, 0x31e68f0), (0x31e8100, 0x31e8300)]
for a, b in RANGES:
    print("=" * 88)
    print("file range %#x..%#x" % (a, b))
    seg = d[a:b]
    for m in re.finditer(rb"[ -~]{4,}", seg):
        print("  %#010x  %s" % (a + m.start(), m.group().decode("latin1")))