# -*- coding: utf-8 -*-
"""拆镜引擎：把中文剧本 / 一句话创意拆成可拍的分镜表。

纯规则实现，离线可跑。核心是三件事：
  1. 结构切分：场景 → 镜头单元（动作 / 台词 / 节拍）
  2. 镜头语言分配：景别、机位、运镜、时长、转场
  3. 给下游提示词编译器输出干净字段
"""
import re

CJK = r"\u4e00-\u9fff"

# ---------- 镜头语言词表 ----------
SIZES = ["大远景", "远景", "全景", "中景", "中近景", "近景", "特写", "大特写"]
CAMERAS = ["平视", "俯拍", "仰拍", "侧拍", "过肩", "主观", "上帝视角"]
MOVES = ["固定", "推镜", "拉镜", "摇镜", "移镜", "跟拍", "升降", "环绕", "手持"]

# 情绪 → 景别推力（越大越往特写挤）
EMO_HOT = ["愤怒", "哭", "泪", "嘶吼", "喊", "尖叫", "惊恐", "颤抖", "崩溃", "咬牙", "瞪", "喘息"]
EMO_COLD = ["沉默", "发呆", "望着", "空旷", "荒芜", "寂", "孤独"]
ACT_FAST = ["跑", "追", "冲", "打", "撞", "摔", "爆炸", "砸", "撕", "抢", "跳", "躲", "扑"]
ACT_SLOW = ["走", "停", "坐下", "推门", "拿起", "放下", "转身", "低头", "抬头", "望"]

TRANSITIONS_INTRA = ["硬切", "硬切", "硬切", "动作接"]
TRANSITIONS_INTER = ["叠化", "黑场", "白闪", "硬切"]

SPEED_CN = 4.6  # 中文口播语速 字/秒

PROFILES = {
    "广告快剪": {"base": 2.0, "dialogue_scale": 0.85, "cut": TRANSITIONS_INTRA, "hot_push": 2},
    "叙事标准": {"base": 3.0, "dialogue_scale": 1.0, "cut": TRANSITIONS_INTRA, "hot_push": 1},
    "文艺长镜": {"base": 4.5, "dialogue_scale": 1.25, "cut": ["叠化", "硬切"], "hot_push": 0},
    "短视频口播": {"base": 2.4, "dialogue_scale": 0.9, "cut": TRANSITIONS_INTRA, "hot_push": 1},
}

SCENE_RE = re.compile(r"^\s*(?:[\[【（(])\s*(?:场景)?\s*(?P<head>[^\]】）)]{2,40})\s*(?:[\]】）)])")
# 强式：名字 + 冒号。剧本里 99% 的台词走这条。
STRONG_SPEAK = re.compile(rf"^\s*(?P<who>[{CJK}A-Za-z0-9·]{{1,10}})\s*[:：]\s*(?P<line>.+)$")
# 弱式：必须带引号，避免「陈默没有回答，只是把茶推过去」这种被误判成台词。
QUOTED_SPEAK = re.compile(
    rf"^\s*(?P<who>[{CJK}A-Za-z0-9·]{{1,10}})\s*"
    rf"(?:说道|问道|喊道|答道|低声说|笑道|冷笑道|说|问|喊|道)\s*[:：,，]?\s*"
    r"[“\"'「](?P<line>[^”\"'」]{1,})[”\"'」]")
QUOTED_RE = re.compile(r"[“\"'「]([^”\"'」]{2,})[”\"'」]")
SENT_SPLIT = re.compile(r"(?<=[。！？!?；;…])")


def _clean(s):
    return re.sub(r"\s+", " ", (s or "").strip())


def split_scenes(text):
    """按场景标记切分；没有标记就整体当一场。"""
    lines = [l for l in (text or "").splitlines()]
    scenes, cur = [], {"header": "场景 1", "body": []}
    n = 1
    for raw in lines:
        line = raw.strip()
        if not line:
            if cur["body"]:
                cur["body"].append("")
            continue
        m = SCENE_RE.match(line)
        if m:
            if cur["body"] and any(x.strip() for x in cur["body"]):
                scenes.append(cur)
                n += 1
            cur = {"header": _clean(m.group("head")), "body": []}
            continue
        cur["body"].append(line)
    if cur["body"] and any(x.strip() for x in cur["body"]):
        scenes.append(cur)
    if not scenes:
        scenes = [{"header": "场景 1", "body": [l for l in (text or "").splitlines() if l.strip()]}]
    return scenes


def _split_beats(s):
    """把一段动作描写切成若干可独立成镜的节拍。"""
    parts = [p for p in SENT_SPLIT.split(s) if p.strip()]
    out = []
    for p in parts:
        p = p.strip()
        if len(p) > 34:
            # 长句按逗号再切一刀，避免单镜信息过载
            subs = [x for x in re.split(r"[，,、]", p) if x.strip()]
            buf = ""
            for x in subs:
                if len(buf) + len(x) < 24:
                    buf += ("，" if buf else "") + x
                else:
                    if buf:
                        out.append(buf)
                    buf = x
            if buf:
                out.append(buf)
        else:
            out.append(p)
    return out


def parse_units(scene):
    """场景 → 镜头单元列表。"""
    units = []
    for line in scene["body"]:
        if not line.strip():
            continue

        m = STRONG_SPEAK.match(line)
        if m and not m.group("who").isdigit() and len(m.group("line").strip()) >= 1:
            units.append({"kind": "dialogue", "speaker": _clean(m.group("who")),
                          "text": _clean(m.group("line").strip("“”\"'「」"))})
            continue

        m = QUOTED_SPEAK.match(line)
        if m:
            units.append({"kind": "dialogue", "speaker": _clean(m.group("who")),
                          "text": _clean(m.group("line"))})
            continue

        if len(line) < 40:
            q = QUOTED_RE.findall(line)
            if q:
                who = re.split(r"[“\"'「]", line)[0]
                who = re.sub(r"[说道问答喊：:，,\s]", "", who)
                units.append({"kind": "dialogue", "speaker": _clean(who) or "旁白",
                              "text": _clean(q[0])})
                continue

        for beat in _split_beats(line):
            units.append({"kind": "action", "speaker": "", "text": _clean(beat)})
    return units


def _hits(text, words):
    return sum(1 for w in words if w in text)


def _size_for(unit, i, profile_name, prev_size, scene_open):
    """分配景别：开场建立 → 对话正反打 → 情绪推近。"""
    prof = PROFILES.get(profile_name, PROFILES["叙事标准"])
    push = prof["hot_push"]

    if scene_open:
        return "远景" if _hits(unit["text"], EMO_COLD) else "全景"

    if unit["kind"] == "dialogue":
        hot = _hits(unit["text"], EMO_HOT)
        seq = ["中景", "近景", "中近景", "特写"]
        if hot >= 2 and push:
            return "特写" if len(unit["text"]) < 18 else "近景"
        if hot and push:
            return "中近景"
        # 正反打：在中景/近景之间轮转，隔几镜推一格
        base = seq[min(len(seq) - 1, 0 + (i // 3))]
        if prev_size in ("近景", "中近景") and base == "中景":
            base = "中近景"
        return base

    # action
    if _hits(unit["text"], EMO_HOT):
        return "近景" if push else "中近景"
    if _hits(unit["text"], ACT_FAST) >= 1:
        return "中景"
    if _hits(unit["text"], EMO_COLD):
        return "全景"
    if _hits(unit["text"], ACT_SLOW):
        return "中近景" if prev_size in ("近景", "特写", "中近景") else "中景"
    return "中景" if i % 2 else "中近景"


def _camera_for(unit, size):
    if unit["kind"] == "dialogue":
        return "过肩" if size in ("近景", "中近景") else "平视"
    if _hits(unit["text"], ACT_FAST):
        return "侧拍"
    if size in ("远景", "全景"):
        return "俯拍" if _hits(unit["text"], EMO_COLD) else "平视"
    if size in ("特写", "大特写"):
        return "平视"
    return "平视" if unit["kind"] == "action" else "平视"


def _move_for(unit, size, profile_name):
    prof = PROFILES.get(profile_name, PROFILES["叙事标准"])
    fast = _hits(unit["text"], ACT_FAST)
    if fast:
        return "手持" if profile_name == "广告快剪" else "跟拍"
    if size == "大远景":
        return "升降"
    if size == "远景":
        return "推镜" if prof["base"] > 3 else "移镜"
    if size == "特写" and _hits(unit["text"], EMO_HOT):
        return "推镜"
    if size in ("全景",):
        return "移镜"
    return "固定"


def _duration_for(unit, profile_name):
    prof = PROFILES.get(profile_name, PROFILES["叙事标准"])
    if unit["kind"] == "dialogue":
        n = len(re.sub(rf"[^0-9A-Za-z{CJK}]", "", unit["text"]))
        d = n / SPEED_CN * prof["dialogue_scale"] + 0.45
    else:
        n = len(unit["text"])
        d = prof["base"] * (0.75 if n < 10 else 1.0 if n < 22 else 1.3)
    return max(1.2, min(12.0, round(d * 2) / 2))


def build(script, profile="叙事标准", style="电影感写实", aspect="16:9"):
    """主入口：剧本 → 分镜表。"""
    prof = PROFILES.get(profile, PROFILES["叙事标准"])
    scenes = split_scenes(script)
    shots, prev_size, gi = [], None, 0

    for si, sc in enumerate(scenes):
        units = parse_units(sc)
        if not units:
            continue
        scene_open = True
        for ui, unit in enumerate(units):
            gi += 1
            size = _size_for(unit, ui, profile, prev_size, scene_open)
            scene_open = False
            camera = _camera_for(unit, size)
            move = _move_for(unit, size, profile)
            dur = _duration_for(unit, profile)
            if ui == 0 and si > 0:
                trans = TRANSITIONS_INTER[si % len(TRANSITIONS_INTER)]
            else:
                trans = prof["cut"][ui % len(prof["cut"])]
            shots.append({
                "idx": gi,
                "scene": sc["header"],
                "size": size,
                "camera": camera,
                "move": move,
                "lens": _lens(size),
                "duration": dur,
                "action": unit["text"] if unit["kind"] == "action" else "",
                "dialogue": unit["text"] if unit["kind"] == "dialogue" else "",
                "speaker": unit["speaker"],
                "sfx": _sfx(unit["text"]),
                "transition": trans,
                "status": "empty",
                "notes": "",
            })
            prev_size = size

    for s in shots:
        s["prompt"] = ""
        s["negative"] = ""
    return shots


def _lens(size):
    return {
        "大远景": "14mm 超广角", "远景": "24mm 广角", "全景": "28mm",
        "中景": "35mm", "中近景": "50mm", "近景": "85mm",
        "特写": "100mm 微距", "大特写": "135mm 微距",
    }.get(size, "35mm")


_SFX_MAP = [
    (["雨", "暴雨"], "雨声"), (["脚步", "走"], "脚步声"), (["门"], "开门声"),
    (["车", "引擎"], "引擎声"), (["电话", "铃"], "来电铃声"), (["爆炸"], "爆炸低频"),
    (["风"], "风声"), (["键盘"], "键盘敲击"), (["心跳"], "心跳"),
    (["玻璃", "碎"], "玻璃碎裂"), (["枪"], "枪响"),
]


def _sfx(text):
    out = [v for kws, v in _SFX_MAP if any(k in text for k in kws)]
    return "、".join(dict.fromkeys(out))