"""句内去口水 / 词边界吸附(G7 + G2)—— 纯数据变换,无副作用,易单测。

VLOG 剪辑知识库 §3:
- **G7 去口水**:句首/句尾的 嗯/啊/那个/这个/um/uh… 是"水词",剪掉让对话更紧、更像真剪辑师。
- **G2 词边界吸附 + padding**:切点吸到词边界,前留 ~30-200ms / 后留 ~50-100ms 呼吸,绝不切在词中间。

放在 EDL 构建期(`edl_agent._word_snap_start/end`)对 range 边界做收缩 —— **只裁首尾水词、
不做句内剪切**(句内挖词要拆音频片段重拼,需真素材听感验证,留待后续)。这里只动边界,
音频仍是一段连续 cut,逻辑可离线单测。

显示文本(quote_verbatim)按模型契约"never edited"不动 —— 这里只优化音频起止时机。
"""

from __future__ import annotations

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from state.vlog_state import VlogWord

# 切点 padding(秒):知识库 §3 G2 —— 前留呼吸、后留余韵。
PRE_PAD_S = 0.08
POST_PAD_S = 0.12

# 句首/句尾水词词典(归一化后比对)。中文口语 + 英文 + 少量俄文。
# 仅用于**边界**裁剪;句中同样的词是正常连接词,不动。
_FILLER: frozenset[str] = frozenset({
    # 中文语气词 / 停顿词
    "嗯", "嗯嗯", "呃", "呃呃", "啊", "额", "诶", "唉", "哎", "哦", "噢", "喔",
    "那个", "这个", "那", "就", "就是", "就是说", "然后", "那什么", "怎么说",
    "你知道", "你知道吧", "对吧", "是吧", "这样", "这样子", "嘛", "呢", "吧",
    "反正", "其实吧", "怎么讲",
    # 英文 filler
    "um", "uh", "uhh", "umm", "er", "err", "ah", "hmm", "mm", "like",
    "so", "well", "yeah", "okay", "ok", "right", "i", "mean",
    "you", "know",  # "you know" 作整体水词
    # 俄文 filler
    "ну", "это", "вот", "как", "бы", "значит", "типа",
})

# 句首/句尾水词允许连吃的最多个数(防误删真内容)。
_MAX_EDGE_STRIP = 3

_PUNCT = re.compile(r"[\s,，。.!！?？、…~～\-—\"'“”‘’()（）]+")


def _norm_word(text: str) -> str:
    """去标点/空白 + 小写,用于水词比对。"""
    return _PUNCT.sub("", text or "").strip().lower()


def is_filler(text: str) -> bool:
    """该词(归一化后)是否为水词。空词视作可裁(纯标点/空白)。"""
    w = _norm_word(text)
    return w == "" or w in _FILLER


def _first_content_idx(words: "list[VlogWord]") -> int:
    """从头跳过至多 _MAX_EDGE_STRIP 个水词,返回首个实词下标;全是水词→0(不裁)。"""
    i = 0
    while i < len(words) and i < _MAX_EDGE_STRIP and is_filler(words[i].text):
        i += 1
    return i if i < len(words) else 0


def _last_content_idx(words: "list[VlogWord]") -> int:
    """从尾跳过至多 _MAX_EDGE_STRIP 个水词,返回末个实词下标;全是水词→len-1(不裁)。"""
    n = len(words)
    j = n - 1
    stripped = 0
    while j >= 0 and stripped < _MAX_EDGE_STRIP and is_filler(words[j].text):
        j -= 1
        stripped += 1
    return j if j >= 0 else n - 1


def snap_start(words: "list[VlogWord]", phrase_start: float) -> float:
    """G7+G2:跳过句首水词 → 首个实词 start 前留 PRE_PAD 呼吸。
    无词级时间戳 → 原样返回 phrase_start(passthrough)。"""
    if not words:
        return phrase_start
    idx = _first_content_idx(words)
    if idx == 0:
        return phrase_start  # 无可裁水词:不动,保持原起点
    w_start = float(words[idx].start)
    # 在被裁的水词区间里回退 PRE_PAD(安全:不会吃到前一句),但不早于原 phrase_start。
    return max(phrase_start, w_start - PRE_PAD_S)


def snap_end(words: "list[VlogWord]", phrase_end: float) -> float:
    """G7+G2:跳过句尾水词 → 末个实词 end 后留 POST_PAD 余韵。
    无词级时间戳 → 原样返回 phrase_end(passthrough)。"""
    if not words:
        return phrase_end
    j = _last_content_idx(words)
    if j == len(words) - 1:
        return phrase_end  # 无可裁尾词:不动
    w_end = float(words[j].end)
    return min(phrase_end, w_end + POST_PAD_S)
