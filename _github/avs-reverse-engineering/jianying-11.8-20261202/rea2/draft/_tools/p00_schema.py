# -*- coding: utf-8 -*-
"""P00: dump top-level schema of draft_info.json / draft_content.json"""
import json, sys, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch")
OUT = os.path.join(SCR, "out")
os.makedirs(OUT, exist_ok=True)

def load(p):
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)

def tname(v):
    if isinstance(v, bool): return "bool"
    if isinstance(v, int): return "int"
    if isinstance(v, float): return "float"
    if isinstance(v, str): return "str"
    if isinstance(v, list): return "list"
    if isinstance(v, dict): return "dict"
    if v is None: return "null"
    return type(v).__name__

def summarize(v, depth=0):
    t = tname(v)
    if t == "list":
        if not v: return "list[0]"
        elem = summarize(v[0], depth+1)
        return "list[%d]<%s>" % (len(v), elem)
    if t == "dict":
        return "dict{%s}" % ",".join(v.keys())
    return "%s=%r" % (t, v) if t in ("str","int","float","bool") else t

def walk(d, path, acc, depth=0, maxdepth=3):
    if isinstance(d, dict):
        for k, v in d.items():
            p = path + "." + k if path else k
            acc.append((p, summarize(v)))
            if depth < maxdepth and isinstance(v, (dict, list)):
                walk(v, p, acc, depth+1, maxdepth)
    elif isinstance(d, list) and d:
        walk(d[0], path + "[0]", acc, depth+1, maxdepth)

def dump(name, path):
    d = load(path)
    lines = ["="*80, "%s  (%s)" % (name, path), "size=%d bytes" % os.path.getsize(path), "="*80]
    acc = []
    walk(d, "", acc)
    for p, s in acc:
        lines.append("%-70s %s" % (p, s))
    txt = "\n".join(lines)
    with open(os.path.join(OUT, "schema_%s.txt" % name), "w", encoding="utf-8") as f:
        f.write(txt)
    print(txt[:200])
    print("... total %d lines -> %s" % (len(acc), name))

for nm, fn in [("draft_info", "draft_info.json"), ("draft_content", "draft_content.json")]:
    dump(nm, os.path.join(SCR, fn))