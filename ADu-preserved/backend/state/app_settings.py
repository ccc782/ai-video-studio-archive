"""Canonical app settings schema and patch models."""

from __future__ import annotations

from typing import Any, Literal, TypeGuard, TypeVar, cast, get_args

from pydantic import BaseModel, ConfigDict, Field, create_model, model_validator

VoiceoverTtsProvider = Literal["volcengine", "gemini"]
# Voiceover ASR provider —
#   • "gemini" (default): Gemini File API multimodal, best Chinese accuracy.
#       Requires upload (consumes Gemini key + relay quota).
#   • "volcengine": Volcengine 大模型录音文件识别, faster than Gemini upload on
#       China network when the user has Volcengine TTS API key configured.
VoiceoverAsrProvider = Literal["gemini", "volcengine"]

# Subtitle Studio (翻译助手) ASR model — Gemini multimodal variants only.
#   • "gemini-flash-latest" (default): cheap, fast, ≤2 s timestamp error
#       per chunk after VAD-guided chunking. Fits the typical use case.
#   • "gemini-pro-latest": ~3-5× cost + ~2× wall-clock. Sub-second
#       timestamps, finer-grained segmentation. Pick for high-stakes
#       work (broadcast subtitles, paid translation jobs) where timestamp
#       precision matters more than budget.
SubtitleAsrModel = Literal["gemini-flash-latest", "gemini-pro-latest"]


def _to_camel_case(field_name: str) -> str:
    head, *tail = field_name.split("_")
    return head + "".join(part.title() for part in tail)


class SettingsBaseModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=_to_camel_case,
        populate_by_name=True,
        validate_assignment=True,
        extra="ignore",
    )


class SettingsPatchModel(SettingsBaseModel):
    model_config = ConfigDict(
        alias_generator=_to_camel_case,
        populate_by_name=True,
        validate_assignment=True,
        extra="forbid",
    )


class AppSettings(SettingsBaseModel):
    voiceover_tts_provider: VoiceoverTtsProvider = "volcengine"
    # Voiceover ASR — defaults to Gemini for back-compat. Volcengine is
    # markedly faster (3-8s vs 30-60s for a typical 1-3min m4a) but needs
    # a separate ASR app_id + access_token in the admin panel.
    voiceover_asr_provider: VoiceoverAsrProvider = "gemini"
    # Subtitle Studio model — Flash by default (cheap, fast). Switch to Pro
    # via UI when better timing precision is needed. Read at-call-time by
    # the GeminiMultilangAsrService so changes take effect without restart.
    subtitle_asr_model: SubtitleAsrModel = "gemini-flash-latest"
    # Display-only metadata for the pre-cloned 声音复刻 voice (the actual
    # speaker_id is pulled from admin-panel ``volcengine-clone-speaker-id``
    # at startup; this is just the human-readable label shown in pickers).
    volcengine_clone_voice_name: str = "阿杜音色"

    # ── V0.3.6 — All vendor API keys removed from AppSettings. ─────────
    # ``adudir_api_key`` / ``fal_api_key`` / ``gemini_api_key`` /
    # ``volcengine_tts_api_key`` / ``volcengine_clone_speaker_id`` were
    # historically stored in local settings.json. They are now centrally
    # managed in admin-panel and pulled at startup via ``_get_api_key()``.
    # Migration note: any value users had locally is dropped — admin must
    # re-enter in the management console. See
    # docs/KEY_CENTRALIZATION_RFC_2026-04-29.md for the full migration
    # plan. To prevent old settings.json files from blowing up the
    # validator, we accept and SILENTLY DISCARD these legacy fields.

    @model_validator(mode="before")
    @classmethod
    def _drop_legacy_keys(cls, data: Any) -> Any:
        """Quietly discard any legacy key fields from old settings.json."""
        if isinstance(data, dict):
            data_dict = cast(dict[str, Any], data)
            for legacy in (
                "adudir_api_key",
                "fal_api_key",
                "gemini_api_key",
                "volcengine_tts_api_key",
                "volcengine_clone_speaker_id",
            ):
                data_dict.pop(legacy, None)
        return cast(Any, data)


SettingsModelT = TypeVar("SettingsModelT", bound=SettingsBaseModel)
_PARTIAL_MODEL_CACHE: dict[type[SettingsBaseModel], type[SettingsPatchModel]] = {}


def _wrap_optional(annotation: Any) -> Any:
    if type(None) in get_args(annotation):
        return annotation
    return annotation | None


def _to_partial_annotation(annotation: Any) -> Any:
    if _is_settings_model_annotation(annotation):
        return make_partial_model(annotation)
    return annotation


def make_partial_model(model: type[SettingsModelT]) -> type[SettingsPatchModel]:
    cached = _PARTIAL_MODEL_CACHE.get(model)
    if cached is not None:
        return cached

    fields: dict[str, tuple[Any, Any]] = {}
    for field_name, field_info in model.model_fields.items():
        partial_annotation = _wrap_optional(_to_partial_annotation(field_info.annotation))
        fields[field_name] = (partial_annotation, Field(default=None))

    partial_model = create_model(
        f"{model.__name__}Patch",
        __base__=SettingsPatchModel,
        **cast(Any, fields),
    )

    _PARTIAL_MODEL_CACHE[model] = partial_model
    return partial_model


def _is_settings_model_annotation(annotation: object) -> TypeGuard[type[SettingsBaseModel]]:
    return isinstance(annotation, type) and issubclass(annotation, SettingsBaseModel)


AppSettingsPatch = make_partial_model(AppSettings)
UpdateSettingsRequest = AppSettingsPatch


class SettingsResponse(SettingsBaseModel):
    voiceover_tts_provider: VoiceoverTtsProvider = "volcengine"
    voiceover_asr_provider: VoiceoverAsrProvider = "gemini"
    subtitle_asr_model: SubtitleAsrModel = "gemini-flash-latest"


def to_settings_response(settings: AppSettings) -> SettingsResponse:
    data = settings.model_dump(by_alias=False)
    # V0.3.6 — has_*_api_key derived flags removed; all key state lives
    # in admin-panel. FE displays "请联系管理员" rather than per-key status.
    return SettingsResponse.model_validate(data)

