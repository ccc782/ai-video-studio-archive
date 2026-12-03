"""TTS preview for the AI 实验室 and the voice pickers (``/api/voiceover/tts-preview``).

The only route kept from the removed 口播 (voiceover) module on 11-14; the path is unchanged so the
renderer callers (PromptVoiceGenerator, Playground) keep working.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from _routes._errors import HTTPError
from _routes._tier1_gate import require_tier1_ready
from app_handler import AppHandler
from handlers.speech_tools_handler import SpeechToolsHandler
from state import get_state_service

router = APIRouter(
    prefix="/api/voiceover", tags=["tts-preview"],
    dependencies=[Depends(require_tier1_ready)],
)


class VoiceoverTtsPreviewRequest(BaseModel):
    """Playground TTS tab: synthesize a single clip with the user's chosen
    provider + voice. ``provider`` is optional — omit to use the app-level
    ``voiceover_tts_provider`` setting.

    ``custom_speaker_id`` routes to Volcengine 声音复刻 with a user-trained
    voice (``S_xxxxxx``). When set it overrides ``voice`` and forces
    ``provider`` to ``volcengine`` regardless of the active selection.

    ``speech_rate`` / ``pitch_rate`` map to Volcengine V3 audio_params and
    let callers differentiate characters built from the same base speaker
    (e.g. elder = lower pitch + slower rate). Volcengine-only; ignored for
    Gemini.
    """
    text: str = Field(min_length=1, max_length=500)
    voice: str = Field(default="zh_female_warm", min_length=1)
    provider: Literal["volcengine", "gemini"] | None = None
    custom_speaker_id: str | None = None
    speech_rate: int | None = None
    pitch_rate: int | None = None
    # AI 工坊「生成语音」传 true:成品归档进用户素材库 AI 工坊/配音/。
    # 音色选择器的试听等临时播放不传,保持轻量不污染素材库。
    collect: bool = False


def require_speech_tools(handler: AppHandler) -> SpeechToolsHandler:
    tools = getattr(handler, "speech_tools", None)
    if not isinstance(tools, SpeechToolsHandler):
        raise HTTPError(status_code=503, detail="speech services not initialized")
    return tools


@router.post("/tts-preview")
def tts_preview(
    req: VoiceoverTtsPreviewRequest,
    handler: AppHandler = Depends(get_state_service),
) -> dict[str, object]:
    """Playground TTS tab — synthesize a single short clip and return its
    file:// URL + real duration."""
    tools = require_speech_tools(handler)
    try:
        audio_path, duration_ms = tools.synthesize_preview(
            text=req.text,
            voice=req.voice,
            provider_override=req.provider,
            custom_speaker_id=req.custom_speaker_id,
            speech_rate=req.speech_rate,
            pitch_rate=req.pitch_rate,
        )
    except Exception as exc:
        raise HTTPError(status_code=500, detail=f"tts-preview failed: {exc}") from exc

    # AI 工坊归档:把成品复制进用户素材库(分类目录),返回归档后的路径。
    # copy 而非 move —— 预览缓存目录的去重/复用逻辑不受影响。
    if req.collect:
        import shutil
        import time as _time

        from services.ai_lab_library import ai_lab_dir

        src = Path(audio_path)
        dst = ai_lab_dir("audio") / f"tts_{_time.strftime('%Y%m%d-%H%M%S')}{src.suffix or '.mp3'}"
        try:
            shutil.copy2(src, dst)
            audio_path = str(dst)
        except OSError:
            # 归档失败不阻断 — 仍返回缓存路径,用户能听到结果
            pass

    return {
        "audio_url": Path(audio_path).as_uri(),
        "audio_path": audio_path,
        "duration_ms": duration_ms,
    }
