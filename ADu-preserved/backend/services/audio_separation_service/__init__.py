"""Audio separation service — 人声 / 伴奏分离。

Powers the BgmAutoMix "去除原 BGM" toggle: extracts pure vocals from a
source clip so a new BGM can be mixed in without colliding with the
original background music.
"""

from services.audio_separation_service.audio_separation_service import (
    AudioSeparationError,
    AudioSeparationService,
    AudioSeparationServiceImpl,
    SeparationResult,
)

__all__ = [
    "AudioSeparationError",
    "AudioSeparationService",
    "AudioSeparationServiceImpl",
    "SeparationResult",
]
