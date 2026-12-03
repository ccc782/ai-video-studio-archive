# -*- coding: utf-8 -*-
"""机器校验层：把提示词里的「规范」派生成纯函数检查。

设计原则和 ADu 一致：**模型出创意，代码保正确**。
任何一步生成/改写之前先过这里，error 直接拒绝，warning 只提示。

规则分档按目标模型走，因为各家时长/景别上限不一样：
  seedance / jimeng 4–15s
  kling             5–10s
  veo               4–8s（离散 4/6/8）
  wan               2–10s
  通用              2–15s
"""
import re

SHOT_TYPES = {"大远景": "EWS", "远景": "WS", "全景": "WS", "中景": "MS",
              "中近景": "MCU", "近景": "CU", "特写": "ECU", "大特写": "ECU"}
MOVES = {"固定": "static", "推镜": "push", "拉镜": "pull", "摇镜": "pan",
         "移镜": "track", "跟拍": "track", "升降": "tilt", "环绕": "orbit",
         "手持": "handheld"}

DURATION_BY_MODEL = {
    "seedance": (4, 15), "jimeng": (4, 15), "kling": (5, 10),
    "veo": (4, 8), "wan": (2, 10), "image": (0, 0), "通用": (2, 15),
}

DIALOGUE_MAX_CHARS = 68          # 口型音频 ≤15.2s，中文约 4.5 字/秒
CJK_RATE = 4.6                   # 字/秒，用于估时长
SLOP_WORDS = ("电影感", "氛围感", "高级感", "大片既视感", "震撼", "唯美", "张力",
              "戏剧性", "气场全开", "意味深长", "意味不明", "紧张压抑",
              "8K", "masterpiece", "Unreal Engine", "RAW", "ultra detailed")

SPEAKER_PREFIX = re.compile(r"^\s*([^：:\n（(]{1,8})(?:（[^）]*）|\([^)]*\))?[：:]\s*\S")
SPEAKER_TAG = re.compile(r"([^\s：:\n，。、！？…「」『』()（）]{1,8})[：:]")
TIMED_DESC = re.compile(r"(?:^|[。；;\s])\[?0(?:s|秒)?[–—-]")


class Issue:
    __slots__ = ("severity", "code", "ref", "message")

    def __init__(self, severity, code, ref, message):
        self.severity = severity
        self.code = code
        self.ref = ref
        self.message = message

    def dict(self):
        return {"severity": self.severity, "code": self.code,
                "ref": self.ref, "message": self.message}

    def __repr__(self):
        return f"<{self.severity} {self.code} {self.ref}>"


class Report:
    def __init__(self, issues):
        self.issues = list(issues)

    @property
    def errors(self):
        return [i for i in self.issues if i.severity == "error"]

    @property
    def warnings(self):
        return [i for i in self.issues if i.severity == "warning"]

    @property
    def ok(self):
        return not self.errors

    def dict(self):
        return {"ok": self.ok,
                "error_count": len(self.errors),
                "warning_count": len(self.warnings),
                "issues": [i.dict() for i in self.issues]}


def _ref(shot, i):
    return f"S{shot.get('idx', i + 1):02d}"


def duration_range(model):
    key = (model or "").lower()
    for prefix, rng in DURATION_BY_MODEL.items():
        if prefix and prefix in key:
            return rng
    return DURATION_BY_MODEL["通用"]


def lint(shots, model="通用", aspect="16:9", project=None, strict=False):
    """逐镜体检。返回 Report。"""
    issues = []
    lo, hi = duration_range(model)

    seen_ids = {}
    sizes_run = []
    prev = None

    for i, s in enumerate(shots):
        ref = _ref(s, i)
        d = float(s.get("duration") or 0)
        dlg = (s.get("dialogue") or "").strip()
        act = (s.get("action") or "").strip()

        # 1. 时长
        # 时长：出片阶段（strict）才算硬错；剪辑阶段只是提示。
        # Seedance 要求单次生成 4–15s，但时间线上 1.5s 的台词镜完全正常。
        if model != "image" and (d < lo or d > hi):
            issues.append(Issue("error" if strict else "warning", "duration-range", ref,
                                f"{d}s 超出 {model} 的 {lo}–{hi}s"))

        # 2. 景别 / 运镜枚举
        if s.get("size") and s["size"] not in SHOT_TYPES:
            issues.append(Issue("error", "shot-type", ref, f"未知景别 {s['size']}"))
        if s.get("move") and s["move"] not in MOVES:
            issues.append(Issue("error", "camera-move", ref, f"未知运镜 {s['move']}"))

        # 3. 空镜
        if not dlg and not act:
            issues.append(Issue("error", "empty-shot", ref, "既无画面也无台词"))

        # 4. 台词
        if dlg:
            if len(dlg) > DIALOGUE_MAX_CHARS:
                issues.append(Issue("error", "dialogue-too-long", ref,
                                    f"{len(dlg)} 字 > {DIALOGUE_MAX_CHARS}，口型音频会超 15.2s"))
            if SPEAKER_PREFIX.match(dlg):
                issues.append(Issue("error", "dialogue-prefix", ref,
                                    "台词带「角色名：」前缀，TTS 会把它念出来"))
            tags = {m.group(1) for m in SPEAKER_TAG.finditer(dlg)}
            if len(tags) >= 2:
                issues.append(Issue("error", "multi-speaker", ref,
                                    f"一镜里出现多个说话人标签：{'/'.join(sorted(tags))}"))
            est = len(dlg) / CJK_RATE
            if abs(est - d) > max(1.2, d * 0.6):
                issues.append(Issue("warning", "dialogue-timing", ref,
                                    f"台词约需 {est:.1f}s，镜头给了 {d}s"))

        # 5. 提示词卫生
        p = s.get("prompt") or ""
        if p:
            hit = [w for w in SLOP_WORDS if w.lower() in p.lower()]
            if hit:
                issues.append(Issue("warning", "prompt-slop", ref,
                                    "提示词里有空词：" + "、".join(hit[:4])))
            if TIMED_DESC.search(p):
                issues.append(Issue("warning", "prompt-timed", ref,
                                    "提示词里写了时间轴，模型会照着理解成画面内容"))
            if len(p) > 800:
                issues.append(Issue("warning", "prompt-too-long", ref, f"{len(p)} 字，超出可控范围"))

        # 6. 竖屏大全景
        if aspect == "9:16" and s.get("size") in ("远景", "大远景"):
            issues.append(Issue("warning", "wide-in-portrait", ref,
                                "9:16 竖屏的大全景容易人物畸形"))

        # 7. 重复 id
        sid = s.get("id") or ref
        seen_ids[sid] = seen_ids.get(sid, 0) + 1

        # 8. 相邻同景别堆积
        sizes_run.append(s.get("size") or "中景")
        if len(sizes_run) >= 3 and len(set(sizes_run[-3:])) == 1:
            issues.append(Issue("warning", "same-size-run", ref,
                                f"连续 3 个{sizes_run[-1]}，视觉会塌"))

        # 9. 正反打跳轴
        if prev and prev.get("camera") == s.get("camera") == "过肩":
            same_side = (prev.get("shot_side") or "") == (s.get("shot_side") or "")
            if same_side and prev.get("shot_side"):
                issues.append(Issue("warning", "axis-jump", ref, "过肩正反打同一侧，跳轴"))

        prev = s

    for sid, n in seen_ids.items():
        if n > 1:
            issues.append(Issue("error", "duplicate-id", sid, f"id 重复 {n} 次"))

    # 10. 场景首镜要有建立镜头
    scene_first = {}
    for i, s in enumerate(shots):
        scene_first.setdefault(s.get("scene") or "", i)
    for scene, i in scene_first.items():
        if scene and shots[i].get("size") not in ("大远景", "远景", "全景"):
            issues.append(Issue("warning", "no-establishing", _ref(shots[i], i),
                                f"场景「{scene}」首镜不是建立镜头"))

    return Report(issues)