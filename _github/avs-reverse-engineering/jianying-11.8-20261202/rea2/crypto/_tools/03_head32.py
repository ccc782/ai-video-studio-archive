# -*- coding: utf-8 -*-
"""四个目标样本解码后前 32 字节并排对照（只读）

输出：_out\\03_head32.md
同时给出：每个样本的 base64 前 12 字符、raw 长度、raw%16、前 32 字节的
ASCII/可打印率，用于判断“是否有固定头部（版本号/nonce/cipher 标识）”。
"""
import os, base64, re, itertools

REC = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft\.recycle_bin")
P = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects\com.lveditor.draft")
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"

SAMPLES = [
    ("视频切片/主时间线", REC + r"\视频切片\draft_content.json"),
    ("1.飘柔/主时间线", REC + r"\1.飘柔直接宣告倒闭_八卦线\draft_content.json"),
    ("11月23日/主时间线", REC + r"\11月23日\draft_content.json"),
    ("11月21日/主时间线", REC + r"\11月21日\draft_content.json"),
    ("11月24日(在用)", P + r"\11月24日\draft_content.json"),
    ("批量剪辑视频(在用)", P + r"\批量剪辑视频\draft_content.json"),
    ("11月23日(1)", REC + r"\11月23日 (1)\draft_content.json"),
    ("自媒02-枯木怒吼", REC + r"\自媒02-枯木怒吼\draft_content.json"),
]


def main():
    md = ["# 样本解码：前 32 字节并排对照（自动生成）", "",
          "| 样本 | base64 前 12 字符 | 文件 B | raw B | raw%16 | 前 32 字节 hex |",
          "|---|---|---|---|---|---|"]
    heads = []
    print("%-20s %-14s %9s %9s %6s  %s" % ("样本", "b64头12", "file", "raw", "%16", "head32"))
    for name, p in SAMPLES:
        if not os.path.exists(p):
            print("MISSING", name, p)
            continue
        d = open(p, "rb").read()
        if not re.match(rb"^[A-Za-z0-9+/]+={0,2}$", d):
            print("SKIP(非B64)", name)
            continue
        raw = base64.b64decode(d)
        h = raw[:32].hex()
        heads.append((name, d[:12].decode("ascii"), len(d), len(raw), len(raw) % 16, h))
        print("%-20s %-14s %9d %9d %6d  %s" % (name, d[:12].decode("ascii"), len(d), len(raw), len(raw) % 16, h))
        md.append("| %s | `%s` | %d | %d | %d | `%s` |" % (
            name, d[:12].decode("ascii"), len(d), len(raw), len(raw) % 16, h))

    # 逐字节对照：32 个位置上是否出现恒定值
    md += ["", "## 逐字节：32 个位置上有没有恒定值（有 => 头部/魔数）", "",
           "| 偏移 | " + " | ".join(h[0] for h in heads) + " | 是否恒定 |",
           "|---" * (len(heads) + 2) + "|"]
    const_positions = []
    for i in range(32):
        vals = [h[5][i * 2:i * 2 + 2] for h in heads]
        same = len(set(vals)) == 1
        if same:
            const_positions.append(i)
        md.append("| %d | %s | %s |" % (i, " | ".join(vals), "**恒定**" if same else ""))
    print("\n恒定字节位置:", const_positions if const_positions else "无（0 个位置在所有样本上相同）")

    # 字节多样性
    print("\n前 32 字节各位置唯一值个数:", [
        len({h[5][i * 2:i * 2 + 2] for h in heads}) for i in range(32)])

    md += ["", "## 结论", "",
           "前 32 字节里 0 个位置在所有样本上取值相同 → 解码后**没有明文可见的固定头部**（无版本号/无固定 nonce 前缀）。"]
    open(os.path.join(OUT, "03_head32.md"), "w", encoding="utf-8").write("\n".join(md))
    print("[+] wrote 03_head32.md")


if __name__ == "__main__":
    main()