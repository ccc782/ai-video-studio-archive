"""Semantic proposals with server-owned clocks, identities and template policy.

The model selects meanings and registered IDs. It cannot supply frame times,
paths, code, audio events or confirmation. Proposals are never build approval.
"""
from __future__ import annotations

from collections import Counter
from copy import deepcopy
import json
from typing import Any, Literal, NoReturn, TypedDict, cast
import uuid

from pydantic import BaseModel, ConfigDict, Field

from motion.contracts import MotionValidationError, get_template_catalog, resolve_group
from motion.choreography_proposal import prepare_cue_clock
from motion.selection import selection_profile, snapshot_profile, validate_selection
from motion.slot_values import SlotValueError, scalar_value


class StrictDTO(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class TextChoice(StrictDTO):
    slot_id: str = Field(min_length=1, max_length=200)
    text: str = Field(max_length=4000)


class AnchorChoice(StrictDTO):
    cue_id: str = Field(min_length=1, max_length=200)
    word_id: str | None
    source_cue_id: str | None
    timing_basis: Literal["speech", "template_choreography"] = "speech"


class MaterialChoice(StrictDTO):
    slot_id: str = Field(min_length=1, max_length=200)
    asset_id: str = Field(min_length=1, max_length=200)


class NumberChoice(StrictDTO):
    slot_id: str = Field(min_length=1, max_length=200)
    value: int | float


class BlockChoice(StrictDTO):
    action: Literal["keep", "create", "edit"]
    instance_id: str | None
    group_id: str | None
    cue_ids: list[str] = Field(max_length=512)
    purpose: str = Field(max_length=1000)
    focus: str = Field(max_length=1000)
    texts: list[TextChoice] = Field(max_length=64)
    anchors: list[AnchorChoice] = Field(max_length=64)
    materials: list[MaterialChoice] = Field(max_length=64)
    numbers: list[NumberChoice] = Field(default_factory=lambda: cast(list[NumberChoice], []), max_length=64)


class HandoffChoice(StrictDTO):
    after_index: int = Field(ge=0, le=511)
    kind: Literal["continuous", "cut", "turn", "chapter"]
    visual_intent: str = Field(min_length=1, max_length=1000)
    audio_intent: str = Field(min_length=1, max_length=1000)


class DirectorReply(StrictDTO):
    mode: Literal["inspect", "plan"]
    reply: str = Field(min_length=1, max_length=8000)
    blocks: list[BlockChoice] = Field(max_length=512)
    handoffs: list[HandoffChoice] = Field(max_length=511)


def _fail(message: str) -> NoReturn:
    raise MotionValidationError("director_invalid_proposal", message)


def _object(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        _fail("导演上下文对象格式无效，请核对工程。")
    mapping = cast(dict[object, Any], value)
    if any(not isinstance(key, str) for key in mapping):
        _fail("导演上下文对象格式无效，请核对工程。")
    return cast(dict[str, Any], mapping)


def _rows(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list):
        _fail("导演上下文列表格式无效，请核对工程。")
    return [_object(row) for row in cast(list[Any], value)]


def _context_slot(value: Any) -> dict[str, Any]:
    if isinstance(value, str):
        return {"text": value}
    if type(value) in (int, float):
        return {"value": value}
    row = _object(value)
    return {key: row[key] for key in ("text", "value", "asset_id", "original_audio_enabled", "kind", "source_start_frame", "works") if key in row}


class Partition(TypedDict):
    block: BlockChoice
    start: int
    stop: int
    ids: list[str]


def _inputs(snapshot: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]], dict[str, dict[str, Any]]]:
    if not snapshot.get("narration_master") or not snapshot.get("template_selection"):
        _fail("请先选择模板，并准备已确认台词对应的原声主轨与人物跟踪。")
    master, selection = _object(snapshot["narration_master"]), _object(snapshot["template_selection"])
    validate_selection(selection)
    profile = selection_profile(selection)
    catalog = get_template_catalog(engine_version=profile.version, layout=selection.get("layout", "landscape"))
    ranges, total = _rows(master.get("cue_ranges", [])), master.get("total_frames")
    if (type(total) is not int or total <= 0 or not 0 < len(ranges) <= 512
            or [row.get("id") for row in ranges] != master.get("cue_ids")
            or len(set(master["cue_ids"])) != len(ranges)):
        _fail("主轨需要有效且唯一、有序的保留台词范围。")
    end = 0
    for row in ranges:
        if (type(row.get("start_frame")) is not int or type(row.get("end_frame")) is not int
                or not end <= row["start_frame"] < row["end_frame"] <= total):
            _fail("台词范围重叠或超界，请校对后重新准备主轨。")
        end = row["end_frame"]
    style = next((style for template in _rows(catalog["templates"]) for style in _rows(template["styles"])
                  if style["id"] == selection["style_id"] and style["package_id"] == selection["package_id"]
                  and style["package_version"] == selection["package_version"]), None)
    if not style:
        _fail("模板选择已失效。")
    contracts: dict[str, dict[str, Any]] = {group["id"]: resolve_group(selection["package_id"], selection["package_version"], group["id"],
                                         engine_version=profile.version, layout=selection.get("layout", "landscape"))
                                         for group in _rows(style["groups"])}
    return master, selection, ranges, contracts


def _words(master: dict[str, Any]) -> dict[str, dict[str, Any]]:
    words = _rows(master.get("word_timestamps", []))
    counts: Counter[str] = Counter(word["id"] for word in words if isinstance(word.get("id"), str))
    return {word["id"]: word for word in words if isinstance(word.get("id"), str)
            and counts[word["id"]] == 1 and isinstance(word.get("text"), str) and isinstance(word.get("source_cue_id"), str)
            and word.get("status") == "mapped"
            and word.get("timing_source") in ("asr", "legacy_asr")
            and type(word.get("output_start_frame")) is int and type(word.get("output_end_frame")) is int
            and 0 <= word["output_start_frame"] < word["output_end_frame"] <= master["total_frames"]}


def director_context(snapshot: dict[str, Any], *, scope: str = "film") -> dict[str, Any]:
    if scope not in ("film", "display_text"):
        _fail("无效的导演修改范围。")
    master, selection, ranges, contracts = _inputs(snapshot)
    texts: dict[str, str] = {cue["id"]: cue["text"] for cue in _rows(master.get("subtitle_cues", _object(snapshot.get("subtitle") or {}).get("cues", [])))}
    if not set(master["cue_ids"]) <= set(texts):
        _fail("保留台词原文缺失。")
    groups = _rows(_object(snapshot.get("film_plan") or {}).get("groups", []))
    if scope == "display_text" and not groups:
        _fail("请先准备完整分镜，再请求仅修改展示文字的候选。")
    if scope == "display_text":
        _require_current_identity(snapshot)
    usages = {(style["package_id"], group["id"], slot["id"]): slot["display_usage"]
              for template in get_template_catalog(engine_version=selection_profile(selection).version,
                  layout=selection.get("layout", "landscape"))["templates"] for style in template["styles"]
              for group in style["groups"] for slot in group.get("text_slots", []) if "display_usage" in slot}
    # Whitelist project facts. Never send filesystem paths, auth, build logs,
    # ASR raw payloads or the entire mutable project to an LLM.
    context: dict[str, Any] = {"objective": snapshot.get("objective", ""), "selection": selection, "edit_scope": scope,
               "total_frames": master["total_frames"], "fps": 60,
               "speech": [{**row, "text": texts[row["id"]]} for row in ranges],
               "words": [{key: word[key] for key in ("id", "text", "source_cue_id", "output_start_frame", "output_end_frame")}
                         for word in _words(master).values() if word.get("source_cue_id") in master["cue_ids"]],
               "contracts": [{"group_id": gid, "title": contract.get("title"), "role": contract.get("role"),
                              "min_frames": contract.get("minFrames", 1),
                              "authored_frames": round((contract["source"]["end"] - contract["source"]["start"]) * 60),
                              "max_hold_frames": contract.get("maxHoldFrames", 0),
                              "min_following_frames": contract.get("minFollowingFrames", 0),
                              "anchor_modes": ["speech", "template_choreography"],
                              "slots": [{**{key: slot[key] for key in ("id", "type", "required", "maxChars", "min", "max", "mustChange", "sourceText", "demoFallback", "placeholder", "purpose") if key in slot},
                                         **({"display_usage": usages[(selection["package_id"], gid, slot["id"])]} if (selection["package_id"], gid, slot["id"]) in usages else {})}
                                        for slot in _rows(contract.get("slots", []))],
                              "cues": contract.get("cues", []), "motion_windows": contract.get("motionWindows", [])}
                             for gid, contract in contracts.items()],
               "current_groups": [{**{key: deepcopy(group[key]) for key in ("id", "group_id", "start_frame", "end_frame", "source_cue_ids", "locked") if key in group},
                                   "slots": {slot_id: _context_slot(value)
                                             for slot_id, value in _object(group.get("slots", {})).items() if isinstance(value, (str, dict)) or type(value) in (int, float)},
                                   "cues": [{key: cue[key] for key in ("id", "output_frame", "source", "word_id", "proposal_basis") if key in cue} for cue in _rows(group.get("cues", []))],
                                   "proposal": {key: _object(group.get("proposal", {}))[key] for key in ("purpose", "focus") if key in _object(group.get("proposal", {}))}}
                                  for group in groups],
               "current_handoffs": [{key: edge[key] for key in ("from_group_id", "to_group_id", "kind", "visual_intent", "audio_intent") if key in edge}
                                    for edge in _rows(_object(snapshot.get("film_plan") or {}).get("continuity", []))],
               "materials": [{"asset_id": asset["asset_id"], "filename": asset["filename"], "kind": asset["kind"]}
                             for asset in _rows(snapshot.get("assets", [])) if asset.get("kind") in ("image", "video")
                             and asset["asset_id"] != _object(snapshot.get("source") or {}).get("asset_id")]}
    from motion.references import reference_context
    from motion.layout_review import layout_review_context
    context["references"] = reference_context(snapshot)
    context["layout_review"] = layout_review_context(snapshot, contracts)
    if len(json.dumps(context, ensure_ascii=False, allow_nan=False)) > 150000:
        _fail("当前语义上下文过大，请缩短本次内容或分开工程；不会截断台词。")
    return context


def _require_current_identity(snapshot: dict[str, Any]) -> None:
    try:
        snapshot_profile(snapshot)
    except ValueError as exc:
        raise MotionValidationError("director_engine_mismatch", "现有编排版本或版式与选择不同，请明确重编；不能直接沿用旧组或只改文字。") from exc


def _scalar(slot: dict[str, Any], value: Any) -> str | int | float | None:
    try:
        return scalar_value(slot, value)
    except SlotValueError as exc:
        raise MotionValidationError(exc.code, "展示文字或数值不符合所选模板合同：" + str(exc)) from exc


def assemble_text_proposal(snapshot: dict[str, Any], response: DirectorReply) -> dict[str, Any]:
    """An exact copy of the current plan, with declared text values edited only."""
    context = director_context(snapshot, scope="display_text")
    if response.mode == "inspect":
        if response.blocks or response.handoffs:
            _fail("检查答复不能携带待写入的分镜。")
        return {"mode": "inspect", "scope": "display_text", "reply": response.reply, "plan": None, "changes": [], "review_notes": []}
    original = _object(snapshot["film_plan"])
    groups = _rows(original["groups"])
    if response.handoffs or len(response.blocks) != len(groups):
        _fail("仅修改展示文字必须保留所有分镜，且不能改写交接。")
    # Validate the existing speech partition and template clocks; discard the
    # normalized result so this scope preserves all original plan metadata.
    assemble_proposal(snapshot, DirectorReply(mode="plan", reply=response.reply, handoffs=[], blocks=[
        BlockChoice(action="keep", instance_id=group["id"], group_id=None, cue_ids=[], purpose="", focus="",
                    texts=[], anchors=[], materials=[]) for group in groups]))
    plan = deepcopy(original)
    changes: list[dict[str, Any]] = []
    contracts = {row["group_id"]: {slot["id"]: slot for slot in row["slots"]} for row in context["contracts"]}
    for old, group, block in zip(groups, plan["groups"], response.blocks, strict=True):
        if (block.action not in ("keep", "edit") or block.instance_id != old["id"]
                or block.group_id is not None or block.cue_ids or block.anchors or block.materials or block.numbers
                or block.purpose or block.focus or (block.action == "keep" and block.texts)):
            _fail("仅修改展示文字不能新增、删除、重排分镜，也不能修改素材、动作或语义用途。")
        if block.action == "edit" and old.get("locked"):
            _fail("锁定分镜不能由导演修改，请先显式解锁。")
        seen: set[str] = set()
        for choice in block.texts:
            slot = contracts.get(old["group_id"], {}).get(choice.slot_id)
            value = group["slots"].get(choice.slot_id)
            if (not slot or slot["type"] not in ("text", "dynamicText") or choice.slot_id in seen
                    or not (isinstance(value, str) or isinstance(value, dict) and isinstance(_object(value).get("text"), str))):
                _fail("仅修改展示文字必须使用当前已绑定且唯一的文字槽。")
            seen.add(choice.slot_id)
            if slot.get("display_usage", {}).get("kind") == "initial_only":
                _fail("此文字只供模板初始化，请修改实际阶段文字。")
            _scalar(slot, choice.text)
            # Preserve the disk representation and any user metadata.
            group["slots"][choice.slot_id] = choice.text if isinstance(value, str) else {**value, "text": choice.text}
        if group != old:
            changes.append({"group_id": old["id"], "action": "edit", "purpose": "仅修改展示文字", "before": deepcopy(old), "after": deepcopy(group)})
    return {"mode": "plan", "scope": "display_text", "reply": response.reply, "plan": plan, "changes": changes,
            "removed_group_ids": [], "review_notes": ["仅修改展示文字；原台词、分镜顺序、时间、素材、动作与声音保持原样。",
                                                    "采用前核对精简含义；采用后重新制备有声预览，检查排版并试听。"]}


def assemble_proposal(snapshot: dict[str, Any], response: DirectorReply) -> dict[str, Any]:
    master, selection, ranges, contracts = _inputs(snapshot)
    if response.mode == "inspect":
        if response.blocks or response.handoffs:
            _fail("检查答复不能携带待写入的分镜。")
        return {"mode": "inspect", "reply": response.reply, "plan": None, "changes": [], "review_notes": []}
    if not response.blocks:
        _fail("编排候选不能省略保留台词。")
    original = _object(snapshot.get("film_plan") or {})
    originals: dict[str, dict[str, Any]] = {group["id"]: group for group in _rows(original.get("groups", []))}
    groups: list[Partition] = []
    preserved: set[str] = set()
    changed: list[dict[str, Any]] = []
    cursor = 0
    boundaries = [0, *[(left["end_frame"] + right["start_frame"]) // 2 for left, right in zip(ranges, ranges[1:])], master["total_frames"]]
    # Kept/edited instances retain their exact clock. Only boundaries in actual
    # pauses can be shared with newly authored neighbors.
    for block in response.blocks:
        if block.action != "create":
            _require_current_identity(snapshot)
            old = originals.get(block.instance_id or "")
            if old is None or old["id"] in preserved:
                _fail("保留或编辑的分镜必须是当前工程中唯一的实例。")
            if block.group_id is not None or block.cue_ids:
                _fail("保留或局部编辑不能更换组型或台词范围。")
            if block.action == "keep" and (block.texts or block.anchors or block.materials or block.numbers or block.purpose or block.focus):
                _fail("保留操作不能夹带修改。")
            if block.action == "edit" and old.get("locked"):
                _fail("锁定分镜不能由导演修改，请先显式解锁。")
            ids: list[str] = old.get("source_cue_ids", [])
            preserved.add(old["id"])
        else:
            if block.instance_id is not None or block.group_id not in contracts or not block.purpose.strip() or not block.focus.strip():
                _fail("新增分镜必须选择当前模板组，并说明语义用途与重点。")
            ids = block.cue_ids
        if not ids or master["cue_ids"][cursor:cursor + len(ids)] != ids:
            _fail("候选必须按主轨顺序覆盖每句一次，不能漏句、重复、拆句或重排。")
        if block.action != "create":
            old = originals[block.instance_id or ""]
            for index, frame in ((cursor, old["start_frame"]), (cursor + len(ids), old["end_frame"])):
                lower = 0 if index == 0 else ranges[index - 1]["end_frame"]
                upper = master["total_frames"] if index == len(ranges) else ranges[index]["start_frame"]
                if type(frame) is not int or not lower <= frame <= upper or (index == 0 and frame != 0) or (index == len(ranges) and frame != master["total_frames"]):
                    _fail("保留分镜边界必须覆盖其台词，且位于真实句间停顿。请先核对当前编排。")
                # Two preserved neighbors cannot demand different boundaries.
                for previous in groups:
                    if previous["stop"] == index and previous["block"].action != "create" and boundaries[index] != frame:
                        _fail("保留分镜边界不连续，请先核对当前编排。")
                boundaries[index] = frame
        groups.append({"block": block, "start": cursor, "stop": cursor + len(ids), "ids": ids})
        cursor += len(ids)
    if cursor != len(ranges) or any(group.get("locked") and group["id"] not in preserved for group in originals.values()):
        _fail("候选不能遗漏台词或替换锁定分镜。")
    words = _words(master)
    assets: dict[str, dict[str, Any]] = {asset["asset_id"]: asset for asset in _rows(snapshot.get("assets", [])) if asset.get("kind") in ("image", "video")
                                      and asset["asset_id"] != _object(snapshot.get("source") or {}).get("asset_id")}
    result_groups: list[dict[str, Any]] = []
    for item in groups:
        block = item["block"]
        old = originals.get(block.instance_id or "")
        if old and (old.get("package_id"), old.get("package_version")) != (selection["package_id"], selection["package_version"]):
            _fail("保留分镜属于其他模板包，请先处理模板冲突。")
        contract = contracts.get(old["group_id"] if old else block.group_id or "")
        if contract is None:
            _fail("分镜组不属于当前模板。")
        start, end = boundaries[item["start"]], boundaries[item["stop"]]
        authored = round((contract["source"]["end"] - contract["source"]["start"]) * 60)
        if not contract.get("minFrames", authored) <= end - start <= authored + contract.get("maxHoldFrames", 0):
            _fail("语义分组超出模板容量，请调整分组或精剪；不会加速动作或补黑场。")
        group: dict[str, Any] = deepcopy(old) if old else {"id": "group-" + uuid.uuid4().hex, "package_id": selection["package_id"],
                  "package_version": selection["package_version"], "group_id": block.group_id,
                  "start_frame": start, "end_frame": end, "source_cue_ids": item["ids"], "slots": {}, "cues": []}
        if block.action == "keep":
            result_groups.append(group)
            continue
        slots: dict[str, dict[str, Any]] = {slot["id"]: slot for slot in _rows(contract.get("slots", []))}
        seen: set[str] = set()
        for choice in block.texts:
            slot = slots.get(choice.slot_id)
            if not slot or slot["type"] not in ("text", "dynamicText") or choice.slot_id in seen:
                _fail("文字位置必须是模板中唯一的文字槽。")
            seen.add(choice.slot_id)
            _scalar(slot, choice.text)
            group["slots"][choice.slot_id] = {"text": choice.text}
        if not old and any(slot.get("required") and slot["type"] in ("text", "dynamicText") and slot["id"] not in seen for slot in slots.values()):
            _fail("新增分镜缺少必需展示文字。")
        seen = set()
        for choice in block.numbers:
            slot = slots.get(choice.slot_id)
            if not slot or slot["type"] != "number" or choice.slot_id in seen:
                _fail("数值位置必须是模板中唯一的数值槽。")
            seen.add(choice.slot_id)
            group["slots"][choice.slot_id] = {"value": _scalar(slot, choice.value)}
        if not old and any(slot.get("required") and slot["type"] == "number" and slot["id"] not in seen for slot in slots.values()):
            _fail("新增分镜缺少必需数值，不能从示例或文本猜测。")
        seen = set()
        for choice in block.materials:
            slot, asset = slots.get(choice.slot_id), assets.get(choice.asset_id)
            if not slot or slot["type"] not in ("image", "video") or not asset or asset["kind"] != slot["type"] or choice.slot_id in seen:
                _fail("素材必须使用当前工程已登记、类型兼容且唯一的展示槽。")
            seen.add(choice.slot_id)
            previous_value = group["slots"].get(choice.slot_id)
            if not isinstance(previous_value, dict) or _object(previous_value).get("asset_id") != choice.asset_id:
                group["slots"][choice.slot_id] = {"asset_id": choice.asset_id, "original_audio_enabled": False}
        cue_definitions: dict[str, dict[str, Any]] = {cue["id"]: cue for cue in _rows(contract.get("cues", []))}
        choreography: dict[str, int] | None = None
        seen = set()
        for choice in block.anchors:
            if choice.cue_id not in cue_definitions or choice.cue_id in seen:
                _fail("动作落点必须使用唯一的模板 cue ID。")
            seen.add(choice.cue_id)
            if choice.timing_basis == "template_choreography":
                if choice.word_id is not None or choice.source_cue_id is not None:
                    _fail("模板编舞候选不能同时声明逐词或句首证据。")
                if choreography is None:
                    proposed = prepare_cue_clock(contract).cue_frames(end - start)
                    if proposed is None:
                        _fail("当前台词范围放不下完整模板动作，请调整分组；不会加速动作。")
                    choreography = dict(proposed)
                frame, basis = start + choreography[choice.cue_id], "template_choreography"
            elif bool(choice.word_id) == bool(choice.source_cue_id):
                _fail("语音落点必须选择一个实际词或句边界。")
            elif choice.word_id:
                word = words.get(choice.word_id)
                if not word or word.get("source_cue_id") not in item["ids"] or not start <= word["output_start_frame"] < word["output_end_frame"] <= end:
                    _fail("动作落点引用了不存在、过期或不属于此组的逐词证据。")
                frame, basis = word["output_start_frame"], "semantic_word"
            else:
                if choice.source_cue_id not in item["ids"]:
                    _fail("动作落点的句边界不属于此组。")
                frame = next(row["start_frame"] for row in ranges if row["id"] == choice.source_cue_id)
                basis = "sentence_boundary"
            anchor: dict[str, Any] = {"id": choice.cue_id, "output_frame": frame, "source": "needs_review", "proposal_basis": basis,
                      "semantic_review_required": True}
            if choice.word_id:
                anchor["word_id"] = choice.word_id
            group["cues"] = [cue for cue in _rows(group["cues"]) if cue["id"] != choice.cue_id] + [anchor]
        if not old and any(cue.get("required") and cue["id"] not in seen for cue in cue_definitions.values()):
            _fail("新增分镜缺少必需动作候选。")
        if block.purpose or block.focus or not old:
            group["proposal"] = {**group.get("proposal", {}), "purpose": block.purpose or group.get("proposal", {}).get("purpose", ""),
                                 "focus": block.focus or group.get("proposal", {}).get("focus", ""),
                                 "semantic_review_required": True, "text_review_required": True}
        if group != old:
            changed.append({"group_id": group["id"], "action": block.action, "purpose": group.get("proposal", {}).get("purpose", ""),
                            "before": deepcopy(old), "after": deepcopy(group)})
        result_groups.append(group)
    handoffs = {edge.after_index: edge for edge in response.handoffs}
    if len(handoffs) != len(response.handoffs) or any(index >= len(result_groups) - 1 for index in handoffs):
        _fail("交接意图必须对应唯一的实际相邻组。")
    previous_edges: dict[tuple[str, str], dict[str, Any]] = {(edge.get("from_group_id", ""), edge.get("to_group_id", "")): edge for edge in _rows(original.get("continuity", []))}
    continuity: list[dict[str, Any]] = []
    for index, (left, right) in enumerate(zip(result_groups, result_groups[1:])):
        old_edge = previous_edges.get((left["id"], right["id"]))
        edge = handoffs.get(index)
        if old_edge and left.get("locked") and right.get("locked"):
            if edge and {"kind": edge.kind, "visual_intent": edge.visual_intent, "audio_intent": edge.audio_intent} != {key: old_edge.get(key) for key in ("kind", "visual_intent", "audio_intent")}:
                _fail("两个锁定分镜之间的交接意图不能被改写。")
            continuity.append(deepcopy(old_edge))
        elif edge:
            continuity.append({"from_group_id": left["id"], "to_group_id": right["id"], "kind": edge.kind,
                               "visual_intent": edge.visual_intent, "audio_intent": edge.audio_intent})
        elif old_edge:
            continuity.append(deepcopy(old_edge))
        else:
            _fail("每对新相邻分镜都需要明确视觉与声音交接意图。")
    # Referenced overrides cannot silently disappear after regrouping.
    audio: dict[str, Any] = deepcopy(original.get("audio_plan") or {"policy": "template_first", "mixer_count": 1,
                       "template_event_policy": "preserve_all", "narration": {"asset_id": master["source_asset_id"]}, "events": []})
    surviving_ids: set[str] = {group["id"] for group in result_groups}
    next_groups = {group["id"]: group for group in result_groups}
    for old in originals.values():
        for slot_id, value in old.get("slots", {}).items():
            if isinstance(value, dict) and _object(value).get("original_audio_enabled"):
                value = _object(value)
                replacement = next_groups.get(old["id"], {}).get("slots", {}).get(slot_id)
                if not isinstance(replacement, dict) or any(_object(replacement).get(key) != value.get(key) for key in
                        ("asset_id", "original_audio_enabled", "source_audio", "media_edit", "offset_seconds")):
                    _fail("重编会丢失或改变已采用展示原声，请先显式停用该原声，或保留对应位置。")
    if any(event.get("group_instance_id") and event["group_instance_id"] not in surviving_ids for event in _rows(audio.get("events", []))):
        _fail("重分组会丢失现有声音事件关联，请先处理该关联或改用局部编辑。")
    if any(event.get("group_instance_id") not in surviving_ids for event in _rows(audio.get("sfx_overrides", []))):
        _fail("重分组会丢失已采用的单音效，请先恢复对应音效默认设置，或保留分镜。")
    profile = selection_profile(selection)
    catalog = get_template_catalog(engine_version=profile.version, layout=selection.get("layout", "landscape"))
    lock: dict[str, Any] = {"engine_commit": profile.commit, "engine_version": profile.version}
    plan: dict[str, Any] = {**deepcopy(original), "fps": 60, "width": catalog.get("width", 1920),
            "height": catalog.get("height", 1080), "total_frames": master["total_frames"],
            "groups": result_groups, "continuity": continuity, "package_lock": lock, "audio_plan": audio}
    plan["layout"] = selection.get("layout", "landscape")
    return {"mode": "plan", "reply": response.reply, "plan": plan, "changes": changed,
            "removed_group_ids": [gid for gid in originals if gid not in surviving_ids],
            "review_notes": ["候选按当前主轨保留每句一次，锁定分镜原样保留。", "展示文字、素材选择和语义落点需人工核对；新增动作落点均未确认。",
                             "交接意图供审阅，实际动作与音效仍由模板执行；当前不生成额外过渡动画。"]}
