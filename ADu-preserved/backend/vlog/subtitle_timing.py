"""广播级字幕时序规则(Netflix / BBC / DCMP 标准)—— 纯逻辑,给 renderer/qc 共用。

来源:2026-06 VLOG 剪辑技法调研 TIER 0(最硬、最没争议的一批数字):
- 阅读速度上限:成人 **17 CPS**(每秒字符),超了观众读不完 → 掉人。
- 单条最短停留 **≥0.833s**(Netflix 20帧@24;即使音频更短也拉到地板)、最长 **≤7s**。
- 相邻字幕最小间隔 **≥2 帧**(≈0.083s@24)灭闪烁 —— 两条挨太近会"跳一下"。
- 每行 CJK ≤ ~16 汉字。

这些是**广播可写死的常量**(见 docs/VLOG_EDITING_RULES_CODIFIED.md #1-8)。提供:
- :func:`subtitle_timing_issues` —— 只读,列出违规(给 QC 闸门)。
- :func:`normalize_subtitle_events` —— 就地修:短的拉到最短停留、挨太近的拉开间隔。

事件形状 = ``(start, end, text)`` 秒,与 renderer 的 ``sub_events`` 一致。
"""
from __future__ import annotations

# 广播级常量(秒 / CPS)。以 24fps 折算帧,但用秒表达以便跨帧率。
MAX_CPS = 17.0            # 成人阅读速度上限(字符/秒);CJK 汉字按 1 字符计更严
MIN_DWELL_S = 0.833      # 单条最短停留(Netflix 20f@24)
MAX_DWELL_S = 7.0        # 单条最长停留(超了必拆,这里只告警)
MIN_GAP_S = 0.083        # 相邻字幕最小间隔(2f@24)灭闪烁
MAX_CJK_PER_LINE = 16    # 每行 CJK 汉字上限(中文字幕经验 15-20,取 16)

# 事件类型别名:一条字幕 = (起, 止, 文本)。
SubEvent = "tuple[float, float, str]"


def cps(text: str, dur: float) -> float:
    """字符/秒。dur≤0 → inf(必然违规)。换行符 \\N 不计入字符数。"""
    n = len(text.replace("\\N", "").strip())
    if dur <= 0:
        return float("inf")
    return n / dur


def subtitle_timing_issues(
    events: "list[tuple[float, float, str]]",
    *, max_cps: float = MAX_CPS, min_dwell: float = MIN_DWELL_S,
    max_dwell: float = MAX_DWELL_S, min_gap: float = MIN_GAP_S,
) -> list[str]:
    """只读校验:返回违规描述列表(空=全过)。给 _qc_check 当子闸门用。

    检查:①阅读速度超 max_cps ②停留 < min_dwell(读不完)③停留 > max_dwell
    ④相邻间隔 < min_gap(闪烁)。按时间排序后比对相邻。
    """
    issues: list[str] = []
    ordered = sorted(
        (e for e in events if str(e[2]).strip()), key=lambda e: e[0],
    )
    for start, end, text in ordered:
        dur = end - start
        speed = cps(text, dur)
        if speed > max_cps:
            issues.append(
                f"字幕过快 {speed:.1f}>{max_cps:.0f} CPS @{start:.1f}s:"
                f"“{text.replace(chr(92) + 'N', ' ')[:14]}”")
        if dur < min_dwell:
            issues.append(f"字幕停留 {dur:.2f}s<{min_dwell:.2f}s(读不完)@{start:.1f}s")
        if dur > max_dwell:
            issues.append(f"字幕停留 {dur:.1f}s>{max_dwell:.0f}s(过长该拆)@{start:.1f}s")
    for (s0, e0, _t0), (s1, _e1, _t1) in zip(ordered, ordered[1:]):
        gap = s1 - e0
        # 1e-6 容差:正好等于 min_gap 的边界(归一化产物)不算违规,避免浮点误报。
        if 0.0 <= gap < min_gap - 1e-6:
            issues.append(f"相邻字幕间隔 {gap*1000:.0f}ms<{min_gap*1000:.0f}ms(闪烁)@{e0:.1f}s")
    return issues


def normalize_subtitle_events(
    events: "list[tuple[float, float, str]]",
    *, min_dwell: float = MIN_DWELL_S, min_gap: float = MIN_GAP_S,
    total_dur: float | None = None,
) -> "list[tuple[float, float, str]]":
    """就地修字幕时序(非破坏性,保序):
      ① 停留 < min_dwell 的往后延到最短停留(不越过下一条起点 - min_gap);
      ② 相邻间隔 < min_gap 的把后一条起点往后推(灭闪烁),连带保证不倒挂。
    空文本事件原样保留。total_dur 给定时末条不越界。
    """
    ordered = sorted(events, key=lambda e: e[0])
    out: list[tuple[float, float, str]] = []
    for i, (start, end, text) in enumerate(ordered):
        s, e = float(start), float(end)
        # 下一条起点(用于给延长设上限)
        nxt = ordered[i + 1][0] if i + 1 < len(ordered) else total_dur
        # ① 拉到最短停留
        if e - s < min_dwell:
            e = s + min_dwell
            if nxt is not None:
                e = min(e, nxt - min_gap)
            if total_dur is not None:
                e = min(e, total_dur)
            e = max(e, s + 0.05)     # 至少留一点,别塌成 0
        # ② 与上一条灭闪烁:若和上一条挨太近,把本条起点后推
        if out:
            ps, pe, ptext = out[-1]
            if s - pe < min_gap:
                shift = min_gap - (s - pe)
                s += shift
                if e - s < min_dwell:
                    e = s + min_dwell
                    if nxt is not None:
                        e = min(e, nxt - min_gap)
        out.append((s, e, text))
    return out
