"""提示词优化的共享纯函数 —— 占位符保护 / 还原、语言判定、结构校验。

两处优化入口共用这套逻辑,避免再次各写一份、各踩一遍坑:
  · ``handlers/popcut_handler.py::optimize_video_prompt``(分镜单镜优化,走 LLMService)
  · ``handlers/prompt_optimize_handler.py::optimize``(通用 PromptAIOptimize 按钮,走裸 Gemini HTTP)

历史顽疾(两处都中过招):
  1. **半句截断** —— 模型因输出上限/复述(recitation)/安全过滤半句停,raw text 静默返回残文。
     可靠信号是 finish_reason / finishReason != STOP(各 caller 自己取,再调 ``is_hard_broken`` 兜底)。
  2. **被翻成英文** —— 中文输入被擅自翻译。``is_lang_mismatch`` 判定 + caller 重试/退回原文。
  3. **@图N 引用泄漏/错乱** —— 发送前用 ``protect_asset_tags`` 把 @图N（名）换成 __REF_i__,
     模型常 mangle 成 @REF_0/REF_0/@图0/图0 等变体,``restore_asset_tags`` 一条宽松正则按序号还原。
"""

from __future__ import annotations

import re

# @图N（名称） 资源引用标签 —— 只在短剧/分镜上下文出现;通用图像/配音 prompt 没有,函数自然空跑。
_TAG_PATTERN = re.compile(r"@(?:图\d+|原图)（[^）]*）")

# 模型对 __REF_i__ 的 mangle 千奇百怪,实测见过:__REF_0__ / @REF_0 / REF_0 / @REF0 /
# @图0 / 图0 / @图0（推断名）/ ref_0 …全都携带 0 起的占位符序号 i。一条宽松正则统一捕获:
# 可选 @/＠ + ≤2 下划线 + (REF|图) + 可选下划线/空格 + 序号 + 可选结尾 __ 或（…）。
_PLACEHOLDER_RE = re.compile(
    r"[@＠]?_{0,2}(?:REF|图)[_\s]*(\d+)(?:__|（[^）]*）)?",
    re.IGNORECASE,
)

# 私有区哨兵,绝不会出现在模型正文里 —— 用它做"占位符→原标签"的两阶段中转,避免插入回的
# 原标签(含 图N)被后续替换轮次再次命中。不能用裸数字当哨兵(会 clobber "8K"/"3D" 里的数字)。
_SENT_L, _SENT_R = "", ""


# 模型"编造"出来的占位符 —— 原文并无对应标签。根因:指令把占位符写成字面量 __REF_N__ 教
# 模型"原样保留",模型反把这个字面 N 当成可填模板,在自己新加的"角色/场景"小节里照写
# __REF_N__(实测泄漏到用户面前)。还原真实占位符后仍残留的一定是这种自造货,确定性抹掉。
# 必须带 __ 或 @/＠ 前缀,避免误伤正文里的 "reference" 等普通词。
_INVENTED_PH = r"(?:__|[@＠])_{0,2}REF[_\s]*[A-Za-z0-9]+_{0,2}"
_INVENTED_PH_RE = re.compile(_INVENTED_PH, re.IGNORECASE)
# 检测(非删除)用的宽口径:裸 REF+数字残体(如被污染成 "xREF_9")也算结构坏。删除器
# 不敢删裸词(怕误伤正文),但 is_hard_broken 必须拒绝——宁可重试也不能给用户 REF 残留。
_BARE_REF_RE = re.compile(r"REF_?\d", re.IGNORECASE)
# 占位符 + 紧邻分隔符(中/英文逗号、顿号)整段一起删,避免留下 "（，外貌…)" 这种悬挂标点。
_INVENTED_TRAIL_RE = re.compile(rf"{_INVENTED_PH}\s*[，,、]\s*", re.IGNORECASE)
_INVENTED_LEAD_RE = re.compile(rf"\s*[，,、]\s*{_INVENTED_PH}", re.IGNORECASE)
_EMPTY_PAREN_RE = re.compile(r"（\s*）|\(\s*\)")


def protect_asset_tags(prompt: str) -> tuple[str, list[str]]:
    """把 @图N（名称） 换成 __REF_i__ 占位符(发给模型前调),返回 (sanitized, tags)。
    模型对自然 @图N 标签会自作主张改号/翻译;占位符更稳,且能在还原阶段精确映射回去。"""
    tags = _TAG_PATTERN.findall(prompt)
    sanitized = prompt
    for i, tag in enumerate(tags):
        sanitized = sanitized.replace(tag, f"__REF_{i}__", 1)
    return sanitized, tags


def scrub_invented_placeholders(text: str) -> str:
    """删掉模型编造的占位符(__REF_N__ / __REF_x__ 等,原文无对应标签),并清理因此产生的
    空括号与悬挂分隔符。必须在还原真实占位符之后调用 —— 此刻仍残留的一定是模型自造的。"""
    text = _INVENTED_TRAIL_RE.sub("", text)   # 占位符 + 后随分隔符
    text = _INVENTED_LEAD_RE.sub("", text)    # 前随分隔符 + 占位符
    text = _INVENTED_PH_RE.sub("", text)      # 落单占位符
    text = _EMPTY_PAREN_RE.sub("", text)      # 被掏空的括号
    return text


def restore_asset_tags(text: str, tags: list[str]) -> str:
    """把模型输出里的占位符(及其 mangle 变体)按 0 起序号还原回原始 @图N（名称） 标签。
    两阶段:先把每个变体换成私有区哨兵 i,再把哨兵换成原标签。"""
    def _to_sentinel(m: "re.Match[str]") -> str:
        idx = int(m.group(1))
        if 0 <= idx < len(tags):
            return f"{_SENT_L}{idx}{_SENT_R}"
        return m.group(0)   # 越界序号 —— 不是我们的占位符,原样保留
    text = _PLACEHOLDER_RE.sub(_to_sentinel, text)
    for i, tag in enumerate(tags):
        text = text.replace(f"{_SENT_L}{i}{_SENT_R}", tag)
    return scrub_invented_placeholders(text)   # 抹掉模型自造的残余占位符


def input_is_cjk(prompt: str) -> bool:
    """原文是否中文(含任一汉字即算)。只有中文输入才强制中文输出。

    P0 修复:阈值从 ≥3 改为 ≥1 —— 短中文 prompt(如"下雨"/"特写"/"他笑了")
    原本被判成非中文,导致被擅自翻成英文,违反"中文进中文出"核心承诺。
    """
    return any("一" <= c <= "鿿" for c in prompt)


def is_lang_mismatch(text: str, *, source_is_cjk: bool) -> bool:
    """中文输入却被翻成英文的判定。先去掉所有 @图 引用(里面的"图"和中文名会污染统计),
    再看正文:几乎没中文,或拉丁字母数远超中文(>2 倍)→ 判为翻译走样。只对中文输入强制。"""
    if not source_is_cjk:
        return False
    body = re.sub(r"@(?:图\d+|原图)(（[^）]*）)?", "", text)
    cjk = sum(1 for c in body if "一" <= c <= "鿿")
    latin = sum(1 for c in body if c.isascii() and c.isalpha())
    # P0 修复:floor 从 cjk<3 放宽到 cjk==0 —— 只在输出完全无中文(明显被整段翻译)
    # 时判走样;短中文合法输出(如"特写:雨夜街头")不再被误杀。拉丁字母数远超
    # 中文(>2 倍)仍判走样,覆盖"中英混排但实际翻成英文"。
    return cjk == 0 or latin > cjk * 2


def is_hard_broken(text: str, tags: list[str]) -> bool:
    """结构性坏:空 / 私有区哨兵泄漏 / 还原后仍残留 REF 占位符变体 / 末尾开了 @图N（ 没闭合。
    任何一条命中都不能把文本给用户。"""
    t = text.strip()
    if not t:
        return True
    if _SENT_L in t or _SENT_R in t:        # 私有区哨兵泄漏
        return True
    if tags and (_INVENTED_PH_RE.search(t) or _BARE_REF_RE.search(t)):
        return True                          # 还原+清洗后仍残留的 REF 占位符变体(含裸 REF_9 残体)
    if re.search(r"@(?:图\d+|原图)（[^）]*$", t):     # 末尾开了引用标签却没闭合
        return True
    return False


def lang_rule(source_is_cjk: bool) -> str:
    """喂给模型的"最高优先级语言要求"——放在 system / user 文本最前面,模型最不容易无视。"""
    return (
        "【输出语言·最高优先级】原文是中文 —— 优化结果必须用中文输出，严禁翻译成英文或任何其它语言。"
        if source_is_cjk
        else "【Output language · TOP PRIORITY】Input is English — keep the optimized result in English; do not translate."
    )


__all__ = [
    "protect_asset_tags",
    "restore_asset_tags",
    "scrub_invented_placeholders",
    "input_is_cjk",
    "is_lang_mismatch",
    "is_hard_broken",
    "lang_rule",
]
