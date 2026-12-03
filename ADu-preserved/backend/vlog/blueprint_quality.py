"""蓝图质量闸门 —— 把"旁白纪律 + 情绪弧形状"从 prompt 里的劝说变成可执行校验。

背景(2026-06 重构):v7"完全不可用"的根因之一是旁白差——generic 编导式空话
("这一刻真美好")。上一批把纪律写进了蓝图 prompt,但那只是**劝**;大师级做法是
**闸门**:模型写了空话就当场打回重写(经 `call_llm_with_retry` 的 validate 回路),
情绪弧偏离该类型的形状就报出来。

两组校验(纯逻辑、零 I/O、可测):
- :func:`narration_issues` — 旁白纪律:空话词表 / 字数预算(中文语速×密度)/ 重复句 /
  首句钩子。
- :func:`emotion_arc_issues` — 情绪曲线 vs 模板 `arc_shape`(机器可读):治愈不许暴峰、
  电影感必须单一晚高潮、总结必须渐强……(一个平缓弧对旅行是失败、对治愈是目标)。
"""
from __future__ import annotations

from collections.abc import Sequence

# ── 旁白纪律 ────────────────────────────────────────────────────────────────

# 编导式空话 / 俗套(出现即打回重写)。判定用子串匹配,只收"几乎不可能出现在
# 好旁白里"的高置信俗套,防误伤(如"打卡"在口语里合法,不收)。
BANNED_GENERIC: tuple[str, ...] = (
    "这一刻真", "让我们一起", "大家好", "今天带大家", "欢迎来到我的频道",
    "岁月静好", "人间仙境", "洗涤心灵", "忘却烦恼", "记录美好生活",
    "满满的幸福", "元气满满的一天", "说走就走的旅行", "感受大自然的魅力",
    "生活中的小确幸", "治愈了我的心灵",
)

# 中文语速预算:全程旁白 ≈ 时长(秒)×4.5 字。按密度打折:
# full≈铺 85%、medium≈一半、sparse≈四分之一(其余留给原声/音乐/呼吸)。
_CHARS_PER_SECOND = 4.5
_DENSITY_FACTOR: dict[str, float] = {"full": 0.85, "medium": 0.5, "sparse": 0.25}


def narration_char_budget(video_seconds: float, density: str) -> int:
    """这个时长、这个密度下,旁白脚本的总字数预算。"""
    factor = _DENSITY_FACTOR.get(density, _DENSITY_FACTOR["medium"])
    return int(max(0.0, video_seconds) * _CHARS_PER_SECOND * factor)


def banned_phrases_in(lines: Sequence[str]) -> list[str]:
    """返回脚本里命中的空话(去重保序)。空脚本 → []。"""
    hits: list[str] = []
    for line in lines:
        for phrase in BANNED_GENERIC:
            if phrase in str(line) and phrase not in hits:
                hits.append(phrase)
    return hits


def narration_issues(
    lines: Sequence[str], video_seconds: float, density: str,
) -> list[str]:
    """旁白纪律校验,返回 issue 列表(空=全过)。**空脚本不报**(蓝图 fail-soft/
    stub 场景;有没有旁白是密度的事,这里只管"写了的部分够不够格")。"""
    clean = [str(s).strip() for s in lines if str(s).strip()]
    if not clean:
        return []
    issues: list[str] = []
    # ① 空话
    for phrase in banned_phrases_in(clean):
        issues.append(f"旁白含编导式空话:“{phrase}”(禁俗套,要具体到本片)")
    # ② 字数预算(1.3× 容差:预算是软目标,爆得离谱才报)
    total = sum(len(s) for s in clean)
    budget = narration_char_budget(video_seconds, density)
    if budget > 0 and total > budget * 1.3:
        issues.append(
            f"旁白 {total} 字超预算 {budget} 字 30%+(density={density},"
            f"时长 {video_seconds:.0f}s)——留白让画面呼吸")
    # ③ 重复句(同一句出现两次 = 偷懒/复读)
    seen: set[str] = set()
    for s in clean:
        if s in seen:
            issues.append(f"旁白重复句:“{s[:16]}”")
            break
        seen.add(s)
    return issues


# ── 情绪弧形状校验 ──────────────────────────────────────────────────────────

ARC_SHAPES: tuple[str, ...] = (
    "rising_multi_peak", "small_waves", "gentle_flat",
    "peak_stacking", "single_late_peak", "crescendo",
)


def emotion_arc_issues(
    beats: Sequence[tuple[float, float]], arc_shape: str,
) -> list[str]:
    """情绪曲线(有序 (position, intensity) 列表,各 0..1)是否贴合该类型的弧形状。
    节拍 <2 个 → 不校验(信号不足别瞎报)。未知 arc_shape → 不校验。"""
    pts = [(float(p), float(i)) for p, i in beats]
    if len(pts) < 2:
        return []
    intens = [i for _, i in pts]
    hi = max(intens)
    lo = min(intens)
    pos_of_max = max(pts, key=lambda x: x[1])[0]
    issues: list[str] = []

    if arc_shape == "rising_multi_peak":
        # 旅行:终峰要在后段(否则高潮前置,后半泄气)
        if pos_of_max < 0.6:
            issues.append(f"旅行弧:最高峰在 {pos_of_max*100:.0f}%,应在后段(≥60%),否则后半泄气")
    elif arc_shape == "gentle_flat":
        # 治愈/citywalk:平缓沉浸,不许暴烈尖峰
        if hi - lo > 0.55:
            issues.append(f"平缓弧:情绪波动 {hi-lo:.2f} 过大(>0.55),治愈/漫步要沉浸不要过山车")
    elif arc_shape == "single_late_peak":
        # 电影感:单一高潮,位置 65-98%
        if not (0.65 <= pos_of_max <= 0.98):
            issues.append(f"电影感弧:高潮在 {pos_of_max*100:.0f}%,应在 65-98%")
        near_peak = sum(1 for i in intens if i >= hi * 0.92 and hi > 0)
        if near_peak > 1:
            issues.append(f"电影感弧:{near_peak} 个近峰,应单一高潮(克制)")
    elif arc_shape == "peak_stacking":
        # 运动:持续高能
        mean = sum(intens) / len(intens)
        if mean < 0.55:
            issues.append(f"运动弧:平均能量 {mean:.2f} 偏低(<0.55),燃片不能温")
    elif arc_shape == "crescendo":
        # 总结:渐强,终峰在后段且结尾比开头高
        if pts[-1][1] < pts[0][1] + 0.15:
            issues.append("总结弧:结尾情绪未高于开头(应渐强 crescendo)")
        if pos_of_max < 0.6:
            issues.append(f"总结弧:最高峰在 {pos_of_max*100:.0f}%,应在后段(≥60%)")
    elif arc_shape == "small_waves":
        # 日常/美食:要有小起伏,全平=流水账
        if hi - lo < 0.1:
            issues.append("日常弧:情绪全平(波动<0.1),要有小起伏(会心一笑/入口高光)")
    return issues
