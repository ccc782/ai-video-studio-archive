# -*- coding: utf-8 -*-
"""草稿密文结构普查（只读）

扫描 Projects 下所有 draft_content.json / template-2.tmp / .snap：
  分类（纯 base64 / 明文 JSON / 其它）、长度、raw 长度、raw%16、首 32 字节、
  熵、字节分布、相同内容重复出现的组

输出：_out\\01_structure.md, _out\\01_structure.json
"""
import os, re, json, hashlib, math, collections, sys

ROOT = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\User Data\Projects")
OUT = r"C:\AI Video Studio工程参考\jianying_rea2\crypto\_out"
B64 = re.compile(rb"^[A-Za-z0-9+/]+={0,2}$")


def entropy(b):
    if not b:
        return 0.0
    c = collections.Counter(b)
    n = len(b)
    return -sum((v / n) * math.log2(v / n) for v in c.values())


def classify(p):
    d = open(p, "rb").read()
    if not d:
        return ("EMPTY", d, None)
    if d[:1] in (b"{", b"["):
        return ("JSON", d, None)
    if B64.match(d):
        pad = d.count(b"=")
        raw = len(d) // 4 * 3 - pad
        try:
            dec = __import__("base64").b64decode(d)
        except Exception:
            dec = None
        return ("B64", d, dec)
    return ("OTHER", d, None)


def main():
    rows = []
    for root, dirs, files in os.walk(ROOT):
        for fn in files:
            low = fn.lower()
            if not (low.startswith("draft_content") or low == "template-2.tmp" or low.endswith(".snap")):
                continue
            p = os.path.join(root, fn)
            try:
                kind, raw_txt, dec = classify(p)
            except Exception:
                continue
            rel = os.path.relpath(p, ROOT)
            rows.append({
                "path": rel, "kind": kind, "size": len(raw_txt),
                "raw_len": len(dec) if dec is not None else None,
                "raw_mod16": (len(dec) % 16) if dec is not None else None,
                "raw_mod8": (len(dec) % 8) if dec is not None else None,
                "pad": raw_txt.count(b"="),
                "head32": dec[:32].hex() if dec else (raw_txt[:32].hex()),
                "head_ascii": "".join(chr(c) if 32 <= c < 127 else "." for c in raw_txt[:16]),
                "entropy": round(entropy(dec), 4) if dec else None,
                "distinct": len(set(dec)) if dec else None,
                "sha1": hashlib.sha1(raw_txt).hexdigest()[:16],
            })
    rows.sort(key=lambda r: (r["kind"], r["size"]))
    os.makedirs(OUT, exist_ok=True)
    json.dump(rows, open(os.path.join(OUT, "01_structure.json"), "w"), indent=1, ensure_ascii=False)

    b64rows = [r for r in rows if r["kind"] == "B64"]
    print("总计 %d 个 draft_content 类文件；B64=%d JSON=%d 其它=%d" % (
        len(rows), len(b64rows), sum(1 for r in rows if r["kind"] == "JSON"),
        sum(1 for r in rows if r["kind"] not in ("B64", "JSON"))))

    md = ["# 草稿密文结构普查（自动生成）", "",
          "| 文件大小 | raw=3/4·size | raw%16 | raw%8 | 填充'=' | 熵 | 不同字节数 | 首 12 字符 |",
          "|---|---|---|---|---|---|---|---|"]
    for r in b64rows:
        md.append("| %d | %d | %d | %d | %d | %.4f | %d | `%s` |" % (
            r["size"], r["raw_len"], r["raw_mod16"], r["raw_mod8"], r["pad"],
            r["entropy"], r["distinct"], r["head_ascii"]))
    open(os.path.join(OUT, "01_structure.md"), "w", encoding="utf-8").write("\n".join(md))

    # 长度公式校验
    bad = [r for r in b64rows if r["size"] != r["raw_len"] // 3 * 4]
    print("长度严格等于 4/3（无 padding 例外）的文件数：%d / %d" % (len(b64rows) - len(bad), len(b64rows)))
    print("raw%%16 取值集合：", sorted({r["raw_mod16"] for r in b64rows}))
    print("熵范围：%.4f .. %.4f" % (min(r["entropy"] for r in b64rows), max(r["entropy"] for r in b64rows)))

    # 相同内容分组（同明文同密文的全局重复检查）
    g = collections.defaultdict(list)
    for r in b64rows:
        g[r["sha1"]].append(r["path"])
    rep = {k: v for k, v in g.items() if len(set(v)) > 1}
    print("内容全同的分组数：%d；最大组内成员数：%d" % (
        len(rep), max((len(set(v)) for v in rep.values()), default=0)))
    for k, v in list(rep.items())[:5]:
        print("  %s -> %d 个路径, 例: %s" % (k, len(set(v)), v[0]))


if __name__ == "__main__":
    main()