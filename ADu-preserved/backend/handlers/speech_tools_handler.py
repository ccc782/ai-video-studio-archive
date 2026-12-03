"""Speech tools Motion and the clip editor share: the TTS preview and timeline subtitles.

Extracted unchanged from the removed 口播 (voiceover) handler on 11-14: Motion's AI 配音
(``/api/motion/template-director/voiceover``), the AI 实验室 TTS preview (``/api/voiceover/tts-preview``)
and timeline subtitle generation (``/api/timeline-ai/generate-subtitles``) keep the same synthesis,
recognition and billing.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from contextlib import contextmanager
from pathlib import Path
from typing import TYPE_CHECKING, Any, cast

from services.billing_client import BillingClient, InsufficientCreditsError, rmb_to_credits
from services.llm_service.llm_router import LLMRouter
from services.pricing_client import get_pricing_client

if TYPE_CHECKING:
    from services.llm_service.llm_service import LLMService
    from services.voiceover_asr_service.voiceover_asr_service import VoiceoverAsrResult, VoiceoverAsrService
    from services.llm_service.motiongit_chat_llm import MotionGitChatLLM
    from services.voiceover_asr_service.motiongit_asr_service import MotionGitAsrService
    from timeline_ai.subtitle_engine import GeneratedSubtitles, SubtitleTranslationCache

_logger = logging.getLogger(__name__)

TtsPreviewSynthesizer = Callable[
    [str, str, Path, str, str | None, str | None, int | None, int | None],
    tuple[str, int],
]
"""Playground TTS preview: (text, voice, out_dir, basename, provider_override,
custom_speaker_id, speech_rate, pitch_rate) → (audio_path, duration_ms). No
shot context, no caption file — this feeds a quick audio player in the
AI-lab, not a rendered project. ``custom_speaker_id`` routes to Volcengine
声音复刻 with a user-cloned voice; rate/pitch adjust V3 audio_params."""


@contextmanager
def _no_billing():
    """No-op stand-in for ``BillingClient.billed()`` when billing is disabled (tests)."""
    yield None


class SpeechToolsHandler:
    """TTS preview and billed timeline subtitles; no project state of its own."""

    def __init__(
        self,
        *,
        data_root: Path,
        tts_preview_synthesizer: TtsPreviewSynthesizer | None = None,
        llm_router: LLMRouter | None = None,
        billing_client: BillingClient | None = None,
        motiongit_llm: "MotionGitChatLLM | None" = None,
    ) -> None:
        self._data_root = data_root
        self._motiongit_llm = motiongit_llm
        self._tts_preview = tts_preview_synthesizer
        self._llm_router = llm_router
        self._billing = billing_client

    @property
    def _translation_llm(self) -> "LLMService | None":
        """The default LLM of the shared router (timeline subtitle translation, BGM mood picks); 总指挥 11-15（免登录）:
        MotionGit's Aripu instead whenever a MotionGit Key is linked (motiongit_chat_llm.MotionGitPreferredLLM)."""
        fallback = self._llm_router.default if self._llm_router is not None else None
        if self._motiongit_llm is None or (fallback is None and not self._motiongit_llm.available()):
            return fallback
        from services.llm_service.motiongit_chat_llm import MotionGitPreferredLLM
        return cast("LLMService", MotionGitPreferredLLM(self._motiongit_llm, fallback))

    @_translation_llm.setter
    def _translation_llm(self, svc: "LLMService | None") -> None:
        """Tests swap the LLM via this attribute; rebuild the router so the swap propagates."""
        if svc is None:
            self._llm_router = None
        else:
            self._llm_router = LLMRouter(default=svc, providers={})

    def synthesize_preview(
        self,
        *,
        text: str,
        voice: str,
        provider_override: str | None = None,
        custom_speaker_id: str | None = None,
        speech_rate: int | None = None,
        pitch_rate: int | None = None,
        reason: str = "Playground TTS 试听",
    ) -> tuple[str, int]:
        """Synthesize a short TTS clip for the Playground preview tab.

        No shot, no project — the clip lives under ``<data_root>/tts-preview/``
        keyed by a per-request uuid so successive previews don't overwrite
        each other. Returns ``(audio_path, duration_ms)``.

        Returns Fake silent audio if the active provider's creds are
        missing (same contract the shot pipeline uses).
        """
        if self._tts_preview is None:
            raise RuntimeError("tts_preview_synthesizer not wired — admin must restart backend")
        import uuid
        import time as _time
        out_dir = self._data_root.parent / "tts-preview"
        out_dir.mkdir(parents=True, exist_ok=True)
        basename = f"preview_{uuid.uuid4().hex[:12]}"
        # ── BILLING (Playground TTS preview — login + credits required) ──
        # Without this, anyone with the installer can hit /tts-preview to
        # synthesize arbitrary text against the shared Volcengine quota.
        # Same per-1000-char rate as ``regen_shot_audio``.
        # TODO: 价格待校准 — pull rate from admin price_entries instead of
        # the local 1.00 RMB/1000-char placeholder.
        char_count = len(text or "")
        bill_ctx = (
            self._billing.billed(
                ref_id=f"tts_preview:{basename}:{int(_time.time())}",
                estimated_credits=max(1, rmb_to_credits((char_count / 1000.0) * get_pricing_client().per_1k_chars_rmb("tts", "volcengine", "volcengine-tts-v3"))),
                meta={
                    "service_kind": "voiceover_tts_preview",
                    "module": "voiceover",
                    "provider": provider_override or "volcengine",
                    "voice": voice,
                    "chars": char_count,
                    "custom_speaker_id": custom_speaker_id,
                },
                reason=reason,
            )
            if self._billing is not None and char_count > 0
            else _no_billing()
        )
        with bill_ctx:
            return self._tts_preview(
                text, voice, out_dir, basename, provider_override,
                custom_speaker_id, speech_rate, pitch_rate,
            )


    def timeline_subtitles_billed(
        self,
        clips: list[tuple[str, Path, str | None]],
        target_languages: list[str],
        asr: "VoiceoverAsrService",
        llm: "LLMService | None",
        provider: str,
        billing_ref_prefix: str | None = None,
        expected_account_token: str | None = None,
        assert_current: "Callable[[], None] | None" = None,
        cached_transcripts: "dict[str, VoiceoverAsrResult] | None" = None,
        on_transcribed: "Callable[[str, VoiceoverAsrResult], None] | None" = None,
        translation_caches: "dict[str, SubtitleTranslationCache] | None" = None,
    ) -> tuple[list["GeneratedSubtitles"], list[str]]:
        """剪辑时间线「AI 字幕生成」：逐 clip 跑云 ASR(+翻译)并计费。

        这条线(_routes/timeline_ai.py)此前是 thin route、没接 billing，导致调
        gemini/volcengine 云 ASR 却**漏扣费**。这里与翻译助手(subtitle_handler
        的字幕 ASR)对齐：service_kind=asr、按音频分钟数 hold/settle、失败 release，
        module=timeline 便于 Finance 分模块对账。逐 clip 独立计费——某 clip 失败
        或余额不足只影响该 clip。``clips`` 元素为 (clip_id, media_path, lang_hint)。
        返回 (GeneratedSubtitles 列表, 错误串列表)；route 层负责转 DTO。
        """
        import time as _time
        from timeline_ai.subtitle_engine import generate_subtitles_for_clip
        from timeline_ai.subtitle_transcript import transcript_payload
        from services.subtitle_service import probe_duration_s
        import user_token
        from services.llm_service.request_limits import request_guard, single_model_attempt

        # C10：MotionGit 识别只扣 MotionGit 积分，阿杜账号不再为 ASR hold/settle（也不要求登录阿杜账号）。
        motiongit = provider == "motiongit"
        bill = None if motiongit else self._billing
        # 总指挥 11-15（免登录）：识别走 MotionGit 时，翻译也走它（同一个 Key，不需要阿杜账号）
        translator = None
        if motiongit and hasattr(asr, "translate_lines"):
            from services.voiceover_asr_service.motiongit_asr_service import MotionGitSubtitleTranslator
            translator = MotionGitSubtitleTranslator(cast("MotionGitAsrService", asr))
        if bill is not None:
            # Only this short local binding runs under the credential guard;
            # no network/probe work holds it. Later settle/release retain the
            # initiating account even when the user signs out or switches.
            if expected_account_token is not None:
                with user_token.unchanged(expected_account_token):
                    bill = bill.for_current_account()
            else:
                bill = bill.for_current_account()
        model = "mg-asr" if motiongit else "volcengine-asr" if provider == "volcengine" else "gemini-multilang-asr"
        out: list[GeneratedSubtitles] = []
        errors: list[str] = []

        for clip_id, media_path, lang_hint in clips:
            if assert_current is not None:
                assert_current()

            def continue_requested() -> bool:
                if assert_current is None:
                    return True
                try:
                    assert_current()
                except Exception:
                    return False
                return True

            transcript = (cached_transcripts or {}).get(clip_id)
            if transcript is not None:
                # Reusing original words never probes/holds/settles ASR again.
                # Translation still follows its normal guarded LLM path.
                with request_guard(assert_current), single_model_attempt():
                    out.append(generate_subtitles_for_clip(
                        clip_id=clip_id, media_path=media_path,
                        target_languages=list(target_languages), asr=asr, llm=llm,
                        language_hint=lang_hint, continue_requested=continue_requested,
                        transcript=transcript, translation_cache=(translation_caches or {}).get(clip_id), translator=translator,
                    ))
                continue
            try:
                dur_s = probe_duration_s(media_path)
            except Exception:  # noqa: BLE001 — probe 失败按最小计费量(1 min)兜底
                dur_s = 0.0
            duration_min = max(1.0, dur_s / 60.0)
            est_credits = 0 if motiongit else max(
                1,
                rmb_to_credits(duration_min * get_pricing_client().per_min_rmb("asr", provider)),
            )
            meta = {
                "service_kind": "asr", "provider": provider, "module": "timeline",
                "model": model, "clip_id": clip_id, "duration_min": round(duration_min, 2),
            }
            handle = None
            asr_completed = False
            if assert_current is not None:
                assert_current()
            if bill is not None:
                try:
                    handle = bill.hold(
                        ref_id=(
                            f"{billing_ref_prefix}:{clip_id}"
                            if billing_ref_prefix
                            else f"timeline_asr:{clip_id}:{int(_time.time())}"
                        ),
                        estimated_credits=est_credits, meta=meta,
                        reason=f"剪辑字幕识别 (≈ {duration_min:.1f} min)",
                    )
                except InsufficientCreditsError as exc:
                    errors.append(f"{clip_id}: 积分不足 — {exc}")
                    continue

            clip_asr: Any = asr
            if motiongit:
                # 每个片段固定一个 Idempotency-Key：重试不会重复识别、重复扣 MotionGit 积分；取消时同时取消 MotionGit 任务。
                clip_asr = _MotionGitClipAsr(
                    asr, f"asr:timeline:{billing_ref_prefix or 'adhoc'}:{clip_id}", continue_requested)

            def checkpoint_transcript(result: "VoiceoverAsrResult") -> None:
                nonlocal asr_completed
                transcript_payload(result)  # Validate before settling usable output.
                asr_completed = True
                if handle is not None and bill is not None:
                    try:
                        bill.settle(handle, actual_credits=est_credits,
                                    meta={**meta, "outcome": "done"})
                    except Exception as set_exc:  # noqa: BLE001 — retain existing settlement reconciliation
                        _logger.error("[billing] timeline ASR settle failed: %s", set_exc)
                if on_transcribed is not None:
                    on_transcribed(clip_id, result)

            try:
                if assert_current is not None:
                    assert_current()
                with request_guard(assert_current), single_model_attempt():
                    generated = generate_subtitles_for_clip(
                        clip_id=clip_id, media_path=media_path,
                        target_languages=list(target_languages),
                        asr=clip_asr, llm=llm, language_hint=lang_hint,
                        continue_requested=continue_requested,
                        on_transcribed=checkpoint_transcript,
                        translation_cache=(translation_caches or {}).get(clip_id), translator=translator,
                    )
            except FileNotFoundError as exc:
                if asr_completed:
                    raise  # A failed checkpoint must not release or repeat completed ASR.
                if handle is not None and bill is not None:
                    try:
                        bill.release(handle, reason=f"字幕 ASR 文件缺失: {exc}"[:200])
                    except Exception as rel_exc:  # noqa: BLE001
                        _logger.warning("[billing] timeline ASR release failed: %s", rel_exc)
                errors.append(f"{clip_id}: {exc}")
                continue
            except Exception as exc:  # noqa: BLE001
                if asr_completed:
                    raise
                if handle is not None and bill is not None:
                    try:
                        bill.release(handle, reason=f"字幕 ASR 失败: {exc}"[:200])
                    except Exception as rel_exc:  # noqa: BLE001
                        _logger.warning("[billing] timeline ASR release failed: %s", rel_exc)
                _logger.warning("[timeline-ai] subtitle gen failed for %s: %s", clip_id, exc)
                errors.append(f"{clip_id}: {exc}")
                continue
            out.append(generated)
        return out, errors


class _MotionGitClipAsr:
    """把 MotionGitAsrService 包成每个片段一份：固定 Idempotency-Key，并把「还要不要继续」接到它的取消检查上。"""

    def __init__(self, service: Any, idempotency_key: str, continue_requested: "Callable[[], bool]") -> None:
        self._service = service
        self._idem = idempotency_key
        self._continue = continue_requested

    def is_set(self) -> bool:  # 当作 cancel 事件传入：不再需要结果时为 True
        return not self._continue()

    def transcribe(self, media_path: Path, *, language_hint: str | None = None) -> "VoiceoverAsrResult":
        return self._service.transcribe(media_path, language_hint=language_hint,
                                        idempotency_key=self._idem, cancel=self)


__all__ = ["SpeechToolsHandler", "TtsPreviewSynthesizer"]
