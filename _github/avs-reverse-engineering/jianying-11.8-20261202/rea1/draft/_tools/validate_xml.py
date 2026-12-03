# -*- coding: utf-8 -*-
"""机械校验 samples/ 下的 XMLDraft 样例是否符合 xmldraft/v1 协议硬约束。
不依赖剪映运行时，只做可静态判定的检查（结构、必填、互斥、单位、引用占位）。"""
import sys, io, os, glob
import xml.etree.ElementTree as ET

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
SAMPLES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "samples")

MAIN_CHILDREN = {"video", "image"}
MULTI_CHILDREN = {"audio", "sound", "text", "subtitle", "sticker", "filter", "effect",
                  "image", "video", "material_package", "template_package",
                  "subtitle_recognize", "lyric_recognize"}
SEG_TAGS = {"video", "image", "audio", "sound", "text", "subtitle", "sticker",
            "filter", "effect", "material_package", "template_package"}
NO_SPEED_TAGS = {"text", "subtitle", "sticker"}
BOOL_ATTRS = {"invert", "text_shadow", "text_bold", "text_italic", "text_underline",
              "text_bold_italic", "reverse", "bold", "promote_to_slot", "inherit",
              "clear_previous", "keywords", "text_glow", "enabled"}
TRANSFORM_PERCENT = {"width", "height", "offset_x", "offset_y", "max_width", "max_height",
                     "padding-left", "padding-right", "padding-top", "padding-bottom"}

errs, warns = [], []


def err(p, m):
    errs.append("%s: %s" % (p, m))


def warn(p, m):
    warns.append("%s: %s" % (p, m))


def num(tag, attr, path, lo=None, hi=None, required=False):
    v = tag.get(attr)
    if v is None:
        if required:
            err(path, "<%s> 缺必填属性 %s" % (tag.tag, attr))
        return None
    try:
        f = float(v)
    except ValueError:
        err(path, "<%s %s=\"%s\"> 不是裸数字（禁止单位后缀/百分号）" % (tag.tag, attr, v))
        return None
    if lo is not None and f < lo:
        err(path, "<%s %s=%s> 低于下限 %s" % (tag.tag, attr, f, lo))
    if hi is not None and f > hi:
        err(path, "<%s %s=%s> 高于上限 %s" % (tag.tag, attr, f, hi))
    return f


def check_time(t, path, host_tag, in_main):
    a = set(t.attrib)
    if "duration" in a and "align_end_to" in a:
        err(path, "<time> 同时写了 duration 与 align_end_to（二者互斥）")
    if "material_start" in a:
        num(t, "material_start", path, 0)
    if "duration" in a:
        num(t, "duration", path, 0)
    if "start" in a:
        num(t, "start", path, 0)
    if "speed" in a:
        num(t, "speed", path, 1e-9)
        if host_tag in NO_SPEED_TAGS:
            err(path, "<%s><time speed=...> 非法：文字/字幕/贴纸禁止 time.speed" % host_tag)
    if in_main and "start" in a:
        err(path, "main 片段写了 time.start（main 不写 start）")
    if not in_main and "duration" in a and not ({"start", "align_start_to"} & a):
        if in_main is None:
            pass  # fragment：轨道角色未知，不判定
        else:
            err(path, "multi 片段写了 duration 但没有 start/align_start_to")
    if in_main is False and host_tag in {"video", "image", "audio", "sound"} and not a & {"duration", "align_end_to"}:
        err(path, "<%s> 缺时间区间（duration 或 align_end_to）" % host_tag)


def check_transform(tr, path, host_tag):
    a = tr.attrib
    if a.get("layout") == "absolute":
        if "x" not in a or "y" not in a:
            err(path, "layout=absolute 必须同时给数值 x 和 y")
        num(tr, "x", path)
        num(tr, "y", path)
    if "fit" in a and "scale" in a:
        err(path, "transform 的 fit 与 scale 互斥")
    if "width" in a and "max_width" in a:
        err(path, "transform 的 width 与 max_width 互斥")
    if "height" in a and "max_height" in a:
        err(path, "transform 的 height 与 max_height 互斥")
    if "overflow" in a:
        if host_tag not in {"text", "subtitle"}:
            err(path, "overflow 仅支持 text/subtitle 宿主")
        if not ({"max_width", "max_height"} & set(a)):
            err(path, "overflow 必须同时提供 max_width 或 max_height")
        if a.get("overflow") == "wrap" and "max_width" not in a:
            warn(path, "overflow=wrap 横排建议同时给 max_width")
    for k in TRANSFORM_PERCENT & set(a):
        if not a[k].endswith("%"):
            warn(path, "transform 的 %s 建议使用百分比字面量（当前 %s）" % (k, a[k]))


def walk(root):
    path = root.tag
    check_draft(root)
    ids = {}
    collect_ids(root, ids)
    for ch in root.findall("main"):
        check_main(ch, len(root.findall("main")))
    for ch in root.findall("multi"):
        check_multi(ch)
    return ids


def check_draft(d):
    if d.tag != "draft":
        err(d.tag, "fragment 根不是 <draft>（fragment 文件可忽略本条）")
        return
    if d.get("version") not in (None, "1"):
        err("draft", "version 只允许 1")
    for a in ("width", "height"):
        v = d.get(a)
        if v is None:
            err("draft", "缺 %s（必须显式写成对的正整数画布尺寸）" % a)
        else:
            try:
                if int(v) <= 0:
                    err("draft", "%s 必须为正整数" % a)
            except ValueError:
                err("draft", "%s 不是整数" % a)
    if d.get("fps") is not None:
        num(d, "fps", "draft", 1e-9)
    if d.get("loudness_normalize") not in (None, "on", "off"):
        err("draft", "loudness_normalize 只允许 on/off")


def collect_ids(node, ids):
    for e in node.iter():
        if e is node:
            continue
        i = e.get("id")
        if i:
            if i in ids:
                err(e.tag, "id 重复：%s" % i)
            ids[i] = e.tag


def check_main(m, count):
    if count > 1:
        err("main", "main 最多 1 个")
    for ch in list(m):
        if ch.tag not in MAIN_CHILDREN:
            err("main", "main 只允许 video/image 子节点，出现 <%s>" % ch.tag)


def check_multi(m):
    for ch in list(m):
        if ch.tag not in MULTI_CHILDREN:
            err("multi", "multi 不接受子节点 <%s>" % ch.tag)


def check_segment(seg, in_main):
    t = seg.tag
    p = "%s#%s" % (t, seg.get("id"))
    if not seg.get("id"):
        err(p, "<%s> 缺 id" % t)
    if not seg.get("ref") and t in {"video", "image", "audio", "sound", "sticker",
                                   "filter", "effect", "material_package", "template_package"}:
        err(p, "<%s> 缺 ref" % t)
    if "volume" in seg.attrib:
        num(seg, "volume", p, 0, 1000)
    if t in {"text", "subtitle"}:
        for a in ("letter_spacing", "line_spacing"):
            if a in seg.attrib:
                num(seg, a, p)
        if seg.get("text_typesetting") not in (None, "horizontal", "vertical"):
            err(p, "text_typesetting 只允许 horizontal/vertical")
    times = seg.findall("time")
    if len(times) != 1:
        err(p, "<%s> 需要且只需要 1 个 <time>（实际 %d）" % (t, len(times)))
    for tt in times:
        check_time(tt, p, t, in_main)
    for tr in seg.findall("transform"):
        check_transform(tr, p, t)
    for mk in seg.findall("mask"):
        if not mk.get("ref"):
            err(p, "<mask> 缺 ref")
        if mk.get("shape") not in {"rectangle", "circle", "heart", "pentagram", "line",
                                   "mirror", "custom", "contour", "text", "heterosexual"}:
            err(p, "<mask shape=%s> 不在枚举内" % mk.get("shape"))
        num(mk, "feather", p + "/mask", 0, 1)
        num(mk, "center_x", p + "/mask", -1, 1)
        num(mk, "center_y", p + "/mask", -1, 1)
    for c in seg.findall("content"):
        for sub in c.findall("sub"):
            if sub.get("text") is None:
                err(p + "/content/sub", "<sub> 缺 text")
            if "size" in sub.attrib:
                num(sub, "size", p + "/content/sub", 1e-9)
    for a in BOOL_ATTRS & set(seg.attrib):
        if seg.get(a) not in ("true", "false", "1", "0"):
            err(p, "布尔属性 %s=%s 只允许 true/false（或字段声明允许的 1/0）" % (a, seg.get(a)))


def check_transitions(m):
    segs = [c for c in list(m) if c.tag in MAIN_CHILDREN]
    for i, seg in enumerate(segs):
        trs = seg.findall("transition")
        if trs and i == len(segs) - 1:
            err("main", "尾部主轨片段 <%s#%s> 不允许挂 <transition>" % (seg.tag, seg.get("id")))
        for tr in trs:
            if not tr.get("ref"):
                err("main", "<transition> 缺 ref")
            num(tr, "duration", "main/transition", 0)
            if len(tr):
                err("main", "<transition> 不得含 time 子节点（duration 是属性）")


def validate(path):
    before = len(errs)
    try:
        tree = ET.parse(path)
        root = tree.getroot()
    except ET.ParseError:
        # 多根节点 fragment：宿主若不做包裹，就必须拆成多条语句；
        # 这里按“宿主包裹后解析”的方式校验各子节点本身是否合法。
        import re
        text = open(path, encoding="utf-8").read()
        text = re.sub(r"<\?xml.*?\?>", "", text, flags=re.S)
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        try:
            root = ET.fromstring("<fragment>%s</fragment>" % text)
        except ET.ParseError as e:
            err(os.path.basename(path), "XML 不合法：%s" % e)
            print("%-46s FAIL errors=1" % os.path.basename(path))
            return
        warn(os.path.basename(path), "多根节点 fragment：需宿主包裹或拆成多条 appendXml 语句")
    is_full = root.tag == "draft"
    ids = {}
    collect_ids(root, ids)
    if is_full:
        check_draft(root)
        ms = root.findall("main")
        if len(ms) > 1:
            err("main", "main 最多 1 个")
        for m in ms:
            check_main(m, len(ms))
            for seg in list(m):
                if seg.tag in SEG_TAGS:
                    check_segment(seg, True)
            check_transitions(m)
        for m in root.findall("multi"):
            check_multi(m)
            for seg in list(m):
                if seg.tag in SEG_TAGS:
                    check_segment(seg, False)
    else:
        # fragment：逐个子节点按其角色检查
        kids = list(root)
        for seg in kids:
            if seg.tag in SEG_TAGS:
                check_segment(seg, None)
    n = len(errs) - before
    print("%-46s %s  errors=%d" % (os.path.basename(path), "OK  " if n == 0 else "FAIL", n))


for f in sorted(glob.glob(os.path.join(SAMPLES, "*.xml"))):
    validate(f)

print("\n--- errors ---")
for e in errs:
    print(" E", e)
print("--- warnings ---")
for w in warns:
    print(" W", w)
print("\n结论：%d error / %d warning" % (len(errs), len(warns)))
sys.exit(1 if errs else 0)