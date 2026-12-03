# -*- coding: utf-8 -*-
"""P10: 数值细节采集（volume / spacing / render_index / 素材完整性）"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
RC = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\.recycle_bin"
L = []
def w(s=""): L.append(s)

d = json.load(open(os.path.join(SCR, "draft_info.json"), encoding="utf-8"))
e = json.load(open(os.path.join(SCR, "engine", "B4903C74.load.json"), encoding="utf-8"))
bd = json.load(open(os.path.join(SCR, "engine", "snaptest_draft_info.json"), encoding="utf-8"))

w("## 视频切片 draft_info：视频段 volume / speed / render_index / visible")
for f in ("volume", "last_nonzero_volume", "speed", "render_index", "track_render_index",
          "track_attribute", "visible", "reverse", "enable_adjust", "enable_lut"):
    w("- `%s`: %s" % (f, dict(collections.Counter(s.get(f) for s in d["tracks"][0]["segments"]))))
w()
w("## 视频切片 draft_info：文字段 volume / render_index / track_render_index / source / template_scene / state")
for f in ("volume", "render_index", "track_render_index", "track_attribute", "source",
          "template_scene", "state", "is_loop", "is_placeholder", "responsive_layout"):
    vals = collections.Counter(json.dumps(s.get(f), sort_keys=True) if isinstance(s.get(f), (dict, list)) else s.get(f)
                               for s in d["tracks"][1]["segments"])
    w("- `%s`: %s" % (f, dict(list(vals.items())[:6])))
w()
w("## 文字段 render_timerange 全量")
w("- %s" % dict(collections.Counter(json.dumps(s.get("render_timerange"), sort_keys=True)
                                    for s in d["tracks"][1]["segments"])))
w()
w("## texts 表：letter_spacing / line_spacing / alignment / typesetting / font_size 分布")
for f in ("letter_spacing", "line_spacing", "alignment", "typesetting", "font_size",
          "text_color", "layer_weight", "check_flag", "background_alpha"):
    w("- `%s`: %s" % (f, dict(collections.Counter(m.get(f) for m in d["materials"]["texts"]))))
w()
w("## texts.content 解析（第一条）")
t0 = d["materials"]["texts"][0]
c = json.loads(t0["content"])
w("- content JSON 顶层键: %s" % list(c.keys()))
w("- content.text = %r" % c.get("text"))
w("- content.styles[0] 键: %s" % sorted(c["styles"][0].keys()))
w("- content.styles[0].font: %s" % json.dumps(c["styles"][0].get("font"), ensure_ascii=False))
w("- content.styles[0].range: %s size=%s" % (c["styles"][0].get("range"), c["styles"][0].get("size")))
w("- 宿主 font_size=%s font_path=%r text_color=%s" % (t0.get("font_size"), t0.get("font_path"), t0.get("text_color")))
w("- 615 条 texts 中 content 可解析 JSON 的条数: %d" % sum(
    1 for m in d["materials"]["texts"] if isinstance(m.get("content"), str) and m["content"].lstrip().startswith("{")))
w("- content 原文前 5 条 text 字段: %s" % [json.loads(m["content"])["text"][:16] for m in d["materials"]["texts"][:5]])
w()
w("## 批量剪辑视频 / 引擎体：volume 取值")
w("- draft_info 视频轨 volume: %s" % dict(collections.Counter(s.get("volume") for s in bd["tracks"][0]["segments"])))
w("- draft_info 音频轨#1 volume: %s" % dict(collections.Counter(s.get("volume") for s in bd["tracks"][1]["segments"])))
w("- draft_info 音频轨#2 volume: %s" % dict(collections.Counter(s.get("volume") for s in bd["tracks"][2]["segments"])))
w("- 引擎体 视频轨 volume: %s" % dict(collections.Counter(s.get("volume") for s in e["tracks"][0]["segments"])))
w()
w("## 批量剪辑视频 draft_info：extra_material_refs 长度与位置")
idmap = {}
for tbl, arr in bd["materials"].items():
    for m in (arr or []):
        idmap.setdefault(m.get("id"), []).append(tbl)
pos = collections.defaultdict(collections.Counter)
lens = collections.Counter()
for t in bd["tracks"]:
    for s in t["segments"]:
        rr = s.get("extra_material_refs") or []
        lens[(t["type"], len(rr))] += 1
        for i, r in enumerate(rr):
            pos[(t["type"], i)][idmap.get(r, ["<UNRESOLVED>"])[0]] += 1
for k in sorted(lens): w("- track=%s refs_len=%d : %d 段" % (k[0], k[1], lens[k]))
for k in sorted(pos): w("- track=%s refs[%d] -> %s" % (k[0], k[1], dict(pos[k])))
w()
w("## 批量剪辑视频 draft_info 与引擎体：id 级同构检查")
def idsig(x):
    outp = {}
    for t in x["tracks"]:
        outp.setdefault(t["type"], []).append([s["id"] for s in t["segments"]])
    return outp
s1, s2 = idsig(bd), idsig(e)
for ty in s1:
    a = [i for grp in s1[ty] for i in grp]
    b = [i for grp in s2.get(ty, []) for i in grp]
    w("- `%s`: draft_info %d 段 / 引擎体 %d 段 ; 完全相同=%s" % (ty, len(a), len(b), a == b))
w()
w("## 素材时长 vs source 区间越界检查（引擎体, 25+10 段）")
matdur = {m["id"]: m.get("duration") for m in e["materials"]["videos"]}
matdur.update({m["id"]: m.get("duration") for m in e["materials"]["audios"]})
bad = 0
for t in e["tracks"]:
    for s in t["segments"]:
        sr = s.get("source_timerange") or {}
        if not sr: continue
        md = matdur.get(s.get("material_id"))
        end = sr.get("start", 0) + sr.get("duration", 0)
        if md is not None and end > md:
            bad += 1
            w("- 越界: type=%s seg=%s end=%s > material.duration=%s" % (t["type"], s["id"][:8], end, md))
w("- 越界段数 = %d" % bad)
w()
w("## 视频切片 433 段 source 越界检查（素材 1911240000）")
md = d["materials"]["videos"][0]["duration"]
over = [s for s in d["tracks"][0]["segments"]
        if s["source_timerange"]["start"] + s["source_timerange"]["duration"] > md]
w("- 越界段数 = %d / 433 ; 最大 end = %d" % (len(over), max(
    s["source_timerange"]["start"] + s["source_timerange"]["duration"] for s in d["tracks"][0]["segments"])))
w()

open(os.path.join(OUT, "10_numbers.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))