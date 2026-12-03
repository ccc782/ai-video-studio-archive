"""Phase 2 — 自动多语种字幕轨。

针对 FinishingStudio 时间线上的视频/音频 clip：
  1. 用 ASR (Volcengine / Gemini) 转写音频 → 时间戳 + 文本（segments）
  2. LLM 翻译 → 多语种文本数组
  3. 返回 per-lang 字幕条目，前端按 lang 写入独立字幕轨

复用 voiceover 现有积木：
  • VoiceoverAsrService (Gemini / Volcengine)
  • voiceover_translation._llm_translate_batch（重命名调用）

数据流（一次调用产出所有语种）：
    clip mp4 → ASR → segments[zh] → batch translate → segments[lang]
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from collections.abc import Callable
from typing import Any, Protocol, cast

from services.llm_service.llm_service import LLMService
from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrService,
)

_logger = logging.getLogger(__name__)

# 翻译目标语种 — 复用 voiceover 已支持的 5 种 + 中文（源语种 passthrough）
SubtitleLang = str  # 'zh' | 'en' | 'ja' | 'ko' | 'es' | 'ru'

_LANG_NAMES_FOR_LLM: dict[str, str] = {
    "zh": "Chinese (Simplified)",
    "en": "English",
    "ja": "Japanese",
    "ko": "Korean",
    "es": "Spanish",
    "ru": "Russian",
}


@dataclass
class SubtitleWord:
    """识别出的一个词的时间（源语种才有）。口播粗剪按它落刀，不再按整句。"""
    text: str
    start_ms: int
    end_ms: int


@dataclass
class SubtitleEntry:
    """字幕轨上的一条条目，前端 SubtitleClip 直接对应。"""
    start_ms: int
    end_ms: int
    text: str
    # 源语种条目带 ASR 逐词时间（2026-11-10 口播粗剪实测：丢掉它粗剪只能整句删）；译文条目为空
    words: list[SubtitleWord] = field(default_factory=lambda: list[SubtitleWord]())


class SubtitleTranslationCache(Protocol):
    """The owning production run persists each language; the engine owns validation."""
    def cached(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str) -> list[str] | None: ...
    def begin(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str) -> None: ...
    def finish(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str, texts: list[str] | None) -> None: ...


# Bump when translation instructions, sentence splitting or response acceptance changes.
TRANSLATION_POLICY_REVISION = "adudir.timeline-subtitle-translation/1"


@dataclass
class GeneratedSubtitles:
    """单 clip 跑完 ASR + 翻译 后的产物。"""
    clip_id: str
    detected_lang: str                # 源语种，由 ASR 检测；没检测出默认 'zh'
    by_lang: dict[str, list[SubtitleEntry]]  # 'zh' / 'en' / 'ja' / ... → entries
    cacheable: bool = True  # A translation fallback must not become a reusable success.


def subtitle_translation_model(llm: LLMService) -> str:
    identity = getattr(llm, "cache_identity", None)
    if callable(identity):
        policy: object = identity()
        if isinstance(policy, dict):
            model = cast(dict[str, object], policy).get("model")
            if isinstance(model, str) and model:
                return model
    return "gemini-flash-latest"


def generate_subtitles_for_clip(
    *,
    clip_id: str,
    media_path: Path,
    target_languages: list[str],
    asr: VoiceoverAsrService,
    llm: LLMService | None,
    language_hint: str | None = None,
    continue_requested: Callable[[], bool] = lambda: True,
    transcript: VoiceoverAsrResult | None = None,
    on_transcribed: Callable[[VoiceoverAsrResult], None] | None = None,
    translation_cache: SubtitleTranslationCache | None = None,
    translator: SubtitleTranslator | None = None,
) -> GeneratedSubtitles:
    """对单个 clip 跑 ASR + 多语种翻译。

    target_languages 包含源语种（如 'zh'）时直接 passthrough；其它语种
    走 LLM batch 翻译。target_languages 为空则只返回源语种结果。
    """
    if not media_path.is_file():
        raise FileNotFoundError(f"clip media not found: {media_path}")

    result = transcript
    if result is None:
        try:
            result = asr.transcribe(media_path, language_hint=language_hint)
        except VoiceoverAsrError as exc:
            _logger.warning("[timeline-subtitle] ASR failed for %s: %s", clip_id, exc)
            raise
        if on_transcribed is not None:
            # The caller settles and checkpoints paid ASR before any optional
            # translation; a later interruption must not discard that result.
            on_transcribed(result)

    detected = result.language or language_hint or "zh"
    # 源语种字幕 — 直接从 ASR segments 转换。
    raw_entries: list[SubtitleEntry] = [
        SubtitleEntry(start_ms=seg.start_ms, end_ms=seg.end_ms, text=seg.text.strip(),
                      words=[SubtitleWord(w.text.strip(), w.start_ms, w.end_ms) for w in seg.words if w.text.strip()])
        for seg in result.segments
        if seg.text.strip()
    ]
    # 句末标点二次切分 — ASR 经常把 2-3 句打包成一个 segment（"快跑！他们来了。
    # 我们要躲起来。" 一条 5s），字幕一整段显示 5s 跟口播完全错位。这里按
    # 。？！?!. 切，时间戳按字符数比例重新分配。
    source_entries = _split_long_subtitle_entries(raw_entries)

    by_lang: dict[str, list[SubtitleEntry]] = {detected: source_entries}

    # 其它语种 — LLM batch 翻译。每条 segment 用稳定 id (s0/s1/...) 喂
    # 进 LLM 让模型保持 1:1 映射，不允许合并/拆分（否则 timing 对不上）。
    other_langs = [
        lang for lang in dict.fromkeys(target_languages)
        if lang != detected and lang in _LANG_NAMES_FOR_LLM
    ]
    may_continue = continue_requested()
    complete = not other_langs or not source_entries

    def incomplete() -> None:
        nonlocal complete
        complete = False

    if other_langs and source_entries and may_continue:
        translations: dict[str, list[str]] = {}
        for lang in other_langs:
            cached = translation_cache.cached(detected, source_entries, lang) if translation_cache else None
            if cached is not None:
                translations[lang] = cached
        missing_langs = [lang for lang in other_langs if lang not in translations]
        complete = not missing_langs
        # 总指挥 11-15（免登录）：关联了 MotionGit 时，它支持的语种走 MotionGit 翻译（同一个 Key，不需要阿杜账号）
        if missing_langs and translator is not None and continue_requested():
            for lang in [lang for lang in missing_langs if translator.supports(lang)]:
                if translation_cache:
                    translation_cache.begin(detected, source_entries, lang)
                texts = _translate_by(translator, detected, source_entries, lang, continue_requested)
                if translation_cache:
                    translation_cache.finish(detected, source_entries, lang, texts)
                if texts is not None:
                    translations[lang] = texts
            missing_langs = [lang for lang in missing_langs if lang not in translations]
            complete = not missing_langs
        if missing_langs and llm is not None and continue_requested():
            for lang in missing_langs:
                if translation_cache:
                    translation_cache.begin(detected, source_entries, lang)
            complete = True
            produced, valid_langs = _translate_segments_batch(
                llm=llm, source_lang=detected, entries=source_entries,
                target_languages=missing_langs, on_incomplete=incomplete,
            )
            # Persist every valid language, even if another language fell back
            # or cancellation arrived while the one batch call was in flight.
            for lang in missing_langs:
                if translation_cache:
                    translation_cache.finish(detected, source_entries, lang, produced[lang] if lang in valid_langs else None)
            translations.update(produced)
        for lang, translated_texts in translations.items():
            by_lang[lang] = [
                SubtitleEntry(
                    start_ms=src.start_ms,
                    end_ms=src.end_ms,
                    text=translated_texts[i] if i < len(translated_texts) else src.text,
                )
                for i, src in enumerate(source_entries)
            ]

    return GeneratedSubtitles(
        clip_id=clip_id,
        detected_lang=detected,
        by_lang=by_lang,
        cacheable=complete,
    )


class SubtitleTranslator(Protocol):
    """逐条翻译（MotionGit text.translate）：supports(语种)；translate(texts, target, source) 返回等长列表，没译出的为 None。"""

    def supports(self, lang: str) -> bool: ...

    def translate(self, texts: list[str], *, target: str, source: str | None,
                  continue_requested: Callable[[], bool]) -> list[str | None]: ...


def _translate_by(translator: SubtitleTranslator, source_lang: str, entries: list[SubtitleEntry], target: str,
                  continue_requested: Callable[[], bool]) -> list[str] | None:
    """一个语种整份译文（每条都译出来才算）；失败或缺条返回 None，交给后面的 LLM 路线或原文兜底。"""
    try:
        texts = translator.translate([e.text for e in entries], target=target, source=source_lang,
                                     continue_requested=continue_requested)
    except Exception as exc:  # noqa: BLE001 — 失败只是这一语种走后备
        _logger.warning("[timeline-subtitle] MotionGit 翻译 %s 失败: %s", target, exc)
        return None
    if len(texts) != len(entries) or any(text is None for text in texts):
        _logger.warning("[timeline-subtitle] MotionGit 翻译 %s 缺条", target)
        return None
    return [cast(str, text) for text in texts]


def _translate_segments_batch(
    *,
    llm: LLMService,
    source_lang: str,
    entries: list[SubtitleEntry],
    target_languages: list[str],
    on_incomplete: Callable[[], None] = lambda: None,
) -> tuple[dict[str, list[str]], set[str]]:
    """一次 LLM 调用翻译所有 segment 到尚缺的目标语种，返回
    ({lang: [text_for_each_segment]}, 完整有效的语种集合).

    要求 LLM 严格按 1:1 段对应，不合并不拆分。每段塞稳定 id，模型回
    JSON 形如 {"en": {"s0": "...", "s1": "..."}, "ja": {...}}.
    """
    lang_names = ", ".join(_LANG_NAMES_FOR_LLM[ln] for ln in target_languages)
    src_name = _LANG_NAMES_FOR_LLM.get(source_lang, source_lang)
    id_map = {f"s{i}": e.text for i, e in enumerate(entries)}

    system = (
        f"你是字幕翻译员。给定 {src_name} 字幕条目，逐条翻译到："
        f"{lang_names}。\n\n"
        "硬性要求：\n"
        "  • 保持 1:1 对应 —— 输入有 N 条，输出每个语种也必须 N 条\n"
        "  • 不要合并、不要拆分、不要省略\n"
        "  • 短促的口语化表达保持短，便于字幕显示\n"
        "  • 数字、品牌名、专有名词保持原样\n"
        "返回严格 JSON，形如\n"
        "  {\"translations\": {\"en\": {\"s0\":\"...\",\"s1\":\"...\"}, \"ja\":{...}}}\n"
        "不要任何前后缀、解释、code fence。"
    )
    user = json.dumps({"target_languages": target_languages, "entries": id_map}, ensure_ascii=False)

    try:
        raw = llm.chat(
            messages=[{"role": "user", "content": user}],
            system_prompt=system,
            model=subtitle_translation_model(llm),
            max_output_tokens=8000,
            fail_on_truncation=True,
        )
    except Exception as exc:
        on_incomplete()
        _logger.warning("[timeline-subtitle] LLM chat 失败: %s — 全语种返原文兜底", exc)
        return {lang: [e.text for e in entries] for lang in target_languages}, set()

    parsed_d = _extract_translations_json(raw)
    if parsed_d is None:
        on_incomplete()
        _logger.warning(
            "[timeline-subtitle] translate JSON parse failed; raw=%r — 全语种返原文兜底",
            raw[:200],
        )
        return {lang: [e.text for e in entries] for lang in target_languages}, set()
    raw_trans = parsed_d.get("translations")
    trans = cast(
        "dict[str, Any]",
        raw_trans if isinstance(raw_trans, dict) else parsed_d,  # 容忍 LLM 漏 "translations" 包装直接吐 lang map
    )
    out: dict[str, list[str]] = {}
    valid: set[str] = set()
    expected_ids = {f"s{i}" for i in range(len(entries))}
    for lang in target_languages:
        per_lang_raw = trans.get(lang)
        if not isinstance(per_lang_raw, dict):
            on_incomplete()
            out[lang] = [e.text for e in entries]
            continue
        per_lang = cast("dict[str, Any]", per_lang_raw)
        if set(per_lang) != expected_ids or any(not isinstance(per_lang.get(f"s{i}"), str) or not per_lang[f"s{i}"].strip()
                                              for i in range(len(entries))):
            on_incomplete()
        else:
            valid.add(lang)
        out[lang] = [
            per_lang[f"s{i}"].strip() if isinstance(per_lang.get(f"s{i}"), str) and per_lang[f"s{i}"].strip() else e.text
            for i, e in enumerate(entries)
        ]
    return out, valid


# 句末终止符（不切逗号）。判断要不要切:多个句子 + 该 segment 时长够长
# (>1.5s,确保切出的每片至少有合理显示时间)。短 segment 即使有多个句子也
# 留整体显示,避免一闪而过。
_TERMINATORS: frozenset[str] = frozenset("。？！?!.")
_SPLIT_MIN_DURATION_MS = 1500


def _split_long_subtitle_entries(entries: list[SubtitleEntry]) -> list[SubtitleEntry]:
    """对每条 entry 按句末标点切分，时间戳按字符比例重分配。

    用户报"字幕错位"的根因之一:ASR 把多句打包成一条 segment(>5s 长字幕),
    字幕跟口播严重错位。保证每条字幕 ≤ 1 个完整句子。
    """
    out: list[SubtitleEntry] = []
    for e in entries:
        pieces = _split_at_terminators(e.text)
        duration = e.end_ms - e.start_ms
        if len(pieces) <= 1 or duration < _SPLIT_MIN_DURATION_MS:
            out.append(e)
            continue
        by_words = _split_by_words(e, pieces)
        if by_words is not None:
            out.extend(by_words)
            continue
        # 按字符数比例分配时间戳 — segment 跨度 / 总字符数 = 每字符耗时
        total_chars = sum(len(p) for p in pieces) or 1
        span_ms = max(0, e.end_ms - e.start_ms)
        cursor_ms = e.start_ms
        for piece in pieces:
            piece_ms = int(span_ms * len(piece) / total_chars)
            start = cursor_ms
            end = min(e.end_ms, cursor_ms + piece_ms)
            if end - start < 200:  # 太短补到 200ms 最小可读
                end = min(e.end_ms, start + 200)
            out.append(SubtitleEntry(start_ms=start, end_ms=end, text=piece))
            cursor_ms = end
    return out


def _split_by_words(entry: SubtitleEntry, pieces: list[str]) -> list[SubtitleEntry] | None:
    """有逐词时间时按词切句：每句的起止就是它首尾词的真实时间。词和文字对不上时返回 None（按字数比例切）。"""
    if not entry.words:
        return None
    squash = lambda text: "".join(text.split())  # noqa: E731
    out: list[SubtitleEntry] = []
    index = 0
    for piece in pieces:
        target, taken, words = squash(piece), "", list[SubtitleWord]()
        while index < len(entry.words) and len(taken) < len(target):
            words.append(entry.words[index])
            taken += squash(entry.words[index].text)
            index += 1
        if not words or taken != target:
            return None
        out.append(SubtitleEntry(start_ms=words[0].start_ms, end_ms=max(words[-1].end_ms, words[0].start_ms + 1),
                                 text=piece, words=words))
    return out if index == len(entry.words) else None


def _split_at_terminators(text: str) -> list[str]:
    """按句末标点切，保留标点在前一段尾。剥两端空白。空段过滤。"""
    pieces: list[str] = []
    buf: list[str] = []
    for ch in text:
        buf.append(ch)
        if ch in _TERMINATORS:
            s = "".join(buf).strip()
            if s:
                pieces.append(s)
            buf = []
    tail = "".join(buf).strip()
    if tail:
        pieces.append(tail)
    return pieces


def _strip_fence(s: str) -> str:
    s = s.strip()
    if s.startswith("```"):
        s = s.split("\n", 1)[1] if "\n" in s else s[3:]
        if s.endswith("```"):
            s = s[:-3]
    return s.strip()


def _extract_translations_json(raw: str) -> dict[str, Any] | None:
    """从 LLM raw 输出里抠出第一个完整 JSON object。

    Why: gemini-flash 经常返 markdown 包装 / 前缀解释 / 中段截断。严格 json.loads
    全军覆没 → 字幕翻译全部 fallback 原文，用户看到所有语种轨都是中文（用户报告
    的"字幕内容错误"根因）。改成宽容解析：先剥 fence 严格 parse，失败再扫第一个
    完整 {...} block。
    """
    cleaned = _strip_fence(raw)
    try:
        r = json.loads(cleaned)
    except (json.JSONDecodeError, TypeError):
        pass
    else:
        if isinstance(r, dict):
            return cast(dict[str, Any], r)

    start = cleaned.find("{")
    if start < 0:
        return None
    # 按 } 位置从最后往前试 — 取最长的合法 JSON object
    closes = [i for i, c in enumerate(cleaned) if c == "}" and i > start]
    for end in reversed(closes):
        try:
            r = json.loads(cleaned[start:end + 1])
        except (json.JSONDecodeError, TypeError):
            continue
        if isinstance(r, dict):
            return cast(dict[str, Any], r)
    return None
