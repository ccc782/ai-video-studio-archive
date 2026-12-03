# -*- coding: utf-8 -*-
"""字幕生成。SRT 给平台上传用，ASS 给烧录用。"""
import re

def _tc_srt(t):
    if t < 0: t = 0
    h = int(t // 3600); m = int(t % 3600 // 60); s = int(t % 60)
    ms = int(round((t - int(t)) * 1000))
    if ms == 1000:
        ms = 0; s += 1
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _tc_ass(t):
    if t < 0: t = 0
    h = int(t // 3600); m = int(t % 3600 // 60); s = int(t % 60)
    cs = int(round((t - int(t)) * 100))
    if cs == 100:
        cs = 0; s += 1
    return f"{h:d}:{m:02d}:{s:02d}.{cs:02d}"


def timeline(shots, gap=0.0):
    """真实时间轴：起始时刻扣掉 xfade 重叠，跟 render.plan 用同一套算法。

    字幕、配音、缩略条全靠这个，所以不能简单累加时长——转场会吃掉一段。
    """
    from .render import XFADE
    rows, t = [], 0.0
    for i, s in enumerate(shots):
        d = max(0.3, float(s.get("duration") or 3))
        if i > 0:
            name, td = XFADE.get(s.get("transition") or "硬切", XFADE["硬切"])
            td = min(td, d * 0.5, max(0.3, float(shots[i - 1].get("duration") or 3)) * 0.5)
            t = max(0.0, t - td)
        rows.append([t, t + d, s])
        t += d + gap
    # 字幕不要跨到下一镜上，否则两个 ASS 事件同时显示会叠行
    for i in range(len(rows) - 1):
        rows[i][1] = min(rows[i][1], rows[i + 1][0])
    return [(a, b, s) for a, b, s in rows]


def build_srt(shots):
    lines, n = [], 1
    for st, en, s in timeline(shots):
        text = s.get("dialogue") or s.get("action") or ""
        if not text:
            continue
        who = s.get("speaker") or ""
        body = f"{who}：{text}" if who and who != "旁白" else text
        lines.append(f"{n}\n{_tc_srt(st)} --> {_tc_srt(en)}\n{body}\n")
        n += 1
    return "\n".join(lines)


ASS_HEAD = """[Script Info]
ScriptType: v4.00+
PlayResX: {w}
PlayResY: {h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Main,{font},{size},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,{bold},0,0,0,100,100,0,0,1,{outline},1,2,{ml},{mr},{mv},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def _esc(s):
    return (s or "").replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}").replace("\n", "\\N")


def build_ass(shots, w=1920, h=1080, font="Microsoft YaHei", size=None, bold=1,
              outline=3, margin_v=None, ml=120, mr=120):
    size = size or max(34, int(h * 0.048))
    mv = margin_v if margin_v is not None else int(h * 0.055)
    head = ASS_HEAD.format(w=w, h=h, font=font, size=size, bold=bold, outline=outline,
                           ml=ml, mr=mr, mv=mv)
    ev = []
    for st, en, s in timeline(shots):
        text = s.get("dialogue") or ""
        if not text:
            continue
        who = s.get("speaker") or ""
        body = f"{who}：{text}" if who and who != "旁白" else text
        ev.append(f"Dialogue: 0,{_tc_ass(st)},{_tc_ass(en)},Main,,0,0,0,,{_esc(body)}")
    return head + "\n".join(ev) + "\n"


def build_txt(shots):
    out = []
    for st, en, s in timeline(shots):
        text = s.get("dialogue") or s.get("action") or ""
        if text:
            out.append(f"[{st:6.2f} - {en:6.2f}] {text}")
    return "\n".join(out)