"""出片就绪度判定 —— 出片前「素材齐不齐能不能生成」的确定性预检。

与 ``seedance_lint`` 互补:lint 查**写法规范**(时长枚举/台词前缀/@图N 引用名),
readiness 查**生产前置素材是否齐备**(提示词在不在/静帧出了没/角色有没有资产/模型配了没)。
借鉴 Forget-C/Jellyfish ``shot_video_readiness.py`` 的「逐项 check 返回 {key,ok,message}」
思路,但落在我们的 manifest(.adudir / live dump)纯数据上,不依赖后端 ORM。

实战依据:相当比例的 ``videoStatus=error`` 不是模型质量问题,而是「image 模式但静帧没出 /
@图N 引用名拼错 / 角色没建资产 / 工程没选视频模型」——这些带着钱进去必然失败。本引擎在
出片前逐项点名,前端以 checklist 展示(比聚合 toast 可操作),减少白扣费。

三处共用:CLI(未来 ``project readiness``)、HTTP ``POST /api/popcut/readiness-shots``、回归。
"""

from __future__ import annotations

from dataclasses import dataclass, field

from popcut._json_typing import JsonDict, as_str, dict_list, first_list
from popcut.at_refs import extract_at_ref_names
from popcut.seedance_lint import duration_range_for_model

# 需要静帧(首帧图)作输入的出片模式;omni/文生视频 不强制要静帧。
_NEEDS_FIRST_FRAME = frozenset({"image", "firstlast"})
_DONE = "done"


@dataclass
class ReadinessCheck:
    key: str          # 机器可读,如 'first_frame'
    ok: bool
    message: str

    def to_dict(self) -> dict[str, object]:
        return {"key": self.key, "ok": self.ok, "message": self.message}


@dataclass
class ShotReadiness:
    ref: str                                  # 'E2#7'
    shot_id: str
    ready: bool
    checks: list[ReadinessCheck] = field(default_factory=list["ReadinessCheck"])

    def to_dict(self) -> dict[str, object]:
        return {"ref": self.ref, "shotId": self.shot_id, "ready": self.ready,
                "checks": [c.to_dict() for c in self.checks]}


@dataclass
class ReadinessReport:
    shots: list[ShotReadiness] = field(default_factory=list["ShotReadiness"])
    model_ok: bool = True
    model_message: str = ""

    @property
    def ready_count(self) -> int:
        return sum(1 for s in self.shots if s.ready)

    @property
    def blocked_count(self) -> int:
        return sum(1 for s in self.shots if not s.ready)

    def to_dict(self) -> dict[str, object]:
        return {
            "modelOk": self.model_ok,
            "modelMessage": self.model_message,
            "readyCount": self.ready_count,
            "blockedCount": self.blocked_count,
            "shots": [s.to_dict() for s in self.shots],
        }


def _episodes(pc: JsonDict) -> list[tuple[int, list[JsonDict]]]:
    eps = dict_list(pc.get("episodes"))
    if eps:
        return [(i + 1, dict_list(e.get("shotCards"))) for i, e in enumerate(eps)]
    return [(1, dict_list(pc.get("shotCards")))]


def check_shot_readiness(
    card: JsonDict, *, ref: str,
    asset_names: frozenset[str],
    char_ids: frozenset[str],
    duration_range: tuple[int, int],
) -> ShotReadiness:
    """单镜就绪度(可独立用于 live bridge 出片前增量预检)。"""
    checks: list[ReadinessCheck] = []

    def add(key: str, ok: bool, msg: str) -> None:
        checks.append(ReadinessCheck(key, ok, msg))

    # 1. 提示词:customVideoPrompt 或 description 至少一个非空
    prompt = as_str(card.get("customVideoPrompt")).strip() or as_str(card.get("description")).strip()
    add("prompt", bool(prompt), "已有视频提示词" if prompt else "无提示词(customVideoPrompt/description 均空)——无法生成")

    # 2. 时长:数值且在模型档内
    dur = card.get("durationSec")
    lo, hi = duration_range
    dur_ok = isinstance(dur, (int, float)) and lo <= dur <= hi
    add("duration", dur_ok, f"时长 {dur}s 合规" if dur_ok else f"时长 {dur}s 不在 {lo}-{hi}s 区间")

    # 3. 静帧:image/firstlast 模式必须先有静帧(imageStatus=done);omni/文生 不强制
    mode = as_str(card.get("videoGenMode"))
    if mode in _NEEDS_FIRST_FRAME:
        img_done = as_str(card.get("imageStatus")) == _DONE and bool(first_list(card.get("imageHistory")))
        add("first_frame", img_done,
            "首帧静帧已就绪" if img_done else f"{mode} 模式需先出静帧(当前 imageStatus={card.get('imageStatus')!r})")
    else:
        add("first_frame", True, f"{mode or 'omni'} 模式无需预生静帧")

    # 4. @图N 引用名都能在素材名册里找到(拼错/改名会丢参考图绑定)
    bad_refs = [n for n in extract_at_ref_names(as_str(card.get("description"))) if n and n not in asset_names]
    add("refs_resolvable", not bad_refs,
        "@图N 引用均可解析" if not bad_refs else f"@图N 引用未在素材名册: {bad_refs}")

    # 5. 出场角色都建了资产(characterIds 对得上 character 类资产),否则参考图绑不上
    cids = [str(c) for c in first_list(card.get("characterIds")) if str(c)]
    missing = [c for c in cids if c not in char_ids]
    add("characters_assets", not missing,
        "出场角色资产齐备" if not missing else f"{len(missing)} 个角色无对应资产条目")

    ready = all(c.ok for c in checks)
    return ShotReadiness(ref=ref, shot_id=as_str(card.get("id")), ready=ready, checks=checks)


def readiness_for_popcut(pc: JsonDict, *, pending_only: bool = True,
                         ep_filter: int = 0) -> ReadinessReport:
    """整工程出片就绪度。``pending_only`` 只看还没出片的镜(出片前预检的默认关注面)。"""
    report = ReadinessReport()
    assets = dict_list(pc.get("assetEntries"))
    asset_names = frozenset(as_str(a.get("name")) for a in assets if a.get("name"))
    char_ids = frozenset(as_str(a.get("id")) for a in assets
                         if a.get("category") == "character" and a.get("id"))
    model = as_str(pc.get("videoGenModel"))
    dur_range = duration_range_for_model(model)

    report.model_ok = bool(model)
    report.model_message = f"工程视频模型: {model}" if model else "工程未选视频模型(videoGenModel 为空)"

    for ep_num, cards in _episodes(pc):
        if ep_filter and ep_num != ep_filter:
            continue
        for card in cards:
            if pending_only and as_str(card.get("videoStatus")) == _DONE:
                continue
            ref = f"E{ep_num}#{card.get('order')}"
            report.shots.append(check_shot_readiness(
                card, ref=ref, asset_names=asset_names,
                char_ids=char_ids, duration_range=dur_range))
    return report


__all__ = [
    "ReadinessCheck", "ShotReadiness", "ReadinessReport",
    "check_shot_readiness", "readiness_for_popcut",
]
