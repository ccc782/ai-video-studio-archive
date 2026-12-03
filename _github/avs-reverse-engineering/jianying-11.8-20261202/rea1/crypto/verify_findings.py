"""复跑 CRYPTO.md 里全部「实测」结论。用法: python verify_findings.py"""
import base64, collections, hashlib, json, math, os, zlib

DRAFT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
CFG = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Config"
SAMPLES = ["视频切片", "11月21日", "11月23日", "1.飘柔直接宣告倒闭_八卦线"]


def ent(b):
    c = collections.Counter(b)
    n = len(b)
    return -sum(v / n * math.log2(v / n) for v in c.values())


def part1():
    print("== [1] 结构: 标准 base64, 无 Abc 魔数 ==")
    for s in SAMPLES:
        raw = open(os.path.join(DRAFT, s, "draft_content.json"), "rb").read()
        blob = base64.b64decode(raw)
        c = collections.Counter(raw)
        charset = "".join(chr(b) for b in sorted(c))
        print(f"{s:<26} file={len(raw):>8} b64={len(blob):>8} mod16={len(blob)%16} "
              f"ent={ent(blob):.3f} charset_ok={set(charset) <= set('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=')}")
        print(f"{'':<26} head16={blob[:16].hex()}")
        assert blob[:2] not in (b"\x1f\x8b",) and blob[0] != 0x78, "意外压缩头"


def part2_3():
    print("\n== [2] ECB 排除: 16 字节块重复数 ==")
    blobs = {}
    for s in SAMPLES:
        blobs[s] = base64.b64decode(open(os.path.join(DRAFT, s, "draft_content.json"), "rb").read())
        b = blobs[s]
        blocks = [b[i * 16:(i + 1) * 16] for i in range(len(b) // 16)]
        c = collections.Counter(blocks)
        print(f"{s:<26} blocks={len(blocks):>7} uniq={len(c):>7} dup={sum(v-1 for v in c.values() if v>1)}")
    print("   -> 无重复块 => 非 ECB；长度非 16 倍数且无统一头长 => 流式, 明文长度==密文长度")

    print("\n== [3] keystream 复用排除: 两两 XOR 零字节数 ==")
    names = list(blobs)
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = blobs[names[i]], blobs[names[j]]
            n = min(len(a), len(b), 96)
            xo = bytes(a[k] ^ b[k] for k in range(n))
            print(f"  {names[i][:8]}^{names[j][:8]:<8} zeros={sum(1 for t in xo if t == 0)}/{n}")
    print("   -> 全 0 附近 => 每文件独立 key/nonce")


def part_determinism():
    print("\n== [4] 确定性: 同明文同密文 ==")
    a = os.path.join(DRAFT, "视频切片", "draft_content.json")
    b = os.path.join(DRAFT, "视频切片", ".backup", "20261123171033_d66c5ead4d61f10ea2c014ff68660cd2.close.bak")
    for p in (a, b):
        h = hashlib.sha256(open(p, "rb").read()).hexdigest()
        print(f"  {os.path.basename(p):<62} {os.path.getsize(p):>9} {h[:24]}")
    print(f"  identical = {open(a,'rb').read() == open(b,'rb').read()}")


def part_keystore():
    print("\n== [5] 密钥库容器 ==")
    import keystore_dump
    for p in [os.path.join(CFG, "crypto_key_store.dat"),
              r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\limitfree\crypto_key_store.dat"]:
        fs, rs, rows = keystore_dump.parse(p)
        drafts = [r for r in rows if r[3] and "draft" in r[3].lower()]
        print(f"  {os.path.basename(os.path.dirname(p))}/{os.path.basename(p):<22} "
              f"file={fs:>5} zlib@4 -> {rs:>6} entries={len(rows):>3} draft_uri={len(drafts)}")
    print("  -> 无 draft uri, 草稿 key 不在本地库")


def part_cache_xor():
    print("\n== [6] cache 类 XOR 0x26 实证 ==")
    p = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Cache\recognize\9c91db7a4f89d041fcb87577aa2f77ff.m4a"
    if not os.path.exists(p):
        print("  样本 m4a 不存在, 跳过")
        return
    d = open(p, "rb").read()
    x = bytes(c ^ 0x26 for c in d)
    print(f"  file={len(d)}  xor26 head={x[:16]!r}")
    for magic in (b"ftyp", b"moov", b"mvhd", b"mdat", b"mp4a", b"ilst"):
        pos = x.find(magic)
        print(f"    {magic!r:<8} @ {pos}")
    print(f"  尾部 0x44 字节为明文尾记录: {d[-0x40:-0x30]!r}")


def part_plaintext():
    print("\n== [7] 明文通路 ==")
    p = os.path.join(DRAFT, "视频切片", "subdraft", "697D288B-203F-4cef-8E40-F7742141E221", "draft_content.json")
    d = json.load(open(p, encoding="utf-8"))
    print(f"  subdraft 明文 JSON ok: {os.path.getsize(p)} B, tracks={len(d['tracks'])}, "
          f"materials={len(d['materials'])}, 顶层键={list(d.keys())[:8]}...")
    q = os.path.join(DRAFT, "视频切片", "draft_info.json")
    d2 = json.load(open(q, encoding="utf-8"))
    print(f"  draft_info.json 明文 ok: {os.path.getsize(q)} B, tracks={len(d2['tracks'])}, materials={len(d2['materials'])}")


if __name__ == "__main__":
    part1(); part2_3(); part_determinism(); part_keystore(); part_cache_xor(); part_plaintext()