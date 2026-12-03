"""本地 macOS ``say`` TTS —— 离线零成本、免鉴权,支持中文男女声(双人账号逐镜切音色)。

定位:当云端 TTS(Volcengine/Gemini)无凭据/未登录时的**真音轨**回退,取代静音 Fake。
- `say -v <voice>` 合成 → aiff → ffmpeg 转 16k mono wav,再按真时长写一行 SRT。
- ``voice`` 既接受 VoicePreset(zh_male_warm/...),也接受任意 say 音色名(逐镜传具体音色)。
仅在 macOS 且 `say`/`ffmpeg` 可用时构造(见 ``is_available``);否则上层继续用 FakeTtsService。
"""

from __future__ import annotations

import shutil
import subprocess
import wave
from pathlib import Path

from services.tts_service.tts_service import TtsError, TtsResult

# VoicePreset → macOS say 音色名。男声/女声分开,双人账号:阿杜=male、薇拉=female。
# 这些名字来自 `say -v '?'`(中文 zh_CN/zh_TW);用户可按机器实际可用音色调整。
_PRESET_TO_SAY: dict[str, str] = {
    "zh_male_warm": "Eddy (中文（中国大陆）)",
    "zh_male_news": "Reed (中文（中国大陆）)",
    "zh_female_warm": "Tingting",
    "zh_female_news": "Meijia",
    "en_male_warm": "Alex",
    "en_female_warm": "Samantha",
}
_DEFAULT_SAY_VOICE = "Tingting"
_MS_PER_CHAR = 240  # 与 Fake 一致的兜底估时(取不到真时长时用)


def is_available() -> bool:
    return shutil.which("say") is not None and shutil.which("ffmpeg") is not None


class SayTtsService:
    """实现 TtsService Protocol。``voice`` 可为 VoicePreset 或直接的 say 音色名。"""

    def __init__(self, *, default_voice: str = _DEFAULT_SAY_VOICE) -> None:
        self._default = default_voice

    def _resolve_voice(self, voice: str) -> str:
        if voice in _PRESET_TO_SAY:
            return _PRESET_TO_SAY[voice]
        # 非预设 → 当作具体 say 音色名透传(逐镜音色场景)
        return voice or self._default

    def synthesize(self, *, text: str, voice: str, out_dir: Path, basename: str) -> TtsResult:
        text = (text or "").strip()
        if not text:
            raise TtsError("cannot synthesize empty text")
        out_dir.mkdir(parents=True, exist_ok=True)
        say_voice = self._resolve_voice(voice)
        aiff = out_dir / f"{basename}.aiff"
        audio_path = out_dir / f"{basename}.wav"
        caption_path = out_dir / f"{basename}.srt"

        try:
            subprocess.run(["say", "-v", say_voice, "-o", str(aiff), text],
                           check=True, capture_output=True, timeout=120)
            # aiff → 16k mono wav(与 Fake/Remotion 一致)
            subprocess.run(["ffmpeg", "-y", "-i", str(aiff), "-ar", "16000", "-ac", "1",
                            str(audio_path)], check=True, capture_output=True, timeout=120)
        except subprocess.CalledProcessError as exc:
            raise TtsError(f"say/ffmpeg 合成失败 (voice={say_voice!r}): "
                           f"{exc.stderr.decode('utf-8', 'ignore')[-200:]}") from exc
        except (FileNotFoundError, subprocess.TimeoutExpired) as exc:
            raise TtsError(f"say/ffmpeg 不可用: {exc}") from exc
        finally:
            aiff.unlink(missing_ok=True)

        duration_ms = _wav_duration_ms(audio_path) or max(500, len(text) * _MS_PER_CHAR)
        caption_path.write_text(
            f"1\n00:00:00,000 --> {_fmt_ts(duration_ms)}\n{text}\n", encoding="utf-8")
        return TtsResult(audio_path=str(audio_path), caption_path=str(caption_path),
                         duration_ms=duration_ms)


def _wav_duration_ms(path: Path) -> int:
    try:
        with wave.open(str(path), "rb") as w:
            frames, rate = w.getnframes(), w.getframerate()
            return int(frames / rate * 1000) if rate else 0
    except (wave.Error, OSError):
        return 0


def _fmt_ts(ms: int) -> str:
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms_part = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms_part:03d}"
