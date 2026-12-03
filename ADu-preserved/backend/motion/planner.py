"""Non-paid, reviewable whole-film draft using confirmed output-clock speech.

This is a capacity/coverage proposal, not semantic or word-alignment approval.
It never uses demo copy, a model call, or an implicit media fallback.
"""
from __future__ import annotations

import re
import uuid
from typing import Any, Callable

from motion.contracts import MotionValidationError, get_template_catalog, resolve_group
from motion.choreography_proposal import prepare_cue_clock
from motion.runtime_identity import runtime_profile


def propose_film_plan(snapshot: dict[str, Any], instructions: str = "", *,
                      timing_validator: Callable[[dict[str, Any]], dict[str, Any]] | None = None) -> dict[str, Any]:
    master, selection = snapshot.get("narration_master"), snapshot.get("template_selection")
    if not master or not selection:
        raise MotionValidationError("plan_inputs_required", "请先选择模板，并准备已确认台词对应的原声主轨与人物跟踪。")
    if any(group.get("locked") for group in (snapshot.get("film_plan") or {}).get("groups", [])):
        raise MotionValidationError("plan_locked_groups", "当前有锁定分镜，请保留手工编排或先显式解锁后生成替换草稿。")
    ranges = master.get("cue_ranges", [])
    total = master.get("total_frames")
    if (type(total) is not int or total <= 0 or not 0 < len(ranges) <= 512
            or [row.get("id") for row in ranges] != master.get("cue_ids")):
        raise MotionValidationError("plan_clock_required", "主轨需要有效且有序的保留台词时间范围。")
    previous_end = 0
    for row in ranges:
        if (type(row.get("start_frame")) is not int or type(row.get("end_frame")) is not int
                or not previous_end <= row["start_frame"] < row["end_frame"] <= total):
            raise MotionValidationError("plan_cue_overlap", "台词范围重叠或超界，请校对后重新准备主轨。")
        previous_end = row["end_frame"]
    engine = selection.get("engine_version")
    layout = selection.get("layout", "landscape")
    catalog = get_template_catalog(engine_version=engine, layout=layout)
    profile = runtime_profile(engine)
    style = next((style for template in catalog["templates"] for style in template["styles"]
                  if style["id"] == selection["style_id"] and style["package_id"] == selection["package_id"]
                  and style["package_version"] == selection["package_version"]), None)
    if not style:
        raise MotionValidationError("unknown_plan_style", "模板选择已失效。")
    contracts = [resolve_group(selection["package_id"], selection["package_version"], group["id"], engine_version=engine) for group in style["groups"]]
    clocks = {contract["id"]: prepare_cue_clock(contract) for contract in contracts}
    # A boundary lies in a real inter-sentence pause. No sentence is split and
    # leading/trailing silence remains part of the sole narration master.
    boundaries = [0, *[(left["end_frame"] + right["start_frame"]) // 2 for left, right in zip(ranges, ranges[1:])], total]
    texts = {cue["id"]: cue["text"] for cue in master.get("subtitle_cues", (snapshot.get("subtitle") or {}).get("cues", []))}
    if not set(master["cue_ids"]) <= set(texts):
        raise MotionValidationError("plan_text_required", "保留台词原文缺失。")
    def draft(rejected_shapes: set[tuple[str, int]], rejected_tails: set[tuple[str, int, int]]) -> dict[str, Any]:
        # Dynamic programming finds a complete partition in the released capacity
        # range. A semantic label is only a weak proposal signal, never approval.
        # Keep the last two scene types in the state. The repeat preference
        # below depends only on them, so the cheapest path for each state can
        # be retained without discarding a better future continuation.
        SceneState = tuple[str | None, str | None]
        best: dict[int, dict[SceneState, tuple[float, list[tuple[int, int, dict[str, Any]]]]]] = {
            0: {(None, None): (0, [])}}
        for stop in range(1, len(ranges) + 1):
            for start in range(stop):
                if start not in best:
                    continue
                length = boundaries[stop] - boundaries[start]
                content = " ".join(texts[row["id"]] for row in ranges[start:stop]) + " " + instructions
                for contract in contracts:
                    authored = round((contract["source"]["end"] - contract["source"]["start"]) * 60)
                    minimum = contract.get("minFrames", authored)
                    maximum = authored + contract.get("maxHoldFrames", 0)
                    if clocks:
                        clock = clocks[contract["id"]]
                        authored, minimum, maximum = clock.authored_frames, clock.minimum_frames, clock.maximum_frames
                    if not minimum <= length <= maximum:
                        continue
                    if (contract["id"], length) in rejected_shapes or (contract["id"], length, total - boundaries[stop]) in rejected_tails:
                        continue
                    if clocks and clocks[contract["id"]].cue_frames(length) is None:
                        continue
                    # Registered source/output clocks are both 60fps. A later
                    # complete group must supply an authored tail's actual support;
                    # choosing a final scene cannot append silence or trim the SFX.
                    if total - boundaries[stop] < contract.get("minFollowingFrames", 0):
                        continue
                    hints = re.findall(r"[\u4e00-\u9fff]{2,}|[A-Za-z]{3,}", contract.get("role", ""))
                    relevance = sum(hint in content for hint in hints)
                    media_count = sum(slot["type"] in ("video", "image") for slot in contract.get("slots", []))
                    for (earlier_id, previous_id), (previous_score, previous_groups) in best[start].items():
                        # Prefer another full authored choreography when it fits.
                        # This is a reviewable proposal, so required media is
                        # still left empty until the author supplies evidence.
                        repeat_cost = .6 if previous_id == contract["id"] else .15 if earlier_id == contract["id"] else 0
                        score = previous_score + 1 + abs(length - authored) / max(authored, 1) + media_count * .05 - relevance * .1 + repeat_cost
                        ending = best.setdefault(stop, {})
                        state = (previous_id, contract["id"])
                        if state not in ending or score < ending[state][0]:
                            ending[state] = (score, [*previous_groups, (start, stop, contract)])
        if len(ranges) not in best:
            raise MotionValidationError("plan_capacity_unavailable", "当前模板无法在不拆句、不加速动作的条件下覆盖全文。请调整精剪、换模板或手工编排；不会补黑场或重复台词。")
        groups = []
        selected = min(best[len(ranges)].values(), key=lambda candidate: candidate[0])[1]
        for start, stop, contract in selected:
            speech = ranges[start:stop]
            phrases = [phrase.strip() for row in speech for phrase in re.split(r"[，。！？；,:.!?;\n]+", texts[row["id"]]) if phrase.strip()]
            slots = {}
            for slot in contract.get("slots", []):
                if slot["type"] in ("text", "dynamicText"):
                    # Preserve complete source phrases. Over-capacity copy is left
                    # for the author instead of silently truncating a claim.
                    usable = next((phrase for phrase in phrases if len(phrase) <= slot.get("maxChars", 100000)
                                   and phrase != slot.get("sourceText")), "")
                    slots[slot["id"]] = {"text": usable}
            cues = []
            if clocks:
                proposed = clocks[contract["id"]].cue_frames(boundaries[stop] - boundaries[start])
                assert proposed is not None  # This exact duration was feasible in the partition.
                cues = [{"id": identity, "output_frame": boundaries[start] + frame, "source": "needs_review",
                         "proposal_basis": "template_choreography", "semantic_review_required": True}
                        for identity, frame in proposed]
            else:
                for cue in contract.get("cues", []):
                    target = boundaries[start] + round((cue["at"] - contract["source"]["start"]) * 60)
                    frame = min((row["start_frame"] for row in speech), key=lambda frame: abs(frame - target))
                    cues.append({"id": cue["id"], "output_frame": frame, "source": "needs_review",
                                 "proposal_basis": "sentence_boundary", "semantic_review_required": True})
            groups.append({"id": "group-" + uuid.uuid4().hex, "package_id": selection["package_id"],
                           "package_version": selection["package_version"], "group_id": contract["id"],
                           "start_frame": boundaries[start], "end_frame": boundaries[stop],
                           "source_cue_ids": [row["id"] for row in speech], "slots": slots, "cues": cues,
                           "proposal": {"purpose": contract.get("role", contract.get("title", contract["id"])),
                                        "semantic_review_required": True, "text_review_required": True}})
        return {"project_id": snapshot["project_id"], "base_revision": snapshot["revision"],
                "plan": {"fps": 60, "width": catalog.get("width", 1920), "height": catalog.get("height", 1080), "total_frames": total,
                         "layout": layout,
                         "groups": groups, "continuity": [],
                         "edit_map_review_required": bool((snapshot.get("film_plan") or {}).get("edit_map_review_required")),
                         "package_lock": {"engine_commit": profile.commit, "engine_version": engine},
                         "audio_plan": {"policy": "template_first", "mixer_count": 1, "template_event_policy": "preserve_all",
                                        "narration": {"asset_id": master["source_asset_id"]}, "events": []}},
                "method": "local-capacity-draft", "instructions": instructions,
                "review_notes": ["全文已按保留台词顺序覆盖；首尾静音保留。", "草案会尽量避免重复镜头组；多样性仅为编排偏好，仍须核对内容和补齐真实素材。",
                                 "请核对每组的语义用途与文字，填写缺失展示素材。",
                                 "动作落点按模板编舞生成候选，尚未关联真实逐词时间，须试听确认；正式构建器仍检查动作与交接。" if clocks else
                                 "动作落点仅为句级候选，须试听确认；保护动作窗口和连续性交接仍由正式构建器检查。",
                                 "不会调用收费模型，也不会自动替换当前编排。"]}

    rejected_shapes: set[tuple[str, int]] = set()
    rejected_tails: set[tuple[str, int, int]] = set()
    # The authoring proposal preserves protected spans, but e.g. an unanchored
    # SDK action can impose a stricter capacity than manifest minFrames. Check
    # the selected full schedule using the real frozen planner, then repartition
    # rejected geometries. Source/tool failures must never trigger a fallback.
    for _ in range(16):
        result = draft(rejected_shapes, rejected_tails)
        if not clocks or timing_validator is None:
            return result
        timing = timing_validator(result["plan"])
        if timing.get("valid") is True:
            result["timing_validation"] = timing
            result["review_notes"].insert(2, "模板动作时钟检查通过；台词语义、逐词落点与素材仍须审阅。")
            return result
        issues: list[dict[str, Any]] = timing.get("issues") or []
        before = len(rejected_shapes) + len(rejected_tails)
        for issue in issues:
            index = issue.get("group_index")
            if (type(index) is not int or not 0 <= index < len(result["plan"]["groups"])
                    or issue.get("code") not in ("motion.choreography-conflict", "motion.sound-tail-coverage")):
                raise MotionValidationError("plan_timing_unavailable", "模板动作检查尚未通过，不能返回已检查的编排草稿。", {"timing": timing})
            group = result["plan"]["groups"][index]
            length = group["end_frame"] - group["start_frame"]
            if issue["code"] == "motion.sound-tail-coverage":
                rejected_tails.add((group["group_id"], length, total - group["end_frame"]))
            else:
                rejected_shapes.add((group["group_id"], length))
        if len(rejected_shapes) + len(rejected_tails) == before:
            raise MotionValidationError("plan_timing_unavailable", "模板动作检查未给出可重编排的结果。", {"timing": timing})
    raise MotionValidationError("plan_timing_budget", "本次自动编排尚未找到通过动作检查的完整方案。请调整精剪、换模板或手工编排；不会返回冲突草稿。")
