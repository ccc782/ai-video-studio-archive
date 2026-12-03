#!/usr/bin/env python3
"""Identity card for a PE executable.

Parses headers, sections, data directories and the import table, then reports
packaging markers (PyInstaller / Electron / .NET / Go / Tauri / installer) with
byte offsets. Read-only: never executes or writes the target.
"""
import math
import struct
import sys


def entropy(data):
    if not data:
        return 0.0
    counts = [0] * 256
    for b in data:
        counts[b] += 1
    n = len(data)
    return -sum((c / n) * math.log2(c / n) for c in counts if c)


class PE:
    def __init__(self, path):
        self.path = path
        with open(path, "rb") as fh:
            self.data = fh.read()
        d = self.data
        self.ok = d[:2] == b"MZ"
        if not self.ok:
            return
        self.e_lfanew = struct.unpack_from("<I", d, 0x3C)[0]
        if d[self.e_lfanew:self.e_lfanew + 4] != b"PE\0\0":
            self.ok = False
            return
        coff = self.e_lfanew + 4
        (self.machine, self.nsections, _ts, _symp, _nsym, self.size_opt,
         self.characteristics) = struct.unpack_from("<HHIIIHH", d, coff)
        opt = coff + 20
        self.magic = struct.unpack_from("<H", d, opt)[0]
        self.is64 = self.magic == 0x20B
        self.entry = struct.unpack_from("<I", d, opt + 16)[0]
        self.image_base = struct.unpack_from("<Q" if self.is64 else "<I", d, opt + 24)[0]
        self.subsystem = struct.unpack_from("<H", d, opt + 68)[0]
        dd_off = opt + (112 if self.is64 else 96)
        self.dirs = []
        for i in range(16):
            rva, size = struct.unpack_from("<II", d, dd_off + i * 8)
            self.dirs.append((rva, size))
        sec_off = opt + self.size_opt
        self.sections = []
        for i in range(self.nsections):
            o = sec_off + i * 40
            name = d[o:o + 8].rstrip(b"\0").decode("latin1", "replace")
            vsize, vaddr, rsize, raddr = struct.unpack_from("<IIII", d, o + 8)
            chars = struct.unpack_from("<I", d, o + 36)[0]
            body = d[raddr:raddr + rsize] if rsize else b""
            self.sections.append({
                "name": name, "vaddr": vaddr, "vsize": vsize,
                "raw_ptr": raddr, "raw_size": rsize,
                "entropy": round(entropy(body[:200000]), 3),
                "flags": chars,
            })
        self.sections_end = max((s["raw_ptr"] + s["raw_size"] for s in self.sections), default=0)
        self.overlay = len(d) - self.sections_end

    def rva2off(self, rva):
        for s in self.sections:
            if s["vaddr"] <= rva < s["vaddr"] + max(s["vsize"], s["raw_size"]):
                return s["raw_ptr"] + (rva - s["vaddr"])
        return None

    def imports(self):
        rva, size = self.dirs[1]
        if not rva:
            return []
        off = self.rva2off(rva)
        if off is None:
            return []
        out = []
        d = self.data
        ptr = off
        while ptr + 20 <= len(d):
            olt, _ts, _fc, name_rva, first = struct.unpack_from("<IIIII", d, ptr)
            if not name_rva:
                break
            no = self.rva2off(name_rva)
            if no is None:
                break
            end = d.find(b"\0", no)
            name = d[no:end].decode("latin1", "replace")
            out.append(name)
            ptr += 20
            if len(out) > 400:
                break
        return out


MARKERS = [
    b"MEI\x0c\x0b\x0a\x0b\x0e", b"PYZ-00.pyz", b"python3", b"python312", b"python311",
    b"PyInstaller", b"_MEIPASS", b"pyi-", b"app.asar", b"electron.exe", b"Electron",
    b"nw.exe", b"Nuitka", b"tauri", b"TAURI", b"Go build ID", b"runtime.main",
    b"BSJB", b"_CorExeMain", b"mscoree", b"rustc", b"cargo", b"NSIS", b"Inno Setup",
    b"playwright", b"selenium", b"webdriver", b"Trae", b"trae", b"asar",
]


def main():
    path = sys.argv[1]
    pe = PE(path)
    print("=" * 78)
    print("FILE  ", path)
    print("SIZE  ", f"{len(pe.data)/1048576:.2f} MB")
    if not pe.ok:
        print("NOT A PE")
        return
    mach = {0x8664: "x64", 0x14C: "x86", 0xAA64: "arm64"}.get(pe.machine, hex(pe.machine))
    subsys = {2: "GUI", 3: "console"}.get(pe.subsystem, str(pe.subsystem))
    print(f"ARCH   {mach}  subsystem={subsys}  imagebase=0x{pe.image_base:X}  entry=0x{pe.entry:X}")
    print(f"CLR    {'YES (managed .NET)' if pe.dirs[14][0] else 'no'}")
    print(f"OVERLAY {pe.overlay} bytes ({pe.overlay/1048576:.2f} MB) beyond last section")
    print("\nSECTIONS")
    for s in pe.sections:
        print(f"  {s['name']:<10} vaddr=0x{s['vaddr']:<9X} raw={s['raw_size']:<10} entropy={s['entropy']}")
    imps = pe.imports()
    print(f"\nIMPORTS ({len(imps)})")
    for n in imps[:60]:
        print("  " + n)
    d = pe.data
    print("\nMARKERS")
    hits = []
    for m in MARKERS:
        i = d.find(m)
        if i >= 0:
            hits.append((m, i))
    if hits:
        for m, i in hits:
            print(f"  0x{i:08X}  {m!r}")
    else:
        print("  none")
    print("\nVERDICT")
    names = " ".join(imps).lower()
    if b"MEI\x0c\x0b\x0a\x0b\x0e" in d or b"PYZ-00.pyz" in d or "python3" in names:
        print("  -> PyInstaller / frozen Python")
        for s in pe.sections:
            print(f"     payload section candidate: {s['name']} entropy={s['entropy']}")
    if b"app.asar" in d or "electron" in names:
        print("  -> Electron")
    if pe.dirs[14][0] or "mscoree" in names:
        print("  -> .NET assembly (use rea inspect-managed-artifact)")
    if b"Go build ID" in d:
        print("  -> Go binary")
    if b"tauri" in d.lower():
        print("  -> Tauri (Rust + WebView2)")


if __name__ == "__main__":
    main()