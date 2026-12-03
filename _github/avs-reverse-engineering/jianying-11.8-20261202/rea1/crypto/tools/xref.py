import pefile, capstone, sys, bisect, re, struct, os

PATH = r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll"
TARGETS = [b"draft_content.json", b"draft_meta_info.json"]

pe = pefile.PE(PATH, fast_load=True)
pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXCEPTION']])
IB = pe.OPTIONAL_HEADER.ImageBase
secs = []
for s in pe.sections:
    name = s.Name.rstrip(b"\x00").decode("latin1")
    secs.append((name, IB + s.VirtualAddress, s.Misc_VirtualSize, s.PointerToRawData, s.PointerToRawData + s.SizeOfRawData))
print("sections:")
for s in secs: print("   ", s[0], hex(s[1]), s[2])

def va2off(va):
    for name, vbeg, vsz, roff, rend in secs:
        if vbeg <= va < vbeg + vsz:
            return roff + (va - vbeg)
    return None

def off2va(off):
    for name, vbeg, vsz, roff, rend in secs:
        if roff <= off < rend:
            return vbeg + (off - roff)
    return None

# find string VAs
data = open(PATH, "rb").read()
strva = {}
for t in TARGETS:
    o = 0
    vas = []
    while True:
        o = data.find(t + b"\x00", o)
        if o < 0: break
        va = off2va(o)
        if va: vas.append(va)
        o += 1
    strva[t] = vas
    print(t, [hex(v) for v in vas])

# function boundaries from .pdata
funcs = []
if hasattr(pe, "DIRECTORY_ENTRY_EXCEPTION"):
    for e in pe.DIRECTORY_ENTRY_EXCEPTION:
        try:
            funcs.append((e.struct.BeginAddress + IB, e.struct.EndAddress + IB))
        except Exception:
            pass
funcs.sort()
starts = [f[0] for f in funcs]
print("functions:", len(funcs))

text = next(s for s in secs if s[0] == ".text")
tbeg, tsz, troff, trend = text[1], text[2], text[3], text[4]
tb = data[troff:trend]

# scan for lea rip-relative
xrefs = {}
i = 0
n = len(tb)
targets = set()
for t, vas in strva.items():
    for v in vas: targets.add(v)
while i < n - 7:
    b0 = tb[i]
    ok = False
    if b0 in (0x48, 0x4C) and tb[i+1] == 0x8D:
        modrm = tb[i+2]
        if (modrm & 0xC7) == 0x05:
            ok = True; ln = 7
    if ok:
        disp = struct.unpack_from("<i", tb, i+3)[0]
        insn_va = tbeg + i
        tgt = insn_va + ln + disp
        if tgt in targets:
            k = bisect.bisect_right(starts, insn_va) - 1
            fva = funcs[k][0] if k >= 0 else None
            xrefs.setdefault(fva, []).append((insn_va, tgt))
        i += ln
    else:
        i += 1
for fva, lst in sorted(xrefs.items(), key=lambda x: (x[0] is None, x[0])):
    print(f"\nFUNC {hex(fva) if fva else None}: {len(lst)} xrefs")
    for a, t in lst[:6]:
        print(f"   @{hex(a)} -> {hex(t)}")
print("\nTOTAL xref functions:", len(xrefs))