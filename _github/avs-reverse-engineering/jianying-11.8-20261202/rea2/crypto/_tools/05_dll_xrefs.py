# -*- coding: utf-8 -*-
"""videoeditor.dll 静态结构定位器（只读）

用途：
  1) 解析 PE 段表（file offset <-> RVA）
  2) 从 .pdata 取出全部函数边界
  3) 用 RIP 相对 disp32 反向扫描，找出指定字符串/blob 的代码引用点
  4) 把包含引用点的函数整段反汇编（capstone），给字符串引用加注释

输出：_out\\dll_targets.json, _out\\func_<rva>.txt, _out\\func_<rva>.strings.txt
"""
import struct, json, os, sys
from capstone import Cs, CS_ARCH_X86, CS_MODE_64
from capstone.x86 import X86_OP_MEM, X86_OP_IMM, X86_REG_RIP

DLL = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"

# 上一轮已定位的 file offset（本轮复核用）
TARGETS = {
    "draft_encrypt_v2_name": 0x031e67b0,
    "blob_256B":             0x031e67d0,
    "sha1_name":             0x031e77d8,
    "err_decrypt_hdr":       0x031e7d80,
    "encrypt_utils_2_cpp":   0x031e7e00,
    "alphabet30":            0x031e7f10,
    "lvmiddlelayer_block":   0x031e8180,
    "err_decrypt_impl":      0x031e7cb0,
}


def load():
    d = open(DLL, "rb").read()
    e = struct.unpack_from("<I", d, 0x3C)[0]
    nsec = struct.unpack_from("<H", d, e + 6)[0]
    optsz = struct.unpack_from("<H", d, e + 20)[0]
    opt = e + 24
    base = struct.unpack_from("<Q", d, opt + 24)[0]
    secs = []
    so = opt + optsz
    for i in range(nsec):
        o = so + i * 40
        name = d[o:o + 8].rstrip(b"\x00").decode("latin1")
        vsz, va, rsz, ra = struct.unpack_from("<IIII", d, o + 8)
        secs.append((name, va, vsz, ra, rsz))
    return d, secs, base


def main():
    d, secs, base = load()

    def va2off(va):
        for _, v, vs, ra, rs in secs:
            if v <= va < v + max(vs, rs):
                return ra + (va - v)
        return None

    def off2va(off):
        for _, v, vs, ra, rs in secs:
            if ra <= off < ra + rs:
                return v + (off - ra)
        return None

    def cstr(va, l=220):
        o = va2off(va)
        if o is None:
            return None
        e = d.find(b"\x00", o)
        if e < 0 or e - o > l:
            return None
        return d[o:e]

    # ---- .pdata -> function table
    pdata = [s for s in secs if s[0] == ".pdata"][0]
    _, pv, pvs, pra, prs = pdata
    po = pra
    funcs = []
    while po + 12 <= pra + prs:
        b, e2, u = struct.unpack_from("<III", d, po)
        if b == 0 and e2 == 0:
            break
        funcs.append((b, e2))
        po += 12
    funcs.sort()

    def func_of(rva):
        for b, e2 in funcs:
            if b <= rva < e2:
                return b, e2
        return None

    targets = {k: off2va(o) for k, o in TARGETS.items()}
    print("[*] targets (RVA):", {k: hex(v) for k, v in targets.items()})

    # ---- xref scan over .text
    _, tv, tvs, tra, trs = [s for s in secs if s[0] == ".text"][0]
    tdata = d[tra:tra + trs]
    hits = {k: [] for k in targets}
    for i in range(0, len(tdata) - 4):
        disp = struct.unpack_from("<i", tdata, i)[0]
        tgt = (tv + i + 4 + disp) & 0xFFFFFFFFFFFFFFFF
        for k, w in targets.items():
            if tgt == w:
                hits[k].append(tv + i)
    for k, v in hits.items():
        print("[*] %-22s xrefs=%d %s" % (k, len(v), [hex(x) for x in v]))

    md = Cs(CS_ARCH_X86, CS_MODE_64)
    md.detail = True
    os.makedirs(OUT, exist_ok=True)

    # ---- disassemble each containing function
    done = set()
    summary = {}
    for k, vas in hits.items():
        for va in vas:
            fr = func_of(va)
            if not fr:
                continue
            b, e2 = fr
            if b in done:
                continue
            done.add(b)
            o0, o1 = va2off(b), va2off(e2)
            if o0 is None or o1 is None:
                continue
            code = d[o0:o1]
            lines, strs = [], []
            for ins in md.disasm(code, b):
                ann = ""
                for op in ins.operands:
                    if op.type == X86_OP_MEM and op.mem.base == X86_REG_RIP:
                        t = ins.address + ins.size + op.mem.disp
                        s = cstr(t)
                        if s and len(s) >= 3 and all(32 <= c < 127 for c in s):
                            ann = '  ; "%s"' % s.decode("latin1")
                            strs.append((ins.address, s.decode("latin1")))
                        break
                lines.append("%08x  %-50s%s" % (ins.address, ins.mnemonic + " " + ins.op_str, ann))
            fn = os.path.join(OUT, "func_%08x.txt" % b)
            open(fn, "w", encoding="utf-8").write("\n".join(lines))
            summary[hex(b)] = {"size": e2 - b, "strings": len(strs), "file": os.path.basename(fn),
                               "hit": hex(va), "target": k}
            print("[*] func %08x-%08x  lines=%d strings=%d" % (b, e2, len(lines), len(strs)))

    json.dump({"targets": {k: hex(v) for k, v in targets.items()},
               "xrefs": {k: [hex(x) for x in v] for k, v in hits.items()},
               "functions": summary},
              open(os.path.join(OUT, "dll_targets.json"), "w"), indent=1)
    print("[+] wrote", os.path.join(OUT, "dll_targets.json"))


if __name__ == "__main__":
    main()