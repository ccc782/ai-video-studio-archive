"""最后一公里 · 机械闸门一:收紧不重排(D1)的拓扑校验器。

升级方案(docs/TIMELINE_LLM_UPGRADE_PLAN_2026-06.html)拍板 D1:
闸门按 op 的**实际 changes 拓扑**校验,不按 op kind 名——因为同一个
``removeTimeRanges`` 既能安全去废料、也能越界删句改叙事(timeline-ops.ts:1082
注册为"内容级删句"),op-kind 名白名单是纸的。

本模块把"收紧不重排"落成可机器断言的三条拓扑不变量,对一次编辑的
**前后时间线快照**做对比(快照 = clip 列表,每个 clip 至少有
trackIndex / id / startTime / duration / source):

  1. 不新增素材:after 的素材源集合 ⊆ before。可以丢源(删光某源的 clip),
     不可凭空引入新源 —— 这是"绝不新增素材"。
  2. 不重排:每条轨道上**两端都幸存**的 clip,其相对先后顺序不变 ——
     这是"不调换 clip 序列顺序"。(split 产生的新 id 不在幸存集合里,自然放行;
     ripple-delete 删掉的 clip 也不在幸存集合里,顺序仍判等。)
  3. 收紧不扩:after 的时间线总时长 ≤ before —— 去废料/合拢只会变短或不变,
     拉长 = 在揭示新内容或改叙事覆盖。

设计取舍:这三条故意只认 timeline 拓扑事实(源/顺序/总时长),不理解内容,
因此 split / ripple-delete / 合拢空隙 / 微调对齐 这些"收紧"操作天然通过,
而"换源、调换顺序、拉长揭示新内容"这些"重排/扩写"操作被挡下——正是 D1 要的边界。

这是 D1 从口号变成代码断言的核心;前端 apply 边界与 CLI verifier 都应在
emit/apply 前过它。配套闸门二(内容无关 D2)见 tests/test_lastmile_content_agnostic.py。
"""

from __future__ import annotations

from typing import Any, TypedDict, cast

# 总时长比较容差(秒),吸收浮点误差。
_EPS = 1e-6


class ClipSnapshot(TypedDict, total=False):
    """一次编辑前后做对比所需的最小 clip 视图。"""
    trackIndex: int
    id: str
    startTime: float
    duration: float
    source: str  # 素材源标识(assetId / 文件路径);缺省回退到 id


def _source_of(clip: ClipSnapshot) -> str:
    src = clip.get("source")
    return src if isinstance(src, str) and src else str(clip.get("id", ""))


def _sources(clips: list[ClipSnapshot]) -> set[str]:
    return {_source_of(c) for c in clips}


def _ids(clips: list[ClipSnapshot]) -> set[str]:
    return {str(c.get("id", "")) for c in clips}


def _total_span(clips: list[ClipSnapshot]) -> float:
    if not clips:
        return 0.0
    return max(float(c.get("startTime", 0.0)) + float(c.get("duration", 0.0)) for c in clips)


def _order_per_track(clips: list[ClipSnapshot]) -> dict[int, list[str]]:
    """每条轨道按 startTime 排序后的 clip id 序列。"""
    ordered = sorted(clips, key=lambda c: (int(c.get("trackIndex", 0)), float(c.get("startTime", 0.0))))
    by: dict[int, list[str]] = {}
    for c in ordered:
        by.setdefault(int(c.get("trackIndex", 0)), []).append(str(c.get("id", "")))
    return by


def check_tighten_only(
    before: list[ClipSnapshot],
    after: list[ClipSnapshot],
) -> list[str]:
    """对比编辑前后快照,返回违反"收紧不重排"的中文说明列表;空 = 通过。"""
    violations: list[str] = []

    # 1 · 不新增素材
    new_sources = _sources(after) - _sources(before)
    if new_sources:
        violations.append(f"新增素材源(违反『不新增素材』): {sorted(new_sources)}")

    # 2 · 不重排(两端都幸存的 clip 相对顺序不变)
    common = _ids(before) & _ids(after)
    before_order = _order_per_track(before)
    after_order = _order_per_track(after)
    for track_index in sorted(set(before_order) | set(after_order)):
        b_seq = [i for i in before_order.get(track_index, []) if i in common]
        a_seq = [i for i in after_order.get(track_index, []) if i in common]
        if b_seq != a_seq:
            violations.append(
                f"轨道 {track_index} 幸存片段顺序被改(违反『不重排』): {b_seq} → {a_seq}"
            )

    # 3 · 收紧不扩
    b_total, a_total = _total_span(before), _total_span(after)
    if a_total > b_total + _EPS:
        violations.append(
            f"时间线总时长被拉长(违反『收紧』): {b_total:.3f}s → {a_total:.3f}s"
        )

    return violations


def assert_tighten_only(before: list[ClipSnapshot], after: list[ClipSnapshot]) -> None:
    """断言版:有违规即抛 AssertionError(供 apply 边界/verifier 当硬关卡)。"""
    v = check_tighten_only(before, after)
    if v:
        raise AssertionError("机械闸门一(收紧不重排 · D1)失守:\n  " + "\n  ".join(v))


def clips_from_timeline(timeline: dict[str, Any]) -> list[ClipSnapshot]:
    """从 description/timeline 结构(tracks[].clips[])抽出对比快照。

    兼容 timeline_chat 的 description 形态:tracks[{index, clips:[{id,startTime,duration,assetId?}]}]。
    """
    out: list[ClipSnapshot] = []
    tracks = cast("list[dict[str, Any]]", timeline.get("tracks") or [])
    for t in tracks:
        ti = int(t.get("index", t.get("trackIndex", 0)))
        clips = cast("list[dict[str, Any]]", t.get("clips") or [])
        for c in clips:
            out.append({
                "trackIndex": ti,
                "id": str(c.get("id", "")),
                "startTime": float(c.get("startTime", c.get("start", 0.0))),
                "duration": float(c.get("duration", 0.0)),
                "source": str(c.get("assetId", c.get("source", c.get("id", "")))),
            })
    return out
