# -*- coding: utf-8 -*-
"""编辑操作层：写入必须过闸门。

三条硬规矩（和 ADu 的 adu-motion edit 同构）：
  1. **按语义改，不按文本改** —— 提交 op 列表，不是替换 HTML 字符串
  2. **整批校验，全过才落盘** —— 一条不合法，一条都不写
  3. **每次写入带 why，记修订，可撤回** —— 进 revisions 表，乐观并发

闸门顺序：
  结构校验 → 语义校验（枚举/范围） → 应用 → lint 比对 → 提交修订
lint error 变多 = 拒绝，不是警告。
"""
import copy

SIZES = ["大远景", "远景", "全景", "中景", "中近景", "近景", "特写", "大特写"]
CAMERAS = ["平视", "俯拍", "仰拍", "侧拍", "过肩", "主观", "上帝视角"]
MOVES = ["固定", "推镜", "拉镜", "摇镜", "移镜", "跟拍", "升降", "环绕", "手持"]
TRANS = ["硬切", "动作接", "叠化", "黑场", "白闪", "左划", "圆开", "擦除"]

DUR_MIN, DUR_MAX = 0.3, 60.0
EDITABLE = ("size", "camera", "move", "transition", "duration",
            "action", "dialogue", "speaker", "sfx", "lens", "notes")

OPS = ("set", "text", "insert", "remove", "move", "split", "merge",
       "ripple", "cue", "cue_drop", "cue_confirm")


class EditError(ValueError):
    """一条不合法就整批不写。"""


def _half(x):
    return round(x * 2) / 2


def validate_op(op, n):
    if not isinstance(op, dict) or "op" not in op:
        raise EditError("每个 op 必须是带 op 字段的对象")
    k = op["op"]
    if k not in OPS:
        raise EditError(f"未知操作 {k}（支持：{', '.join(OPS)}）")

    if k in ("set", "text", "insert", "remove", "move", "split", "merge", "ripple"):
        if k == "insert":
            if "after" not in op and "at" not in op:
                raise EditError("insert 需要 after（插在哪个镜之后）或 at（下标）")
        elif k in ("split",):
            if not isinstance(op.get("i"), int):
                raise EditError("split 需要整数 i")
            if not isinstance(op.get("at"), (int, float)) or op["at"] <= 0:
                raise EditError("split 需要 at（切点秒数，>0）")
        elif k == "move":
            if not isinstance(op.get("from"), int) or not isinstance(op.get("to"), int):
                raise EditError("move 需要整数 from / to")
        else:
            if not isinstance(op.get("i"), int):
                raise EditError(f"{k} 需要整数 i")
            if not (0 <= op["i"] < n):
                raise EditError(f"{k}: 镜下标 {op['i']} 越界（共 {n} 镜）")

    if k in ("cue", "cue_drop"):
        if not op.get("id"):
            raise EditError(f"{k} 需要 cue 的 id")

    return True


def _check_value(field, v):
    if field == "size" and v not in SIZES:
        raise EditError(f"景别 {v!r} 不在枚举里：{', '.join(SIZES)}")
    if field == "camera" and v not in CAMERAS:
        raise EditError(f"机位 {v!r} 不在枚举里：{', '.join(CAMERAS)}")
    if field == "move" and v not in MOVES:
        raise EditError(f"运镜 {v!r} 不在枚举里：{', '.join(MOVES)}")
    if field == "transition" and v not in TRANS:
        raise EditError(f"转场 {v!r} 不在枚举里：{', '.join(TRANS)}")
    if field == "duration":
        try:
            d = float(v)
        except Exception:
            raise EditError(f"时长 {v!r} 不是数字")
        if not (DUR_MIN <= d <= DUR_MAX):
            raise EditError(f"时长 {d}s 超出 {DUR_MIN}–{DUR_MAX}s")
        return _half(d)
    return v


def apply_ops(shots, ops, cues=None):
    """原子应用。返回 (new_shots, new_cues, diff[])。任何一条不合法 → EditError，原样不动。"""
    n = len(shots)
    out = [copy.deepcopy(s) for s in shots]
    cues = copy.deepcopy(cues or [])
    diff = []

    for op in ops:
        validate_op(op, len(out))
        k = op["op"]

        if k == "set":
            i = op["i"]
            s = out[i]
            for f in EDITABLE:
                if f in op:
                    s[f] = _check_value(f, op[f])
            diff.append(f"镜 {i+1} 改 {', '.join(f for f in EDITABLE if f in op)}")

        elif k == "text":
            i = op["i"]
            for f in ("action", "dialogue", "speaker"):
                if f in op:
                    out[i][f] = str(op[f])
            # 台词改了，挂在这一镜的词 cue 进 doubt
            from . import cues as cuemod
            cues = cuemod.on_text_changed(cues, out[i].get("id"))
            diff.append(f"镜 {i+1} 改文本")

        elif k == "insert":
            pos = op.get("at")
            if pos is None:
                pos = int(op["after"]) + 1
            if not (0 <= pos <= len(out)):
                raise EditError(f"insert 位置 {pos} 越界")
            new = {"idx": pos + 1, "duration": 3.0, "size": "中景", "camera": "平视",
                   "move": "固定", "transition": "硬切", "scene": "", "action": "",
                   "dialogue": "", "speaker": "", "sfx": "", "lens": "35mm",
                   "status": "empty", "notes": "", "prompt": "", "negative": ""}
            for f in EDITABLE:
                if f in op.get("shot", {}):
                    new[f] = _check_value(f, op["shot"][f])
            out.insert(pos, new)
            diff.append(f"在第 {pos+1} 位插入一镜")

        elif k == "remove":
            i = op["i"]
            out.pop(i)
            diff.append(f"删除镜 {i+1}")

        elif k == "move":
            f, t = op["from"], op["to"]
            if not (0 <= f < len(out)) or not (0 <= t < len(out)):
                raise EditError("move 下标越界")
            item = out.pop(f)
            out.insert(t, item)
            diff.append(f"镜 {f+1} 移到第 {t+1} 位")

        elif k == "split":
            i = op["i"]
            cut = _half(float(op["at"]))
            s = out[i]
            total = float(s.get("duration") or 3)
            if cut >= total:
                raise EditError(f"切点 {cut}s 不小于镜长 {total}s")
            head, tail = copy.deepcopy(s), copy.deepcopy(s)
            head["duration"] = cut
            tail["duration"] = _half(total - cut)
            tail["transition"] = "硬切"
            tail["video_path"] = None
            tail["audio_path"] = None
            out[i] = head
            out.insert(i + 1, tail)
            diff.append(f"镜 {i+1} 在 {cut}s 处拆成两镜")

        elif k == "merge":
            i = op["i"]
            if i + 1 >= len(out):
                raise EditError("merge 后面没有镜可并")
            a, b = out[i], out[i + 1]
            m = copy.deepcopy(a)
            m["duration"] = _half(float(a.get("duration") or 3) + float(b.get("duration") or 3))
            if m["duration"] > DUR_MAX:
                raise EditError(f"合并后 {m['duration']}s 超过上限")
            m["action"] = "；".join(x for x in [(a.get("action") or "").strip(),
                                                (b.get("action") or "").strip()] if x)
            if b.get("dialogue"):
                m["dialogue"] = b["dialogue"]
                m["speaker"] = b.get("speaker")
            m["transition"] = b.get("transition") or "硬切"
            out[i] = m
            out.pop(i + 1)
            diff.append(f"镜 {i+1} 与后一镜合并")

        elif k == "ripple":
            i = op["i"]
            by = float(op.get("by") or 0)
            nd = _check_value("duration", float(out[i].get("duration") or 3) + by)
            out[i]["duration"] = nd
            diff.append(f"镜 {i+1} 时长 {by:+.1f}s → {nd}s，后面自动跟上")

        elif k == "cue":
            from . import cues as cuemod
            kind = op.get("kind") or ("at" if "at" in op else
                                      "word" if "word" in op else
                                      "bar" if "bar" in op else "clip")
            c = cuemod.make(kind, id=op["id"], offset=float(op.get("offset") or 0),
                            last=op.get("last"))
            for f in ("word", "n", "clip", "edge", "bar", "beat", "at", "idx"):
                if f in op:
                    c[f] = op[f]
            cues = cuemod.set_cue(cues, c)
            diff.append(f"设 cue {op['id']}（{kind}）")

        elif k == "cue_drop":
            from . import cues as cuemod
            cues = cuemod.drop_cue(cues, op["id"])
            diff.append(f"删 cue {op['id']}")

        elif k == "cue_confirm":
            from . import cues as cuemod
            cues = cuemod.confirm(cues)
            diff.append("确认全部 cue 现状")

    for j, s in enumerate(out):
        s["idx"] = j + 1
    return out, cues, diff


def lint_delta(before_report, after_report):
    """闸门判据：error 数不许变多。"""
    b = len(before_report.errors)
    a = len(after_report.errors)
    return a - b, a, b