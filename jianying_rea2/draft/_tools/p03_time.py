# -*- coding: utf-8 -*-
"""P03: time model on draft_info.json"""
import json, os, collections

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR = os.path.join(BASE, "_scratch"); OUT = os.path.join(SCR, "out")
d = json.load(open(os.path.join(SCR, "draft_info.json"), "r", encoding="utf-8"))
vt, tt = d["tracks"][0], d["tracks"][1]
vsegs, tsegs = vt["segments"], tt["segments"]
L = []
def w(s=""): L.append(s)

w("## 1. draft.duration 与各轨 target 求和")
w("- draft.duration = %d µs = %.6f s" % (d["duration"], d["duration"]/1e6))
for nm, tr in [("video", vt), ("text", tt)]:
    s = sum(x["target_timerange"]["duration"] for x in tr["segments"])
    st = [x["target_timerange"]["start"] for x in tr["segments"]]
    w("- %s 轨: target.duration 求和 = %d µs = %.6f s ; 段数=%d ; first.start=%d last.start=%d" % (
        nm, s, s/1e6, len(tr["segments"]), min(st), max(st)))
vs = sum(x["target_timerange"]["duration"] for x in vsegs)
w("- video 轨求和 - draft.duration = %d µs" % (vs - d["duration"]))
w()

w("## 2. 主轨连续性 / 有无空隙、重叠")
w("| # | seg.id(前8) | start | end | duration | gap_vs_prev |")
w("|---:|---|---:|---:|---:|---:|")
prev_end = None
gaps = collections.Counter()
for i, s in enumerate(vsegs[:12]):
    tr_ = s["target_timerange"]; st, du = tr_["start"], tr_["duration"]
    gap = "" if prev_end is None else str(st - prev_end)
    w("| %d | `%s` | %d | %d | %d | %s |" % (i, s["id"][:8], st, st+du, du, gap))
    prev_end = st + du
for s in vsegs:
    tr_ = s["target_timerange"]
    if prev_end is not None:
        gaps[tr_["start"] - prev_end] += 1
    prev_end = tr_["start"] + tr_["duration"]
w()
w("- 相邻段 start - 前段 end 的分布: %s" % dict(sorted(gaps.items())))
w("- 首段 start=%d, 末段 end=%d" % (
    vsegs[0]["target_timerange"]["start"],
    vsegs[-1]["target_timerange"]["start"] + vsegs[-1]["target_timerange"]["duration"]))
w()

w("## 3. source_timerange <-> target_timerange 关系（speed=1 全量）")
bad = 0; rows = []
for s in vsegs:
    sr, tg = s["source_timerange"], s["target_timerange"]
    if sr["duration"] != tg["duration"] * s["speed"]:
        bad += 1
w("- 违反 source.duration == target.duration * speed 的段数: %d / %d" % (bad, len(vsegs)))
srcsum = sum(s["source_timerange"]["duration"] for s in vsegs)
w("- source.duration 求和 = %d µs = %.6f s ; 素材总时长 = %d µs = %.6f s" % (
    srcsum, srcsum/1e6, d["materials"]["videos"][0]["duration"], d["materials"]["videos"][0]["duration"]/1e6))
w("- source 段是否首尾相接覆盖全素材（检查 start 递增、无重叠）:")
cur = 0; ov = 0; gp = 0
srcs = sorted(vsegs, key=lambda s: s["source_timerange"]["start"])
for s in srcs:
    st = s["source_timerange"]["start"]
    if st < cur: ov += 1
    if st > cur: gp += 1
    cur = st + s["source_timerange"]["duration"]
w("  - 重叠=%d 空隙=%d 覆盖终点=%d" % (ov, gp, cur))
w()

w("## 4. 文字轨时间结构")
w("| # | start | end | duration | source.start | source.duration | render_timerange |")
w("|---:|---:|---:|---:|---:|---:|---|")
w("- source_timerange 为 null 的文字段数: %d / %d" % (
    sum(1 for s in tsegs if s["source_timerange"] is None), len(tsegs)))
w("- source_timerange 为 null 的视频段数: %d / %d" % (
    sum(1 for s in vsegs if s["source_timerange"] is None), len(vsegs)))
for i, s in enumerate(tsegs[:8]):
    tg, sr = s["target_timerange"], s["source_timerange"]
    w("| %d | %d | %d | %d | %s | %s | %s |" % (i, tg["start"], tg["start"]+tg["duration"],
        tg["duration"], sr and sr["start"], sr and sr["duration"], json.dumps(s.get("render_timerange"))))
w()
tsum = sum(s["target_timerange"]["duration"] for s in tsegs)
w("- 文字轨 target.duration 求和 = %d µs = %.6f s（轨道内片段可并存，不是串行时长）" % (tsum, tsum/1e6))
w("- 文字轨最大 end = %d µs" % max(s["target_timerange"]["start"]+s["target_timerange"]["duration"] for s in tsegs))
w()
w("## 5. 文字段 source_timerange / speed 统计")
w("- source_timerange 取值种类: %s" % collections.Counter(
    json.dumps(s["source_timerange"], sort_keys=True) for s in tsegs))
w("- speed 取值种类: %s" % collections.Counter(s["speed"] for s in tsegs))
w("- render_timerange 非 null 数: %d" % sum(1 for s in tsegs if s.get("render_timerange")))
w()
w("## 6. clip / uniform_scale / transform 样本")
w("```json"); w(json.dumps(vsegs[0]["clip"], ensure_ascii=False)); w("```")
w("```json"); w(json.dumps(vsegs[0]["uniform_scale"], ensure_ascii=False)); w("```")
w("- video seg 有 `clip.alpha/scale/...`；text seg clip: ")
w("```json"); w(json.dumps(tsegs[0]["clip"], ensure_ascii=False)); w("```")
w("- text seg source: %s" % json.dumps(tsegs[0]["source"], ensure_ascii=False)[:200])
w()
w("## 7. 完整首段 video segment")
w("```json"); w(json.dumps(vsegs[0], ensure_ascii=False, indent=1)); w("```")
w()

open(os.path.join(OUT, "03_time.txt"), "w", encoding="utf-8").write("\n".join(L))
print("\n".join(L))