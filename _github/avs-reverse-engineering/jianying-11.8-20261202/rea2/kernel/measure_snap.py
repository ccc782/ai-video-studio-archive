#!/usr/bin/env python3
"""吸附阈值测量：读草稿，报告每个副轨段相对最近"主轨切点"的偏移。

用法：
  python measure_snap.py <草稿名> [--ref-dir <projects目录>]

原理：
  副轨段被拖动后，如果落在某个主轨切点的 ±N µs 内，就是"吸上了"；
  偏移为 0 说明精确吸附，偏移非 0 说明没吸（或吸到了别的点）。
  连续拖几次（不同像素距离）即可二分出阈值。
"""
import json, os, sys, glob

BASE = r"C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft"


def load(name):
    d = os.path.join(BASE, name)
    f = os.path.join(d, 'draft_info.json')
    if os.path.exists(f):
        return json.load(open(f, encoding='utf-8'))
    # 退回到 lyra extract 的产出（如果调用方已生成）
    for cand in ('extract.json', 'extract-full.json'):
        f = os.path.join(d, cand)
        if os.path.exists(f):
            return json.load(open(f, encoding='utf-8'))
    raise SystemExit(f'找不到 {name} 的明文草稿（draft_info.json）')


def timerange(seg):
    t = seg.get('target_timerange') or {}
    s = t.get('start')
    d = t.get('duration')
    if s is None:
        return None
    return s, s + (d or 0)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    name = sys.argv[1]
    j = load(name)
    tracks = j.get('tracks') or []
    main = []
    subs = []
    for t in tracks:
        segs = t.get('segments') or []
        if not segs:
            continue
        if t.get('type') == 'video' and not main:
            main = segs
        else:
            subs.append((t.get('type'), segs))

    cuts = set()
    for s in main:
        tr = timerange(s)
        if tr:
            cuts.add(tr[0]); cuts.add(tr[1])
    cuts = sorted(cuts)
    print(f'草稿 {name}: 主轨 {len(main)} 段, 切点 {len(cuts)} 个')
    print(f'fps={j.get("fps")}  时长={j.get("duration")}µs\n')

    for typ, segs in subs:
        print(f'--- {typ} ({len(segs)} 段) ---')
        for s in segs:
            tr = timerange(s)
            if not tr:
                continue
            a, b = tr
            da = min((abs(a - c) for c in cuts), default=None)
            db = min((abs(b - c) for c in cuts), default=None)
            print(f'  id={s.get("id","")[:12]}  {a}..{b} µs'
                  f'  |start-最近切点|={da}  |end-最近切点|={db}'
                  f'  {"← 吸附" if da == 0 or db == 0 else ""}')
        print()


if __name__ == '__main__':
    main()