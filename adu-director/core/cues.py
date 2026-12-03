# -*- coding: utf-8 -*-
"""Cue 系统：时间是引用，不是数字。

问题：写死 `第 12.4 秒切`，改一句台词、挪一个镜头，全表全废。

解法：只存「引用」——
  word   台词里第 n 次说"偷偷"
  bar    音乐第 76 小节第 3 拍
  clip   某镜的起点/终点
  at     手输秒数（唯一一种绝对时间，随 shift/ripple 一起平移）

解析发生在每次取用时，所以镜头一挪，cue 自动跟着。
台词被改写得找不到词了，标 doubt；彻底没了标 lost，保留上次的值。
—— 这和 ADu 的 `?` / `✗` 语义一致。
"""
import json

CJK_RATE = 4.6  # 字/秒，估口播时长

KINDS = ("word", "bar", "clip", "at")


# ---------------- 时间轴 ----------------
def film_times(shots):
    """(start, end, shot)，扣掉转场重叠。和渲染用同一套算术。"""
    from .render import XFADE
    rows, t = [], 0.0
    for i, s in enumerate(shots):
        d = max(0.3, float(s.get("duration") or 3))
        if i > 0:
            _, td = XFADE.get(s.get("transition") or "硬切", XFADE["硬切"])
            td = min(td, d * 0.5, max(0.3, float(shots[i - 1].get("duration") or 3)) * 0.5)
            t = max(0.0, t - td)
        rows.append((t, t + d, s))
        t += d
    return rows


def _find_shot(shots, sid, idx=None):
    for s in shots:
        if s.get("id") == sid:
            return s
    if idx is not None:
        for s in shots:
            if int(s.get("idx") or 0) == int(idx):
                return s
    return None


def _start_of(shots, sid, idx=None):
    for st, en, s in film_times(shots):
        if (s.get("id") == sid) or (idx is not None and int(s.get("idx") or 0) == int(idx)):
            return st, en, s
    return None, None, None


# ---------------- 词 ----
def word_times(text):
    """把一句台词拆成逐字时间（按字数比例，标点占位不念）。"""
    if not text:
        return []
    n = len(text)
    dur = n / CJK_RATE
    return [{"c": ch, "at": round(i / n * dur, 3)} for i, ch in enumerate(text)]


def find_word(text, word, nth=1):
    """第 nth 次出现的位置（字符下标）。找不到返回 -1。"""
    if not text or not word:
        return -1
    pos, start = -1, 0
    for _ in range(max(1, nth)):
        pos = text.find(word, start)
        if pos < 0:
            return -1
        start = pos + len(word)
    return pos


def line_of(shots, sid, idx=None):
    """某镜念了什么，以及逐字时间（相对这一镜）。"""
    st, en, s = _start_of(shots, sid, idx)
    if s is None:
        return None
    text = (s.get("dialogue") or "").strip()
    return {"at": st, "end": en, "text": text,
            "speaker": s.get("speaker") or "",
            "chars": word_times(text)}


# ---------------- 解析 ----------------
def resolve(cue, shots, beats=None, bpm=None):
    """把一个 cue 解析成绝对秒。返回 (秒, 状态)。

    状态：ok / doubt（词还在但位置变了）/ lost（词没了，退回上次的值）
    """
    kind = cue.get("kind")
    off = float(cue.get("offset") or 0)

    if kind == "at":
        return round(float(cue.get("at") or 0) + off, 3), "ok"

    if kind == "clip":
        st, en, s = _start_of(shots, cue.get("clip"), cue.get("idx"))
        if s is None:
            return (cue.get("last"), "lost") if cue.get("last") is not None else (None, "lost")
        base = st if (cue.get("edge") or "start") == "start" else en
        return round(base + off, 3), "ok"

    if kind == "word":
        st, en, s = _start_of(shots, cue.get("clip"), cue.get("idx"))
        if s is None:
            return (cue.get("last"), "lost") if cue.get("last") is not None else (None, "lost")
        text = (s.get("dialogue") or "").strip()
        pos = find_word(text, cue.get("word") or "", int(cue.get("n") or 1))
        if pos < 0:
            return (cue.get("last"), "lost") if cue.get("last") is not None else (None, "lost")
        chars = word_times(text)
        t = st + chars[min(pos, len(chars) - 1)]["at"] if chars else st
        status = "ok"
        if cue.get("last") is not None and abs((cue["last"] or 0) - t) > 0.35:
            status = "doubt"       # 词还在，但位置变了（台词被改写）
        return round(t + off, 3), status

    if kind == "bar":
        grid = _beat_for(beats, cue)
        if not grid:
            # 没有节拍表时用 BPM 估算，标 doubt
            b = float(bpm or cue.get("bpm") or 0)
            if b <= 0:
                return (cue.get("last"), "lost") if cue.get("last") is not None else (None, "lost")
            bar = int(cue.get("bar") or 1) - 1
            beat = int(cue.get("beat") or 1) - 1
            t = (bar * 4 + beat) * 60.0 / b
            return round(t + off, 3), "doubt"
        return round(grid + off, 3), "ok"

    return (cue.get("last"), "lost") if cue.get("last") is not None else (None, "lost")


def _beat_for(beats, cue):
    """从 beats 表里取某小节某拍的秒数。beats: {bpm, bars:[{index, start, beats:[s...]}]}"""
    if not beats:
        return None
    bar_no = int(cue.get("bar") or 1) - 1
    beat_no = int(cue.get("beat") or 1) - 1
    bars = beats.get("bars") or []
    if bar_no < 0 or bar_no >= len(bars):
        return None
    b = bars[bar_no]
    bs = b.get("beats") or []
    if bs:
        return float(bs[min(beat_no, len(bs) - 1)])
    return float(b.get("start") or 0)


def resolve_all(cues, shots, beats=None, bpm=None):
    """整表解析，顺便回写 last / status。"""
    out = []
    for c in cues or []:
        t, status = resolve(c, shots, beats, bpm)
        c = dict(c)
        c["time"] = t
        c["status"] = status
        if status == "ok" and t is not None:
            c["last"] = t
        out.append(c)
    return out


# ---------------- 增删改 ----------------
def make(kind, **kw):
    if kind not in KINDS:
        raise ValueError(f"未知 cue 类型 {kind}")
    c = {"kind": kind, "offset": 0.0, "last": None}
    c.update(kw)
    if not c.get("id"):
        raise ValueError("cue 必须有 id")
    return c


def set_cue(cues, cue):
    """同名覆盖，返回新表。"""
    out = [c for c in (cues or []) if c.get("id") != cue.get("id")]
    out.append(cue)
    return out


def drop_cue(cues, cid):
    return [c for c in (cues or []) if c.get("id") != cid]


def shift_at_cues(cues, at_second, by):
    """shift/ripple 后，手输的 at cue 跟着平移（引用型 cue 自己会跟）。"""
    out = []
    for c in cues or []:
        c = dict(c)
        if c.get("kind") == "at" and float(c.get("at") or 0) >= at_second:
            c["at"] = round(float(c["at"]) + by, 3)
        out.append(c)
    return out


def to_json(cues):
    return json.dumps(cues or [], ensure_ascii=False)


def from_json(raw):
    if not raw:
        return []
    if isinstance(raw, list):
        return raw
    try:
        v = json.loads(raw)
        return v if isinstance(v, list) else []
    except Exception:
        return []


# ---------------- 编辑时怎么跟着动 ----------------
def on_shot_moved(cues, sid, new_start):
    """片段移动：引用型 cue 不用管（解析时算），只有记录 last 的需要清掉。"""
    out = []
    for c in cues or []:
        c = dict(c)
        if c.get("clip") == sid:
            c["last"] = None      # 位置变了，下次解析重新定位
        out.append(c)
    return out


def on_text_changed(cues, sid):
    """台词改写：挂在这一镜的词 cue 进 doubt（解析时自动判定）。"""
    out = []
    for c in cues or []:
        c = dict(c)
        if c.get("clip") == sid and c.get("kind") == "word":
            c["status_hint"] = "doubt"
        out.append(c)
    return out


def confirm(cues):
    """把当前解析结果接受为新基准，清掉 doubt。"""
    out = []
    for c in cues or []:
        c = dict(c)
        c.pop("status_hint", None)
        out.append(c)
    return out