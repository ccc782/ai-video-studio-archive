"""Lipsync service Protocol — (audio_path, reference_video_path) →
lipsync mp4 of the reference speaker mouthing the audio.

Used by the voiceover module to fabricate "speaker continuing to talk"
shots from a short reference clip + TTS audio, so the tech-blogger
persona only has to shoot the opening 5-30s and let TTS + lipsync
finish the rest.

Two implementations live alongside:
  • ViduLipsyncService — calls https://api.vidu.cn/ent/v2/lip-sync
    (the production provider; CN-hosted; pay per second; RMB-billed).
  • FakeLipsyncService — copy reference + mux audio for tests and
    "no key configured" fallback paths.

Key handling: the real implementation reads ``VIDU_API_KEY`` from env
at construction time. The key is NEVER serialized, logged, or written
to disk by this module. Callers that need a stub should instantiate
FakeLipsyncService directly.

历史上还有 SyncSoLipsyncService（api.sync.so），CN 墙 + 同等效果 Vidu
已覆盖，已下线。
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Protocol, TypedDict


class LipsyncResult(TypedDict, total=False):
    """One generated lipsync output.

    ``output_path`` is an absolute path to an mp4 that contains the
    reference speaker's face mouthing the input audio. Duration matches
    the input audio (or the trimmed clip when sync_mode='cut_off').
    ``provider_job_id`` is the upstream provider's job id when relevant
    (None for the fake implementation).
    """
    output_path: str
    duration_ms: int
    provider_job_id: str | None


class LipsyncError(Exception):
    """Raised when generation fails irrecoverably (network, quota,
    rejected content, unreachable input URLs)."""


# Public quality tiers. Implementations map these to provider-specific
# model names so handler-level code stays portable across providers.
LipsyncQuality = Literal["fast", "standard", "pro"]


class LipsyncService(Protocol):
    """Generate a lipsync video from (audio, reference_video) inputs.

    Implementations may be synchronous-blocking (poll-based) or async-
    fire-and-forget (webhook callback). The Protocol exposes only the
    synchronous-blocking shape because the voiceover handler runs in
    a thread pool already; webhook plumbing is left to callers that
    want it.

    Inputs:
      - ``audio_path``: local mp3/wav file with the TTS narration.
      - ``reference_video_path``: local mp4 of the speaker's face talking
        (5-30s). The provider extracts mouth + face features from it.
      - ``out_dir``: where to drop the resulting mp4 (will be created
        if missing).
      - ``basename``: filename stem (no extension) for the output.
      - ``quality``: provider-mapped tier. Default 'standard'.
      - ``audio_duration_ms``: optional pre-computed duration so the
        implementation doesn't have to re-probe. None = let provider
        infer.

    Output: ``LipsyncResult`` with absolute output_path.
    """

    def generate(
        self,
        *,
        audio_path: Path,
        reference_video_path: Path,
        out_dir: Path,
        basename: str,
        quality: LipsyncQuality = "standard",
        audio_duration_ms: int | None = None,
    ) -> LipsyncResult:
        ...

    def is_configured(self) -> bool:
        """Return True if the implementation can perform real generation
        (e.g. API key present, dependencies installed). Used by the
        handler to decide whether to surface a "configure API key"
        prompt to the user instead of letting the call fail."""
        ...

    def prepare(self, on_progress: "object | None" = None) -> None:
        """Optional warmup hook — implementations that need expensive
        first-time setup (download model weights, install pip
        dependencies, allocate VRAM) can do it here so the pipeline's
        orchestration UI shows the wait time in an obvious stage label
        ("校验开场 / 安装依赖…") instead of stalling mid-lipsync.

        ``on_progress`` is an optional ``Callable[[str], None]`` the
        caller can pass to receive human-readable substage messages
        ("正在下载模型权重 (123MB/416MB · 30%)"). The implementation
        invokes it as setup progresses so the FE polling sees granular
        updates instead of one opaque "in progress" label. None = silent.

        Default no-op so simple implementations don't need to override.
        """
        del on_progress
        return None
