# -*- coding: utf-8 -*-
"""在 videoeditor.dll 里定位加密链路的字符串证据（只读）"""
import re, struct, json, os

DLL = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
d = open(DLL, "rb").read()

PATS = [b"/lv/v1/encrypt/get_public_key", b"/lv/v1/encrypt", b"get_public_key",
        b"pc_kms_decryption_failed", b"kms", b"KMS",
        b"queryKey", b"addKey", b"removeUri", b"copyCryptoKey", b"key_store",
        b"crypto_key_store", b"cipher_key", b"cipher_type",
        b"debug_encrypt_draft", b"tools_draft_auto_check",
        b"jianying_draft_encrypt", b"decryptFileStream", b"encryptFileStream",
        b"lvmiddlelayer", b"encrypt_utils", b"draft_encrypt"]

print("=== string hits ===")
res = {}
for pt in PATS:
    idxs = [m.start() for m in re.finditer(re.escape(pt), d)]
    res[pt.decode()] = [hex(i) for i in idxs]
    print("%-30s %3d  %s" % (pt.decode(), len(idxs), [hex(i) for i in idxs[:10]]))

# 打印 encrypt 模块附近的连续字符串区（file 0x31e6000-0x31e9000）
print("\n=== strings 0x31e6000..0x31e6600 (加密模块名前部) ===")
seg = d[0x31e6000:0x31e6600]
for m in re.finditer(rb"[ -~]{4,}", seg):
    print("  +%06x  %s" % (m.start(), m.group().decode("latin1")))

print("\n=== strings 0x31e7b00..0x31e8400 ===")
seg2 = d[0x31e7b00:0x31e8500]
for m in re.finditer(rb"[ -~]{4,}", seg2):
    print("  +%06x  %s" % (m.start(), m.group().decode("latin1")))

json.dump(res, open(os.path.join(OUT, "string_hits.json"), "w"), indent=1)
print("\n[+] wrote string_hits.json")