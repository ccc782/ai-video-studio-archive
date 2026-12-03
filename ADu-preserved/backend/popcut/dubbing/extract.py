"""Stage 1 — turn shots into attributed, time-anchored dialogue lines.

Decision (locked with product): the **text** source of truth is
``ShotCard.dialogue`` (the script, already per-shot). ASR is used **only**
to calibrate timing — never to replace the text. So this stage:

  1. splits each shot's dialogue into sentence-level lines,
  2. anchors each line in time (ASR span if available, else even split),
  3. attributes a speaker:
       • 0 characters in shot → narration (speaker_id=None)
       • 1 character          → that character (certain)
       • >1 characters        → one batched LLM call (marked uncertain so
                                the UI prompts the user to confirm/override).
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any, cast

from services.llm_service.llm_service import LLMService

from ._json import parse_json_object
from .types import AsrSegment, DialogueLine, ShotInput, SpeakerRef

logger = logging.getLogger(__name__)

# Sentence boundaries: CJK terminals 。！？…, latin .!?, and hard newlines.
# We keep the terminal punctuation attached to the sentence it ends.
_SENTENCE_RE = re.compile(r"[^。！？!?\.\n]*[。！？!?\.\n]|[^。！？!?\.\n]+")

# A fragment is only worth dubbing if it contains at least one *speakable*
# character — a letter or digit in any script (CJK / kana / hangul / latin /
# cyrillic …). Lines that are pure punctuation, quotes or sound marks
# (e.g. ``'``, ``……``, ``！？``) carry no words to translate, so we drop them.
_SPEAKABLE_RE = re.compile(r"[^\W_]", re.UNICODE)


def _is_speakable(text: str) -> bool:
    return bool(_SPEAKABLE_RE.search(text))


# 整段被括号包住的片段 = 舞台提示/动作描述（不是台词），例如「（摇头，无声）」
# 「(沉默不语)」「【画外音】」。脚本本应把这些放进 description，但偶尔混进
# dialogue，TTS 会把它念出来，所以抽词时丢弃。仅当**整段**都在一对括号内才丢，
# 避免误删句中合法括号。
_STAGE_DIRECTION_RE = re.compile(r"^[（(【\[][^）)】\]]*[）)】\]][。！？!?.]*$")


def _is_stage_direction(text: str) -> bool:
    return bool(_STAGE_DIRECTION_RE.match(text.strip()))


def split_dialogue(text: str) -> list[str]:
    """Split a shot's dialogue blob into sentence-level lines.

    Strips speaker prefixes the script may carry (``林薇：…`` / ``[旁白] …``)
    so the dubbed text is clean. Drops empty / pure-punctuation fragments and
    whole-bracket stage directions (``（摇头，无声）``).

    与生产路径 ``_segment_dialogue`` 共用同一个拆句核心 ``_split_sentences``
    （两套拆句逻辑曾经各写一份、会漂移）；区别只在这里**没有角色表**，任何
    ``名字：`` 形状的前缀都按标签剥掉（``strip_any_label=True``）。
    """
    out: list[str] = []
    for utter in (text or "").split("\n"):
        u = utter.strip()
        if not u or _is_stage_direction(u):
            continue
        out.extend(_split_sentences(u, strip_any_label=True))
    return out


def _even_split(n: int, total_ms: int, base_ms: int = 0) -> list[tuple[int, int]]:
    """Split ``total_ms`` into ``n`` contiguous spans offset by ``base_ms``."""
    if n <= 0:
        return []
    spans: list[tuple[int, int]] = []
    for i in range(n):
        start = base_ms + round(total_ms * i / n)
        end = base_ms + round(total_ms * (i + 1) / n)
        spans.append((start, end))
    return spans


def _timed_spans(
    sentences: list[str],
    duration_ms: int,
    asr: list[AsrSegment] | None,
) -> list[tuple[int, int]]:
    """Anchor each sentence in time.

    Three tiers, best-first:

    1. **逐句实测** — when the speech spans (silencedetect 切出的"说话块")数正好
       等于句数，按时间顺序 1:1 把每句钉到它那块的真实 ``[开口, 收口]``。镜内多
       句的逐句时长由此精确 —— 这是配音时长匹配（``slot_ms``）真正需要的。
    2. **按字数比例** — 块数 ≠ 句数（某句内部有停顿/两句连读把切割数弄歪了）时，
       退回"整镜说话窗口 ``[first.start, last.end]`` 内按字符长度比例分"。
    3. **均分** — 完全没有时间信息时按时长均分。
    """
    n = len(sentences)
    if n == 0:
        return []
    if not asr:
        return _even_split(n, duration_ms)
    ordered = sorted(asr, key=lambda s: s.start_ms)
    speech_start = max(0, min(s.start_ms for s in ordered))
    speech_end = min(duration_ms, max(s.end_ms for s in ordered))
    if speech_end <= speech_start:
        return _even_split(n, duration_ms)
    # Tier 1：说话块数 == 句数 → 逐句 1:1 实测时长。
    if len(ordered) == n:
        measured: list[tuple[int, int]] = []
        for seg in ordered:
            st = max(0, min(seg.start_ms, duration_ms))
            en = max(st, min(seg.end_ms, duration_ms))
            measured.append((st, en))
        if all(en > st for st, en in measured):
            return measured
    # Tier 2：整镜说话窗口内按字数比例。
    window = speech_end - speech_start
    lengths = [max(1, len(s)) for s in sentences]
    total_len = sum(lengths)
    spans: list[tuple[int, int]] = []
    cursor = speech_start
    for i, ln in enumerate(lengths):
        if i == n - 1:
            end = speech_end
        else:
            end = cursor + round(window * ln / total_len)
        spans.append((cursor, max(cursor, end)))
        cursor = end
    return spans


# ── 台词里的说话人标签解析（归属的「唯一真相」）─────────────────────────────
#
# 短剧的 dialogue **会**在一个镜头里塞多位说话人，按 \n 分行，每行以「名字：」
# 标注说话人（可能带动作括号、台词带引号），真实样例：
#   灰灰：'你身上这个光——你是阳间的人？'\n林清：'你……你是什么东西？'\n灰灰（叉腰）：'…'
# 所以归属是**逐行按标签**确定的——这才是生成时就编码好的归属，不该靠 LLM 猜。
# 仅当某行没有可识别的说话人标签、且镜头里有多个在场角色时，才回落到 LLM。

_NARRATION_NAMES = {"旁白", "画外音", "独白", "vo", "ns", "narration", "n"}
_QUOTES_OPEN = "‘“'\"`「『《"
_QUOTES_CLOSE = "’”'\"`」』》"
_LABEL_BRACKET = re.compile(r"^[\[【]([^\]】]{1,12})[\]】]\s*(.+)$")
# 名字（可带动作括号）＋全/半角冒号 ＋ 内容。名字不含空格/冒号/括号。
_LABEL_COLON = re.compile(r"^([^\s：:（()【】\[\]]{1,10})\s*(?:（[^）]*）|\([^)]*\))?\s*[：:]\s*(.+)$")
_LEAD_PAREN = re.compile(r"^[（(][^）)]{1,20}[）)]\s*(.+)$")


def _strip_quotes(s: str) -> str:
    s = s.strip()
    if len(s) >= 2 and s[0] in _QUOTES_OPEN and s[-1] in _QUOTES_CLOSE:
        return s[1:-1].strip()
    return s


def _resolve_speaker(name: str, characters: list[SpeakerRef]) -> SpeakerRef | str | None:
    """name → SpeakerRef（命中角色）/ "NARRATION"（旁白）/ None（不是已知说话人）。"""
    norm = name.strip().strip("　 ")
    if not norm:
        return None
    if norm.lower() in _NARRATION_NAMES or norm in _NARRATION_NAMES:
        return "NARRATION"
    # 先全表精确匹配，再回落子串匹配 —— 角色表同时含「林薇母」「林薇」时，
    # 标签「林薇：」必须归「林薇」，不能被先遍历到的「林薇母」子串截胡。
    for c in characters:
        if c.name and norm == c.name:
            return c
    for c in characters:
        if c.name and (norm in c.name or c.name in norm):
            return c
    return None


def _parse_speaker_label(
    utterance: str, characters: list[SpeakerRef]
) -> tuple[SpeakerRef | str | None, str, bool]:
    """返回 (speaker, 去标签后的文本, matched)。matched=False 表示不是说话人标签，文本原样。"""
    for pat in (_LABEL_BRACKET, _LABEL_COLON):
        m = pat.match(utterance)
        if not m:
            continue
        name, rest = m.group(1).strip(), m.group(2).strip()
        if not rest:
            continue
        spk = _resolve_speaker(name, characters)
        if spk is None:
            # 冒号前不是已知角色（如「明天：我们走」）→ 不当标签，保留原文。
            return (None, utterance, False)
        return (spk, rest, True)
    return (None, utterance, False)


def _split_sentences(u: str, *, strip_any_label: bool = False) -> list[str]:
    """一行文本 → 干净句子列表（``split_dialogue`` 与 ``_segment_dialogue`` 共用核心）。

    每句：丢整段括号舞台提示 → 剥行首动作括号 → 去包裹引号 → 丢拟声/纯标点。
    ``strip_any_label=True``（无角色表的 ``split_dialogue``）额外剥 ``[旁白]`` /
    ``名字：`` 形状的前缀；带角色表的路径在**行级**用 ``_parse_speaker_label``
    做 roster 校验的标签解析，这里不重复剥（避免把「明天：我们走」误当标签）。
    """
    out: list[str] = []
    for raw in _SENTENCE_RE.findall(u):
        s = raw.strip()
        if not s or _is_stage_direction(s):
            continue
        if strip_any_label:
            bracket = _LABEL_BRACKET.match(s)
            if bracket and bracket.group(2).strip():
                s = bracket.group(2).strip()
        lead = _LEAD_PAREN.match(s)
        if lead and lead.group(1).strip():
            s = lead.group(1).strip()
        if strip_any_label:
            m = re.match(r"^([^\s：:]{1,8})\s*[：:]\s*(.+)$", s)
            if m and m.group(2).strip():
                s = m.group(2).strip()
        s = _strip_quotes(s)
        if s and _is_speakable(s) and not _is_stage_direction(s):
            out.append(s)
    return out


def _segment_dialogue(
    text: str, characters: list[SpeakerRef]
) -> list[tuple[str, SpeakerRef | None, bool]]:
    """把一镜 dialogue 拆成 (句子, 说话人, explicit) 列表。

    explicit=True：该句的归属来自台词里的「名字：」标签（说话人=角色或 None=旁白）；
    explicit=False：该句没有标签，归属交给上层按在场角色推断。
    一行（\\n 分隔）一个说话人；行内多句沿用同一说话人；带标签后续无标签行沿用上一个。
    """
    out: list[tuple[str, SpeakerRef | None, bool]] = []
    current: SpeakerRef | None = None
    have_explicit = False
    for utter in (text or "").split("\n"):
        u = utter.strip()
        if not u or _is_stage_direction(u):
            continue
        spk, rest, matched = _parse_speaker_label(u, characters)
        if matched:
            have_explicit = True
            current = None if spk == "NARRATION" else (spk if isinstance(spk, SpeakerRef) else None)
            u = _strip_quotes(rest)
        else:
            u = _strip_quotes(u)
        for s in _split_sentences(u):
            out.append((s, current, have_explicit))
    return out


def _attribute_multi(
    *,
    llm: LLMService,
    model: str,
    pending: list[tuple[DialogueLine, list[SpeakerRef]]],
) -> None:
    """逐句归属：仅用于**没有说话人标签**的多角色镜头（标签镜头已确定）。

    Mutates DialogueLine objects in place. LLM 不仅给归属，还给「哪些句子是真的
    两可、无法确定」（``unsure``）。只有真正两可的句子才保留 ``attribution_uncertain``
    ＝ 提示用户确认；能明确判断的（绝大多数：问答、点名、语气/性别可辨）直接清掉
    存疑标记，不再无脑给整片打满「确认归属」按钮。失败/拿不到有效答案 → 回落首个
    候选并保持存疑（确实是猜的）。
    """
    if not pending:
        return
    items: list[dict[str, Any]] = []
    for line, cands in pending:
        items.append({
            "id": line.id,
            "text": line.source_text,
            "candidates": [{"id": c.id, "name": c.name, "gender": c.gender} for c in cands],
        })
    system = (
        "你是一名短剧剧本分析助手。给定若干句台词，每句都附带该镜头在场的候选角色"
        "清单。请判断每句台词最可能是谁说的，只能从该句 candidates 里选一个 id。"
        "结合上下文（问答衔接、点名称呼、语气、性别）通常能明确判断说话人；"
        "只有当一句台词**两个及以上角色都同样可能说、确实无法区分**时，才把它的"
        "台词 id 放进 unsure 列表。"
        "严格返回 JSON：{\"map\": {\"台词id\": \"角色id\", ...}, \"unsure\": [\"台词id\", ...]}。"
        "不要解释，不要多余键。"
    )
    user = "台词与候选：\n" + json.dumps({"lines": items}, ensure_ascii=False, indent=2)
    fallback = {line.id: cands[0].id for line, cands in pending}
    parsed_map: dict[str, Any] = {}
    unsure: set[str] = set()
    try:
        raw = llm.chat(
            messages=[{"role": "user", "content": user}],
            system_prompt=system,
            model=model,
            max_output_tokens=4000,
        )
        obj = parse_json_object(raw)
        if not obj:
            raise ValueError(f"unparseable attribution reply: {raw[:120]!r}")
        m = obj.get("map")
        if isinstance(m, dict):
            parsed_map = cast(dict[str, Any], m)
        u = obj.get("unsure")
        if isinstance(u, list):
            unsure = {str(x) for x in cast(list[Any], u)}
        # 向后兼容：旧扁平格式 {台词id: 角色id}（无 map/unsure 键）。
        if not parsed_map and obj and all(isinstance(v, str) for v in obj.values()):
            parsed_map = obj
    except Exception as exc:  # noqa: BLE001 — never block; fall back per-line
        logger.warning("[dubbing/extract] speaker attribution LLM failed: %s", exc)
    for line, cands in pending:
        valid = {c.id: c.name for c in cands}
        chosen = parsed_map.get(line.id)
        got_valid = isinstance(chosen, str) and chosen in valid
        if not got_valid:
            chosen = fallback[line.id]
        line.speaker_id = chosen
        line.speaker_name = valid.get(cast(str, chosen), "")
        # 拿到有效归属且 LLM 没标两可 → 确信，清存疑；否则维持存疑。
        line.attribution_uncertain = (not got_valid) or (line.id in unsure)


def build_dialogue_lines(
    *,
    shots: list[ShotInput],
    characters: list[SpeakerRef],
    llm: LLMService | None = None,
    model: str = "gemini-flash-latest",
) -> list[DialogueLine]:
    """Build the full attributed, timed dialogue line list across shots.

    归属优先级：台词里的「名字：」标签（确定）＞ 单角色镜头（确定）＞ 多角色无标签
    镜头（LLM 逐句猜，标 uncertain）。``llm`` 只在最后一种情况用到。
    """
    by_id = {c.id: c for c in characters}
    lines: list[DialogueLine] = []
    pending_lines: list[tuple[DialogueLine, list[SpeakerRef]]] = []
    counter = 0
    for shot in shots:
        segs = _segment_dialogue(shot.dialogue, characters)
        if not segs:
            continue
        duration_ms = max(0, int(round(shot.duration_sec * 1000)))
        spans = _timed_spans([t for t, _, _ in segs], duration_ms, shot.asr_segments)
        present = [by_id[cid] for cid in shot.character_ids if cid in by_id]
        for (text, spk, explicit), (start_ms, end_ms) in zip(segs, spans):
            line = DialogueLine(
                id=f"d{counter}",
                shot_id=shot.shot_id,
                episode_id=shot.episode_id,
                source_text=text,
                start_ms=start_ms,
                end_ms=end_ms,
            )
            counter += 1
            if explicit:
                # 来自台词「名字：」标签 → 确定（spk 为角色，或 None=旁白）。
                if spk is not None:
                    line.speaker_id = spk.id
                    line.speaker_name = spk.name
            elif shot.speaker_id and shot.speaker_id in by_id:
                # 卡片显式 speakerId → 确定归属(优先于单角色/LLM 猜,消多角色歧义)。
                line.speaker_id = shot.speaker_id
                line.speaker_name = by_id[shot.speaker_id].name
            elif len(present) == 1:
                line.speaker_id = present[0].id
                line.speaker_name = present[0].name
            elif len(present) > 1:
                line.attribution_uncertain = True
                pending_lines.append((line, present))
            # 其余（0 在场角色、无标签）→ 旁白，speaker_id 留 None
            lines.append(line)
    if pending_lines:
        if llm is None:
            for line, cands in pending_lines:
                line.speaker_id = cands[0].id
                line.speaker_name = cands[0].name
        else:
            _attribute_multi(llm=llm, model=model, pending=pending_lines)
    return lines
