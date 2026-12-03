"""Human-readable catalog labels, independent of frozen build identities.

Only reviewed input roles or a manifest's explicit label describe a field.
Historic source text is never a label or a default for a new user's project.
"""
from __future__ import annotations

from collections import Counter
import re
from typing import Any

_ROOTS = {
    "annotation": "批注", "audience": "对象", "chapter": "章节编号",
    "chapterCount": "章节标记", "claim": "主张", "concept": "概念",
    "conclusion": "结论", "consolidateHeading": "归纳标题", "container": "内容卡",
    "context": "背景说明", "decomposeHeading": "拆解标题", "entry": "开场",
    "evidence": "证据", "explanation": "解释", "illustration": "插图",
    "label": "章节标签", "method": "方法", "observations": "观察",
    "opposition": "对比", "partKicker": "分项提示", "partNote": "分项说明",
    "parts": "分项", "presenterLabel": "人物标签", "proof": "论证",
    "question": "问题", "receivers": "接收方", "response": "回应",
    "result": "结果", "resultHeading": "结果标题", "ruleHeading": "规则标题",
    "stepSummary": "步骤总结", "steps": "步骤", "value": "价值",
}
_FIELDS = {
    "after": "变化后", "before": "变化前", "chain": "链条", "conclusion": "结论",
    "contents": "内容", "context": "背景说明", "detail": "细节", "detailNote": "细节说明",
    "detailTitle": "细节标题", "file": "文件名", "heading": "标题", "impact": "影响",
    "instruction": "说明", "kicker": "提示", "label": "标签", "lead": "引导文字",
    "left": "左侧", "leftLead": "左侧引导文字", "mark": "标记", "name": "名称",
    "note": "说明", "overview": "概览", "overviewNote": "概览说明",
    "overviewTitle": "概览标题", "record": "记录", "resolve": "解决",
    "result": "结果", "resultNote": "结果说明", "resultTitle": "结果标题",
    "right": "右侧", "rightLead": "右侧引导文字", "rightShort": "右侧简短文字",
    "sample": "示例", "setup": "铺垫", "source": "来源", "status": "状态",
    "subject": "主题", "title": "标题", "type": "类型", "video": "视频",
}
_KINDS = {"text": "展示文字", "image": "展示图片", "video": "展示视频", "talk": "口播人物"}


def _role_label(slot: dict[str, Any], ordinal: int) -> str:
    explicit = slot.get("label")
    if isinstance(explicit, str) and explicit.strip():
        return explicit.strip()
    path = slot.get("inputPath")
    if isinstance(path, str):
        parts = path.split(".")
        root = _ROOTS.get(parts[0])
        labels = [root] if root else []
        for part in parts[1:]:
            if re.fullmatch(r"[0-9]{1,4}", part):
                labels.append(f"第{int(part) + 1}项")
            elif re.fullmatch(r"line[1-9][0-9]?", part):
                labels.append(f"第{part[4:]}行")
            elif part in _FIELDS:
                labels.append(_FIELDS[part])
            else:
                labels = []
                break
        if root and labels:
            return " · ".join(labels)
    template = slot.get("inputTemplate")
    if isinstance(template, str):
        fields = set(re.findall(r"\{([^{}]+)\}", template))
        if fields == {"chapter", "label"}:
            return "章节标识"
        if fields == {"brand"}:
            return "品牌标识"
    return f"{_KINDS.get(slot.get('type', 'media'), '展示素材')} {ordinal}"


def catalog_slot_labels(slots: list[dict[str, Any]]) -> dict[str, str]:
    """Project labels without changing source slots, IDs, bindings or capacities.

    Unknown roles remain generic; labels cannot imply unreviewed semantics.
    Duplicate roles get distinct names for selection and accessible controls.
    """
    ordinals: Counter[str] = Counter()
    labels: list[str] = []
    for slot in slots:
        kind = slot.get("type", "media")
        ordinals[kind] += 1
        label = _role_label(slot, ordinals[kind])
        if slot.get("display_usage", {}).get("kind") == "initial_only":
            label += "（仅初始化）"
        labels.append(label)
    counts = Counter(labels)
    positions: Counter[str] = Counter()
    # Reserve original names so an explicit label cannot collide with a suffix.
    reserved = set(labels)
    result: dict[str, str] = {}
    for slot, label in zip(slots, labels, strict=True):
        if counts[label] > 1:
            original = label
            while True:
                positions[original] += 1
                label = f"{original}（位置{positions[original]}）"
                if label not in reserved:
                    reserved.add(label)
                    break
        result[slot["id"]] = label
    return result
