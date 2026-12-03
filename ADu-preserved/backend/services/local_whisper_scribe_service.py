"""Local whisper.cpp ASR — Tier-0 prescan + offline transcription.

Implements the :class:`ScribeService` Protocol so it is a drop-in for the
cloud ElevenLabs / Gemini-multilang path. Shells out to a ``whisper-cli``
(whisper.cpp) binary + ``ffmpeg`` (16 kHz mono extraction). Exposes a
per-phrase + overall confidence (mean token log-probability) and the
detected-language probability so the **tiered router** (A1 in
``docs/VLOG_ASSISTANT_COST_QUALITY_UPGRADE_2026-06.md``) can decide which
clips are good enough to keep local vs. which must escalate to the paid cloud
ASR for calibration.

Design notes / known limitations vs. the cloud path:

* **No diarization** — whisper.cpp returns a single stream. Every word is
  tagged ``S0``. A clip the cloud would split across speakers is therefore a
  natural *escalation* signal (caller compares ``num_speakers_hint``).
* **No audio-event tags** — whisper.cpp won't emit ``(laughs)`` / ``(gasps)``.
  ``audio_event`` is always ``None`` on local phrases.
* Confidence lives in ``ScribeResult.raw_response["local_whisper"]`` — it is
  *not* written into VlogPhrase (same rule as the cloud raw payload).

The binary + model paths default to the dev-machine Homebrew install but are
fully overridable (env / ctor) so the bundled self-contained build can point
at the app-data copy.
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import cast

from services.elevenlabs_scribe_service.scribe_service import (
    ScribePhrase,
    ScribeResult,
    ScribeService,
    ScribeServiceError,
    ScribeWord,
)

_logger = logging.getLogger(__name__)

# A token whose text starts with "[_" is a whisper special token
# ([_BEG_], [_TT_123], [_EOT_], ...) — excluded from confidence + words.
_SPECIAL_PREFIX = "[_"

# Default dev-machine locations. Overridable via ctor or env so the bundled
# self-contained build (electron-builder extraResources) can repoint these.
_DEFAULT_WHISPER_BIN = "/opt/homebrew/bin/whisper-cli"
_DEFAULT_MODEL = str(Path.home() / ".whisper-models" / "ggml-small.bin")


def _default_vad_model() -> str | None:
    """Silero VAD for whisper.cpp: env ``WHISPER_VAD_MODEL``, else a ``ggml-silero-*.bin`` next to the speech model.

    Used only to find *where someone speaks* (``whisper-vad-speech-segments``), never as ``whisper-cli --vad``: with
    ``--vad`` whisper.cpp maps the segments back to the clip's time but leaves every token's time on the voice-only
    timeline (measured 11-07: words up to 2 s early) and squeezes out the pauses inside a line — the jump cuts and
    the subtitle timing both live on those token times. So: VAD for the regions, a plain pass for the words, and a
    line is kept only where VAD heard a voice (a noisy clip otherwise comes back as fluent made-up English)."""
    env = os.environ.get("WHISPER_VAD_MODEL")
    if env:
        return env if Path(env).is_file() else None
    model = Path(os.environ.get("WHISPER_MODEL_PATH") or _DEFAULT_MODEL)
    found = sorted(model.parent.glob("ggml-silero-*.bin")) if model.parent.is_dir() else []
    return str(found[-1]) if found else None


class LocalWhisperScribeService(ScribeService):
    """whisper.cpp-backed ASR implementing the cloud ScribeService Protocol."""

    def __init__(
        self,
        *,
        whisper_bin: str | None = None,
        model_path: str | None = None,
        ffmpeg_bin: str | None = None,
        timeout_s: float = 1800.0,
    ) -> None:
        self._whisper_bin = (
            whisper_bin
            or os.environ.get("WHISPER_CLI_BIN")
            or _DEFAULT_WHISPER_BIN
        )
        self._model_path = (
            model_path
            or os.environ.get("WHISPER_MODEL_PATH")
            or _DEFAULT_MODEL
        )
        self._ffmpeg_bin = (
            ffmpeg_bin
            or os.environ.get("FFMPEG_BIN")
            or shutil.which("ffmpeg")
            or "ffmpeg"
        )
        self._timeout_s = timeout_s

    def available(self) -> bool:
        """True when the binary + model exist — the router uses this to decide
        whether the local tier is usable at all (graceful fallback to cloud)."""
        return Path(self._whisper_bin).is_file() and Path(self._model_path).is_file()

    def transcribe(
        self,
        media_path: Path,
        *,
        num_speakers_hint: int | None = None,
        language_hint: str | None = None,
    ) -> ScribeResult:
        if not media_path.is_file():
            raise ScribeServiceError(f"media file not found: {media_path}")
        if not Path(self._whisper_bin).is_file():
            raise ScribeServiceError(f"whisper-cli not found: {self._whisper_bin}")
        if not Path(self._model_path).is_file():
            raise ScribeServiceError(f"whisper model not found: {self._model_path}")

        with tempfile.TemporaryDirectory(prefix="whisper_local_") as tmp:
            wav = Path(tmp) / "audio.wav"
            self._extract_audio(media_path, wav)
            out_stem = Path(tmp) / "out"
            speech = self._speech_regions(wav)
            if speech == []:
                _logger.info("LocalWhisper %s → VAD heard no voice", media_path.name)
                return _parse_whisper_json({"result": {"language": language_hint or "zh"}, "transcription": []},
                                           source=media_path, model=self._model_path, speech=[])
            payload = self._run_whisper(wav, out_stem, language_hint)

        return _parse_whisper_json(payload, source=media_path, model=self._model_path, speech=speech)

    def _speech_regions(self, wav: Path) -> list[tuple[float, float]] | None:
        """Where a voice is, by Silero VAD (seconds). None when VAD is not installed (then every line is kept)."""
        model = _default_vad_model()
        tool = Path(self._whisper_bin).with_name("whisper-vad-speech-segments")
        if not model or not tool.is_file():
            return None
        try:
            proc = subprocess.run([str(tool), "-vm", model, "-f", str(wav)], capture_output=True, text=True,
                                  timeout=self._timeout_s, errors="replace")
        except (subprocess.TimeoutExpired, OSError) as exc:
            _logger.warning("VAD failed on %s: %s", wav.name, exc)
            return None
        if proc.returncode != 0:
            return None
        # "Speech segment 3: start = 637.00, end = 697.00" — hundredths of a second
        return [(float(a) / 100, float(b) / 100)
                for a, b in re.findall(r"Speech segment \d+: start = ([\d.]+), end = ([\d.]+)", proc.stdout + proc.stderr)]

    # ----- internals -------------------------------------------------------

    def _extract_audio(self, media_path: Path, wav_out: Path) -> None:
        """ffmpeg → 16 kHz mono PCM wav (what whisper.cpp expects).

        The FIRST audio track, not ffmpeg's pick: iPhones with spatial audio also record an Apple Positional Audio
        (APAC) track, which ffmpeg cannot decode, and ffmpeg's default choice is the track with the most channels —
        that one. When a file's first track will not decode either, ffmpeg's own choice is tried."""
        proc: subprocess.CompletedProcess[str] | None = None
        for pick in (["-map", "0:a:0"], []):
            cmd = [
                self._ffmpeg_bin, "-y", "-i", str(media_path), *pick,
                "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le",
                "-loglevel", "error", str(wav_out),
            ]
            try:
                proc = subprocess.run(
                    cmd, capture_output=True, text=True, timeout=self._timeout_s, errors="replace",
                )
            except subprocess.TimeoutExpired as exc:
                raise ScribeServiceError(f"ffmpeg timed out on {media_path.name}") from exc
            except OSError as exc:
                raise ScribeServiceError(f"ffmpeg failed to launch: {exc}") from exc
            if proc.returncode == 0 and wav_out.is_file():
                return
        assert proc is not None
        if proc.returncode != 0 or not wav_out.is_file():
            raise ScribeServiceError(
                f"ffmpeg audio extract failed ({proc.returncode}): {proc.stderr[:300]}"
            )

    def _run_whisper(
        self, wav: Path, out_stem: Path, language_hint: str | None,
    ) -> dict[str, object]:
        lang = language_hint or "auto"
        cmd = [
            self._whisper_bin,
            "-m", self._model_path,
            "-l", lang,
            "-oj", "-ojf",            # JSON + full (token probabilities)
            "-of", str(out_stem),
            "-f", str(wav),
        ]

        try:
            # whisper-cli prints what it heard; a multi-byte character can be cut mid-way there (2026-11-08: 14 of 543
            # 理小路 clips failed with "'utf-8' codec can't decode"). The JSON file is what is read; stdout is only a log.
            proc = subprocess.run(
                cmd, capture_output=True, text=True, timeout=self._timeout_s, errors="replace",
            )
        except subprocess.TimeoutExpired as exc:
            raise ScribeServiceError(f"whisper-cli timed out on {wav.name}") from exc
        except OSError as exc:
            raise ScribeServiceError(f"whisper-cli failed to launch: {exc}") from exc
        json_path = out_stem.with_suffix(".json")
        if proc.returncode != 0 or not json_path.is_file():
            raise ScribeServiceError(
                f"whisper-cli failed ({proc.returncode}): {proc.stderr[-300:]}"
            )
        try:
            # whisper.cpp writes each token's own bytes: a Chinese character split across two tokens is invalid
            # UTF-8 in the token text (the segment text is whole). Read leniently; broken token bytes become U+FFFD
            # and are dropped from the words below.
            loaded: object = json.loads(json_path.read_bytes().decode("utf-8", errors="replace"))
        except (OSError, ValueError) as exc:
            raise ScribeServiceError(f"whisper-cli JSON unreadable: {exc}") from exc
        if not isinstance(loaded, dict):
            raise ScribeServiceError("whisper-cli JSON is not an object")
        return cast("dict[str, object]", loaded)


def _as_float(value: object) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    return None


def _as_dict(value: object) -> dict[str, object]:
    return cast("dict[str, object]", value) if isinstance(value, dict) else {}


def _as_dict_list(value: object) -> list[dict[str, object]]:
    if not isinstance(value, list):
        return []
    items = cast("list[object]", value)
    return [cast("dict[str, object]", x) for x in items if isinstance(x, dict)]


# whisper 在纯音乐/静音段会幻听这些(实测 C0001 出 "(字幕:贝尔)"、片尾常出
# "请点赞订阅/谢谢观看/字幕by" 这类训练集水印)。命中即判"无有效人声"。
_HALLUCINATION_MARKERS = (
    "字幕", "音乐", "♪", "请不吝", "請不吝", "点赞", "訂閱", "订阅",
    "谢谢观看", "謝謝觀看", "谢谢大家", "明镜", "点点栏目",
    "thanks for watching", "thank you for watching", "subtitle", "amara.org", "[music]", "[applause]",
)

# 一句里该有的文字:汉字、拉丁字母、西里尔字母、假名、韩文、数字。风声/噪声段 whisper 会写出格鲁吉亚字母、僧伽罗字母、
# 颜文字(实测理小路 11-07:「ლლლლ」「වවවව」「( ˘•ω•˘ )」「ʕ ʕ ʔ」),这类整句不是人话。
_SPEECH_CHARS = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbfA-Za-z0-9\u00c0-\u024f\u0400-\u04ff\u3040-\u30ff\uac00-\ud7af]")
_PUNCT = re.compile(r"[\s\-.,!?。，！？、…~:;：；\"'“”‘’()（）\[\]【】<>《》]+")
_SOUND_TAG = re.compile(r"^[\(\[（【♪*].*[\)\]）】♪*]$")
# whisper 听噪声时偏爱的语种(不是素材里会有的):整段都是这几种语言、又没有一句像样的话,就当没人声
_NOISE_LANGS = {"nn", "cy", "haw", "la", "sn", "yo", "ln", "mi", "jw", "su", "si", "ka"}


def is_noise_phrase(text: str) -> bool:
    """一句 whisper 输出是不是噪声幻听:只有音效标注((Müzik)、[MUSIC]、[Metal clanking])、几乎没有正常文字、
    同一个字刷屏、片尾水印。"""
    t = (text or "").strip()
    if not t or _SOUND_TAG.match(t):
        return True
    core = _PUNCT.sub("", t)
    if not core:
        return True
    if len(_SPEECH_CHARS.findall(core)) / len(core) < 0.6:
        return True
    if len(core) >= 4 and max(core.count(ch) for ch in set(core)) / len(core) >= 0.7:
        return True
    low = t.lower()
    return any(m in low for m in ("thank you for watching", "thanks for watching", "please subscribe", "谢谢观看", "謝謝觀看"))


def detect_likely_no_speech(full_text: str, phrase_texts: list[str]) -> bool:
    """无有效人声判定(纯音乐/静音段 whisper 会幻听字幕/水印/重复短语)。

    路由用:命中即把片段当 B-roll,既不信本地转写、也不浪费云端校准(实测云端
    在同样的音乐段也会编歌词,升级无意义)。"""
    text = (full_text or "").strip()
    if not text:
        return True
    low = text.lower()
    if any(m in low for m in _HALLUCINATION_MARKERS):
        return True
    # 极度重复 = 音乐/静音段 whisper 把同一短语刷屏。
    phrases = [p.strip() for p in phrase_texts if p.strip()]
    if len(phrases) >= 4 and len(set(phrases)) / len(phrases) <= 0.34:
        return True
    return False


def _token_logprobs(tokens: list[dict[str, object]]) -> list[float]:
    """Mean-logprob inputs: log(p) for every non-special token with a p."""
    out: list[float] = []
    for t in tokens:
        text = str(t.get("text") or "")
        if text.startswith(_SPECIAL_PREFIX):
            continue
        p = t.get("p")
        if isinstance(p, (int, float)) and p > 0:
            out.append(math.log(max(float(p), 1e-6)))
    return out


def _words_from_tokens(
    tokens: list[dict[str, object]], speaker: str, segment_text: str = "",
    convert: Callable[[str], str] | None = None,
) -> list[ScribeWord]:
    """Build word-level entries from whisper subword tokens (timing source).

    A Chinese character whisper split over two tokens comes back as broken bytes (U+FFFD) in both; its timing is
    kept and its text is taken back from the (whole) segment text, so the words still spell the line — captions are
    cut from these words."""
    def conv(text: str) -> str:
        return convert(text) if convert is not None else text

    seg: str = conv(segment_text.replace("\ufffd", ""))
    words: list[ScribeWord] = []
    pos = 0
    pending: tuple[float, float] | None = None
    for t in tokens:
        raw = str(t.get("text") or "")
        text = conv(raw.strip())
        if not text or text.startswith(_SPECIAL_PREFIX):
            continue
        offs = _as_dict(t.get("offsets"))
        frm = _as_float(offs.get("from"))
        to = _as_float(offs.get("to"))
        if frm is None or to is None:
            continue
        a, b = round(frm / 1000.0, 3), round(to / 1000.0, 3)
        if "\ufffd" in text:
            clean = text.replace("\ufffd", "")
            if not clean:
                pending = (pending[0] if pending else a, b)
                continue
            text = clean
        i = seg.find(text, pos) if seg else -1
        if i >= 0:
            gap = seg[pos:i].strip()
            if pending and gap:
                words.append(ScribeWord(start=pending[0], end=pending[1], text=gap, speaker=speaker))
            pending = None
            pos = i + len(text)
        elif pending:
            pending = None
        words.append(ScribeWord(start=a, end=b, text=text, speaker=speaker))
    if pending and seg[pos:].strip():
        words.append(ScribeWord(start=pending[0], end=pending[1], text=seg[pos:].strip(), speaker=speaker))
    return words


def _heard(start: float, end: float, speech: list[tuple[float, float]] | None, pad: float = 0.3) -> bool:
    """A line VAD heard a voice in: at least a third of it (or 0.3 s) inside a voice region (regions padded 0.3 s)."""
    if speech is None:
        return True
    overlap = sum(max(0.0, min(end, b + pad) - max(start, a - pad)) for a, b in speech)
    return overlap >= min(0.3, max(end - start, 0.05) / 3)


def _parse_whisper_json(
    payload: dict[str, object], *, source: Path, model: str, speech: list[tuple[float, float]] | None = None,
) -> ScribeResult:
    """whisper.cpp full JSON → ScribeResult (one segment → one phrase).

    whisper.cpp already segments on pauses, so its segments map cleanly onto
    our phrase granularity. Confidence (mean token logprob) is computed per
    phrase and overall, stored under raw_response['local_whisper'].
    """
    language = str(_as_dict(payload.get("result")).get("language") or "zh")
    simplified = language.startswith("zh")

    def zh(text: str) -> str:
        # 中文按简体出(whisper 对普通话常写成繁体;字幕和方案都按简体)
        if not simplified or not text:
            return text
        import zhconv  # type: ignore[import-untyped]

        return cast(str, zhconv.convert(text, "zh-cn"))  # type: ignore[reportUnknownMemberType]

    segs = _as_dict_list(payload.get("transcription"))
    dropped = 0

    phrases: list[ScribePhrase] = []
    per_phrase_lp: list[float] = []
    all_lp: list[float] = []
    for seg in segs:
        text = zh(str(seg.get("text") or "").replace("\ufffd", "").strip())
        if not text:
            continue
        if is_noise_phrase(text):
            dropped += 1
            continue
        offs = _as_dict(seg.get("offsets"))
        frm = _as_float(offs.get("from"))
        to = _as_float(offs.get("to"))
        start = round(frm / 1000.0, 3) if frm is not None else 0.0
        end = round(to / 1000.0, 3) if to is not None else 0.0
        if not _heard(start, end, speech):
            dropped += 1
            continue
        tokens = _as_dict_list(seg.get("tokens"))
        lps = _token_logprobs(tokens)
        all_lp.extend(lps)
        seg_lp = sum(lps) / len(lps) if lps else 0.0
        per_phrase_lp.append(round(seg_lp, 4))
        phrases.append(ScribePhrase(
            start=start,
            end=end,
            text=text,
            speaker="S0",          # whisper.cpp has no diarization
            words=_words_from_tokens(tokens, "S0", str(seg.get("text") or ""), zh),
            audio_event=None,
            language=language,
        ))

    avg_lp = round(sum(all_lp) / len(all_lp), 4) if all_lp else 0.0
    duration = max((p.end for p in phrases), default=0.0)
    full_text = " ".join(p.text for p in phrases).strip()
    has_speech = bool(phrases)

    _logger.info(
        "LocalWhisper %s → %d phrases, lang=%s, avg_logprob=%.3f",
        source.name, len(phrases), language, avg_lp,
    )

    likely_no_speech = detect_likely_no_speech(
        full_text, [p.text for p in phrases]
    ) or (language in _NOISE_LANGS)
    if language in _NOISE_LANGS and phrases:
        # 噪声段被认成冷门语种:这几句也不当台词(片段按无人声处理,当空镜用)
        dropped += len(phrases)
        phrases = []
        full_text = ""
        has_speech = False
    raw_response: dict[str, object] = {
        "local_whisper": {
            "model": Path(model).name,
            "avg_logprob": avg_lp,
            "per_phrase_logprob": per_phrase_lp,
            "has_speech": has_speech,
            "likely_no_speech": likely_no_speech,
            "num_phrases": len(phrases),
            "noise_phrases_dropped": dropped,
            "vad_regions": None if speech is None else len(speech),
        },
    }
    return ScribeResult(
        language=language,
        duration_s=duration,
        num_speakers=1,
        full_text=full_text,
        phrases=phrases,
        raw_response=raw_response,
    )
