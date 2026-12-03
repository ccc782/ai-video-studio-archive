#!/usr/bin/env python3
"""Go binary identity: buildinfo + pclntab function inventory.

Reads a Go-built executable and recovers
  * toolchain version and build flags (from the `\\xff Go buildinf:` blob)
  * module path and full dependency list
  * every function name in pclntab, grouped by package

No execution, no external toolchain required.
"""
import struct
import sys
from collections import Counter

BUILDINFO_MAGIC = b"\xff Go buildinf:"


def read_cstr(data, off, limit=4096):
    end = data.find(b"\0", off, off + limit)
    if end < 0:
        end = min(off + limit, len(data))
    return data[off:end].decode("utf-8", "replace")


def read_uvarint(data, off):
    v = 0
    shift = 0
    while True:
        b = data[off]
        v |= (b & 0x7F) << shift
        off += 1
        if not (b & 0x80):
            return v, off
        shift += 7
        if shift > 63:
            raise ValueError("bad varint")


def parse_buildinfo(data):
    i = data.find(BUILDINFO_MAGIC)
    if i < 0:
        return None
    ptr_size = data[i + 14]
    flags = data[i + 15]
    out = {"offset": i, "ptr_size": ptr_size, "flags": flags}
    # Go 1.18+: at marker+32 two varint-length-prefixed strings (version, modinfo)
    try:
        n, p = read_uvarint(data, i + 32)
        out["version"] = data[p:p + n].decode("utf-8", "replace")
        n2, p2 = read_uvarint(data, p + n)
        out["module_data"] = data[p2:p2 + n2].decode("utf-8", "replace")
    except Exception as exc:
        out["error"] = str(exc)
    return out


def find_pclntab(data):
    """Go 1.18+ uses magic 0xFFFFFFF1 (little endian: f1 ff ff ff)."""
    for magic in (b"\xf1\xff\xff\xff", b"\xf0\xff\xff\xff", b"\xfa\xff\xff\xff"):
        start = 0
        while True:
            i = data.find(magic, start)
            if i < 0:
                break
            # header sanity: pad, minLC, ptrSize
            if i + 16 < len(data):
                minlc = data[i + 6]
                ptrsize = data[i + 7]
                if minlc in (1, 2, 4) and ptrsize in (4, 8):
                    return i, magic
            start = i + 1
    return None, None


def parse_pclntab(data, off, ptr_size):
    fmt = "<Q" if ptr_size == 8 else "<I"
    p = off + 8
    nfunc = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    nfiles = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    text_start = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    funcname_off = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    cu_off = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    filetab_off = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    pctab_off = struct.unpack_from(fmt, data, p)[0]
    p += ptr_size
    pcln_off = struct.unpack_from(fmt, data, p)[0]

    # The function-name table is one NUL-separated blob that ends where the CU
    # table begins. Slicing it is exact and immune to _func layout drift between
    # Go releases, so it is preferred over walking functab.
    start = off + funcname_off
    end = off + cu_off if cu_off > funcname_off else min(len(data), start + 8 * 1024 * 1024)
    blob = data[start:end]
    names = [s.decode("utf-8", "replace") for s in blob.split(b"\x00") if s]
    return {
        "nfunc": nfunc,
        "nfiles": nfiles,
        "text_start": text_start,
        "names": names,
        "blob_bytes": len(blob),
    }


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    path = sys.argv[1]
    with open(path, "rb") as fh:
        data = fh.read()

    print(f"FILE  {path}  ({len(data)/1048576:.2f} MB)")

    info = parse_buildinfo(data)
    print("\n== buildinfo ==")
    if not info:
        print("  not found")
    else:
        print(f"  ptr_size={info['ptr_size']} flags=0x{info['flags']:02x}")
        if "version" in info:
            print(f"  toolchain: {info['version']}")
        md = info.get("module_data", "")
        if md:
            lines = [l for l in md.split("\n") if l.strip()]
            keys = [l for l in lines if "=" in l and not l.startswith("dep\t") and not l.startswith("build\t")]
            deps = [l.split("\t")[1] for l in lines if l.startswith("dep\t") and len(l.split("\t")) > 1]
            builds = [l.split("\t", 1)[1] for l in lines if l.startswith("build\t") and len(l.split("\t")) > 1]
            print(f"  module: {keys[0] if keys else '?'}")
            for l in keys[1:8]:
                print(f"    {l}")
            print(f"  dependencies: {len(deps)}")
            for d in deps[:60]:
                print(f"    {d}")
            if builds:
                print("  build flags:")
                for b in builds[:25]:
                    print(f"    {b}")

    off, magic = find_pclntab(data)
    print("\n== pclntab ==")
    if off is None:
        print("  not found")
        return
    ptr = info["ptr_size"] if info else 8
    tab = parse_pclntab(data, off, ptr)
    print(f"  offset=0x{off:X} magic={magic.hex()} nfunc={tab['nfunc']} nfiles={tab['nfiles']}")
    print(f"  names recovered: {len(tab['names'])}")
    pkgs = Counter(n.rsplit(".", 1)[0] for n in tab["names"] if "." in n)
    print("\n  top packages by function count:")
    for pkg, c in pkgs.most_common(45):
        print(f"    {c:5d}  {pkg}")
    nonstd = [n for n in tab["names"] if not n.startswith(("runtime.", "internal/", "sync.", "syscall.", "os.", "fmt.", "reflect.", "strings.", "strconv.", "unicode", "errors.", "sort.", "bytes.", "io.", "time.", "math", "encoding/", "crypto/", "hash/", "net/", "bufio.", "context.", "path/", "regexp", "vendor/", "type:", "go:"))]
    print(f"\n  application-level functions ({len(nonstd)}):")
    for n in nonstd[:200]:
        print(f"    {n}")


if __name__ == "__main__":
    main()