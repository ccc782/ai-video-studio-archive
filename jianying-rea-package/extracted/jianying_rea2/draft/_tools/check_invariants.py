# -*- coding: utf-8 -*-
"""
check_invariants.py —— 剪映草稿数据模型硬约束检查器（只读）

用法:
    python check_invariants.py <draft.json> [<draft2.json> ...]

对每份草稿跑 19 条不变量，输出 PASS/FAIL/SKIP 与定位到具体 JSON 路径的证据。
兼容两代 schema:
    L45 = draft_info.json 明文全量（29 顶层键 / 45 张 materials 表）
    E56 = draft_content.json 引擎体（36 顶层键 / 56 张 materials 表，落盘稀疏）
"""
import json, os, sys, collections

VIDEO_TYPES = {"video", "image"}
ALL_TRACK_TYPES = {"video", "text", "audio", "effect", "filter", "sticker"}
SEG_TYPES = video_types = {"video", "image", "audio", "sound", "text", "subtitle",
                           "sticker", "effect", "filter"}


class R:
    def __init__(self, f):
        self.f = f
        self.rows = []

    def add(self, sev, rid, desc, path, detail):
        self.rows.append((sev, rid, desc, path, detail))

    def ok(self, rid, desc, detail=""):
        self.add("PASS", rid, desc, "", detail)

    def fail(self, rid, desc, path, detail):
        self.add("FAIL", rid, desc, path, detail)

    def skip(self, rid, desc, detail=""):
        self.add("SKIP", rid, desc, "", detail)


def build(mat):
    idx = {}
    for tbl, arr in (mat or {}).items():
        for m in (arr or []):
            if isinstance(m, dict) and "id" in m:
                idx.setdefault(m["id"], []).append(tbl)
    return idx


def check(d):
    r = R(d)
    mat = d.get("materials") or {}
    trs = d.get("tracks") or []
    idx = build(mat)

    # 1 画布
    c = d.get("canvas_config") or {}
    w, h = c.get("width"), c.get("height")
    if isinstance(w, int) and isinstance(h, int) and w >= 0 and h >= 0 and (w == 0) == (h == 0):
        r.ok("INV-01", "画布 width/height 成对且为整数", "canvas_config=(%s,%s) ratio=%r" % (w, h, c.get("ratio")))
    else:
        r.fail("INV-01", "画布 width/height 成对且为整数", "canvas_config", "=(%r,%r)" % (w, h))

    # 2 duration = 全轨最大 end
    allmax = 0
    for t in trs:
        for s in (t.get("segments") or []):
            tg = s.get("target_timerange") or {}
            allmax = max(allmax, tg.get("start", 0) + tg.get("duration", 0))
    dur = d.get("duration") or 0
    fps = d.get("fps") or 30
    frame = 1e6 / fps
    if abs(dur - allmax) <= frame:
        r.ok("INV-02", "draft.duration == 全轨最大 end（±1 帧）", "duration=%d allmax=%d Δ=%dµs" % (dur, allmax, dur - allmax))
    else:
        r.fail("INV-02", "draft.duration == 全轨最大 end（±1 帧）", "duration",
               "duration=%d allmax=%d Δ=%dµs (> %.0fµs)" % (dur, allmax, dur - allmax, frame))

    # 3 主轨只放 video/image
    if not trs:
        r.skip("INV-03", "主轨只允许 video/image 段", "无轨道")
    else:
        main = trs[0]
        bad = [i for i, s in enumerate(main.get("segments") or [])
               if s.get("type") not in (None,) and s.get("type") not in VIDEO_TYPES]
        if main.get("type") != "video":
            r.fail("INV-03", "主轨只允许 video/image", "tracks[0].type", "=%r" % main.get("type"))
        elif bad:
            r.fail("INV-03", "主轨只允许 video/image", "tracks[0].segments[%d].type" % bad[0], "非法段")
        else:
            r.ok("INV-03", "主轨只允许 video/image", "tracks[0].type=video, %d 段" % len(main.get("segments") or []))

    # 4 主轨连续
    if trs and trs[0].get("segments"):
        segs = trs[0]["segments"]
        cur = 0
        gaps = []
        for i, s in enumerate(segs):
            tg = s.get("target_timerange") or {}
            if tg.get("start", 0) != cur:
                gaps.append((i, tg.get("start", 0) - cur))
            cur = tg.get("start", 0) + tg.get("duration", 0)
        if gaps:
            r.fail("INV-04", "主轨 target 区间首尾相接", "tracks[0].segments[%d].target_timerange.start" % gaps[0][0],
                   "空隙/重叠 %d 处，首例 Δ=%dµs" % (len(gaps), gaps[0][1]))
        else:
            r.ok("INV-04", "主轨 target 区间首尾相接", "%d 段全部 Δ=0" % len(segs))
        if segs[0].get("target_timerange", {}).get("start", 0) == 0:
            r.ok("INV-05", "主轨首段 start == 0")
        else:
            r.fail("INV-05", "主轨首段 start == 0", "tracks[0].segments[0].target_timerange.start",
                   "=%s" % segs[0].get("target_timerange", {}).get("start"))
    else:
        r.skip("INV-04", "主轨区间连续", "空主轨")
        r.skip("INV-05", "主轨首段 start == 0", "空主轨")

    # 6 type 与 source_timerange 共存规则
    prob = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            ty = t.get("type")
            sr = s.get("source_timerange")
            if ty in ("video", "audio") and not sr:
                prob.append(("tracks[%d].segments[%d].source_timerange" % (ti, si), "%s 段缺 source_timerange" % ty))
            if ty == "text" and sr is not None:
                prob.append(("tracks[%d].segments[%d].source_timerange" % (ti, si), "text 段不应有 source_timerange"))
    if prob:
        r.fail("INV-06", "video/audio 段必须有 source_timerange，text 段必须无", prob[0][0], "%d 处；首例 %s" % (len(prob), prob[0][1]))
    else:
        r.ok("INV-06", "video/audio 段必须有 source_timerange，text 段必须无")

    # 7 source 不越素材时长
    matdur = {}
    for tbl in ("videos", "audios"):
        for m in (mat.get(tbl) or []):
            matdur[m["id"]] = m.get("duration")
    over = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            sr = s.get("source_timerange") or {}
            md = matdur.get(s.get("material_id"))
            if not sr or md is None:
                continue
            end = sr.get("start", 0) + sr.get("duration", 0)
            if end > md:
                over.append(("tracks[%d].segments[%d].source_timerange" % (ti, si),
                             "end=%d > material.duration=%d (超 %dµs)" % (end, md, end - md)))
    if over:
        r.fail("INV-07", "source.end ≤ 素材 duration", over[0][0], over[0][1])
    else:
        r.ok("INV-07", "source.end ≤ 素材 duration", "可校验 %d 段全部合规" % sum(
            1 for t in trs for s in (t.get("segments") or []) if s.get("source_timerange")))

    # 8 source.duration == target.duration × speed
    viol = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            sr = s.get("source_timerange") or {}
            tg = s.get("target_timerange") or {}
            if not sr:
                continue
            sp = s.get("speed", 1) or 1
            exp = tg.get("duration", 0) * sp
            if abs(sr.get("duration", 0) - exp) > 1:
                viol.append(("tracks[%d].segments[%d]" % (ti, si),
                             "source.dur=%s target.dur=%s speed=%s 期望=%s" % (
                                 sr.get("duration"), tg.get("duration"), sp, int(exp))))
    if viol:
        r.fail("INV-08", "source.duration == target.duration × speed", viol[0][0], "%d 处；首例 %s" % (len(viol), viol[0][1]))
    else:
        r.ok("INV-08", "source.duration == target.duration × speed")

    # 9 segment.speed 与 speeds 表一致
    spmap = {m["id"]: m.get("speed") for m in (mat.get("speeds") or [])}
    if not spmap:
        r.skip("INV-09", "segment.speed 与 materials.speeds 一致", "speeds 表为空")
    else:
        bad = []
        for ti, t in enumerate(trs):
            for si, s in enumerate(t.get("segments") or []):
                for ref in (s.get("extra_material_refs") or []):
                    if ref in spmap and spmap[ref] is not None:
                        if abs((s.get("speed", 1) or 1) - spmap[ref]) > 1e-6:
                            bad.append(("tracks[%d].segments[%d].speed" % (ti, si),
                                        "seg=%s vs speeds[%s]=%s" % (s.get("speed"), ref[:8], spmap[ref])))
        if bad:
            r.fail("INV-09", "segment.speed 与 speeds 表一致", bad[0][0], bad[0][1])
        else:
            r.ok("INV-09", "segment.speed 与 speeds 表一致", "speed 值域=%s" % sorted(set(spmap.values())))

    # 10 material_id 可解析
    bad = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            if s.get("material_id") and s["material_id"] not in idx:
                bad.append(("tracks[%d].segments[%d].material_id" % (ti, si), s["material_id"]))
    if bad:
        r.fail("INV-10", "segment.material_id 必须可解析", bad[0][0], "%d 处悬空；首例 %s" % (len(bad), bad[0][1]))
    else:
        r.ok("INV-10", "segment.material_id 必须可解析")

    # 11 extra_material_refs 可解析
    bad = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            for j, ref in enumerate(s.get("extra_material_refs") or []):
                if ref not in idx:
                    bad.append(("tracks[%d].segments[%d].extra_material_refs[%d]" % (ti, si, j), ref))
    if bad:
        r.fail("INV-11", "extra_material_refs 必须可解析", bad[0][0], "%d 处悬空" % len(bad))
    else:
        r.ok("INV-11", "extra_material_refs 必须可解析")

    # 12 表内 id 唯一（E56 稀疏态允许"同 id 全等副本"，那是未去重展开）
    dup = []
    clone_ok = []
    for tbl, arr in mat.items():
        groups = collections.defaultdict(list)
        for m in (arr or []):
            if isinstance(m, dict):
                groups[m.get("id")].append(m)
        for k, rows in groups.items():
            if len(rows) > 1:
                sig = {json.dumps(x, sort_keys=True, ensure_ascii=False) for x in rows}
                if len(sig) == 1:
                    clone_ok.append((tbl, k, len(rows)))
                else:
                    dup.append(("materials.%s" % tbl, "id=%s 出现 %d 次且内容不一致" % (k, len(rows))))
    schema = ("E56" if len(mat) >= 56 or "draft_type" in d else
              "L45" if len(mat) >= 45 else "L45-精简")
    if dup:
        r.fail("INV-12", "同表材料 id 唯一（同 id 副本须全等）", dup[0][0],
               "%s / %d 张表，%d 处不一致重复；首例 %s" % (schema, len(mat), len(dup), dup[0][1]))
    elif clone_ok:
        r.ok("INV-12", "同表材料 id 唯一（同 id 副本须全等）",
             "%s；%d 组同 id 全等副本（一个 segment 槽位一份，落盘才去重）例: %s" % (
                 schema, len(clone_ok), clone_ok[0]))
    else:
        r.ok("INV-12", "同表材料 id 唯一（同 id 副本须全等）", "%s schema, %d 张表" % (schema, len(mat)))

    # 13 text 段的 content 可解析且有 text
    ntext = 0
    bad = []
    for ti, t in enumerate(trs):
        if t.get("type") != "text":
            continue
        for si, s in enumerate(t.get("segments") or []):
            ntext += 1
            m = next((x for x in (mat.get("texts") or []) if x.get("id") == s.get("material_id")), None)
            if m is None:
                bad.append(("tracks[%d].segments[%d].material_id" % (ti, si), "找不到 materials.texts 条目"))
                continue
            ct = m.get("content")
            if not (isinstance(ct, str) and ct.lstrip().startswith("{")):
                bad.append(("materials.texts[id=%s].content" % s["material_id"][:8], "content 不是 JSON 字符串"))
                continue
            try:
                cj = json.loads(ct)
            except Exception as e:
                bad.append(("materials.texts[id=%s].content" % s["material_id"][:8], "解析失败 %s" % e)); continue
            if "text" not in cj:
                bad.append(("materials.texts[id=%s].content" % s["material_id"][:8], "缺 text 字段"))
    if ntext == 0:
        r.skip("INV-13", "文字内容在 materials.texts[].content 的 text 字段", "无文字段")
    elif bad:
        r.fail("INV-13", "文字内容在 materials.texts[].content 的 text 字段", bad[0][0], "%d 处；首例 %s" % (len(bad), bad[0][1]))
    else:
        r.ok("INV-13", "文字内容在 materials.texts[].content 的 text 字段", "%d 段全部合规" % ntext)

    # 14 text 段 speed 必须为 1（XML 层禁止 time.speed）
    bad = [("tracks[%d].segments[%d].speed" % (ti, si), s.get("speed"))
           for ti, t in enumerate(trs) if t.get("type") in ("text",)
           for si, s in enumerate(t.get("segments") or []) if (s.get("speed") or 1) != 1]
    if bad:
        r.fail("INV-14", "text 段 speed 恒为 1", bad[0][0], "=%s" % (bad[0][1],))
    else:
        r.ok("INV-14", "text 段 speed 恒为 1")

    # 15 render_index 与轨道下标 / 字幕轨 14000（E56 不落盘该派生值，整轨缺省视为未存储）
    ok = True
    detail = []
    absent = 0
    seen_any = False
    for ti, t in enumerate(trs):
        segs = t.get("segments") or []
        if not segs:
            continue
        present = [s.get("render_index") for s in segs if s.get("render_index") is not None]
        if not present:
            absent += 1
            detail.append("#%d=未写" % ti)
            continue
        seen_any = True
        ris = set(present)
        if ris == {14000}:
            detail.append("#%d=14000(字幕轨)" % ti)
        elif ris == {ti}:
            detail.append("#%d=%d" % (ti, ti))
        else:
            ok = False
            detail.append("#%d=%s(期望 %d 或 14000)" % (ti, sorted(ris), ti))
    if not seen_any:
        r.skip("INV-15", "render_index = 轨道下标，或字幕轨 14000",
               "全部轨道未写 render_index（引擎体不落该派生值）")
    elif ok:
        r.ok("INV-15", "render_index = 轨道下标，或字幕轨 14000", " ".join(detail))
    else:
        r.fail("INV-15", "render_index = 轨道下标，或字幕轨 14000",
               "tracks[*].segments[*].render_index", " ".join(detail))

    # 16 轨道类型合法
    bad = [(i, t.get("type")) for i, t in enumerate(trs) if t.get("type") not in ALL_TRACK_TYPES]
    if bad:
        r.fail("INV-16", "track.type ∈ %s" % sorted(ALL_TRACK_TYPES), "tracks[%d].type" % bad[0][0], "=%r" % bad[0][1])
    else:
        r.ok("INV-16", "track.type 合法", str(dict(collections.Counter(t.get("type") for t in trs))))

    # 17 段 id 全局唯一
    ids = [s.get("id") for t in trs for s in (t.get("segments") or [])]
    c = collections.Counter(ids)
    dupid = {k: v for k, v in c.items() if v > 1}
    if dupid:
        r.fail("INV-17", "segment.id 全局唯一", "tracks[*].segments[*].id", "%d 个重复" % len(dupid))
    else:
        r.ok("INV-17", "segment.id 全局唯一", "%d 个段 id" % len(ids))

    # 18 volume / last_nonzero_volume 关系
    bad = []
    for ti, t in enumerate(trs):
        for si, s in enumerate(t.get("segments") or []):
            v = s.get("volume")
            lv = s.get("last_nonzero_volume")
            if v == 0 and lv is not None and lv == 0:
                bad.append(("tracks[%d].segments[%d].last_nonzero_volume" % (ti, si), "volume=0 但 last_nonzero_volume 也为 0"))
            if v is not None and not (0 <= v <= 10):
                bad.append(("tracks[%d].segments[%d].volume" % (ti, si), "越界 =%s" % v))
    if bad:
        r.fail("INV-18", "volume∈[0,10] 且 volume=0 时 last_nonzero_volume≠0", bad[0][0], bad[0][1])
    else:
        r.ok("INV-18", "volume∈[0,10] 且 volume=0 时 last_nonzero_volume≠0")

    # 19 main 有且只有一条 video 轨
    nvid = sum(1 for t in trs if t.get("type") == "video")
    if nvid <= 1:
        r.ok("INV-19", "video 类型轨道最多 1 条（多轨视频走 multi 的 image/video 段）", "n=%d" % nvid)
    else:
        r.fail("INV-19", "video 类型轨道最多 1 条", "tracks[*].type", "n=%d" % nvid)

    return r


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    rc = 0
    for p in sys.argv[1:]:
        d = json.load(open(p, encoding="utf-8"))
        r = check(d)
        print("=" * 96)
        print("DRAFT: %s" % p)
        print("=" * 96)
        print("%-6s %-7s %-52s %s" % ("SEV", "ID", "不变量", "证据"))
        print("-" * 96)
        nf = 0
        for sev, rid, desc, path, detail in r.rows:
            if sev == "FAIL":
                nf += 1
            print("%-6s %-7s %-52s %s%s" % (
                sev, rid, desc[:52],
                (path + " ") if path else "", detail)[:190])
        print("-" * 96)
        print("PASS=%d FAIL=%d SKIP=%d" % (
            sum(1 for x in r.rows if x[0] == "PASS"),
            nf, sum(1 for x in r.rows if x[0] == "SKIP")))
        print()
        rc |= (1 if nf else 0)
    return rc


if __name__ == "__main__":
    sys.exit(main())