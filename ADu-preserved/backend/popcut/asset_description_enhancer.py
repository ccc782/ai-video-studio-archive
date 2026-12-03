"""资产描述质量分析 + 补全 —— 生图前把残缺描述「打实」,给 best-of-N 一个锚点。

痛点:Art Designer 把「中年男性,西装」这种残缺描述直接喂图像模型 → 每次生图随机性极大
→ best-of-N 没有锚点 → 用户挑到的图下次重生又漂移。借鉴 Forget-C/Jellyfish 的
character/scene/prop/costume_info_analysis_agent:生图前先分析「缺哪些维度」,输出补全后的
完整描述。四类实体各有专属维度清单。

形态与 ``refine_asset_state_prompt`` 一致 —— **用户可触发的增强**(返回 issues + 补全描述供
采纳),不静默改生图管线(避免无声改成本/行为)。解析复用 ``_json_utils.loads_json_loose``。

严禁补全里出现模糊词(可能/不详/未知/大概…):生图模型遇到模糊词会自由发挥 → 又回到漂移。
``strip_fuzzy_markers`` 做后处理兜底,把漏网的模糊词去掉。
"""

from __future__ import annotations

import re
from typing import cast

from popcut._json_typing import JsonDict, as_str, first_list
from popcut._json_utils import loads_json_loose

# 四类实体的"必备视觉维度"清单(生图稳定性的锚点维度)。来源:Jellyfish 四个
# *_info_analysis_agent 的维度归纳,按本项目短剧场景裁剪。
DIMENSION_CHECKLISTS: dict[str, str] = {
    "character": (
        "年龄段、性别、体型与身高、脸型与五官特征、发型与发色、肤色、"
        "服装(款式/主色/材质)、标志性配饰、惯常表情与气质、姿态"
    ),
    "scene": (
        "地点类型、空间布局与结构、时间(昼/夜/具体时段)、主光源与光线方向、"
        "天气、整体色调与氛围、关键陈设/道具、材质质感、景深与视角"
    ),
    "prop": (
        "物体类别、形状与尺寸、主材质、颜色与纹理、新旧/磨损状态、"
        "功能特征、标志性细节"
    ),
    "costume": (
        "服装类别、版型与剪裁、主色与配色、面料材质、图案/纹理、"
        "配件、适用季节/场合、新旧与褶皱状态"
    ),
}

_CATEGORY_CN = {"character": "角色", "scene": "场景", "prop": "道具", "costume": "服装"}

# 生图大忌:模糊/不确定词。补全描述里出现 = 模型自由发挥 = 漂移。
FUZZY_MARKERS: tuple[str, ...] = (
    "可能", "也许", "大概", "或许", "似乎", "好像", "不详", "未知", "未明",
    "不确定", "待定", "暂不确定", "等等", "之类", "某种", "某个",
)
# "(可能)"/"（不详）" 这类括注整体删掉
_FUZZY_PAREN_RE = re.compile(r"[（(][^（()）]*(?:" + "|".join(FUZZY_MARKERS) + r")[^（()）]*[)）]")


def build_enhance_system_prompt(category: str) -> str:
    """构造某类实体的「分析缺失维度 + 补全」system prompt。"""
    cn = _CATEGORY_CN.get(category, "实体")
    dims = DIMENSION_CHECKLISTS.get(category, DIMENSION_CHECKLISTS["character"])
    return (
        f"你是专业影视美术设定师。用户给你一条{cn}的文生图描述,它可能残缺。"
        "请先对照必备视觉维度逐项检查,找出缺失或含糊的维度,再产出一条补全后的完整描述。\n\n"
        f"## {cn}必备视觉维度\n{dims}\n\n"
        "## 输出(严格 JSON,无任何额外文字)\n"
        '{"issues": ["缺失维度及它如何影响生图稳定性", ...], '
        '"optimized_description": "补全后的完整描述"}\n\n'
        "## 硬规则\n"
        "- optimized_description 必须是自然叙述段落,不要列表/关键词堆叠\n"
        "- 保留原描述已给的所有信息,只补缺失维度,不得篡改原意\n"
        "- **绝对禁止**出现模糊词(可能/也许/大概/不详/未知/某种…);每个维度都要给确定的、"
        "可被图像模型执行的具体值。原文没给又必须补的,按该类型最典型合理的设定确定下来\n"
        "- 控制在 120~280 字;过短继续补细节\n"
        "- issues 为空数组表示原描述已足够完整"
    )


def strip_fuzzy_markers(text: str) -> str:
    """后处理兜底:删掉漏网的模糊词/模糊括注,避免污染生图。"""
    out = _FUZZY_PAREN_RE.sub("", text)
    for w in FUZZY_MARKERS:
        out = out.replace(w, "")
    # 清理因删词留下的多余标点/空白
    out = re.sub(r"[，,、]{2,}", "，", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip("，,、 \n")


def parse_enhance_result(raw: str, *, fallback_description: str = "") -> JsonDict:
    """把 LLM 回复解析为 {issues, optimized_description},含模糊词清洗与兜底。"""
    try:
        data = loads_json_loose(raw)
    except ValueError:
        # 模型没给 JSON,但回复本身可能就是补全描述 → 当作补全文本兜底
        cleaned = strip_fuzzy_markers(raw.strip())
        return {"issues": [], "optimized_description": cleaned or fallback_description}

    if not isinstance(data, dict):
        return {"issues": [], "optimized_description": fallback_description}

    d = cast(JsonDict, data)
    issues = [as_str(x).strip() for x in first_list(d.get("issues")) if as_str(x).strip()]
    desc = strip_fuzzy_markers(as_str(d.get("optimized_description")).strip())
    return {"issues": issues, "optimized_description": desc or fallback_description}


__all__ = [
    "DIMENSION_CHECKLISTS", "FUZZY_MARKERS",
    "build_enhance_system_prompt", "strip_fuzzy_markers", "parse_enhance_result",
]
