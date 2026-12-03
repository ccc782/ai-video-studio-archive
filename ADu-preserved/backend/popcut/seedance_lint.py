"""Seedance 2.0 规范的**机器校验**形态(与 seedance_guide 同源,确定性兜底)。

``seedance_guide.SEEDANCE_PROMPT_GUIDE`` 以提示词形态求模型遵守规范;本模块把同一套规则
派生成纯函数检查,在三处共用兜底强制:
  · CLI  ``adudir project lint``(离线 .adudir 打磨)
  · HTTP ``POST /api/popcut/lint-shots``(app 生成前预检 / live bridge 应用前)
  · ``cli/verify.py`` 的 verifier(回归)

2026-06 归途2 实战依据:agent 打磨轮产出过 4s 时长、台词双前缀、非法景别枚举、重复 id、
@图N 引用不在素材、音色配错——全部靠这套检查(当时手写)扫出。规则变更时改 guide 的
表述、改这里的实现,两处必须同步(见 tests/test_seedance_lint.py 的同源 pin)。

返回 ``LintIssue`` 列表;``severity='error'`` 阻断应用,``'warning'`` 仅提示。
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from popcut._json_typing import JsonDict, as_str, dict_list, first_list
from popcut.at_refs import extract_at_ref_names  # @图N（…）单一真源(含嵌套括号修复)

# ── 规则常量(与 seedance_guide 数值同源;guide 是叙述,这里是机器形态) ──────────
DURATION_MIN, DURATION_MAX = 4, 15          # Seedance 2.0 API 范围(guide: SB_DURATION_TABLE)

# 时长按工程的 videoGenModel 分档(与 frontend/lib/models.ts MODEL_CAPS 同源)。
# 归途/重生之我有GPT dogfood 实证:veo 工程的 4s 镜被 Seedance 档误报 → 必须按模型判。
# 前缀匹配;未识别模型回退 Seedance 档(本 app 的创作主档)。
_DURATION_BY_MODEL: tuple[tuple[str, tuple[int, int]], ...] = (
    ("veo", (4, 8)),            # veo 3.x discrete 4/6/8(提交时 snap,范围判即可)
    ("grok", (1, 10)),
    ("kling", (5, 10)),
)


def duration_range_for_model(model: str) -> tuple[int, int]:
    m = (model or "").lower()
    for prefix, rng in _DURATION_BY_MODEL:
        if prefix in m:
            return rng
    return (DURATION_MIN, DURATION_MAX)
DIALOGUE_MAX_CHARS = 68                     # 口型音频 ≤15.2s,中文≈4.5字/秒(guide 第5条)
VALID_SHOT_TYPES = frozenset({"ECU", "CU", "MCU", "MS", "MWS", "WS", "EWS"})
VALID_MOVEMENTS = frozenset({"static", "push", "pull", "pan", "tilt", "track", "orbit", "handheld"})
WIDE_SHOTS_PORTRAIT_WARN = frozenset({"EWS"})   # 9:16 竖屏大全景易畸形(guide 画幅适配,警告级)

# 台词前缀 "角色名：" —— TTS 会照念,必须剥(guide 第5条)。与前端 stripSpeakerLabel 同口径。
_DLG_PREFIX_RE = re.compile(r"^\s*([^：:\n（(]{1,8})(?:（[^）]*）|\([^)]*\))?[：:]\s*\S")
# 台词里出现 ≥2 个不同 "X：" 标签 → 多说话人混在一镜(guide: 一镜一说话人)
_DLG_SPEAKER_TAG_RE = re.compile(r"([^\s：:\n，。、！？…「」『』()（）]{1,8})[：:]")
_CJK_RE = re.compile(r"[一-鿿]")
_TIMED_DESCRIPTION_RE = re.compile(r"(?:^|[。；;\s])\[?0(?:s|秒)?[–—-]")
_PROMPT_SLOP = (
    "电影感", "氛围感", "高级感", "质感", "大片既视感", "震撼", "唯美", "张力",
    "戏剧性", "气场全开", "意味深长", "意味不明", "紧张压抑", "8K", "masterpiece",
    "Unreal Engine", "RAW",
)


@dataclass
class LintIssue:
    severity: str           # 'error' | 'warning'
    code: str               # 机器可读,如 'duration-range'
    ref: str                # 'E2#7' / 'asset:爷爷 林守义' / 'project'
    message: str

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "ref": self.ref, "message": self.message}


@dataclass
class LintReport:
    issues: list[LintIssue] = field(default_factory=list["LintIssue"])

    @property
    def errors(self) -> list[LintIssue]:
        return [i for i in self.issues if i.severity == "error"]

    @property
    def warnings(self) -> list[LintIssue]:
        return [i for i in self.issues if i.severity == "warning"]

    @property
    def ok(self) -> bool:
        return not self.errors

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "error_count": len(self.errors),
            "warning_count": len(self.warnings),
            "issues": [i.to_dict() for i in self.issues],
        }


def _load_voice_catalog_ids() -> frozenset[str]:
    """前端 voice-presets-data.json 是 AssetEntry.voiceId 的唯一目录源
    (memory: 全局统一 TTS 音色选择器/voice_catalog)。找不到文件时返回空集 → 跳过音色检查
    (部署环境可能没有 frontend 目录),而不是误报。"""
    here = Path(__file__).resolve()
    for base in [here.parents[2], here.parents[1]]:   # repo root / backend
        p = base / "frontend" / "lib" / "voice-presets-data.json"
        if p.exists():
            try:
                data: Any = json.loads(p.read_text(encoding="utf-8"))
                items = dict_list(first_list(data))
                return frozenset(as_str(it.get("id")) for it in items if it.get("id"))
            except Exception:
                return frozenset()
    return frozenset()


_VOICE_IDS = _load_voice_catalog_ids()


def _episodes(pc: JsonDict) -> list[tuple[int, list[JsonDict]]]:
    eps = dict_list(pc.get("episodes"))
    if eps:
        return [(i + 1, dict_list(e.get("shotCards"))) for i, e in enumerate(eps)]
    return [(1, dict_list(pc.get("shotCards")))]


def _shot_ref(ep_num: int, card: JsonDict) -> str:
    return f"E{ep_num}#{card.get('order')}"


def lint_shot(card: JsonDict, *, ref: str, asset_names: frozenset[str],
              aspect_ratio: str = "",
              duration_range: tuple[int, int] = (DURATION_MIN, DURATION_MAX),
              model: str = "") -> list[LintIssue]:
    """单镜检查(可独立用于 live bridge 增量校验)。"""
    out: list[LintIssue] = []

    def err(code: str, msg: str) -> None:
        out.append(LintIssue("error", code, ref, msg))

    def warn(code: str, msg: str) -> None:
        out.append(LintIssue("warning", code, ref, msg))

    # 结构
    st = card.get("shotType")
    if st not in VALID_SHOT_TYPES:
        err("shot-type", f"景别 {st!r} 不在合法枚举 {sorted(VALID_SHOT_TYPES)}")
    mv = card.get("cameraMovement")
    if mv not in VALID_MOVEMENTS:
        err("camera-movement", f"运镜 {mv!r} 不在合法枚举(高级运镜写 cameraNote)")
    dur = card.get("durationSec")
    lo, hi = duration_range
    if not isinstance(dur, (int, float)) or not (lo <= dur <= hi):
        err("duration-range",
            f"时长 {dur}s 超出 {model or 'Seedance 2.0'} 单段 {lo}-{hi}s")

    # 提示词可执行性。历史工程先以 warning 暴露，避免一次规范升级把全部旧项目
    # 锁死；polish_plan 对新写入 description 采用 error 级 schema 闸门。
    desc = as_str(card.get("description")).strip()
    if not desc:
        err("description-empty", "description 为空——视频模型没有可执行画面指令")
    else:
        slop = [token for token in _PROMPT_SLOP if token in desc]
        if slop:
            warn("prompt-slop", f"description 含空洞/跨模型词 {slop}——改成可观测动作、光线或镜头物理")
        if isinstance(dur, (int, float)) and dur >= 10 and not _TIMED_DESCRIPTION_RE.search(desc):
            warn("long-shot-no-timing", "≥10s 镜头未从 0 秒开始分段描述动作与运镜，Seedance 容易漏执行后半段")

    # 台词
    dlg = as_str(card.get("dialogue")).strip()
    if dlg:
        if _DLG_PREFIX_RE.match(dlg):
            err("dialogue-prefix",
                "台词带「角色名：」前缀(TTS 会照念,且与 speakerId 拼接成双前缀)——纯台词放 dialogue,说话人放 speakerId")
        tags = {m.group(1) for m in _DLG_SPEAKER_TAG_RE.finditer(dlg)}
        if len(tags) >= 2:
            err("dialogue-multi-speaker", f"台词疑似含多个说话人标签 {sorted(tags)}——一镜一说话人,请拆镜")
        cjk = len(_CJK_RE.findall(dlg))
        if cjk > DIALOGUE_MAX_CHARS:
            err("dialogue-too-long",
                f"台词 {cjk} 个汉字 > {DIALOGUE_MAX_CHARS}(口型音频 15.2s 上限)——拆镜或精简")
        if not as_str(card.get("speakerId")).strip():
            if len(first_list(card.get("characterIds"))) > 1:
                warn("speaker-unset", "多角色台词镜未指定 speakerId,将回退 characterIds[0],易配错人")

    # 音效(guide 第3条:最易忽视、最影响成片)
    if not as_str(card.get("soundNote")).strip():
        warn("sound-empty", "soundNote 为空——每镜应给环境音/动作音效/BGM 基调")

    # @图N 引用名必须能在素材里找到
    for name in extract_at_ref_names(as_str(card.get("description"))):
        if name and name not in asset_names:
            err("at-ref-unknown", f"@图N 引用「{name}」不在工程素材名册中(改名/拼错会丢参考图绑定)")

    # 画幅适配(警告级)
    if aspect_ratio == "9:16" and st in WIDE_SHOTS_PORTRAIT_WARN:
        warn("portrait-wide-shot", "9:16 竖屏 + 大全景(EWS)易构图畸形,建议改 WS 或在描述里明确竖构图")

    return out


def lint_popcut(pc: JsonDict) -> LintReport:
    """整工程检查:逐镜规则 + 工程级(id 唯一/order 单调/音色 catalog)。"""
    report = LintReport()
    assets = dict_list(pc.get("assetEntries"))
    asset_names = frozenset(as_str(a.get("name")) for a in assets if a.get("name"))
    char_ids = {as_str(a.get("id")) for a in assets if a.get("category") == "character"}
    aspect = as_str(pc.get("aspectRatio"))
    model = as_str(pc.get("videoGenModel"))
    dur_range = duration_range_for_model(model)

    seen_ids: dict[str, str] = {}
    for ep_num, cards in _episodes(pc):
        prev_order = -1
        for card in cards:
            ref = _shot_ref(ep_num, card)
            report.issues.extend(lint_shot(card, ref=ref, asset_names=asset_names,
                                           aspect_ratio=aspect, duration_range=dur_range,
                                           model=model))
            cid = str(card.get("id") or "")
            if not cid:
                report.issues.append(LintIssue("error", "id-missing", ref, "缺少 id"))
            elif cid in seen_ids:
                report.issues.append(LintIssue(
                    "error", "id-duplicate", ref, f"id 与 {seen_ids[cid]} 重复({cid})——会导致渲染/更新错乱"))
            else:
                seen_ids[cid] = ref
            order = card.get("order")
            if isinstance(order, int):
                if order <= prev_order:
                    report.issues.append(LintIssue("error", "order-monotonic", ref,
                                                   f"order={order} 未严格递增(前一镜 {prev_order})"))
                prev_order = order
            sp = as_str(card.get("speakerId"))
            if sp and sp not in char_ids:
                report.issues.append(LintIssue("error", "speaker-unknown", ref,
                                               f"speakerId={sp} 不是工程内角色资产"))

    # 资产级:音色 catalog(catalog 读不到则跳过,不误报)
    if _VOICE_IDS:
        for a in assets:
            if a.get("category") != "character":
                continue
            vid = as_str(a.get("voiceId"))
            if vid and vid not in _VOICE_IDS:
                report.issues.append(LintIssue(
                    "error", "voice-unknown", f"asset:{a.get('name')}",
                    f"voiceId={vid} 不在音色目录(voice-presets-data.json)——生成时取不到参考音频"))
    return report


__all__ = [
    "LintIssue", "LintReport", "lint_shot", "lint_popcut",
    "DURATION_MIN", "DURATION_MAX", "DIALOGUE_MAX_CHARS",
    "VALID_SHOT_TYPES", "VALID_MOVEMENTS",
]
