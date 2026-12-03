#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""提取任意 PE 的 ASCII/UTF-16 字符串（去重，保序）"""
import re, sys, os

pat_a = re.compile(rb"[\x20-\x7e\t]{4,}")
pat_w = re.compile(rb"(?:[\x20-\x7e\t]\x00){4,}")


def dump(path, outprefix, minlen=4):
    data = open(path, "rb").read()
    seen = set()
    a = []
    for m in pat_a.finditer(data):
        s = m.group().decode("latin-1")
        if s not in seen:
            seen.add(s)
            a.append(s)
    seen2 = set()
    w = []
    for m in pat_w.finditer(data):
        s = m.group().decode("utf-16-le", errors="ignore")
        if s not in seen2:
            seen2.add(s)
            w.append(s)
    open(outprefix + "-ascii.txt", "w", encoding="utf-8").write("\n".join(a))
    open(outprefix + "-utf16.txt", "w", encoding="utf-8").write("\n".join(w))
    print("%s: ascii=%d utf16=%d" % (path, len(a), len(w)))


if __name__ == "__main__":
    dump(sys.argv[1], sys.argv[2])