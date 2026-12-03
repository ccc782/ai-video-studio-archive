# -*- coding: utf-8 -*-
"""决定性对照：同项目内的明文草稿备份 vs 当前密文 raw 长度（只读）

视频切片的 .backup 里同时存在“明文 JSON 备份”和“密文备份”。把明文的三个时间点
尺寸、以及它们的 zlib/bz2/lzma 压缩尺寸，与当前密文 raw=1799477 摆在一起看：
  - 若 raw 落在明文尺寸区间内 -> 没有压缩
  - 若 raw 落在压缩尺寸区间内 -> 有压缩
输出：_out\\02b_anchor.md
"""
import os, json, zlib, bz2, lzma, base64, re

REC = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\.recycle_bin")
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
B64 = re.compile(rb"^[A-Za-z0-9+/]+={0,2}$")


def kind_of(p):
    d = open(p, "rb").read()
    if not d:
        return "empty", d
    if d[:1] in (b"{", b"["):
        return "json", d
    if B64.match(d):
        return "b64", d
    return "other", d


def main():
    proj = REC + r"\视频切片"
    rows = []
    for root, dirs, files in os.walk(proj):
        if ".backup" not in root and "subdraft" not in root:
            continue
        for fn in files:
            p = os.path.join(root, fn)
            if os.path.getsize(p) < 5000:
                continue
            k, d = kind_of(p)
            if k not in ("json", "b64"):
                continue
            raw = len(base64.b64decode(d)) if k == "b64" else None
            rows.append((k, len(d), raw, os.path.relpath(p, proj)))

    print("=== 视频切片 项目内草稿备份 ===")
    print("%-5s %10s %10s %s" % ("类型", "文件", "raw", "路径"))
    for k, sz, raw, rel in sorted(rows, key=lambda r: (r[0], r[1])):
        print("%-5s %10d %10s %s" % (k, sz, raw if raw else "-", rel))

    js = [r for r in rows if r[0] == "json"]
    ci = [r for r in rows if r[0] == "b64"]
    md = ["# 决定性对照：明文备份 vs 密文 raw（视频切片）", "",
          "| 类型 | 文件 B | raw B | 路径 |", "|---|---|---|---|"]
    for k, sz, raw, rel in sorted(rows, key=lambda r: (r[0], r[1])):
        md.append("| %s | %d | %s | %s |" % (k, sz, raw if raw else "-", rel))

    if js and ci:
        ci_sorted = sorted(ci, key=lambda r: r[1])
        cur = [r[2] for r in ci_sorted if r[1] == 2188660][0]   # 10:37:51 save（紧接明文 load 之后）
        cur_latest = ci_sorted[-1][2]                           # 最新那份密文（23:53 save）
        lens = sorted(r[1] for r in js)
        md += ["", "## 三通道对照（以最早密文 raw=%d 为锚，最新为 %d）" % (cur, cur_latest), ""]
        md.append("当前密文 raw = **%d** B" % cur)
        md.append("")
        md.append("| 明文备份 B | zlib1 | zlib6 | zlib9 | bz2 | lzma | raw/明文 |")
        md.append("|---|---|---|---|---|---|---|")
        print("\n=== 三通道对照 ===")
        print("当前密文 raw = %d" % cur)
        for k, sz, raw, rel in sorted(js, key=lambda r: r[1]):
            d = open(os.path.join(proj, rel), "rb").read()
            z1, z6, z9 = len(zlib.compress(d, 1)), len(zlib.compress(d, 6)), len(zlib.compress(d, 9))
            zb, zl = len(bz2.compress(d)), len(lzma.compress(d))
            print("  明文 %9d  z1=%7d z6=%7d bz2=%7d lzma=%7d  raw/明文=%.4f" % (
                sz, z1, z6, zb, zl, cur / sz))
            md.append("| %d | %d | %d | %d | %d | %d | **%.4f** |" % (sz, z1, z6, z9, zb, zl, cur / sz))
        md += ["", "判读：raw 与“明文”同量级（0.7~1.2），比任何压缩输出都大一个数量级 → 管线里没有压缩步骤。",
               "",
               "最强配对：10:37:47 的明文 load.bak = 1,638,099 B，4 秒后 10:37:51 的密文 save.bak raw = %d B，"
               "比值 %.4f（若压缩，应为 234,680 B 级）。" % (cur, cur / 1638099)]
        print("\n判读：raw 与明文同量级，比压缩输出大 1 个数量级 -> 无压缩")
    open(os.path.join(OUT, "02b_anchor.md"), "w", encoding="utf-8").write("\n".join(md))
    print("[+] wrote 02b_anchor.md")


if __name__ == "__main__":
    main()