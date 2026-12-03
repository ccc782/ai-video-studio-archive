"""AI 体检 · 节奏(rhythm/pacing)维度 —— 纯 timeline 元数据,零媒体访问。

补 quality_detector 的空白维度(空白/碎片/孤立)之外的「节奏」信号:
  • choppy_run     主轨上连续 N+ 个亚阈值微切堆叠(机关枪剪 / 疲劳剪)
  • marathon_clip  远超时间线中位时长的超长未切镜(节奏拖沓 / 死气独白)

两者都是纯几何 / 中位数判定(内容无关,过 D2 闸门),与 flash_clip 的「单点碎片」
语义正交。检测落在本独立文件,复用 quality_detector 的 QualityMark 类型,route 侧
只做 append-only 接线 —— 把对并发热区(quality_detector.py / _routes/timeline_ai.py)
的改动压到最小。
"""

from __future__ import annotations

from timeline_ai.quality_detector import (
    DetectionMode,
    QualityMark,
    Severity,
    TimelineClipForQuality,
)


# 节奏维度独立阈值表(不碰 quality_detector 的 _METADATA_THRESHOLDS 热结构)。
# 激进档更挑剔:更高 choppy_clip_sec(更多片算"微切")、更低 min_run、更低
# marathon 倍数/下限(更多长镜被标)。
class PacingThresholds:
    __slots__ = ("choppy_clip_sec", "choppy_min_run", "marathon_mult", "marathon_floor_sec")

    def __init__(self, choppy_clip_sec: float, choppy_min_run: int,
                 marathon_mult: float, marathon_floor_sec: float) -> None:
        self.choppy_clip_sec = choppy_clip_sec
        self.choppy_min_run = choppy_min_run
        self.marathon_mult = marathon_mult
        self.marathon_floor_sec = marathon_floor_sec


_PACING_THRESHOLDS: dict[DetectionMode, PacingThresholds] = {
    "aggressive":   PacingThresholds(choppy_clip_sec=1.0, choppy_min_run=3, marathon_mult=3.0, marathon_floor_sec=15.0),
    "temperate":    PacingThresholds(choppy_clip_sec=0.8, choppy_min_run=4, marathon_mult=4.0, marathon_floor_sec=20.0),
    "conservative": PacingThresholds(choppy_clip_sec=0.6, choppy_min_run=5, marathon_mult=6.0, marathon_floor_sec=30.0),
}


def get_pacing_thresholds(mode: DetectionMode) -> PacingThresholds:
    return _PACING_THRESHOLDS.get(mode, _PACING_THRESHOLDS["temperate"])


def detect_choppy_runs(
    clips: list[TimelineClipForQuality], *,
    choppy_clip_sec: float = 0.8,
    min_run: int = 4,
) -> list[QualityMark]:
    """主轨(track_index==0)上连续 ≥min_run 个时长 < choppy_clip_sec 的微切片段
    堆叠 → 一条覆盖整段 run 的 choppy_run 标记。

    非微切 / 锁定 / 非媒体片段打断 run。suggested_action='keep'(节奏提示,不自动改)。
    与 flash_clip(单点碎片)正交:choppy 抓的是"一串"。"""
    out: list[QualityMark] = []
    main = sorted(
        [c for c in clips if c.track_index == 0],
        key=lambda c: c.timeline_start_sec,
    )
    run: list[TimelineClipForQuality] = []

    def flush() -> None:
        nonlocal run
        if len(run) >= min_run:
            first, last = run[0], run[-1]
            sev: Severity = "high" if len(run) >= min_run * 2 else "medium"
            out.append(QualityMark(
                id=f"choppy-{first.clip_id}",
                reason="choppy_run",
                severity=sev,
                start_sec=first.timeline_start_sec,
                end_sec=last.timeline_start_sec + last.duration_sec,
                description=f"{len(run)} 个微切堆叠(机关枪剪,易疲劳)",
                suggested_action="keep",
                related_clip_ids=[c.clip_id for c in run],
            ))
        run = []

    for c in main:
        if c.is_locked or not c.has_audio_or_video or c.duration_sec >= choppy_clip_sec:
            flush()
            continue
        run.append(c)
    flush()
    return out


def detect_track_overlaps(
    clips: list[TimelineClipForQuality], *,
    eps: float = 0.05,
    main_track_only: bool = True,
) -> list[QualityMark]:
    """同轨片段重叠(prev 尾压过 cur 头)→ track_overlap。

    拓扑异常诊断:正常编辑下同轨不该重叠(resolveOverlaps 会收敛),存量重叠多是
    误拖/投影 bug。默认只看主轨(track_index==0,叠加轨的"重叠"常是有意叠放,
    误报多),severity medium、suggested_action='keep'(交用户判断)。锁定/非媒体跳过。"""
    out: list[QualityMark] = []
    by_track: dict[int, list[TimelineClipForQuality]] = {}
    for c in clips:
        if c.is_locked or not c.has_audio_or_video:
            continue
        if main_track_only and c.track_index != 0:
            continue
        by_track.setdefault(c.track_index, []).append(c)
    for ti, arr in by_track.items():
        arr.sort(key=lambda c: c.timeline_start_sec)
        for prev, cur in zip(arr, arr[1:]):
            prev_end = prev.timeline_start_sec + prev.duration_sec
            overlap = prev_end - cur.timeline_start_sec
            if overlap <= eps:
                continue
            sev: Severity = "high" if overlap > cur.duration_sec * 0.5 else "medium"
            out.append(QualityMark(
                id=f"overlap-{cur.clip_id}",
                reason="track_overlap",
                severity=sev,
                start_sec=cur.timeline_start_sec,
                end_sec=min(prev_end, cur.timeline_start_sec + cur.duration_sec),
                description=f"{overlap:.1f}s 同轨重叠(轨 {ti + 1},片段意外叠加?)",
                suggested_action="keep",
                related_clip_ids=[prev.clip_id, cur.clip_id],
            ))
    return out


def _median(values: list[float]) -> float:
    s = sorted(values)
    n = len(s)
    if n == 0:
        return 0.0
    mid = n // 2
    return s[mid] if n % 2 else (s[mid - 1] + s[mid]) / 2


def detect_marathon_clips(
    clips: list[TimelineClipForQuality], *,
    median_mult: float = 4.0,
    floor_sec: float = 20.0,
) -> list[QualityMark]:
    """时长远超中位数(> max(median*mult, floor))的超长未切镜 → marathon_clip。

    用 median-relative 而非绝对阈值:适配快剪 vs 慢剪不同基准。clips<3 时中位数
    不稳,直接返空。suggested_action='keep'(可能是有意长镜)。"""
    media = [c for c in clips if not c.is_locked and c.has_audio_or_video]
    if len(media) < 3:
        return []
    median = _median([c.duration_sec for c in media])
    threshold = max(median * median_mult, floor_sec)
    out: list[QualityMark] = []
    for c in media:
        if c.duration_sec <= threshold:
            continue
        ratio = c.duration_sec / threshold if threshold > 0 else 0.0
        sev: Severity = "high" if ratio > 1.5 else "medium"
        out.append(QualityMark(
            id=f"marathon-{c.clip_id}",
            reason="marathon_clip",
            severity=sev,
            start_sec=c.timeline_start_sec,
            end_sec=c.timeline_start_sec + c.duration_sec,
            description=f"{c.duration_sec:.0f}s 超长未切镜(节奏拖沓?)",
            suggested_action="keep",
            related_clip_ids=[c.clip_id],
        ))
    return out
