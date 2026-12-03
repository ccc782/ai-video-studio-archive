"""Volcengine TTS adapter for short-drama dubbing (``TtsV1Like`` contract).

短剧配音原先走 V1 ``/api/v1/tts``（cluster volcano_icl，复刻音色用），但很多账号
没开通该 V1 资源（``tts.sync.level1`` → HTTP 403 code 3001 "resource not granted"）。
而**库存 bigtts 音色根本不需要 V1 复刻通道**——它们在 V3 ``seed-tts-1.0`` 上就能合成
（voiceover 与音色 demo 生成都走这条、账号已开通）。所以这里把配音接到已有的
``VolcengineTtsService``(V3) 上：``custom_speaker_id`` 直接传库存 voice_type，
``speed_ratio`` 映射成 V3 的 ``speech_rate``(-50..100 百分比)。
"""

from __future__ import annotations

from pathlib import Path

from services.tts_service.tts_service import TtsResult
from services.tts_service.volcengine_tts_service import VolcengineTtsService


class VolcengineDubbingTtsService:
    """把 dubbing 的 ``TtsV1Like`` 调用委托给 V3 ``VolcengineTtsService``（已开通）。"""

    def __init__(self, inner: VolcengineTtsService) -> None:
        self._inner = inner

    def synthesize(
        self,
        *,
        text: str,
        voice_type: str,
        out_dir: Path,
        basename: str,
        speed_ratio: float = 1.0,
        cluster: str | None = None,  # noqa: ARG002 — 接口对齐，V3 不用 cluster
    ) -> TtsResult:
        # speed_ratio(≈1.0–1.5) → V3 speech_rate 百分比（-50..100）。1.0→0、1.5→+50。
        speech_rate = None
        if speed_ratio and abs(speed_ratio - 1.0) > 0.01:
            speech_rate = max(-50, min(100, round((speed_ratio - 1.0) * 100)))
        return self._inner.synthesize(
            text=text,
            voice="zh_female_warm",          # 占位 preset；custom_speaker_id 优先生效
            out_dir=out_dir,
            basename=basename,
            custom_speaker_id=voice_type,     # 库存 bigtts voice_type
            speech_rate=speech_rate,
        )


__all__ = ["VolcengineDubbingTtsService"]
