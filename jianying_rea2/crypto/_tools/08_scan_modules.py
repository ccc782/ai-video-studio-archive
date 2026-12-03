# -*- coding: utf-8 -*-
"""全 App 目录扫 KMS / 密钥相关字符串，定位加密链路散落在哪些模块（只读）"""
import os, glob

ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552"
PATS = [b"get_public_key", b"pc_kms_decryption_failed", b"/lv/v1/encrypt",
        b"kms_decryption", b"kms_encrypt", b"cipher_key", b"crypto_key_store",
        b"jianying_draft_encrypt_v2", b"lvmiddlelayer_encrypt_code",
        b"0123456789abcdefghijABCDEFGHIJ", b"decryptFileStream"]

files = []
for ext in ("*.dll", "*.exe", "*.node", "*.js"):
    files += glob.glob(os.path.join(ROOT, "**", ext), recursive=True)
files = [f for f in files if "_d_" not in os.path.basename(f)]
print("scanning %d files" % len(files))

found = {}
for f in files:
    try:
        d = open(f, "rb").read()
    except Exception:
        continue
    got = [p for p in PATS if p in d]
    if got:
        rel = os.path.relpath(f, ROOT)
        found[rel] = [(g.decode(), d.count(g)) for g in got]
        print("%-46s %s" % (rel, [g.decode() for g in got]))

print("\n=== 汇总 ===")
for p in PATS:
    who = [k for k, v in found.items() if any(x[0] == p.decode() for x in v)]
    print("%-32s %s" % (p.decode(), who[:6]))