"""FakeRunningHubVoiceCloneService — 测试 + "未配置 key" 降级用的零样本克隆假实现。

写一段确定性静音 wav(时长按文本长度估)+ 一条整段 SRT,返回与真实现同形的
``VoiceCloneSynthResult``。记录每次调用的 (text, reference_audio_path) 到 ``calls``,
测试可断言"逐镜确实路由到了克隆服务、用对了参考音频"。NEVER 触网。
"""

from __future__ import annotations

import struct
import wave
from pathlib import Path

from services.voice_clone_service.voice_clone_synth_service import (
    VoiceCloneSynthResult,
    VoiceCloneSynthService,
)


class FakeRunningHubVoiceCloneService(VoiceCloneSynthService):
    def __init__(self) -> None:
        # 每个元素 (text, reference_audio_path),供测试断言逐镜路由 + 参考音频正确。
        self.calls: list[tuple[str, str]] = []

    def is_configured(self) -> bool:
        return True

    def synthesize_clone(
        self,
        *,
        text: str,
        reference_audio_path: Path,
        out_dir: Path,
        basename: str,
        emotion: str | None = None,
    ) -> VoiceCloneSynthResult:
        self.calls.append((text, str(reference_audio_path)))
        out_dir.mkdir(parents=True, exist_ok=True)
        # 估时长:~6 汉字/秒,至少 800ms。
        duration_ms = max(800, int(len(text) / 6 * 1000))
        audio_path = out_dir / f"{basename}.mp3"
        # 写一段真实可读的 wav(扩成 .mp3 名也行:下游只探时长/挂轨)。这里直接写 wav 字节。
        wav_path = out_dir / f"{basename}.wav"
        with wave.open(str(wav_path), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(16000)
            n_frames = int(16000 * duration_ms / 1000)
            wav.writeframes(struct.pack("<" + "h" * n_frames, *([0] * n_frames)))
        audio_path.write_bytes(wav_path.read_bytes())  # 占位:同字节,扩展名 .mp3 供下游统一

        caption_path = out_dir / f"{basename}.srt"
        caption_path.write_text(
            f"1\n00:00:00,000 --> {_fmt(duration_ms)}\n{text}\n", encoding="utf-8",
        )
        return VoiceCloneSynthResult(
            audio_path=str(audio_path.resolve()),
            caption_path=str(caption_path.resolve()),
            duration_ms=duration_ms,
            provider_job_id=None,
            consume_coins=None,
        )


def _fmt(ms: int) -> str:
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms_part = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms_part:03d}"
