# -*- coding: utf-8 -*-
"""按 RVA 反汇编随意一段 videoeditor.dll（只读，用于人工复核）

用法： python 06_disasm_rva.py 0x137f380 0x40
"""
import struct, sys
from capstone import Cs, CS_ARCH_X86, CS_MODE_64
from capstone.x86 import X86_OP_MEM, X86_REG_RIP

DLL = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
_d = open(DLL, "rb").read()
_e = struct.unpack_from("<I", _d, 0x3C)[0]
_n = struct.unpack_from("<H", _d, _e + 6)[0]
_o = struct.unpack_from("<H", _d, _e + 20)[0]
_opt = _e + 24
SECS = []
for i in range(_n):
    p = _opt + _o + i * 40
    nm = _d[p:p + 8].rstrip(b"\x00").decode("latin1")
    vsz, va, rsz, ra = struct.unpack_from("<IIII", _d, p + 8)
    SECS.append((nm, va, vsz, ra, rsz))


def va2off(va):
    for _, v, vs, ra, rs in SECS:
        if v <= va < v + max(vs, rs):
            return ra + (va - v)
    return None


def cstr(va, l=200):
    o = va2off(va)
    if o is None:
        return None
    e = _d.find(b"\x00", o)
    if e < 0 or e - o > l:
        return None
    return _d[o:e]


def dis(rva, nbytes):
    o = va2off(rva)
    code = _d[o:o + nbytes]
    md = Cs(CS_ARCH_X86, CS_MODE_64)
    md.detail = True
    for ins in md.disasm(code, rva):
        ann = ""
        for op in ins.operands:
            if op.type == X86_OP_MEM and op.mem.base == X86_REG_RIP:
                t = ins.address + ins.size + op.mem.disp
                s = cstr(t)
                if s is not None:
                    try:
                        txt = s.decode("utf-8")
                        if len(txt) >= 3 and all(32 <= ord(c) < 127 for c in txt):
                            ann = '  ; "%s"' % txt
                            break
                    except UnicodeDecodeError:
                        pass
                ann = "  ; RVA %x" % t
                break
        print("%08x  %-50s%s" % (ins.address, ins.mnemonic + " " + ins.op_str, ann))


if __name__ == "__main__":
    a = int(sys.argv[1], 0)
    n = int(sys.argv[2], 0) if len(sys.argv) > 2 else 0x80
    dis(a, n)