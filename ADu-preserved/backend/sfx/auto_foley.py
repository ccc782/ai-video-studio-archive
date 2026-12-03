"""Auto-Foley P3a —— 给一个 shot 的描述 + 时长,**自动**产 SFX cue 时间表
(「动画事件 → 音效」桥的确定性首版,零 LLM)。时间线 + 视觉模版共用。

设计(clean-room 自 Soundify 的「检索 tagged 库 + 时序放置」思路,不抄代码):
  · 复用 P1 的共享检索(`recommend_sfx_by_query`)在**统一库**(custom + freesound + 种子 + 生成回填)
    里按描述 + 事件类型语义找音效;
  · 真人剪辑节奏放置:**入场 whoosh @0ms** + **中段 accent @~40% 时长**(够长才加);
  · 每条 cue 引用共享库 entry id —— 视觉模版当 `sfxCues`(custom_wav 直接渲染),
    时间线当建议 clip(任意 entry 经 /api/sfx-library/file 取)。

P3b(后做)接 LLM 出 `{label,start,end,gain,onscreen|offscreen}` schedule、读 narration/画面、
区分屏上/屏外;本模块是其确定性兜底 + 回归基线。
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, cast

from timeline_ai.sfx_recommender import recommend_sfx_by_query

if TYPE_CHECKING:
    from services.llm_service.llm_service import LLMService

# 事件类型 → 检索增强词(把「入场/强调」翻成库里能命中的语义)。
_ENTRANCE_HINT = "whoosh transition swipe 转场 入场"
_ACCENT_HINT = "impact pop accent hit 强调 落定"


@dataclass
class SfxCue:
    at_ms: int
    clip: str          # 共享库 entry id(= 渲染层 clip 名 / 时间线可拉)
    volume: float
    event: str         # entrance | accent
    title: str = ""    # 给 UI 展示


def _norm_sources(source_filter: "str | set[str] | frozenset[str] | None") -> set[str] | None:
    """source_filter 归一:str→单元素集合;集合原样;None→不限。"""
    if source_filter is None:
        return None
    if isinstance(source_filter, str):
        return {source_filter}
    return set(source_filter)


def _demerit(entry: Any, *, over_speech: bool) -> int:
    """内置库标注（docs/SFX_BUNDLED_LIBRARY.md）给的降序理由数：低质量、口播下不宜压人声。
    未标注条目（quality=0、非 bundled）不受影响，保持旧行为。"""
    if not getattr(entry, "bundled", False):
        return 0
    bad = 0
    if 0 < int(getattr(entry, "quality", 0) or 0) <= 2:
        bad += 1
    if over_speech and not getattr(entry, "ok_under_speech", False):
        bad += 1
    return bad


def _pick(
    query: str, entries: list[Any], *, exclude: set[str],
    source_filter: "str | set[str] | frozenset[str] | None",
    over_speech: bool = False,
) -> Any | None:
    """检索 query,返回最佳(未被 exclude、source ∈ source_filter)的 entry。
    source_filter 可为单个 source 串、一组 source 集合、或 None(不限)。
    over_speech=True(口播镜头)时优先选标注为可压人声的；低质量条目排后。"""
    allow = _norm_sources(source_filter)
    recs = recommend_sfx_by_query(query, entries, top_k=12)
    ok = [
        r.entry for r in recs
        if getattr(r.entry, "id", "") not in exclude
        and (allow is None or getattr(r.entry, "source", "") in allow)
    ]
    if not ok:
        return None
    # 稳定排序：检索分数顺序内按降序理由数重排
    return sorted(ok, key=lambda e: _demerit(e, over_speech=over_speech))[0]


def place_ms(moment_ms: int, entry: Any) -> int:
    """目标时刻 → 起播时刻：起播 = 目标时刻 − sync_at（让撞击峰值/whoosh 最快处正好对上画面）。"""
    sync_at = getattr(entry, "sync_at", None)
    if not isinstance(sync_at, (int, float)):
        return max(0, int(moment_ms))
    return max(0, int(round(moment_ms - float(sync_at) * 1000)))


def cue_volume(base: float, entry: Any, *, over_speech: bool) -> float:
    """基础音量 × 统一响度增益(norm_gain_db) × 压人声衰减(under_voiceover_db)，夹到 [0.02, 1]。"""
    db = float(getattr(entry, "norm_gain_db", 0.0) or 0.0)
    if over_speech:
        under = getattr(entry, "under_voiceover_db", None)
        if isinstance(under, (int, float)):
            db += float(under)
    return round(max(0.02, min(1.0, base * (10 ** (db / 20)))), 3)


def auto_sfx_cues(
    description: str,
    duration_ms: int,
    library_entries: list[Any],
    *,
    max_cues: int = 2,
    base_volume: float = 0.3,
    source_filter: "str | set[str] | frozenset[str] | None" = None,
    over_speech: bool = False,
) -> list[SfxCue]:
    """自动产 cue 时间表。``source_filter='custom_wav'`` 给视觉模版(只用可直接渲染的 24 个
    custom),None = 任意(时间线/通用)。确定性、纯函数 —— 同输入同输出。"""
    if not library_entries or duration_ms <= 0 or max_cues <= 0:
        return []
    cues: list[SfxCue] = []
    used: set[str] = set()

    # ① 入场 whoosh @0ms(镜切点即转场音)。
    ent = _pick(f"{description} {_ENTRANCE_HINT}", library_entries,
                exclude=used, source_filter=source_filter, over_speech=over_speech)
    if ent is not None:
        used.add(getattr(ent, "id", ""))
        cues.append(SfxCue(at_ms=0, clip=getattr(ent, "id", ""),
                           volume=cue_volume(base_volume, ent, over_speech=over_speech),
                           event="entrance", title=getattr(ent, "title", "")))

    # ② 中段 accent —— 按剩余额度 + 时长把强调音**均匀铺开**(不再只 @40% 一个),
    #    让长镜也有节奏落点。accent 数 = min(剩余额度, 时长/2.5s 上取, 3)。落点在
    #    [0.35, 0.85] 区间等分,避开开头(留给入场)与结尾(留给下一镜入场)。
    remaining = max_cues - len(cues)
    if remaining > 0 and duration_ms >= 1500:
        n_acc = max(1, min(remaining, min(3, int(duration_ms // 2500) + 1)))
        for i in range(n_acc):
            frac = 0.35 + (0.85 - 0.35) * (i / max(1, n_acc - 1)) if n_acc > 1 else 0.4
            acc = _pick(f"{description} {_ACCENT_HINT}", library_entries,
                        exclude=used, source_filter=source_filter, over_speech=over_speech)
            if acc is None:
                break
            used.add(getattr(acc, "id", ""))
            cues.append(SfxCue(at_ms=place_ms(int(duration_ms * frac), acc), clip=getattr(acc, "id", ""),
                               volume=cue_volume(base_volume * 0.85, acc, over_speech=over_speech), event="accent",
                               title=getattr(acc, "title", "")))

    cues.sort(key=lambda c: c.at_ms)
    return cues


# ── P3b：LLM 编排 ──────────────────────────────────────────────────────────
# 读 narration（说什么）+ 时长，让 LLM 出一张 SFX 时间表：每条 = 一句**具体音效描述**
# (label，英文关键词友好以便检索库)+ 时刻 + 事件类型 + 音量 + 屏上/屏外。再把每个 label
# 经共享检索落到库 entry。P3a 确定性版是它的兜底 + 回归基线（LLM 不可用/脏输出 → 回落）。
_EVENTS = ("entrance", "accent", "impact", "ambient")

_SFX_SCHEDULE_SYSTEM = (
    "你是短视频音效师。给你一段口播 narration 和镜头时长(ms)，输出一张**音效时间表**。\n"
    "只输出 JSON: {\"cues\":[{\"label\":..., \"at_ms\":..., \"event\":..., \"gain\":..., \"onscreen\":...}]}。\n"
    "规则:\n"
    "· label = 一句**具体音效**的英文关键词(便于检索音效库),如 \"whoosh transition\"、\"door slam\"、"
    "\"glass shatter\"、\"soft pop click\"、\"magic sparkle\"、\"impact thud\";别用整句中文。\n"
    "· at_ms ∈ [0, 时长];event ∈ entrance|accent|impact|ambient;gain ∈ 0.1~0.5(默认 0.3);"
    "onscreen=true 表示画面里发生(帧同步),false=氛围铺底。\n"
    "· **克制**:一个镜头最多 1 个入场(at_ms≈0) + 1~2 个强调,别堆。没有合适音效就少给/不给。\n"
    "· 只回 JSON,不要解释。"
)


def _extract_json_obj(text: str) -> dict[str, Any]:
    """从可能裹 ```json 围栏 / 前后噪声的回复里抠第一个 JSON 对象。失败 → {}。"""
    s = (text or "").strip()
    if s.startswith("```"):
        s = s.split("```", 2)[1] if s.count("```") >= 2 else s.lstrip("`")
        if s.startswith("json"):
            s = s[4:]
    a, b = s.find("{"), s.rfind("}")
    if a == -1 or b <= a:
        return {}
    try:
        obj = json.loads(s[a : b + 1])
        return cast("dict[str, Any]", obj) if isinstance(obj, dict) else {}
    except (ValueError, TypeError):
        return {}


def parse_sfx_schedule(reply: str, duration_ms: int, *, max_cues: int = 3) -> list[dict[str, Any]]:
    """把 LLM 回复 parse 成校验过的 raw cue 列表(label/at_ms/event/gain/onscreen)。
    脏输出尽量救:clamp at_ms/gain、event 白名单、label 去空、按 at_ms 排序、限额。纯函数。"""
    data = _extract_json_obj(reply)
    raw = data.get("cues")
    if not isinstance(raw, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw:  # type: ignore[assignment]
        if not isinstance(item, dict):
            continue
        c = cast("dict[str, Any]", item)
        label = str(c.get("label") or "").strip()
        if not label or len(label) > 80:
            continue
        try:
            at_ms = int(float(cast("Any", c.get("at_ms") or 0)))
        except (TypeError, ValueError):
            at_ms = 0
        at_ms = max(0, min(int(duration_ms), at_ms))
        gain_raw = c.get("gain")
        try:
            gain = float(cast("Any", gain_raw if gain_raw is not None else 0.3))
        except (TypeError, ValueError):
            gain = 0.3
        gain = max(0.05, min(1.0, gain))
        event = str(c.get("event") or "accent")
        if event not in _EVENTS:
            event = "accent"
        out.append({"label": label, "at_ms": at_ms, "event": event,
                    "gain": round(gain, 3), "onscreen": bool(c.get("onscreen", True))})
    out.sort(key=lambda x: int(x["at_ms"]))
    return out[: max(1, max_cues)]


def match_schedule_to_library(
    raw_cues: list[dict[str, Any]], library_entries: list[Any], *, source_filter: "str | set[str] | frozenset[str] | None",
    over_speech: bool = False,
) -> list[SfxCue]:
    """把 raw cue 的 label 经共享检索落到库 entry → SfxCue。命不中的 cue 丢弃(P3b 暂不接生成)。
    同一 clip 不重复用。"""
    cues: list[SfxCue] = []
    used: set[str] = set()
    for c in raw_cues:
        on = bool(c.get("onscreen", True))
        speech = over_speech and on  # 屏外铺底(ambient)本就压低，按原 gain
        e = _pick(str(c["label"]), library_entries, exclude=used, source_filter=source_filter, over_speech=speech)
        if e is None:
            continue
        eid = getattr(e, "id", "")
        used.add(eid)
        cues.append(SfxCue(at_ms=place_ms(int(c["at_ms"]), e), clip=eid,
                           volume=cue_volume(float(c["gain"]), e, over_speech=speech),
                           event=str(c["event"]), title=getattr(e, "title", "")))
    cues.sort(key=lambda x: x.at_ms)
    return cues


class LlmSfxScheduler:
    """P3b 编排器(包 LLMService.chat)。schedule() 失败/空 → 返回 [](调用方回落 P3a 确定性),
    绝不抛 —— 与 stage_plan_agent 的「薄 LLM 破例」同纪律。"""

    def __init__(self, llm: "LLMService", model: str = "") -> None:
        self._llm = llm
        self._model = model

    def schedule(
        self, narration: str, duration_ms: int, library_entries: list[Any], *,
        max_cues: int = 3, source_filter: "str | set[str] | frozenset[str] | None" = None,
    ) -> list[SfxCue]:
        if not narration.strip() or not library_entries or duration_ms <= 0:
            return []
        user = (
            f"时长={int(duration_ms)}ms。narration:\n{narration.strip()[:600]}\n\n"
            f"最多 {max_cues} 条。只回 JSON。"
        )
        try:
            reply = self._llm.chat(
                messages=[{"role": "user", "content": user}],
                system_prompt=_SFX_SCHEDULE_SYSTEM, model=self._model, max_output_tokens=600,
            )
        except Exception:  # noqa: BLE001 — LLM 不可用 → 回落确定性
            return []
        raw = parse_sfx_schedule(reply, duration_ms, max_cues=max_cues)
        # 有 narration 即口播镜头：强调音会压在人声上
        return match_schedule_to_library(raw, library_entries, source_filter=source_filter, over_speech=True)
