"""Generate 试听 demos for the **dubbing** voice catalog (per target language).

The character-voice library (gen_character_voice_demos.py) covers zh voices by
slug. The dubbing catalog (popcut/dubbing/voice_catalog.py) adds en / ja / es /
multi voices that need a language-appropriate preview. This generates one demo
per catalog voice_type → ``frontend/public/voices/{voice_type}.mp3`` so the
existing ``GET /api/popcut/voice-sample/{id}`` endpoint serves it (voice_type
is alnum+underscore, which that endpoint accepts).

NON-DESTRUCTIVE (skips existing). Needs 语音技术 (NOT Ark) key:
    export VOLCENGINE_TTS_API_KEY=...
    uv run backend/scripts/gen_dubbing_voice_demos.py
"""

from __future__ import annotations

import base64
import json
import logging
import os
import sys
import time
import uuid
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from popcut.dubbing.voice_catalog import VOICE_CATALOG  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(message)s")
_logger = logging.getLogger("dub-voice-demos")

_ENDPOINT = "https://openspeech.bytedance.com/api/v3/tts/unidirectional"
_RESOURCE_ID = "seed-tts-1.0"
_SUCCESS_CODE = 20_000_000
VOICES_DIR = Path(__file__).resolve().parents[2] / "frontend" / "public" / "voices"

# Language-appropriate sample sentence per language.
SAMPLE: dict[str, str] = {
    "zh": "你好，这是这个角色的配音音色试听。",
    "en": "Hi, this is a voice sample for dubbing this character.",
    "ja": "こんにちは、これはこのキャラクターの吹き替え音声の試聴です。",
    "ko": "안녕하세요, 이 캐릭터의 더빙 음성 미리듣기입니다.",
    "es": "Hola, esta es una muestra de voz para doblar a este personaje.",
    "ru": "Здравствуйте, это пример голоса для озвучивания этого персонажа.",
}


def gen(voice_type: str, text: str, key: str) -> bool:
    out = VOICES_DIR / f"{voice_type}.mp3"
    headers = {
        "Content-Type": "application/json", "X-Api-Resource-Id": _RESOURCE_ID,
        "X-Api-Request-Id": uuid.uuid4().hex, "X-Api-Key": key,
    }
    body = {
        "user": {"uid": "adudir_dub_demos"}, "namespace": "BidirectionalTTS",
        "req_params": {"text": text, "speaker": voice_type,
                       "audio_params": {"format": "mp3", "sample_rate": 24000}},
    }
    for attempt in range(1, 4):
        try:
            r = requests.post(_ENDPOINT, headers=headers, json=body, timeout=(15, 90), stream=True)
            if not r.ok:
                _logger.warning("  HTTP %s %s", r.status_code, r.text[:150]); time.sleep(1.2 * attempt); continue
            parts: list[bytes] = []
            for ln in r.iter_lines(decode_unicode=False):
                if not ln:
                    continue
                try:
                    c = json.loads(ln.decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    continue
                if c.get("code") == _SUCCESS_CODE:
                    break
                d = c.get("data")
                if isinstance(d, str) and d:
                    try:
                        parts.append(base64.b64decode(d))
                    except (ValueError, TypeError):
                        pass
            audio = b"".join(parts)
            if audio:
                out.write_bytes(audio); time.sleep(0.5); return True
            time.sleep(1.2 * attempt)
        except Exception as exc:  # noqa: BLE001
            _logger.warning("  exc %s", exc); time.sleep(1.2 * attempt)
    return False


def main() -> int:
    key = os.environ.get("VOLCENGINE_TTS_API_KEY", "").strip()
    if not key:
        _logger.error("缺少 VOLCENGINE_TTS_API_KEY（语音技术，非方舟）"); return 1
    VOICES_DIR.mkdir(parents=True, exist_ok=True)
    gen_n = skip = fail = 0
    for v in VOICE_CATALOG:
        out = VOICES_DIR / f"{v.voice_type}.mp3"
        if out.is_file() and out.stat().st_size > 4000:
            skip += 1; continue
        lang = v.langs[0] if v.langs else "zh"
        _logger.info("  生成: %s [%s/%s]", v.voice_type, v.label, lang)
        if gen(v.voice_type, SAMPLE.get(lang, SAMPLE["zh"]), key):
            gen_n += 1
        else:
            fail += 1
            _logger.error("    ❌ 失败: %s（账号可能未开通该 voice_type）", v.voice_type)
    _logger.info("\n生成 %d · 跳过 %d · 失败 %d", gen_n, skip, fail)
    return 0


if __name__ == "__main__":
    sys.exit(main())
