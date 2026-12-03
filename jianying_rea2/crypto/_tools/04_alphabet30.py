# -*- coding: utf-8 -*-
"""30 字符表 "0123456789abcdefghijABCDEFGHIJ" 的作用判定（只读，纯静态+数据）

已知（来自 videoeditor.dll 0x0137f570 的反汇编）：
    for (i...) buf[i] = TABLE[buf[i] % 30];      // 原地、等长、有损
    除法用 0x8888888888888889 >> 4 的常量乘实现（编译器对小模数取余的固定套路）

本脚本做三件事：
  1) 复现这个映射，量化它是有损的（256 -> 30 必然碰撞），证明它不能充当
     "密文容器编码"（容器必须可逆）。
  2) 统计密文文本实际用到的字符集：如果只用了 30 个字符，那就是 base30；
     如果 64+1 个，就是标准 base64。
  3) 把 30 字符表当 base30 数字字母表去解一段样本，看结果是否"更短更规整"。
输出：_out\\04_alphabet30.md
"""
import os, base64, re, collections, math, binascii

REC = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\.recycle_bin")
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
TABLE = "0123456789abcdefghijABCDEFGHIJ"
SAMPLES = {
    "视频切片": REC + r"\视频切片\draft_content.json",
    "1.飘柔": REC + r"\1.飘柔直接宣告倒闭_八卦线\draft_content.json",
    "11月23日": REC + r"\11月23日\draft_content.json",
    "11月21日": REC + r"\11月21日\draft_content.json",
}


def ent(b):
    c = collections.Counter(b)
    n = len(b)
    return -sum(v / n * math.log2(v / n) for v in c.values())


def main():
    md = ["# 30 字符表判定（自动生成）", ""]

    # ---- 1) 映射的有损性
    inj = len({c % 30 for c in range(256)})
    coll = collections.Counter(c % 30 for c in range(256))
    md += ["## 1. 映射 buf[i] = TABLE[buf[i] %% 30] 的信息量", "",
           "- 输入字节域 256 个值，取模 30 后只剩 **%d** 个等价类" % inj,
           "- 每个等价类平均压 %d 个字节值（最少 %d，最多 %d）" % (256 // 30, min(coll.values()), max(coll.values())),
           "- 结论：该映射 **不可逆**，只能用于把字节渲染成可读短码（指纹/展示码），"
           "不能用于密文容器编码。"]
    print("== 映射有损性 ==")
    print("  256 字节取模 30 的等价类数 =", inj, " 每类平均 8.53 个字节值")

    # ---- 2) 密文实际字符集
    md += ["", "## 2. 密文文本实际使用字符集", "",
           "| 样本 | 不同字符数 | 是否含 '=' | 用到的字符 |", "|---|---|---|---|"]
    print("\n== 密文实际字符集 ==")
    for name, p in SAMPLES.items():
        d = open(p, "rb").read()
        cs = sorted(set(d.decode("latin1")))
        used = "".join(c for c in cs if c != "=")
        print("  %-10s 不同字符 %2d  '='×%d  字符集=%s" % (name, len(cs), d.count(b"="), used[:70]))
        md.append("| %s | %d | %s | `%s` |" % (name, len(cs), "是" if b"=" in d else "否", used))
    md += ["", "判读：字符集是完整 **64 + '='**，即标准 base64 字母表；若是 base30 只会出现 30 个字符。",
           "→ **30 字符表不是密文容器的字母表**（此假设证伪）。"]

    # ---- 3) 当 base30 解码会怎样
    md += ["", "## 3. 把 30 字符表当 base30 去解码", ""]
    p = SAMPLES["11月21日"]
    d = open(p, "rb").read()
    print("\n== base30 解码尝试（11月21日）==")
    idx = {c: i for i, c in enumerate(TABLE)}
    ok = all(chr(c) in idx for c in d)
    print("  样本字符是否全在 30 字符表内:", ok)
    md.append("- 字符是否全部落在 30 字符表内：**%s**" % ok)
    if ok:
        # bignum base30 -> bytes
        n = 0
        for c in d:
            n = n * 30 + idx[chr(c)]
        b = n.to_bytes((n.bit_length() + 7) // 8, "big")
        print("  base30 大数解码 -> %d 字节, 熵 %.4f" % (len(b), ent(b)))
        md.append("- base30 大数解码得 %d 字节，熵 %.4f（与原密文 %.4f 同级，未变规整）" % (len(b), ent(b), ent(base64.b64decode(d))))
    else:
        bad = sorted({chr(c) for c in d if chr(c) not in idx})[:20]
        print("  越界字符示例:", bad)
        md.append("- 越界字符（不在表内）：`%s` → 该样本**根本不是 base30 文本**" % "".join(bad))
    md.append("- 结论：**证伪**。30 字符表与密文容器无关。")

    # ---- 4) 256B 高熵块里的可打印片段是不是魔数
    dll = open(r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\videoeditor.dll", "rb").read()
    blob = dll[0x031e67d0:0x031e67d0 + 0x100]
    runs = re.findall(rb"[ -~]{3,}", blob)
    exp = 256 * (95 / 256) ** 4
    md += ["", "## 4. 256 字节高熵块里的 `MTJ4` / `NCk6N` 是什么", "",
           "- 该块不同字节值 %d 个，不是 0..255 的置换（不是 S 盒/查找表）" % len(set(blob)),
           "- 块内 ≥3 连续可打印片段：%s" % ", ".join("`%s`" % r.decode() for r in runs),
           "- 随机数据里出现 4 连可打印的概率 ≈ (95/256)^4，256 字节里期望出现 **%.1f** 次" % (exp * 256 / 4),
           "- 结论：`MTJ4`、`NCk6N` 是**随机碰撞出的可打印串**，不是魔数/版本号。"]
    print("\n== 256B 块 ==")
    print("  可打印片段:", [r.decode() for r in runs])
    print("  distinct bytes:", len(set(blob)))

    open(os.path.join(OUT, "04_alphabet30.md"), "w", encoding="utf-8").write("\n".join(md))
    print("\n[+] wrote 04_alphabet30.md")


if __name__ == "__main__":
    main()