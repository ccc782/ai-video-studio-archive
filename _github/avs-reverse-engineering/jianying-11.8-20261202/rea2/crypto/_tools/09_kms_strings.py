# -*- coding: utf-8 -*-
"""取出 VECreator.dll / agent_runtime_addon.node 里 KMS 相关字符串上下文（只读）"""
import os, re

TARGETS = [
    (r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\VECreator.dll",
     [b"get_public_key", b"pc_kms_decryption_failed", b"/lv/v1/encrypt", b"kms_decryption"]),
    (r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\agent_runtime_addon.node",
     [b"get_public_key", b"/lv/v1/encrypt"]),
]

for path, pats in TARGETS:
    d = open(path, "rb").read()
    print("=" * 90)
    print(os.path.basename(path), len(d))
    for pt in pats:
        for m in re.finditer(re.escape(pt), d):
            a = max(0, m.start() - 260)
            b = min(len(d), m.start() + 300)
            seg = d[a:b]
            txt = "".join(chr(c) if 32 <= c < 127 else "\u00b7" for c in seg)
            print("\n--- %s @ %#x ---" % (pt.decode(), m.start()))
            print(txt)