# -*- coding: utf-8 -*-
"""
lyra_compare.py —— 跑 lyra extract（只读）并与草稿明文 JSON 逐字段对照

用法:
    python lyra_compare.py --ref local://snaptest --info <draft_info.json>
                            [--host  <host-lyra.cmd 路径>]

做的事:
  1. 依次跑 extract 的 summary / full / timeline / attribute / layout / identify 六个 scope
  2. 把 full 投影的节点树与明文 JSON 的 tracks/segments/materials 对齐
  3. 输出：单位换算核对、字段映射覆盖率、只在投影里有的字段、只在 JSON 里有的字段

不调用任何 lyra 写命令（edit / text add / apply），只跑 extract。
"""
import json, os, sys, subprocess, collections, argparse

DEFAULT_HOST = r"C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd"
SCOPES = ["summary", "full", "timeline", "attribute", "layout", "identify"]


def run_extract(host, ref, scope):
    cmd = [host, "draft", "extract", "--ref", ref, "--scope", scope]
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       shell=False)
    out = (p.stdout or "").strip()
    if not out:
        return {"_error": "no stdout", "_stderr": (p.stderr or "")[:400]}
    try:
        env = json.loads(out)
    except Exception as ex:
        return {"_error": "bad json: %s" % ex, "_raw": out[:400]}
    if env.get("err_code") not in (0, None):
        return {"_error": env.get("err_msg"), "_code": env.get("err_code")}
    jr = env["result"].get("json_result")
    return json.loads(jr) if isinstance(jr, str) else jr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True)
    ap.add_argument("--info", required=True)
    ap.add_argument("--host", default=DEFAULT_HOST)
    a = ap.parse_args()

    d = json.load(open(a.info, encoding="utf-8"))
    res = {}
    print("=" * 78)
    print("lyra extract  --ref %s" % a.ref)
    print("=" * 78)
    for sc in SCOPES:
        r = run_extract(a.host, a.ref, sc)
        res[sc] = r
        if isinstance(r, dict) and "_error" in r:
            print("  %-10s FAIL  err_code=%s  %s" % (sc, r.get("_code"), r["_error"]))
        else:
            print("  %-10s OK    节点数=%d  类型=%s" % (
                sc, len(r), dict(collections.Counter(n.get("type") for n in r))))

    full = res.get("full")
    if not isinstance(full, list):
        print("\n[fatal] full scope 不可用，无法继续对照")
        return 1
    summ = res.get("summary") if isinstance(res.get("summary"), list) else []

    print()
    print("-- 投影字段全集（full） " + "-" * 40)
    bytype = collections.defaultdict(set)
    for n in full:
        for k in (n.get("attributes") or {}):
            bytype[n["type"]].add("attributes." + k)
        if n.get("layout"):
            for k in n["layout"]:
                bytype[n["type"]].add("layout." + k)
        if n.get("timeline"):
            for k in n["timeline"]:
                bytype[n["type"]].add("timeline." + k)
    for t in sorted(bytype):
        print("  %-8s %s" % (t, " ".join(sorted(bytype[t]))))

    print()
    print("-- summary vs full " + "-" * 48)
    sids = {n["id"] for n in summ}
    cnt = collections.Counter(n["type"] for n in full if n["id"] not in sids)
    print("  summary 节点=%d full 节点=%d；full 独有: %s" % (len(summ), len(full), dict(cnt)))
    missk = collections.Counter()
    si = {n["id"]: n for n in summ}
    for n in full:
        if n["id"] in si:
            for k in set(n) - set(si[n["id"]]):
                missk[(n["type"], k)] += 1
    print("  summary 丢掉的键: %s" % dict(missk))

    # ---- 节点 <-> JSON 对齐（按 id；投影可能已重发 id，故按轨道内顺序兜底）
    jin = {}
    for ti, t in enumerate(d.get("tracks") or []):
        for si2, s in enumerate(t.get("segments") or []):
            jin[s.get("id")] = (ti, si2, t.get("type"), s)

    hit = 0
    byorder = collections.defaultdict(list)
    for n in full:
        if n["type"] in ("video", "image", "audio", "sound", "text", "subtitle", "sticker"):
            byorder[n["type"]].append(n)

    print()
    print("-- 段节点 id 对齐率 " + "-" * 43)
    for ty, nodes in byorder.items():
        same = sum(1 for n in nodes if n["id"] in jin)
        print("  type=%-8s 投影 %d 节点 / JSON 同 id 命中 %d" % (ty, len(nodes), same))
        hit += same

    print()
    print("-- 时间单位核对（投影 ms vs JSON µs，按 id 配对） " + "-" * 16)
    bad = 0
    checked = 0
    unmatched = 0
    for ty, nodes in byorder.items():
        for n in nodes:
            if n["id"] not in jin:
                unmatched += 1
                continue
            s = jin[n["id"]][3]
            tl = n.get("timeline") or {}
            tg = s.get("target_timerange") or {}
            if tl.get("start.ms") is None:
                continue
            checked += 1
            exp = round(tg.get("start", 0) / 1000)
            exp2 = round(tg.get("duration", 0) / 1000)
            if abs(tl.get("start.ms") - exp) > 1 or abs(tl.get("duration.ms", 0) - exp2) > 1:
                bad += 1
                if bad <= 5:
                    print("  MISMATCH %s %s proj(start=%s dur=%s) json(start=%sµs dur=%sµs)" % (
                        ty, n["id"][:8], tl.get("start.ms"), tl.get("duration.ms"),
                        tg.get("start"), tg.get("duration")))
    print("  按 id 配对 %d 段，偏差 >1ms 的 %d 段；无 id 落点 %d 段" % (checked, bad, unmatched))
    if unmatched:
        print("  → 投影读的是引擎当前状态，与 draft_info.json 不是同一快照"
              "（该轨被重新切分后 segment id 会换新；未被改动的轨 id 保留）")

    print()
    print("-- 只在投影里有的信息 " + "-" * 42)
    proj_only = sorted({k for t in bytype for k in bytype[t]})
    print("  %s" % " ".join(proj_only))

    print()
    print("-- 只在 JSON 里有的信息（投影无落点） " + "-" * 27)
    segkeys = set()
    for t in (d.get("tracks") or []):
        for s in (t.get("segments") or []):
            segkeys |= set(s)
    covered = set()
    for k in proj_only:
        covered.add(k.split(".", 1)[-1])
    gap = sorted(k for k in segkeys if k not in covered)
    print("  段级键 %s" % gap)
    tk = set()
    for t in (d.get("tracks") or []):
        tk |= set(t)
    print("  轨级键 %s" % sorted(tk - {"flag", "segments"}))

    print()
    print("-- 顶层键对照 " + "-" * 51)
    root = next((n for n in full if n["type"] == "draft"), {})
    print("  投影 draft 节点 attributes = %s" % json.dumps(root.get("attributes"), ensure_ascii=False))
    print("  JSON canvas_config = %s ; fps=%s ; duration=%s" % (
        json.dumps(d.get("canvas_config"), ensure_ascii=False), d.get("fps"), d.get("duration")))
    print("  投影未携带: fps / duration / color_space / config / version / platform / cover ...")
    return 0


if __name__ == "__main__":
    sys.exit(main())