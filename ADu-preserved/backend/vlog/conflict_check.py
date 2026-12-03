"""全局冲突消解(B4)—— 把装配好的时间线当**整体**把关,治"逐场局部最优拼起来散架"。

来源:GLANCE(arXiv 2604.05076)—— AI 剪辑不可用的一大根因是每段独立优化,局部最优
拼起来必然冲突;真剪辑师是"迭代修全局时间线消解跨段冲突"。它把冲突形式化为 4 维:
**节奏错位 / 情绪不一致 / 角色不连续 / 叙事不连贯**。

本模块是**启发式版**(纯逻辑、无 LLM、可测):拿装配好的场次序列 + 编导蓝图,检出
可观测的全局冲突,返回 issue 列表(供 handler 决定是否触发一次修订 / 打进 QC 报告)。
LLM 版复查留作后续。

对齐 55 条剪辑规则:节奏要快慢振荡(#26)、情绪高潮在 ~90%(#90)、开场即钩子、
收尾有落点、旁白别复述画面。
"""
from __future__ import annotations

from collections.abc import Sequence
from typing import Any, cast


def _g(obj: Any, name: str, default: Any = None) -> Any:
    """兼容 VlogScene 对象或 dict:取字段。"""
    if isinstance(obj, dict):
        return cast("dict[str, Any]", obj).get(name, default)
    return getattr(obj, name, default)


def _scene_dur(sc: Any) -> float:
    # rng 保持 Any(不 isinstance 收窄,避免 tuple[Unknown] 触发 reportUnknown*)。
    rng: Any = _g(sc, "output_range_s")
    try:
        if rng is not None and len(rng) == 2:
            return max(0.0, float(rng[1]) - float(rng[0]))
    except (TypeError, ValueError):
        pass
    return 0.0


# 开场/收尾的场次类型词汇(命中即视为"有钩子/有落点")。
_HOOK_TYPES = {"cold_open", "comedy_beat", "emotional_peak", "reaction"}
_OUTRO_TYPES = {"outro", "emotional_peak", "reflection"}


def conflict_issues(
    scenes: Sequence[Any],
    *,
    narration_script: Sequence[str] | None = None,
    key_quotes: Sequence[str] | None = None,
    goal_len_min: float | None = None,
    goal_len_max: float | None = None,
    expect_oscillation: bool = True,
) -> list[str]:
    """检出装配好的时间线 vs 编导意图的全局冲突,返回 issue 列表(空=全过)。

    检查(启发式,可观测):
      1. 节奏错位:全片没有快慢对比(所有场同一 pace / 时长方差趋零)→ 平。
      2. 叙事不连贯:开场首场不是钩子型 / 收尾末场不是落点型。
      3. 时长预算:总时长偏离 goal 区间。
      4. 慢场堆叠:连续 ≥3 个 slow/hold 场(拖节奏,规则 #26)。
      5. 旁白纪律:narration_script 第 1 句为空(开场没钩子=治"开头没声音")。

    ``expect_oscillation``:**按 VLOG 类型分化**——治愈/电影感这类片的哲学就是平缓/慢、
    刻意不做快慢振荡,对它们跳过 #1(节奏平)/#4(慢场堆叠)/等长节拍器 检查,否则会
    把"故意的慢"误报成缺陷(一个平缓弧对旅行是失败、对治愈是目标)。默认 True(讲述/
    快节奏类);handler 对 healing/cinematic 传 False。
    """
    issues: list[str] = []
    scenes = list(scenes)
    if not scenes:
        return ["时间线为空(无场次)"]

    paces = [str(_g(sc, "pace", "medium")) for sc in scenes]
    durs = [_scene_dur(sc) for sc in scenes]

    if expect_oscillation:
        # 1) 节奏错位:快慢对比缺失(仅对"该有振荡"的类型查)
        fast = sum(1 for p in paces if p == "fast")
        slow = sum(1 for p in paces if p in ("slow", "hold"))
        if len(scenes) >= 4 and (fast == 0 or slow == 0):
            issues.append(
                f"节奏平:{len(scenes)} 场里 fast={fast}/slow={slow},缺快慢振荡(规则#26)")
        # 时长方差趋零(所有场几乎等长 = 节拍器感)
        valid = [d for d in durs if d > 0]
        if len(valid) >= 4:
            mean = sum(valid) / len(valid)
            var = sum((d - mean) ** 2 for d in valid) / len(valid)
            if mean > 0 and (var ** 0.5) / mean < 0.15:
                issues.append(
                    f"镜头几乎等长(时长变异系数 {(var**0.5)/mean:.2f}<0.15),像节拍器,无呼吸")

    # 2) 叙事不连贯:开场/收尾
    first_type = str(_g(scenes[0], "type", ""))
    last_type = str(_g(scenes[-1], "type", ""))
    if first_type and first_type not in _HOOK_TYPES:
        issues.append(f"开场首场 type={first_type} 不是钩子型,开场缺抓手")
    if last_type and last_type not in _OUTRO_TYPES:
        issues.append(f"收尾末场 type={last_type} 不是落点型,收尾戛然而止")

    # 3) 时长预算
    total = sum(durs)
    if goal_len_max and total > goal_len_max * 1.15:
        issues.append(f"总时长 {total:.0f}s 超目标上限 {goal_len_max:.0f}s 15%+")
    if goal_len_min and total < goal_len_min * 0.85:
        issues.append(f"总时长 {total:.0f}s 低于目标下限 {goal_len_min:.0f}s 15%+")

    # 4) 慢场堆叠(连续 ≥3 个 slow/hold)—— 仅对"该有振荡"的类型查(治愈刻意慢场连放)
    if expect_oscillation:
        run = 0
        for p in paces:
            run = run + 1 if p in ("slow", "hold") else 0
            if run >= 3:
                issues.append("连续 ≥3 个慢场堆叠,拖节奏(规则#26:慢场别连放)")
                break

    # 5) 旁白纪律:开场钩子 —— 脊柱的**第 1 句**必须是钩子(不是"某处有内容")。
    if narration_script:
        if not str(narration_script[0]).strip():
            issues.append("旁白脚本首句为空,开场没钩子(治'开头没声音')")

    return issues
