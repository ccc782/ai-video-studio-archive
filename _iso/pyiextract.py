#!/usr/bin/env python3
"""PyInstaller onefile extractor.

Parses the CArchive cookie from the end of the executable, walks the table of
contents, and unpacks every payload. For a PYZ entry it also parses the inner
archive and dumps the marshalled code objects as .pyc files, so a local Python
of the same minor version can load and disassemble them.

Read-only with respect to the input; everything lands under --out.
"""
import argparse
import marshal
import os
import struct
import sys
import zlib

MAGIC = b"MEI\x0c\x0b\x0a\x0b\x0e"
COOKIE_SIZE = 88


def parse_cookie(data):
    if data[-COOKIE_SIZE:-COOKIE_SIZE + 8] != MAGIC:
        idx = data.rfind(MAGIC, max(0, len(data) - 65536))
        if idx < 0:
            raise SystemExit("no PyInstaller cookie found")
        cookie_off = idx
    else:
        cookie_off = len(data) - COOKIE_SIZE
    pkg_len, toc_off, toc_len, pyver = struct.unpack_from("!IIII", data, cookie_off + 8)
    pylib = data[cookie_off + 24:cookie_off + 88].rstrip(b"\0").decode("latin1", "replace")
    return {
        "cookie_off": cookie_off,
        "pkg_len": pkg_len,
        "toc_off": toc_off,
        "toc_len": toc_len,
        "pyver": pyver,
        "pylib": pylib,
    }


def archive_start(data, ck):
    """Try the documented relation, then fall back to scanning for TOC sanity."""
    cand = len(data) - ck["pkg_len"]
    # validate: first TOC entry must be readable
    for start in (cand, ck["cookie_off"] - ck["toc_off"] - ck["toc_len"]):
        if parse_toc(data, start, ck):
            return start
    raise SystemExit("could not locate CArchive start")


def parse_toc(data, start, ck):
    entries = []
    pos = start + ck["toc_off"]
    end = pos + ck["toc_len"]
    if pos < 0 or end > len(data):
        return None
    while pos < end:
        if pos + 18 > end:
            break
        entrylen, offset, cmplen, uncmplen, cflag, typecd = struct.unpack_from("!IIIIBc", data, pos)
        if entrylen < 18 or entrylen > 4096:
            return None
        name = data[pos + 18:pos + entrylen].rstrip(b"\0").decode("latin1", "replace")
        entries.append({
            "name": name,
            "offset": offset,
            "cmplen": cmplen,
            "uncmplen": uncmplen,
            "flag": cflag,
            "type": typecd.decode("latin1", "replace"),
        })
        pos += entrylen
    return entries


def payload(data, start, e):
    raw = data[start + e["offset"]: start + e["offset"] + e["cmplen"]]
    if e["flag"]:
        try:
            return zlib.decompress(raw)
        except zlib.error:
            return raw
    return raw


def parse_pyz(blob, outdir):
    if blob[:4] != b"PYZ\0":
        print("  [!] PYZ magic mismatch")
        return []
    pyver, tocpos = struct.unpack_from("!II", blob, 4)
    toc = None
    # older builds prefix the marshalled TOC with a uint32 length, newer ones do not
    for off, label in ((tocpos, "direct"), (tocpos + 4, "length-prefixed")):
        try:
            toc = marshal.loads(blob[off:])
            if toc:
                print(f"  PYZ toc: {len(toc)} entries ({label} at 0x{off:X})")
                break
        except Exception:
            toc = None
    if not toc:
        print("  [!] PYZ toc unreadable")
        return []
    mods = []
    os.makedirs(outdir, exist_ok=True)
    for name, (typ, pos, length) in toc:
        chunk = blob[pos: pos + length]
        try:
            code = marshal.loads(zlib.decompress(chunk))
        except Exception:
            try:
                code = marshal.loads(chunk)
            except Exception as exc:
                print(f"  [!] {name}: {exc}")
                continue
        mods.append({"name": name, "package": bool(typ), "size": length,
                     "filename": code.co_filename, "firstlineno": code.co_firstlineno})
        try:
            with open(os.path.join(outdir, name.replace(".", "_") + ".pyc"), "wb") as fh:
                fh.write(importlib_magic())
                fh.write(b"\0" * 12)
                marshal.dump(code, fh)
        except Exception:
            pass
    return mods


def importlib_magic():
    import importlib.util
    return importlib.util.MAGIC_NUMBER


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("exe")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    with open(args.exe, "rb") as fh:
        data = fh.read()
    print(f"[*] {args.exe}  {len(data)/1048576:.2f} MB")
    ck = parse_cookie(data)
    print(f"    cookie @0x{ck['cookie_off']:X}  pkg={ck['pkg_len']}  toc={ck['toc_off']}+{ck['toc_len']}  pyver={ck['pyver']}  pylib={ck['pylib']}")
    start = archive_start(data, ck)
    entries = parse_toc(data, start, ck)
    print(f"    archive start @0x{start:X}  entries={len(entries)}")

    os.makedirs(args.out, exist_ok=True)
    manifest = []
    pyz_blob = None
    for e in entries:
        blob = payload(data, start, e)
        safe = e["name"].replace("/", "__").replace("\\", "__")
        path = os.path.join(args.out, safe)
        try:
            with open(path, "wb") as fh:
                fh.write(blob)
        except Exception as exc:
            print(f"  [!] write {safe}: {exc}")
        manifest.append({k: e[k] for k in ("name", "type", "cmplen", "uncmplen")})
        if e["type"] == "z":
            pyz_blob = blob
        if e["type"] in ("s", "m", "M"):
            # top-level scripts carry a 16 byte pyc header in some versions
            body = blob[16:] if blob[:4] in (b"\x6f\x0d\x0d\x0a", b"\xa7\x0d\x0d\x0a") else blob
            try:
                code = marshal.loads(body)
                with open(path + ".pyc", "wb") as fh:
                    fh.write(importlib_magic())
                    fh.write(b"\0" * 12)
                    marshal.dump(code, fh)
            except Exception:
                pass

    print(f"[+] extracted {len(manifest)} entries -> {args.out}")
    counts = {}
    for m in manifest:
        counts[m["type"]] = counts.get(m["type"], 0) + 1
    print("    types:", counts)

    if pyz_blob:
        mods = parse_pyz(pyz_blob, os.path.join(args.out, "_pyz"))
        print(f"[+] PYZ modules: {len(mods)}")
        for m in mods[:40]:
            print(f"    {m['name']:<45} {m['filename']}")
        with open(os.path.join(args.out, "_pyz_manifest.txt"), "w", encoding="utf-8") as fh:
            for m in mods:
                fh.write(f"{m['name']}\t{m['package']}\t{m['filename']}\n")
    else:
        print("[!] no PYZ entry")


if __name__ == "__main__":
    main()