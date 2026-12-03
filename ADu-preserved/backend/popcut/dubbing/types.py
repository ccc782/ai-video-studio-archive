"""Dataclasses shared across the dubbing pipeline stages.

These mirror the frontend ``PopcutData.dubbing`` shape (see
``frontend/types/project.ts``) but the backend only ever materializes them
transiently inside a single request — it does not persist them. The route
layer maps Pydantic DTOs ↔ these dataclasses.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

# Keep in lock-step with ``TranslationLang`` (state/voiceover_state.py) and
# the frontend ``TargetLang`` / ``TrackLanguage`` enums. Six core languages.
DubbingLang = Literal["zh", "en", "ja", "ko", "es", "ru"]

# How a synthesized line relates to its fixed video slot.
#   natural   — TTS output fit the slot (within tolerance), used as-is
#   overflow  — output ran longer than the slot; audio kept FULL (never clipped
#               or sped up) and flagged so the UI prompts the user to shorten
#               the translation (字数预算 + AI 精简). 我们刻意不变速贴合。
#   rate/atempo/truncate — legacy values from the old speed-fit path; no longer
#               produced, kept in the union so old projects still parse.
FitMethod = Literal["natural", "overflow", "rate", "atempo", "truncate"]


@dataclass
class SpeakerRef:
    """A character that can speak — projected from ``AssetEntry``."""

    id: str
    name: str
    gender: str = ""  # "male" | "female" | "neutral" | ""


@dataclass
class DubbingAudio:
    """One synthesized line in one target language."""

    path: str
    duration_ms: int
    fit_method: FitMethod = "natural"
    speaker_id_used: str = ""


@dataclass
class DialogueLine:
    """A single attributed, time-anchored line of dialogue.

    ``start_ms`` / ``end_ms`` are **relative to the shot's start**, not the
    whole timeline — the frontend offsets them by the shot's timeline
    position when projecting dubbed audio / subtitle clips.
    """

    id: str  # stable "d0", "d1", ... for the batch translator
    shot_id: str
    source_text: str
    start_ms: int
    end_ms: int
    episode_id: str = ""
    speaker_id: str | None = None  # → AssetEntry.id; None = narration / unknown
    speaker_name: str = ""
    # Low-confidence attribution (multi-speaker shot, LLM guess) — the UI
    # highlights these so the user can confirm/override.
    attribution_uncertain: bool = False
    translations: dict[str, str] = field(default_factory=dict[str, str])  # lang → text
    audio: dict[str, DubbingAudio] = field(default_factory=dict[str, DubbingAudio])  # lang → audio


@dataclass
class AsrSegment:
    """A timed span returned by ASR, used only to refine line timing."""

    text: str
    start_ms: int
    end_ms: int


@dataclass
class ShotInput:
    """The per-shot slice the extract stage needs.

    The frontend builds this from each done ``ShotCard``: its dialogue text,
    on-screen duration, the characters present, and (optionally) ASR
    segments transcribed from the generated clip for timing calibration.
    """

    shot_id: str
    dialogue: str
    duration_sec: float
    character_ids: list[str] = field(default_factory=list[str])
    episode_id: str = ""
    asr_segments: list[AsrSegment] | None = None
    # 卡片显式说话人(ShotCard.speakerId)。设了就确定性归属,优先于"单角色/LLM 猜",
    # 用来消解多角色一镜的歧义。None = 未提供,回退原有归属逻辑(向后兼容)。
    speaker_id: str | None = None
    # 分镜片绝对路径（已过 validate_user_media_path）。抽取阶段对它跑 ASR，拿真实
    # 开口窗口去校准 ``start_ms``（否则均分→第一句 start=0=镜头开头，配音提前错位）。
    # 空串 = 不跑 ASR（无声生成片 / 拿不到路径），回退按时长均分。
    clip_path: str = ""
