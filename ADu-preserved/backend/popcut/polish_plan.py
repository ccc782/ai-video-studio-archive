"""改动清单(polish plan)引擎 —— 外部 agent 深度打磨的结构化编辑契约。

设计原则:**agent 出创意,代码保正确**。agent 只提交本模块定义的改动清单 JSON;
schema 校验/锚点插入/order 重排/id 唯一化/打标/时长钳/台词剥前缀/音色校验,
全部由这里的确定性代码完成,应用前自动跑 ``seedance_lint``(error 即拒绝)。

同一引擎两个出口(P0/P1 共用,语义零分叉):
  · 文件路径:``adudir project apply IN.adudir plan.json -o OUT.adudir``
  · live bridge:``POST /api/project-bridge/apply``(renderer 传 popcut,返回新 popcut)

清单格式(version=1)::

    {
      "version": 1,
      "changes": [
        {"ref": "E2#7",        "action": "modify", "description": "...", "dialogue": "...",
         "speaker": "妈妈", "durationSec": 6, "shotType": "MS", "audio": "...", "reason": "...",
         "reuseVideo": true},
        {"ref": "after E2#10", "action": "new",    ...同上,另可带 "scene"/"characters"},
        {"ref": "E5#0",        "action": "delete", "reason": "..."}
      ],
      "assets": [{"name": "爷爷 林守义", "voiceId": "v2_dongfanghaoran"}],
      "episodeMode": "single"
    }

ref 语法:``EX#N``(modify/delete,N=该集现有 order)、``after EX#N`` / ``before EX#N``(new)。
同一锚点多条 new 按清单顺序依次插入。

2026-06 归途2 手工打磨(102→126 镜)是这套语义的实证来源:modify 自动存
prevDescription/prevDialogue + 打 promptUpdatedAt(对接前端「✦提示词有更新/新增」徽标)、
已生成视频引用原样保留、删除已生成镜单独警告。
"""

from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from typing import Any, cast

from popcut._json_typing import JsonDict, as_str, dict_list
from popcut.seedance_lint import (
    DURATION_MAX,
    DURATION_MIN,
    VALID_MOVEMENTS,
    VALID_SHOT_TYPES,
    LintReport,
    lint_popcut,
)

_REF_RE = re.compile(r"^(?:(after|before)\s+)?E(\d+)#(\d+)$")
# 台词「角色名：」前缀剥离 —— 与前端 stripSpeakerLabel / 归途2 修复同口径。
_DLG_PREFIX_RE = re.compile(r"^\s*([^：:\n（(]{1,8})(?:（[^）]*）|\([^)]*\))?[：:]\s*")
_QUOTE_L = "'\"「『“‘"
_QUOTE_R = "'\"」』”’"
_PROMPT_SLOP = (
    "电影感", "氛围感", "高级感", "质感", "大片既视感", "震撼", "唯美", "张力",
    "戏剧性", "气场全开", "意味深长", "意味不明", "紧张压抑", "8K", "masterpiece",
    "Unreal Engine", "RAW",
)
_TIMED_DESCRIPTION_RE = re.compile(r"(?:^|[。；;\s])\[?0(?:s|秒)?[–—-]")

_ALLOWED_ACTIONS = frozenset({"modify", "new", "delete", "keep"})
_CARD_FIELDS = frozenset({
    "ref", "action", "reason", "title", "description", "dialogue", "speaker",
    "durationSec", "shotType", "cameraMovement", "scene", "characters", "props", "audio",
    "reuseVideo",
})


class PlanError(ValueError):
    """改动清单不合法(schema/ref/枚举),带到条目的错误信息。"""


@dataclass
class ApplyResult:
    popcut: JsonDict
    applied: dict[str, int] = field(default_factory=dict[str, int])   # modify/new/delete 计数
    warnings: list[str] = field(default_factory=list[str])            # 如「删除了已生成镜」
    lint: LintReport | None = None
    # 本次清单动过的镜(modify/new,重排后的 EX#N)+ 设过音色的资产(asset:名)。
    # 把关只对它们阻断:存量工程的历史违规不应挡住一次只动几镜的打磨
    # (重生之我有GPT dogfood 实证:7 个存量 4s 镜差点拒掉一份干净清单)。
    touched_refs: list[str] = field(default_factory=list[str])
    # 合并多集为单集会重排全部镜头。此时任何 lint error 都必须阻断，不能只按
    # 原多集 ref 过滤，否则重排后的 E1#N 会绕过 touched_refs 闸门。
    full_lint_required: bool = False

    @property
    def blocking_errors(self) -> list[Any]:
        if self.lint is None:
            return []
        if self.full_lint_required:
            return list(self.lint.errors)
        touched = set(self.touched_refs)
        return [i for i in self.lint.errors if i.ref in touched]

    def to_dict(self) -> dict[str, Any]:
        return {
            "applied": self.applied,
            "warnings": self.warnings,
            "touched_refs": self.touched_refs,
            "full_lint_required": self.full_lint_required,
            "lint": self.lint.to_dict() if self.lint else None,
        }


# ── schema 校验(应用前全量过一遍,错误带条目定位) ────────────────────────────

def validate_plan(plan: JsonDict) -> list[str]:
    errs: list[str] = []
    if plan.get("version") != 1:
        errs.append("version 必须为 1")
    raw_changes: Any = plan.get("changes")
    if not isinstance(raw_changes, list):
        errs.append("changes 必须是数组")
        return errs
    n_raw = len(cast("list[Any]", raw_changes))
    changes = dict_list(raw_changes)
    if len(changes) != n_raw:
        errs.append("changes 含非对象元素")
        return errs
    for i, ch in enumerate(changes):
        where = f"changes[{i}]"
        ref, action = str(ch.get("ref", "")), str(ch.get("action", ""))
        m = _REF_RE.match(ref.strip())
        if not m:
            errs.append(f"{where}: ref={ref!r} 不合法(EX#N / after EX#N / before EX#N)")
            continue
        if action not in _ALLOWED_ACTIONS:
            errs.append(f"{where}: action={action!r} 不在 {sorted(_ALLOWED_ACTIONS)}")
            continue
        anchored = m.group(1) is not None
        if action == "new" and not anchored:
            errs.append(f"{where}: new 必须用 after/before 锚点 ref")
        if action in ("modify", "delete") and anchored:
            errs.append(f"{where}: {action} 的 ref 不能带 after/before")
        if action == "new" and not str(ch.get("description", "")).strip():
            errs.append(f"{where}: new 必须给 description")
        if action == "new" and not str(ch.get("audio", "")).strip():
            errs.append(f"{where}: new 必须给 audio(环境声/动作音效/BGM 基调)")
        reuse_video = ch.get("reuseVideo")
        if reuse_video is not None and not isinstance(reuse_video, bool):
            errs.append(f"{where}: reuseVideo 必须是布尔值")
        if reuse_video and action != "modify":
            errs.append(f"{where}: reuseVideo 只允许用于 modify")
        description = str(ch.get("description", "")).strip()
        if description:
            slop = [token for token in _PROMPT_SLOP if token in description]
            if slop:
                errs.append(f"{where}: description 含空洞/跨模型词 {slop},请改为可观测动作/光线/声音")
            duration = ch.get("durationSec")
            if isinstance(duration, (int, float)) and duration >= 10 and not _TIMED_DESCRIPTION_RE.search(description):
                errs.append(f"{where}: ≥10s 且修改 description 时必须从 0 秒开始分段写动作与运镜")
        st: Any = ch.get("shotType")
        if st is not None and st not in VALID_SHOT_TYPES:
            errs.append(f"{where}: shotType={st!r} 不合法")
        mv: Any = ch.get("cameraMovement")
        if mv is not None and mv not in VALID_MOVEMENTS:
            errs.append(f"{where}: cameraMovement={mv!r} 不合法")
        unknown = set(ch.keys()) - _CARD_FIELDS
        if unknown:
            errs.append(f"{where}: 未知字段 {sorted(unknown)}")
    raw_assets: Any = plan.get("assets", [])
    if raw_assets and not isinstance(raw_assets, list):
        errs.append("assets 必须是数组")
    episode_mode = plan.get("episodeMode")
    if episode_mode not in (None, "single"):
        errs.append("episodeMode 只支持 'single'")
    return errs


# ── 应用 ─────────────────────────────────────────────────────────────────────

def _strip_dialogue(dlg: str, name2id: dict[str, str], char_ids: set[str]) -> tuple[str, str | None]:
    """剥「角色名：」前缀 → (纯台词, 解析出的 speakerId|None)。"""
    d = (dlg or "").strip()
    sp: str | None = None
    m = _DLG_PREFIX_RE.match(d)
    if m:
        cand = name2id.get(m.group(1).strip())
        if cand in char_ids:
            sp = cand
        d = d[m.end():]
    d = d.strip().lstrip(_QUOTE_L).rstrip(_QUOTE_R).strip()
    return d, sp


def _split_names(s: str) -> list[str]:
    return [p.strip() for p in re.split(r"[/、，,]", s or "") if p.strip() and p.strip() != "-"]


def _has_video(card: JsonDict) -> bool:
    return bool(card.get("videoPath") or card.get("videoUrl") or card.get("videoHistory"))


def _existing_video(card: JsonDict) -> tuple[str, str, int | None] | None:
    """返回当前/历史已有 take 的 (url,path,index)，不读取或复制媒体文件。"""
    url = as_str(card.get("videoUrl")).strip()
    path = as_str(card.get("videoPath")).strip()
    history = dict_list(card.get("videoHistory"))
    selected_raw = card.get("selectedVideoIndex")
    selected = selected_raw if isinstance(selected_raw, int) else None
    if (not url and not path) and history:
        idx = selected if selected is not None and 0 <= selected < len(history) else len(history) - 1
        entry = history[idx]
        url = as_str(entry.get("url")).strip()
        path = as_str(entry.get("path")).strip()
        selected = idx
    if not url and not path:
        return None
    return url, path, selected


@dataclass
class _EpBucket:
    """每集的清单条目索引(modify 按 order / delete 集合 / 同锚点多 new 保序)。"""
    modify: dict[int, JsonDict] = field(default_factory=dict[int, JsonDict])
    delete: set[int] = field(default_factory=set[int])
    after: dict[int, list[JsonDict]] = field(default_factory=dict[int, list[JsonDict]])
    before: dict[int, list[JsonDict]] = field(default_factory=dict[int, list[JsonDict]])


def apply_plan(pc: JsonDict, plan: JsonDict, *, now_ms: int | None = None,
               lint_after: bool = True) -> ApplyResult:
    """把改动清单应用到 popcut dict(原地修改并返回)。

    错误策略:schema 错 / ref 找不到 → 抛 ``PlanError``(全有或全无,不留半套);
    应用后 lint 有 error 时不回滚(调用方拿着 report 决定丢弃还是 --force),
    但 ``ApplyResult.lint.ok`` 为 False。
    """
    schema_errs = validate_plan(plan)
    if schema_errs:
        raise PlanError("; ".join(schema_errs))

    now = now_ms if now_ms is not None else int(time.time() * 1000)
    assets = dict_list(pc.get("assetEntries"))
    name2id: dict[str, str] = {as_str(a.get("name")): as_str(a.get("id"))
                               for a in assets if a.get("name") and a.get("id")}
    char_ids: set[str] = {as_str(a.get("id")) for a in assets
                          if a.get("category") == "character"}
    category_by_name: dict[str, str] = {
        as_str(a.get("name")): as_str(a.get("category"))
        for a in assets if a.get("name")
    }
    result = ApplyResult(popcut=pc, applied={"modify": 0, "new": 0, "delete": 0})

    # 资产名是生成提示词的身份锚。旧实现会把拼错/不存在的名字静默丢掉，最终让
    # Seedance 在没有参考图的情况下自由发挥。应用前统一拒绝，保持整单原子性。
    for ch in dict_list(plan.get("changes")):
        speaker = as_str(ch.get("speaker")).strip()
        if speaker and category_by_name.get(speaker) != "character":
            raise PlanError(f"ref={ch.get('ref')}: 说话人「{speaker}」不在角色素材名册")
        for field_name, expected_category, category_label in (
            ("characters", "character", "角色"),
            ("scene", "scene", "场景"),
            ("props", "prop", "道具"),
        ):
            for name in _split_names(as_str(ch.get(field_name))):
                if category_by_name.get(name) != expected_category:
                    raise PlanError(
                        f"ref={ch.get('ref')}: {field_name}「{name}」不在{category_label}素材名册"
                    )

    episodes = dict_list(pc.get("episodes"))
    single = not episodes
    if single:                            # 单列工程归一成单集视图
        episodes = [{"id": "", "shotCards": dict_list(pc.get("shotCards"))}]

    # 按集索引清单条目
    by_ep: dict[int, _EpBucket] = {}
    for ch in dict_list(plan.get("changes")):
        m = _REF_RE.match(str(ch.get("ref", "")).strip())
        assert m is not None              # validate_plan 已保证
        pos, ep_num, order = m.group(1), int(m.group(2)), int(m.group(3))
        if ep_num < 1 or ep_num > len(episodes):
            raise PlanError(f"ref={ch.get('ref')}: 第 {ep_num} 集不存在(共 {len(episodes)} 集)")
        bucket = by_ep.setdefault(ep_num, _EpBucket())
        action = str(ch.get("action"))
        if action == "keep":
            continue
        if action == "modify":
            bucket.modify[order] = ch
        elif action == "delete":
            bucket.delete.add(order)
        elif pos == "before":
            bucket.before.setdefault(order, []).append(ch)
        else:                             # new, after
            bucket.after.setdefault(order, []).append(ch)

    def build_new(ch: JsonDict, ep_num: int, seq: int) -> JsonDict:
        dlg_raw = str(ch.get("dialogue", "") or "")
        dlg, sp_from_dlg = _strip_dialogue(dlg_raw, name2id, char_ids)
        sp = name2id.get(str(ch.get("speaker", "")).strip()) or sp_from_dlg
        dur = int(ch.get("durationSec") or 5)
        card: dict[str, Any] = {
            "id": f"card-plan-{now}-e{ep_num}s{seq}",
            "order": 0,
            "shotType": ch.get("shotType") or "MS",
            "cameraMovement": ch.get("cameraMovement") or "static",
            "cameraSpeed": "normal",
            "durationSec": max(DURATION_MIN, min(DURATION_MAX, dur)),
            "description": str(ch.get("description", "")),
            "dialogue": dlg,
            "lightingNote": "", "soundNote": str(ch.get("audio", "") or ""), "cameraNote": "",
            "characterIds": [name2id[n] for n in _split_names(str(ch.get("characters", "")))
                             if n in name2id],
            "characterAppearanceIds": {},
            "sceneIds": [name2id[n] for n in _split_names(str(ch.get("scene", "")))
                         if n in name2id],
            "propIds": [name2id[n] for n in _split_names(str(ch.get("props", "")))
                        if n in name2id],
            "imageStatus": "pending", "imageHistory": [], "selectedImageIndex": -1,
            "videoStatus": "pending",
            "promptUpdatedAt": now,
        }
        if sp and sp in char_ids:
            card["speakerId"] = sp
        return card

    def _apply_modify(card: JsonDict, ch: JsonDict) -> None:
        # 存打磨前文本(徽标对比),仅首次(多轮打磨保留最早原文)
        if "prevDescription" not in card:
            card["prevDescription"] = card.get("description", "")
            card["prevDialogue"] = card.get("dialogue", "")
        if "description" in ch:
            card["description"] = str(ch.get("description"))
        if "dialogue" in ch:
            dlg, sp_from_dlg = _strip_dialogue(as_str(ch.get("dialogue")), name2id, char_ids)
            card["dialogue"] = dlg
            if sp_from_dlg:
                card["speakerId"] = sp_from_dlg
        if ch.get("speaker"):
            sp = name2id.get(as_str(ch.get("speaker")).strip())
            if sp in char_ids:
                card["speakerId"] = sp
        if ch.get("shotType"):
            card["shotType"] = as_str(ch.get("shotType"))
        if ch.get("cameraMovement"):
            card["cameraMovement"] = as_str(ch.get("cameraMovement"))
        if ch.get("durationSec"):
            card["durationSec"] = max(DURATION_MIN,
                                      min(DURATION_MAX, int(ch.get("durationSec") or 5)))
        if "audio" in ch:
            card["soundNote"] = as_str(ch.get("audio"))
        # Omitted references retain their values; explicit empty strings clear them.
        # Otherwise a rewritten location can silently retain an unrelated image.
        for field_name, card_key in (
            ("scene", "sceneIds"), ("characters", "characterIds"), ("props", "propIds"),
        ):
            if field_name in ch:
                card[card_key] = [name2id[n] for n in _split_names(as_str(ch.get(field_name)))
                                  if n in name2id]
        if "characters" in ch and isinstance(card.get("characterAppearanceIds"), dict):
            card["characterAppearanceIds"] = {
                cid: appearance for cid, appearance in card["characterAppearanceIds"].items()
                if cid in card["characterIds"]
            }
        if ch.get("reuseVideo"):
            existing = _existing_video(card)
            if existing is None:  # 前置校验已保证；保留防御分支
                raise PlanError(f"ref={ch.get('ref')}: 没有可复用的已有视频")
            url, path, selected = existing
            if url:
                card["videoUrl"] = url
            if path:
                card["videoPath"] = path
            if selected is not None:
                card["selectedVideoIndex"] = selected
            card["videoStatus"] = "done"
            card.pop("videoError", None)
            card.pop("videoJobId", None)
        card["customVideoPrompt"] = None     # 旧 prompt 作废,新描述驱动 buildPrompt
        card["promptUpdatedAt"] = now

    seq = 0
    touched_ids: set[str] = set()
    for ep_num, ep in enumerate(episodes, 1):
        bucket = by_ep.get(ep_num)
        if not bucket:
            continue
        cards = dict_list(ep.get("shotCards"))
        existing_orders = {card.get("order") for card in cards}
        referenced: dict[str, set[int]] = {
            "modify": set(bucket.modify), "delete": set(bucket.delete),
            "after": set(bucket.after), "before": set(bucket.before),
        }
        for coll, orders in referenced.items():
            missing = orders - existing_orders
            if missing:
                raise PlanError(f"E{ep_num}#{sorted(missing)} 不存在,无法 {coll}")
        cards_by_order = {
            card.get("order"): card for card in cards if isinstance(card.get("order"), int)
        }
        for order, ch in bucket.modify.items():
            if ch.get("reuseVideo") and _existing_video(cards_by_order[order]) is None:
                raise PlanError(f"ref=E{ep_num}#{order}: 没有可复用的已有视频")
        out: list[JsonDict] = []
        for card in cards:
            raw_order: Any = card.get("order")
            order = raw_order if isinstance(raw_order, int) else -1
            for ch in bucket.before.get(order, []):
                seq += 1
                nc = build_new(ch, ep_num, seq)
                touched_ids.add(as_str(nc.get("id")))
                out.append(nc)
                result.applied["new"] += 1
            if order in bucket.delete:
                if _has_video(card):
                    result.warnings.append(
                        f"E{ep_num}#{order} 已有生成视频,删除后该视频不再被引用")
                result.applied["delete"] += 1
                continue
            mod = bucket.modify.get(order)
            if mod is not None:
                _apply_modify(card, mod)
                touched_ids.add(as_str(card.get("id")))
                result.applied["modify"] += 1
            out.append(card)
            for ch in bucket.after.get(order, []):
                seq += 1
                nc = build_new(ch, ep_num, seq)
                touched_ids.add(as_str(nc.get("id")))
                out.append(nc)
                result.applied["new"] += 1
        for i, card in enumerate(out):
            card["order"] = i
        ep["shotCards"] = out
        for card in out:                       # 重排后的最终 ref(把关定位用)
            if as_str(card.get("id")) in touched_ids:
                result.touched_refs.append(f"E{ep_num}#{card.get('order')}")

    if single:
        pc["shotCards"] = episodes[0]["shotCards"]
        # PopcutData's current persistence contract requires these fields.
        # Legacy inputs may omit them, but every write must normalize them so
        # conversation/dubbing surfaces can safely distinguish single episode.
        pc["episodes"] = []
        pc["activeEpisodeId"] = None
    elif plan.get("episodeMode") == "single":
        # 单片项目不应继续暴露“第1集…第5集”的产品结构。这里只改变容器，不复制
        # 卡片：原 id 和所有付费生成素材字段(videoHistory/videoUrl/videoPath)原样复用。
        flat_cards = [card for ep in episodes for card in dict_list(ep.get("shotCards"))]
        for order, card in enumerate(flat_cards):
            card["order"] = order
        pc["shotCards"] = flat_cards
        pc["episodes"] = []
        pc["activeEpisodeId"] = None
        for stale_key in (
            "pendingTimelineImport", "pendingSubtitleImport", "pendingDubbingAudioImport",
            "lastTimelineCommitSignature",
        ):
            pc.pop(stale_key, None)
        dubbing = pc.get("dubbing")
        if isinstance(dubbing, dict):
            # 旧配音行带 episodeId 和旧镜序，继续沿用会错配；语言/选角偏好保留，
            # 只清空可从新单集分镜无损重建的派生行。
            dubbing["lines"] = []
        result.full_lint_required = True
        result.touched_refs = [
            f"E1#{card.get('order')}" for card in flat_cards
            if as_str(card.get("id")) in touched_ids
        ]
        result.warnings.append(
            f"已将 {len(episodes)} 个章节合并为单集，保留 {len(flat_cards)} 个镜头及其已有生成素材；旧配音派生行已清空"
        )

    # 资产级操作(目前支持 voiceId 设置)
    for op in dict_list(plan.get("assets")):
        name = as_str(op.get("name")).strip()
        target = next((a for a in assets if a.get("name") == name), None)
        if target is None:
            raise PlanError(f"assets: 角色「{name}」不存在")
        if op.get("voiceId"):
            target["voiceId"] = as_str(op.get("voiceId"))
            target.pop("voiceAudioPath", None)   # 预设音色与自定义音频互斥
            result.touched_refs.append(f"asset:{name}")

    if lint_after:
        result.lint = lint_popcut(pc)
    return result


__all__ = ["PlanError", "ApplyResult", "validate_plan", "apply_plan"]
