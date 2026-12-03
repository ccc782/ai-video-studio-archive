"""最后一公里 · 卡点「统一过场(Transition Normalizer)」确定性核心。

升级方案能力地图:把整片散落的硬切/各种时长叠化一键归一成统一风格
(全硬切 or 统一 N 帧叠化)。剪辑师收尾最高频、最确定、近乎零成本的一招。
changes 拓扑只动转场属性,不改 clip 序列 —— 过机械闸门一。纯确定性,无 AI。
"""

from __future__ import annotations

from typing import Literal, TypedDict

TransitionStyle = Literal["hardcut", "dissolve"]


class ClipTransition(TypedDict):
    id: str
    type: str          # 'none' | 'dissolve' | ...
    durationSec: float


class TransitionChange(TypedDict):
    id: str
    type: str
    durationSec: float


def plan_unify_transitions(
    clips: list[ClipTransition],
    target_style: TransitionStyle,
    dissolve_sec: float = 0.5,
) -> list[TransitionChange]:
    """把所有片段转场归一成目标风格;只对与目标不一致的片段产出变更。"""
    if target_style == "hardcut":
        want_type, want_dur = "none", 0.0
    else:
        want_type, want_dur = "dissolve", dissolve_sec

    changes: list[TransitionChange] = []
    for c in clips:
        cur_type = str(c.get("type", "none"))
        cur_dur = float(c.get("durationSec", 0.0))
        if cur_type != want_type or abs(cur_dur - want_dur) > 1e-6:
            changes.append({"id": str(c["id"]), "type": want_type, "durationSec": want_dur})
    return changes
