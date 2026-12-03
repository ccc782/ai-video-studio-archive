"""最后一公里 · 招牌「整理一下(Tidy & Fix)」确定性核心。

升级方案(docs/TIMELINE_LLM_UPGRADE_PLAN_2026-06.html)能力地图 · 基础操作自动化:
「整理一下」一次清掉杂活——合拢非故意空隙、报告意外重叠、修复失链/孤儿/错轨。
本模块先落**确定性、近乎不会错**的两块:
  • plan_close_gaps:把每条轨道上片段间的空隙合拢(后段顺次左移贴齐前段尾),
    保持首片位置、保持顺序、只缩短不拉长 —— 天然过机械闸门一「收紧不重排」。
  • detect_overlaps:报告同轨重叠(v1 只报告不自动改;自动分离会改顺序/拉长,
    属判断题,留给提案层人工裁决,不进确定性一键)。

纯函数、内容无关(只认 trackIndex/startTime/duration/id),不理解内容在讲什么 ——
过机械闸门二。产出可直接喂 check_tighten_only 自检(见 lastmile_gates)。
"""

from __future__ import annotations

from typing import TypedDict

from .lastmile_gates import ClipSnapshot

# 小于此秒数的相邻间隙视为"贴合误差",不算空隙(避免抖动)。
_GAP_EPS = 0.001


class GapFinding(TypedDict):
    trackIndex: int
    afterClipId: str   # 空隙位于此片段之后
    start: float
    end: float


class OverlapFinding(TypedDict):
    trackIndex: int
    clipAId: str
    clipBId: str
    start: float
    end: float


class TidyPlan(TypedDict):
    before: list[ClipSnapshot]
    after: list[ClipSnapshot]
    gaps: list[GapFinding]
    overlaps: list[OverlapFinding]


def _by_track(clips: list[ClipSnapshot]) -> dict[int, list[ClipSnapshot]]:
    out: dict[int, list[ClipSnapshot]] = {}
    for c in clips:
        out.setdefault(int(c.get("trackIndex", 0)), []).append(c)
    for ti in out:
        out[ti].sort(key=lambda c: float(c.get("startTime", 0.0)))
    return out


def detect_gaps(clips: list[ClipSnapshot]) -> list[GapFinding]:
    """每条轨道上相邻片段之间 > _GAP_EPS 的空隙。"""
    gaps: list[GapFinding] = []
    for ti, track in _by_track(clips).items():
        for prev, cur in zip(track, track[1:]):
            prev_end = float(prev.get("startTime", 0.0)) + float(prev.get("duration", 0.0))
            cur_start = float(cur.get("startTime", 0.0))
            if cur_start - prev_end > _GAP_EPS:
                gaps.append({
                    "trackIndex": ti, "afterClipId": str(prev.get("id", "")),
                    "start": prev_end, "end": cur_start,
                })
    return gaps


def detect_overlaps(clips: list[ClipSnapshot]) -> list[OverlapFinding]:
    """每条轨道上相邻片段的重叠区间(同轨)。"""
    overlaps: list[OverlapFinding] = []
    for ti, track in _by_track(clips).items():
        for prev, cur in zip(track, track[1:]):
            prev_end = float(prev.get("startTime", 0.0)) + float(prev.get("duration", 0.0))
            cur_start = float(cur.get("startTime", 0.0))
            if prev_end - cur_start > _GAP_EPS:
                overlaps.append({
                    "trackIndex": ti, "clipAId": str(prev.get("id", "")),
                    "clipBId": str(cur.get("id", "")),
                    "start": cur_start, "end": min(prev_end, cur_start + float(cur.get("duration", 0.0))),
                })
    return overlaps


def plan_close_gaps(clips: list[ClipSnapshot]) -> TidyPlan:
    """产出"合拢空隙"后的时间线布局:每条轨道首片不动,后段顺次贴齐前段尾。

    保持片段顺序与身份(只改 startTime),只缩短不拉长 —— 过机械闸门一。
    有重叠的轨道**不强行合拢**(重叠是判断题,合拢逻辑只处理无重叠的纯空隙),
    重叠在 overlaps 里报告交人工。
    """
    before = [dict(c) for c in clips]  # 浅拷贝快照
    overlaps = detect_overlaps(clips)
    overlap_tracks = {o["trackIndex"] for o in overlaps}

    after: list[ClipSnapshot] = []
    for ti, track in _by_track(clips).items():
        if ti in overlap_tracks:
            # 有重叠的轨道原样保留(不在确定性合拢范围)
            after.extend(dict(c) for c in track)  # type: ignore[misc]
            continue
        cursor: float | None = None
        for c in track:
            nc: ClipSnapshot = dict(c)  # type: ignore[assignment]
            dur = float(c.get("duration", 0.0))
            if cursor is None:
                cursor = float(c.get("startTime", 0.0))  # 首片不动
            nc["startTime"] = cursor
            after.append(nc)
            cursor = cursor + dur
    return {
        "before": before,  # type: ignore[typeddict-item]
        "after": after,
        "gaps": detect_gaps(clips),
        "overlaps": overlaps,
    }
