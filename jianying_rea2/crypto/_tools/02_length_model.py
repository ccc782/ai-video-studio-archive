# -*- coding: utf-8 -*-
"""压缩与否的定量判定（只读）

思路：
  密文 = base64( X )，X 的长度 = raw。若管线里没有压缩，则 raw == 明文 JSON 字节数；
  若有压缩，则 raw == 压缩后长度，文件大小 = 4/3*压缩长度。
  于是拿"同项目里已知的明文 JSON"作锚点，比较：
      r = raw / len(plaintext_json)
      r ≈ 1      -> 没有压缩
      r ≈ 0.05~0.15 -> zlib/lzma 级压缩
  同时打印各明文 JSON 的真实压缩率（zlib 1/6/9, bz2, lzma）作为对照。

输出：_out\\02_length_model.md
"""
import os, json, zlib, bz2, lzma, base64, re, glob

REC = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\.recycle_bin")
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
B64 = re.compile(rb"^[A-Za-z0-9+/]+={0,2}$")


def cipher_raw_len(path):
    d = open(path, "rb").read()
    if not B64.match(d):
        return None, None
    return len(base64.b64decode(d)), len(d)


def sizes(p):
    d = open(p, "rb").read()
    return len(d), len(zlib.compress(d, 6)), len(bz2.compress(d)), len(lzma.compress(d)), len(zlib.compress(d, 1))


def main():
    S = {
        # 样本名        密文文件,                                                     明文锚点（同项目）
        "视频切片": (REC + r"\视频切片\draft_content.json",
                 REC + r"\视频切片\draft_info.json"),
        "视频切片/subdraft A": (REC + r"\视频切片\draft_content.json",
                            REC + r"\视频切片\subdraft\697D288B-203F-4cef-8E40-F7742141E221\draft_content.json"),
        "1.飘柔": (REC + r"\1.飘柔直接宣告倒闭_八卦线\draft_content.json",
                 REC + r"\1.飘柔直接宣告倒闭_八卦线\draft_info.json"),
        "批量剪辑视频": (os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_content.json"),
                   os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\subdraft\67B91FB8-1EF8-4e8c-A4DB-13CF7EBC3A87\draft_content.json")),
        "11月23日": (REC + r"\11月23日\draft_content.json",
                  REC + r"\11月23日\subdraft\6D0F2D76-E0B9-4f55-B011-687B1104D41E\draft_content.json"),
        "11月21日": (REC + r"\11月21日\draft_content.json", None),
    }
    md = ["# 长度模型：先压缩还是不压缩（自动生成）", "",
          "| 样本 | 密文文件 B | base64→raw B | 明文锚点 B | 明文是否 JSON | raw/明文 | 明文 zlib6 | 若压缩则文件应为 B | 实际/应为 |",
          "|---|---|---|---|---|---|---|---|---|"]
    print("%-22s %10s %10s %12s %8s %10s %10s" % ("样本", "file", "raw", "anchor", "json", "raw/anchor", "zlib6"))
    verdict = []
    for name, (cf, pf) in S.items():
        raw, flen = cipher_raw_len(cf)
        if pf and os.path.exists(pf):
            alen, z6, zb, zl, z1 = sizes(pf)
            isjson = open(pf, "rb").read(1) in (b"{", b"[")
            ratio = raw / alen
            expect_file_if_compressed = (z6 + 2) // 3 * 4
            print("%-22s %10d %10d %12d %8s %10.4f  z6=%d" % (
                name, flen, raw, alen, isjson, ratio, z6))
            md.append("| %s | %d | %d | %d | %s | **%.4f** | %d | %d | **%.2f×** |" % (
                name, flen, raw, alen, "是" if isjson else "否", ratio, z6,
                expect_file_if_compressed, flen / expect_file_if_compressed))
            verdict.append((name, ratio))
        else:
            print("%-22s %10d %10d %12s" % (name, flen, raw, "-"))
            md.append("| %s | %d | %d | - | - | - | - | - | - |" % (name, flen, raw))

    md += ["", "## 结论", ""]
    print("\n=== 判读 ===")
    for n, r in verdict:
        tag = "无压缩" if 0.5 < r < 2.0 else ("压缩" if r < 0.3 else "不确定")
        print("  %-22s raw/plaintext = %.4f -> %s" % (n, r, tag))
        md.append("- %s: raw/明文 = %.4f → %s" % (n, r, tag))

    # 全局反查：是否存在明文文件长度恰好等于某密文 raw 长度（完美配对）
    print("\n=== 完美配对搜索（全 Projects 树） ===")
    proot = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects")
    ciph = {}
    plain = {}
    for root, dirs, files in os.walk(proot):
        for fn in files:
            p = os.path.join(root, fn)
            try:
                sz = os.path.getsize(p)
                h = open(p, "rb").read(1)
            except Exception:
                continue
            if sz == 0 or sz > 40_000_000:
                continue
            if h in (b"{", b"["):
                plain.setdefault(sz, []).append(p)
            elif B64.match(open(p, "rb").read(64) or b"x"):
                try:
                    raw = len(base64.b64decode(open(p, "rb").read()))
                except Exception:
                    continue
                ciph.setdefault(raw, []).append(p)
    hits = set(ciph) & set(plain)
    print("密文 raw 长度集合大小 %d，明文长度集合大小 %d，交集 %d" % (len(ciph), len(plain), len(hits)))
    for h in sorted(hits):
        print("  raw=%d  密文例:%s  明文例:%s" % (h, ciph[h][0][-60:], plain[h][0][-60:]))
    open(os.path.join(OUT, "02_length_model.md"), "w", encoding="utf-8").write("\n".join(md))
    print("\n[+] wrote 02_length_model.md")


if __name__ == "__main__":
    main()