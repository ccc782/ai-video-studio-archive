"""cipher_type=2 缓存媒体解密器（已实证：单字节 XOR 0x26）。
用法: python cache_xor26.py <in.m4a> <out.m4a>
尾部明文尾记录（bdve/crpt，0x44 字节）不参与 XOR，原样保留。
"""
import sys


def decrypt_file(src, dst):
    d = open(src, "rb").read()
    # 尾部明文尾记录定位: 最后出现 b"\x00\x00\x00\x44bdve"
    tail = d.rfind(b"\x00\x00\x00\x44bdve")
    body_end = tail if tail != -1 else len(d)
    out = bytes(b ^ 0x26 for b in d[:body_end]) + d[body_end:]
    open(dst, "wb").write(out)
    return body_end, len(d) - body_end


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("usage: python cache_xor26.py <in.m4a> <out.m4a>")
        sys.exit(2)
    be, tl = decrypt_file(sys.argv[1], sys.argv[2])
    print(f"ok: xor'd {be} B, kept plaintext trailer {tl} B -> {sys.argv[2]}")