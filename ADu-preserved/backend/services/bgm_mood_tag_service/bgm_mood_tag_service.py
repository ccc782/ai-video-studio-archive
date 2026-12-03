"""Gemini 多模态听 BGM → 推断 mood/style/bpm 标签(SP2)。

复用 ``gemini_multilang_asr_service`` 同套音频喂法(Part.from_bytes + generate_content),
但产出结构化标签而非转录。标签强约束在 BGM 库的 MOOD_VOCAB / STYLE_VOCAB,模型只能选
词表里的词,避免"开心/嗨/happy"这种碎片。失败抛 ``BgmMoodTagError``,调用方静默回退。
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-flash-latest"
# BGM 样本通常 ≤几 MB;inline bytes 足够,不走 GCS(超限直接报错让调用方回退)。
_INLINE_MAX_BYTES = 18 * 1024 * 1024

_MIME_BY_SUFFIX = {
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4",
    ".ogg": "audio/ogg", ".flac": "audio/flac", ".opus": "audio/opus", ".aac": "audio/aac",
}


@dataclass
class BgmMoodTag:
    mood_tags: list[str] = field(default_factory=list[str])
    style: str = ""
    bpm: int | None = None


class BgmMoodTagError(RuntimeError):
    pass


class BgmMoodTagService:  # Protocol-ish; impl + fake both satisfy.
    def infer_tags(self, audio_path: Path) -> BgmMoodTag: ...  # pragma: no cover


def _build_system_prompt(mood_vocab: tuple[str, ...], style_vocab: tuple[str, ...]) -> str:
    return (
        "You are a music supervisor tagging a background-music clip for a short-video editor.\n"
        "Listen to the audio and return STRICT JSON only (no prose, no markdown fence):\n"
        '{"mood_tags": [...], "style": "...", "bpm": <int or null>}\n\n'
        f"mood_tags: choose 1-3 words ONLY from this list: {', '.join(mood_vocab)}.\n"
        f"style: choose exactly ONE word ONLY from this list: {', '.join(style_vocab)}.\n"
        "bpm: your best integer estimate of tempo (40-220), or null if unclear.\n"
        "Do NOT invent words outside the lists. Return only the JSON object."
    )


class BgmMoodTagServiceImpl:
    """``api_key`` 是返回 Gemini 凭据(账号 JWT)的 callable —— 与 ASR 服务一致,
    call-time 解析以跟随登录态。``model`` 同样可为 callable。"""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        mood_vocab: tuple[str, ...],
        style_vocab: tuple[str, ...],
        model: str | Callable[[], str] = _DEFAULT_MODEL,
    ) -> None:
        self._api_key_src: Callable[[], str] = api_key if callable(api_key) else (lambda k=api_key: k)
        self._model_src: Callable[[], str] = model if callable(model) else (lambda m=model: m)
        self._mood_vocab = mood_vocab
        self._style_vocab = style_vocab

    def infer_tags(self, audio_path: Path) -> BgmMoodTag:
        from google.genai import types
        from gemini_client_factory import make_gemini_client

        if not audio_path.is_file():
            raise BgmMoodTagError(f"audio file not found: {audio_path}")
        key = self._api_key_src()
        if not key:
            raise BgmMoodTagError("需要登录 — 自动 mood-tag 要求账号登录的 Gemini 凭据。")
        try:
            size = audio_path.stat().st_size
        except OSError:
            size = 0
        if size > _INLINE_MAX_BYTES:
            raise BgmMoodTagError(f"音频过大({size / 1024 / 1024:.1f}MB),mood-tag 仅支持 ≤18MB inline。")
        mime = _MIME_BY_SUFFIX.get(audio_path.suffix.lower())
        if mime is None:
            raise BgmMoodTagError(f"不支持的音频格式: {audio_path.suffix}")

        try:
            data = audio_path.read_bytes()
        except OSError as exc:
            raise BgmMoodTagError(f"读取音频失败: {exc}") from exc

        client = make_gemini_client(key)
        media_part = types.Part.from_bytes(data=data, mime_type=mime)
        config = types.GenerateContentConfig(
            system_instruction=_build_system_prompt(self._mood_vocab, self._style_vocab),
            response_mime_type="application/json",
            max_output_tokens=256,
        )
        model = (self._model_src() or "").strip() or _DEFAULT_MODEL
        try:
            resp: Any = client.models.generate_content(
                model=model,
                contents=[media_part, "Tag this BGM per the JSON contract."],
                config=config,
            )
            reply = str(resp.text or "")
        except Exception as exc:
            raise BgmMoodTagError(f"Gemini mood-tag 调用失败: {exc}") from exc

        return self._parse(reply)

    def _parse(self, reply: str) -> BgmMoodTag:
        raw = reply.strip()
        if raw.startswith("```"):  # strip accidental fences
            raw = raw.split("```", 2)[1] if raw.count("```") >= 2 else raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:]
        try:
            obj: Any = json.loads(raw)
        except Exception as exc:
            raise BgmMoodTagError(f"mood-tag 返回非 JSON: {reply[:120]}") from exc
        if not isinstance(obj, dict):
            raise BgmMoodTagError("mood-tag 返回不是对象")
        d = cast_dict(obj)
        mood_allowed = {m.lower() for m in self._mood_vocab}
        style_allowed = {s.lower() for s in self._style_vocab}
        raw_moods = d.get("mood_tags")
        moods: list[str] = []
        if isinstance(raw_moods, list):
            for m in raw_moods:  # type: ignore[reportUnknownVariableType]
                if isinstance(m, str) and m.strip().lower() in mood_allowed:
                    moods.append(m.strip().lower())
        style_raw = d.get("style")
        style = style_raw.strip().lower() if isinstance(style_raw, str) and style_raw.strip().lower() in style_allowed else ""
        bpm_raw = d.get("bpm")
        bpm: int | None = None
        if isinstance(bpm_raw, (int, float)) and 40 <= int(bpm_raw) <= 220:
            bpm = int(bpm_raw)
        return BgmMoodTag(mood_tags=moods[:3], style=style, bpm=bpm)


def cast_dict(o: Any) -> dict[str, Any]:
    return o  # narrowed by isinstance(dict) at call site


__all__ = ["BgmMoodTag", "BgmMoodTagError", "BgmMoodTagService", "BgmMoodTagServiceImpl"]
