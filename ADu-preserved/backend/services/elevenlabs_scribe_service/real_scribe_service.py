"""Real ElevenLabs Scribe implementation.

Uses the ``/v1/speech-to-text`` endpoint with the ``scribe_v1`` model.
Response shape (relevant fields only):

  {
    "language_code": "zh",
    "language_probability": 0.99,
    "text": "...",
    "words": [
      {"text": "我们", "start": 0.42, "end": 0.65, "type": "word", "speaker_id": "speaker_0"},
      {"text": " ",     "start": 0.65, "end": 0.66, "type": "spacing"},
      {"text": "(laughs)", "start": 1.2, "end": 1.4, "type": "audio_event"},
      ...
    ]
  }

We discard ``spacing`` rows, treat ``audio_event`` rows as their own phrase
marker, and break on silence ≥ 0.5s OR speaker change.

Auth: ``ELEVENLABS_API_KEY`` env var. If absent we fall back to FakeScribe
at handler init time — the handler logs a warning so the user knows real
ASR is disabled.
"""

from __future__ import annotations

import logging
import os
from pathlib import Path
from urllib.parse import urlparse
from typing import Any, Callable, cast

from services.elevenlabs_scribe_service.scribe_service import (
    ScribePhrase,
    ScribeResult,
    ScribeService,
    ScribeServiceError,
    ScribeWord,
)

_logger = logging.getLogger(__name__)

_PHRASE_BREAK_GAP_S = 0.5


class RealElevenLabsScribeService(ScribeService):
    """Production Scribe client. Uses ``requests`` for the multipart upload
    (we deliberately don't depend on the official SDK to keep our deps lean —
    the API surface is small enough)."""

    def __init__(
        self,
        *,
        api_key: "str | Callable[[], str] | None" = None,
        model_id: str = "scribe_v1",
        endpoint: str | None = None,
        timeout_s: float = 600.0,
    ) -> None:
        # ``api_key`` may be a zero-arg callable so short-lived credentials
        # (the relay path uses the end-user's 1h JWT) are re-read per call —
        # same pattern as GeminiLLMService. Static strings still work.
        resolved: "str | Callable[[], str] | None" = (
            api_key or os.environ.get("ELEVENLABS_API_KEY")
        )
        if not resolved:
            raise ScribeServiceError(
                "ELEVENLABS_API_KEY not set — pass api_key= or set the env var."
            )
        self._api_key_src: "Callable[[], str]" = (
            resolved if callable(resolved) else (lambda k=resolved: k)
        )
        self._model_id = model_id
        # Endpoint 解析顺序:
        #   1) 显式 endpoint= 参数（测试/特殊覆盖）
        #   2) env ELEVENLABS_ENDPOINT（dev override）
        #   3) env ELEVENLABS_BASE_URL → ``<base>/v1/speech-to-text``
        #   4) Worker relay 默认 ``https://relay.openaicut.com/elevenlabs/v1/speech-to-text``
        # 第 4 项的 base 设计为去掉 ``/elevenlabs/`` 前缀就跟 ElevenLabs
        # 官方 URL 路径一致，CN 用户走自己的 relay 不用 VPN，海外/dev 可以用 (2)/(3) 覆盖。
        if endpoint:
            self._endpoint = endpoint
        elif env_ep := os.environ.get("ELEVENLABS_ENDPOINT"):
            self._endpoint = env_ep
        elif env_base := os.environ.get("ELEVENLABS_BASE_URL"):
            self._endpoint = f"{env_base.rstrip('/')}/v1/speech-to-text"
        else:
            self._endpoint = "https://relay.openaicut.com/elevenlabs/v1/speech-to-text"
        # Credential header per upstream:
        #   · relay (openaicut.com) — validates the END-USER's JWT before
        #     proxying and injects the server-side ElevenLabs key itself →
        #     send ``Authorization: Bearer <jwt>``. Sending ``xi-api-key``
        #     here gets a 401 "missing credentials" from the Worker (the
        #     2026-06-13 in-app retry bug: the relay path had never been
        #     exercised — earlier transcripts came from direct-endpoint CLI
        #     runs and were cache hits).
        #   · direct api.elevenlabs.io (or any explicit override) — the
        #     official ``xi-api-key`` header with a real ElevenLabs key.
        # Audit A10 (11-12): told by the host, not by our relay's domain name (a renamed relay silently sent the
        # wrong header): ElevenLabs' own API takes its key, anything else is our relay and takes the user's token
        host = (urlparse(self._endpoint).hostname or "").lower()
        self._use_bearer = not (host == "elevenlabs.io" or host.endswith(".elevenlabs.io"))
        self._timeout_s = timeout_s

    def transcribe(
        self,
        media_path: Path,
        *,
        num_speakers_hint: int | None = None,
        language_hint: str | None = None,
    ) -> ScribeResult:
        if not media_path.is_file():
            raise ScribeServiceError(f"media file not found: {media_path}")
        # Import lazily so that test environments without ``requests`` (none
        # in practice) can still import the module.
        try:
            import requests  # noqa: PLC0415 — lazy
        except ImportError as exc:
            raise ScribeServiceError(
                "`requests` is required for RealElevenLabsScribeService"
            ) from exc

        data: dict[str, str] = {
            "model_id": self._model_id,
            "diarize": "true",
            "tag_audio_events": "true",
            "timestamps_granularity": "word",
        }
        if num_speakers_hint is not None:
            data["num_speakers"] = str(num_speakers_hint)
        if language_hint is not None:
            data["language_code"] = language_hint

        # Retry transient transport failures. The multipart upload routes
        # through the user's OS proxy (CN users need it / the relay), and a
        # flaky SOCKS node frequently drops a large upload mid-stream
        # (ProxyError / RemoteDisconnected / ConnectionError) — a single drop
        # shouldn't permanently error the clip (2026-06-12 user report). HTTP
        # 5xx and 429 also retry; 4xx (bad audio / auth) fail fast. The file
        # is re-opened each attempt so the read cursor restarts.
        import time as _time  # noqa: PLC0415
        last_exc: Exception | None = None
        resp = None
        max_attempts = 3
        for attempt in range(max_attempts):
            try:
                with media_path.open("rb") as f:
                    files = {"file": (media_path.name, f, "application/octet-stream")}
                    current_key = self._api_key_src()
                    headers = (
                        {"Authorization": f"Bearer {current_key}"}
                        if self._use_bearer
                        else {"xi-api-key": current_key}
                    )
                    resp = requests.post(
                        self._endpoint,
                        headers=headers,
                        data=data,
                        files=files,
                        timeout=self._timeout_s,
                    )
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < max_attempts - 1:
                    _logger.warning(
                        "[scribe] transport error (attempt %d/%d), retrying: %s",
                        attempt + 1, max_attempts, exc,
                    )
                    _time.sleep(2.0 * (attempt + 1))
                    continue
                raise ScribeServiceError(
                    f"Scribe request failed after {max_attempts} attempts: {exc}"
                ) from exc
            # Got a response. Retry only on transient server-side statuses.
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_attempts - 1:
                _logger.warning(
                    "[scribe] HTTP %d (attempt %d/%d), retrying",
                    resp.status_code, attempt + 1, max_attempts,
                )
                _time.sleep(2.0 * (attempt + 1))
                continue
            break

        if resp is None:  # pragma: no cover — loop always sets or raises
            raise ScribeServiceError(
                f"Scribe request failed: {last_exc}")
        if resp.status_code != 200:
            raise ScribeServiceError(
                f"Scribe returned HTTP {resp.status_code}: {resp.text[:500]}"
            )
        try:
            payload = resp.json()
        except ValueError as exc:
            raise ScribeServiceError(f"Scribe returned non-JSON: {exc}") from exc

        return _parse_scribe_response(payload, source=media_path)


def _parse_scribe_response(payload: dict[str, object], *, source: Path) -> ScribeResult:
    """Convert ElevenLabs Scribe response → our ScribeResult.

    Pulled out so unit tests can drive it directly with fixture JSON without
    network access.
    """
    raw_words = payload.get("words")
    if not isinstance(raw_words, list):
        raise ScribeServiceError("Scribe response missing 'words' list")

    words: list[ScribeWord] = []
    audio_event_markers: list[tuple[float, str]] = []  # (time, label)
    for w_raw in cast(list[Any], raw_words):
        if not isinstance(w_raw, dict):
            continue
        w: dict[str, Any] = cast(dict[str, Any], w_raw)
        wtype = w.get("type", "word")
        if wtype == "spacing":
            continue
        start = _as_float(w.get("start"))
        end = _as_float(w.get("end"))
        text = str(w.get("text") or "").strip()
        if not text or start is None or end is None:
            continue
        if wtype == "audio_event":
            audio_event_markers.append((round(start, 3), _normalize_event(text)))
            continue
        speaker_raw = w.get("speaker_id") or w.get("speaker") or "S0"
        speaker = _normalize_speaker(str(speaker_raw))
        words.append(ScribeWord(
            start=round(start, 3),
            end=round(end, 3),
            text=text,
            speaker=speaker,
        ))

    # Group into phrases on silence ≥ _PHRASE_BREAK_GAP_S OR speaker change.
    phrases: list[ScribePhrase] = []
    buffer: list[ScribeWord] = []
    for word in words:
        if not buffer:
            buffer.append(word)
            continue
        prev = buffer[-1]
        gap = word.start - prev.end
        speaker_changed = word.speaker != prev.speaker
        if gap >= _PHRASE_BREAK_GAP_S or speaker_changed:
            phrases.append(_make_phrase(buffer, audio_event_markers))
            buffer = [word]
        else:
            buffer.append(word)
    if buffer:
        phrases.append(_make_phrase(buffer, audio_event_markers))

    language = str(payload.get("language_code") or "zh")
    speakers = {w.speaker for w in words}
    duration = max((p.end for p in phrases), default=0.0)
    full_text = " ".join(p.text for p in phrases)
    _logger.info(
        "Scribe parsed %s → %d phrases, %d words, %d speakers, %.1fs",
        source.name, len(phrases), len(words), len(speakers), duration,
    )
    return ScribeResult(
        language=language,
        duration_s=duration,
        num_speakers=len(speakers) or 1,
        full_text=full_text,
        phrases=phrases,
        raw_response=payload,
    )


def _make_phrase(
    words: list[ScribeWord],
    audio_markers: list[tuple[float, str]],
) -> ScribePhrase:
    if not words:
        raise ScribeServiceError("attempt to make phrase from empty word buffer")
    start = words[0].start
    end = words[-1].end
    # Tag with the first audio event that falls inside this phrase window.
    event: str | None = None
    for t, lbl in audio_markers:
        if start <= t <= end:
            event = lbl
            break
    text = "".join(w.text for w in words) if _is_cjk(words[0].text) else " ".join(w.text for w in words)
    return ScribePhrase(
        start=round(start, 3),
        end=round(end, 3),
        text=text,
        speaker=words[0].speaker,
        words=list(words),
        audio_event=event,
    )


def _normalize_speaker(raw: str) -> str:
    """Scribe returns 'speaker_0' / 'speaker_1' — normalize to 'S0'/'S1'."""
    s = raw.strip().lower()
    if s.startswith("speaker_"):
        return "S" + s.removeprefix("speaker_")
    if s.startswith("speaker "):
        return "S" + s.removeprefix("speaker ").strip()
    return raw


def _normalize_event(raw: str) -> str:
    """``(laughs)`` → ``laugh``, ``(applause)`` → ``applause``."""
    s = raw.strip().strip("()").lower()
    if "laugh" in s:
        return "laugh"
    if "applau" in s:
        return "applause"
    if "gasp" in s:
        return "gasp"
    if "breath" in s:
        return "breath"
    if "sigh" in s:
        return "sigh"
    return s or "breath"


def _as_float(value: object) -> float | None:
    if value is None:
        return None
    try:
        return float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None


def _is_cjk(text: str) -> bool:
    """Heuristic — if the first char is in CJK range, render without spaces."""
    if not text:
        return False
    cp = ord(text[0])
    # CJK Unified Ideographs / Hiragana / Katakana / Hangul ranges
    return (
        0x3040 <= cp <= 0x9FFF
        or 0xAC00 <= cp <= 0xD7AF
        or 0xF900 <= cp <= 0xFAFF
    )
