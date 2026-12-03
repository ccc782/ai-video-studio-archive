# -*- coding: utf-8 -*-
"""key 生命周期证据链（只读）

1) crypto_key_store.dat 的真实结构（用户目录里那份）
2) videoeditor.dll 中 "draft_content.json" / "crypto_key_store.dat" / scope 枚举
   的代码引用点（RIP 相对 xref）→ 证明草稿文件名进了 key store 模块
输出：_out\\05_keystore.md
"""
import os, struct, json, zlib, collections
from capstone import Cs, CS_ARCH_X86, CS_MODE_64, CS_OP_MEM
from capstone.x86 import X86_REG_RIP

DLL = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
CFG = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Config")

d = open(DLL, "rb").read()
e = struct.unpack_from("<I", d, 0x3C)[0]
nsec = struct.unpack_from("<H", d, e + 6)[0]
optsz = struct.unpack_from("<H", d, e + 20)[0]
opt = e + 24
SECS = []
for i in range(nsec):
    p = opt + optsz + i * 40
    nm = d[p:p + 8].rstrip(b"\x00").decode("latin1")
    vsz, va, rsz, ra = struct.unpack_from("<IIII", d, p + 8)
    SECS.append((nm, va, vsz, ra, rsz))


def off2va(o):
    for _, v, vs, ra, rs in SECS:
        if ra <= o < ra + rs:
            return v + (o - ra)


TARGETS = {
    "draft_content.json": 0x031e5b40,
    "crypto_key_store.dat": 0x031e5b58,
    "CryptoKeyStoreHolder": 0x031e5b20,
    "kGlobal": 0x031e5bb8,
    "kCurrent": 0x031e5bc0,
    "kTemporary": 0x031e5bd0,
    "cipher_key": 0x031e5ec0,
    "cipher_type": 0x031e5eb0,
    "copyCryptoKey_log": 0x031e5f80,
    "queryKey_log": 0x031e6020,
    "addKey_log": 0x031e6080,
    "removeUri_log": 0x031e6160,
}
want = {k: off2va(v) for k, v in TARGETS.items()}
_, tv, tvs, tra, trs = [s for s in SECS if s[0] == ".text"][0]
tdata = d[tra:tra + trs]
hits = collections.defaultdict(list)
for i in range(len(tdata) - 4):
    disp = struct.unpack_from("<i", tdata, i)[0]
    tgt = tv + i + 4 + disp
    for k, w in want.items():
        if tgt == w:
            hits[k].append(tv + i)

md = ["# key 生命周期：证据（自动生成）", "", "## 1. videoeditor.dll 内的引用点", "",
      "| 字符串 | RVA | 代码引用点 |", "|---|---|---|"]
print("=== videoeditor.dll xref ===")
for k in TARGETS:
    print("%-22s %-10s %s" % (k, hex(want[k]) if want[k] else "-",
                              [hex(x) for x in hits[k]] or "无直接 lea 引用"))
    md.append("| `%s` | %s | %s |" % (k, hex(want[k]) if want[k] else "-",
                                      ", ".join(hex(x) for x in hits[k]) or "无直接 lea"))

# 2) crypto_key_store.dat
md += ["", "## 2. crypto_key_store.dat 实测结构", ""]
p = os.path.join(CFG, "crypto_key_store.dat")
print("\n=== crypto_key_store.dat ===")
if os.path.exists(p):
    raw = open(p, "rb").read()
    print("  文件 %d 字节，前 16 字节: %s" % (len(raw), raw[:16].hex()))
    body = zlib.decompress(raw[4:])
    print("  跳过 4 字节后 zlib 解出 %d 字节" % len(body))
    print("  明文头部: %s" % body[:64].hex())
    # 打印可读串
    import re
    ss = [m.group().decode("latin1") for m in re.finditer(rb"[ -~]{6,}", body)]
    print("  可读串 %d 条，前 8: %s" % (len(ss), ss[:8]))
    md += ["- 文件 %d B；前 4 字节 `%s`，其余 zlib 压缩，解出 %d B" % (len(raw), raw[:4].hex(), len(body)),
           "- 解出体内最长可读串 %d 条，例：`%s`" % (len(ss), "`, `".join(ss[:6]))]
else:
    md.append("- 未找到 %s" % p)

open(os.path.join(OUT, "05_keystore.md"), "w", encoding="utf-8").write("\n".join(md))
print("\n[+] wrote 05_keystore.md")