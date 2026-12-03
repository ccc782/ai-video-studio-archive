# -*- coding: utf-8 -*-
"""P13: 全库扫（所有明文 draft_info.json）—— 轨道类型/flag/attribute/render_index 分布"""
import json, os, glob, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
ROOT = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"
L = []
def w(s=""): L.append(s)

files = []
for dp, dn, fn in os.walk(ROOT):
    if "旧稿归档" in dp:
        continue
    for f in fn:
        if f == "draft_info.json":
            p = os.path.join(dp, f)
            try:
                if open(p, "rb").read(1) != b"{":
                    continue
            except Exception:
                continue
            files.append(p)
files.sort()
w("# 明文 draft_info.json 全库扫描：%d 份" % len(files))
w()

ty = collections.Counter(); fg = collections.Counter(); at = collections.Counter()
seq = collections.Counter()
ri = collections.Counter()
tracksig = collections.Counter()
for p in files:
    try:
        d = json.load(open(p, encoding="utf-8"))
    except Exception as ex:
        w("- 解析失败 %s: %s" % (p, ex)); continue
    trs = d.get("tracks") or []
    sig = tuple(t.get("type") for t in trs)
    tracksig[sig] += 1
    for t in trs:
        ty[t.get("type")] += 1
        fg[t.get("flag")] += 1
        at[t.get("attribute")] += 1
        for s in t.get("segments") or []:
            ri[(t.get("type"), s.get("render_index"), s.get("track_render_index"))] += 1

w("## 轨道类型分布（全库 %d 条轨道）" % sum(ty.values()))
for k, v in ty.most_common():
    w("- `%s`: %d" % (k, v))
w()
w("## track.flag 取值分布: %s" % dict(fg))
w("## track.attribute 取值分布: %s" % dict(at))
w()
w("## 每份草稿的轨道类型序列（前 20 种）")
for sig, c in tracksig.most_common(20):
    w("- `%s` × %d" % (" + ".join(str(x) for x in sig), c))
w()
w("## (track.type, render_index, track_render_index) 组合分布")
for k, c in sorted(ri.items(), key=lambda x: -x[1])[:25]:
    w("- %s : %d 段" % (k, c))
w()

w("## 各草稿 duration 与主轨 target 求和 一致性")
w("| 草稿 | duration | 主轨求和 | 差 | 主轨段数 | 是否连续 |")
w("|---|---:|---:|---:|---:|---|")
for p in files:
    d = json.load(open(p, encoding="utf-8"))
    trs = d.get("tracks") or []
    mv = next((t for t in trs if t.get("type") == "video"), None)
    nm = os.path.basename(os.path.dirname(p))
    if not mv or not mv.get("segments"):
        w("| %s | %s | - | - | 0 | - |" % (nm, d.get("duration"))); continue
    segs = mv["segments"]
    tot = sum((s.get("target_timerange") or {}).get("duration", 0) for s in segs)
    st = sorted(((s.get("target_timerange") or {}).get("start", 0),
                 (s.get("target_timerange") or {}).get("duration", 0)) for s in segs)
    cont = True; cur = 0
    for a, b in st:
        if a != cur: cont = False
        cur = a + b
    w("| %s | %s | %d | %d | %d | %s |" % (
        nm, d.get("duration"), tot, (d.get("duration") or 0) - tot, len(segs), cont))
w()

w("## 各草稿：videos 表条数 vs 视频段数（去重证据）")
w("| 草稿 | videos 条数 | 视频段数 | 段/材料 | texts | 文字段 |")
w("|---|---:|---:|---:|---:|---:|")
for p in files:
    d = json.load(open(p, encoding="utf-8"))
    mat = d.get("materials") or {}
    trs = d.get("tracks") or []
    mv = next((t for t in trs if t.get("type") == "video"), None)
    mt = next((t for t in trs if t.get("type") == "text"), None)
    nv = len(mat.get("videos") or []); sv = len(mv["segments"]) if mv else 0
    nt = len(mat.get("texts") or []); stx = len(mt["segments"]) if mt else 0
    w("| %s | %d | %d | %.1f | %d | %d |" % (
        os.path.basename(os.path.dirname(p)), nv, sv, (sv / nv if nv else 0), nt, stx))
w()

open(os.path.join(OUT, "13_sweep.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))