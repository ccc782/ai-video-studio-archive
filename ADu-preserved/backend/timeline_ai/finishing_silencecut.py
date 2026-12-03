"""内容感知 · 静音去废话(silence auto-cut)确定性核心 —— 解析 ffmpeg silencedetect 的
stderr + 规划可剪除的死气段(纯函数,可单测)。

灵感来自 auto-editor 的「按响度阈值判该留 vs 该切」,但把它的一个决定成片质感的细节
落进核心:**margin 余量** —— 每段静音在两端各内缩 margin 秒再剪,给说话人留呼吸口,
避免切得太贴导致听感突兀(词头/尾被吃)。内缩后不足 min_cut 的段直接放弃(不值当切、
且短切会把节奏剁碎)。

与音频体检(finishing_audioqc,判整段 near_silent/clipping)、卡点(finishing_beatsnap)
正交:这个找**片内可删的空白/停顿**,产出源内秒区间,交前端映射到时间线并走 removeTimeRanges
op 真删合拢。测量是重副作用(在 service 层 spawn ffmpeg -af silencedetect);解析 + 规划
是纯字符串/算术(同输入恒同输出),抽出来单测。形态与 finishing_freezeblack 对称。
"""

from __future__ import annotations

import re
from typing import TypedDict

# silencedetect 逐行打印:
#   [silencedetect @ 0x..] silence_start: 12.34
#   [silencedetect @ 0x..] silence_end: 15.67 | silence_duration: 3.33
_SILENCE_START = re.compile(r"silence_start:\s*(-?[0-9.]+)")
_SILENCE_END = re.compile(r"silence_end:\s*(-?[0-9.]+)")


class Interval(TypedDict):
    start: float
    end: float


def parse_silence(stderr: str) -> list[Interval]:
    """从 ffmpeg stderr 抽出静音区间(源内秒,按出现顺序配对)。

    start/end 分行打印 → 按顺序配对。end 缺失(音频在静音中结束)则用 start 收尾无终点,
    跳过该段(不臆造终点)。silence_start 偶尔为负(极短起始静音)→ 钳到 0。
    """
    starts = [max(0.0, float(m)) for m in _SILENCE_START.findall(stderr)]
    ends = [float(m) for m in _SILENCE_END.findall(stderr)]
    out: list[Interval] = []
    for i, s in enumerate(starts):
        if i < len(ends) and ends[i] > s:
            out.append({"start": round(s, 3), "end": round(ends[i], 3)})
    return out


def plan_silence_cut(
    intervals: list[Interval],
    *,
    src_start: float,
    src_end: float,
    margin_sec: float = 0.15,
    min_cut_sec: float = 0.4,
) -> list[Interval]:
    """把原始静音区间(源内秒)规划成**可剪除**的死气段(源内秒)。

    - **margin 内缩**:每段两端各留 margin 秒呼吸口(避免吃掉词头/尾)。
    - **min_cut 门槛**:内缩后仍 ≥ min_cut 才剪(短停顿是节奏、不剪)。
    - **窗口钳制**:只在 clip 可见源窗口 [src_start, src_end] 内剪(trim 掉的不管)。

    纯函数;返回升序、互不重叠的可剪区间(输入 silencedetect 本就不重叠,内缩只会更分离)。
    """
    margin = max(0.0, margin_sec)
    out: list[Interval] = []
    for iv in intervals:
        a = max(iv["start"] + margin, src_start)
        b = min(iv["end"] - margin, src_end)
        if b - a >= min_cut_sec:
            out.append({"start": round(a, 3), "end": round(b, 3)})
    return out


def build_silence_filter(*, noise_db: float = -35.0, min_silence_sec: float = 0.8) -> str:
    """构造 ffmpeg -af silencedetect(只打 metadata,不改采样)。

    noise_db:低于此响度判静音(-35dB 保守,对白约 -16~-23dB;太高会误吞轻声说话)。
    min_silence_sec:短于此的静音不报(呼吸/顿号不算废话)。
    """
    return f"silencedetect=noise={noise_db}dB:d={min_silence_sec}"
