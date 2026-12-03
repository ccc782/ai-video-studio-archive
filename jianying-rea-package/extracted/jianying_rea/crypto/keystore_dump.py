"""解析 crypto_key_store.dat 容器：4 字节前缀 + zlib(deflate) + 自定义 TLV（cipher_key/cipher_type/uri）。
用法: python keystore_dump.py [path]
"""
import re, sys, zlib

DEF = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config\crypto_key_store.dat"
# 条目 = \x03<hex序号>\x00 + 4 字节长度 + \x05cipher_key\x00，随后紧跟 \x10\x00\x00\x00\x00 + 16 字节 key
ENT = re.compile(rb"\x03([0-9a-f]{1,2})\x00.{4}\x05cipher_key\x00", re.S)
KEY = re.compile(rb"\x10\x00\x00\x00\x00(.{16})", re.S)
TYP = re.compile(rb"cipher_type\x00\x01\x00\x00\x00(.)", re.S)
URI = re.compile(rb"uri\x00(.{4})([^\x00]*)", re.S)


def parse(path=DEF):
    d = open(path, "rb").read()
    raw = zlib.decompress(d[4:])
    rows = []
    for m in ENT.finditer(raw):
        body = raw[m.end(): m.end() + 200]
        km, tm, um = KEY.match(body), TYP.search(body), URI.search(body)
        rows.append((m.group(1).decode(),
                     km.group(1).hex() if km else None,
                     tm.group(1)[0] if tm else None,
                     um.group(2).decode("latin1") if um else None))
    return len(d), len(raw), rows


if __name__ == "__main__":
    p = sys.argv[1] if len(sys.argv) > 1 else DEF
    fs, rs, rows = parse(p)
    print(f"{p}\n  文件={fs} B  zlib(offset 4) 解出={rs} B  条目={len(rows)}")
    for idx, key, typ, uri in rows:
        print(f"  {idx:>3} type={typ} key={key}  {uri}")
    hit = [r for r in rows if r[3] and "draft" in r[3].lower()]
    print(f"  含 'draft' 的 uri: {len(hit)} 条")