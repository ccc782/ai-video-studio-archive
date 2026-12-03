"""Shared real TTS providers, explicit choice and decoded audio evidence.

This is preparation only. Utterance boundaries are not word timestamps or
evidence that a presenter said the script. No silent/dev provider fallback.
"""
from __future__ import annotations

from array import array
from collections.abc import Mapping
from dataclasses import asdict, dataclass, field
import hashlib
import json
from pathlib import Path
import shutil
import sys
import threading
import uuid
import math
from typing import Any, Callable, Literal
import wave

from pydantic import BaseModel, ConfigDict, Field, model_validator
import user_token

from services.fs_utils import atomic_write_text
from services.motion_template_service.process import child_environment, run_command
from services.tts_service.tts_service import TtsService
from state.motion_state import MotionAsset


class SpeechOptions(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    provider: Literal["volcengine", "gemini", "local_say", "runninghub"]
    voice: Literal["zh_male_warm", "zh_male_news", "zh_female_warm", "zh_female_news", "en_male_warm", "en_female_warm", "clone"]
    profile_id: int | None = Field(default=None, gt=0)
    clone_route: Literal["icl_v1", "icl2_v3"] | None = None
    reference_asset_id: str | None = Field(default=None, min_length=1, max_length=200)
    reference_start_ms: int | None = Field(default=None, ge=0)
    reference_end_ms: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_selection(self) -> SpeechOptions:
        reference = (self.reference_asset_id, self.reference_start_ms, self.reference_end_ms)
        if self.voice != "clone":
            if self.provider == "runninghub" or self.profile_id is not None or self.clone_route is not None or any(v is not None for v in reference):
                raise ValueError("库存声音不能同时选择克隆输入")
        elif self.provider == "volcengine":
            if self.profile_id is None or self.clone_route is None or any(v is not None for v in reference):
                raise ValueError("请选择账户音色和复刻渠道")
        elif self.provider == "runninghub":
            if self.profile_id is not None or self.clone_route is not None or any(v is None for v in reference):
                raise ValueError("请选择已登记参考音频及明确的片段范围")
            assert self.reference_start_ms is not None and self.reference_end_ms is not None
            if not 5000 <= self.reference_end_ms - self.reference_start_ms <= 15000:
                raise ValueError("克隆参考片段需要 5–15 秒")
        else:
            raise ValueError("所选服务不支持克隆声音")
        return self

    def selection(self) -> dict[str, Any]:
        return self.model_dump(exclude_none=True)


@dataclass(frozen=True)
class SpeechLease:
    generation: str
    actor: str | None = field(repr=False)
    service: Any = field(repr=False)
    model: str
    identity: dict[str, Any]
    options: dict[str, Any]


def utterances(text: str) -> list[str]:
    """Bound vendor requests; preserve every character in the source receipt."""
    result: list[str] = []
    while text:
        stop = min(900, len(text))
        if stop < len(text):
            boundary = max(text.rfind(mark, 0, stop) for mark in ("。", "！", "？", "\n", ". ", "! ", "? "))
            if boundary >= stop // 2:
                stop = boundary + 1
        result.append(text[:stop])
        text = text[stop:]
    return result


class MotionSpeechService:
    def __init__(self, *, providers: Mapping[str, TtsService], readiness: dict[str, Callable[[], bool]],
                 models: dict[str, str], pricing: Any, account_providers: dict[str, Any] | None = None,
                 reference_clone: Any = None, profiles_reader: Callable[[], list[dict[str, Any]]] | None = None) -> None:
        self._lock = threading.Lock()
        self._pricing = pricing
        self.replace_providers(providers=providers, readiness=readiness, models=models,
            account_providers=account_providers, reference_clone=reference_clone, profiles_reader=profiles_reader)

    def replace_providers(self, *, providers: Mapping[str, TtsService], readiness: dict[str, Callable[[], bool]],
                          models: dict[str, str], account_providers: dict[str, Any] | None = None,
                          reference_clone: Any = None, profiles_reader: Callable[[], list[dict[str, Any]]] | None = None) -> None:
        with self._lock:
            self._providers, self._readiness, self._models = dict(providers), readiness, models
            self._account_providers, self._reference_clone, self._profiles_reader = account_providers or {}, reference_clone, profiles_reader
            self._generation = uuid.uuid4().hex

    def voices(self) -> list[dict[str, Any]]:
        with self._lock:
            reader, generation = self._profiles_reader, self._generation
        if reader is None:
            return []
        actor = user_token.require()
        rows = reader()
        if user_token.get() != actor:
            raise RuntimeError("账户已变化，请重新读取音色目录")
        with self._lock:
            if generation != self._generation:
                raise RuntimeError("配音配置已变化，请重新读取音色目录")
        fields = ("id", "name", "speaker_id", "model_type", "provider")
        return [{key: row[key] for key in fields} for row in rows
            if row.get("status") == "ready" and row.get("provider") == "volcengine"
            and type(row.get("id")) is int and row["id"] > 0 and isinstance(row.get("name"), str)
            and isinstance(row.get("speaker_id"), str) and row["speaker_id"].startswith("S_")
            and type(row.get("model_type")) is int and row["model_type"] in (0, 1, 2, 3, 4)]

    def lease(self, options: SpeechOptions, *, generation: str | None = None,
              identity: dict[str, Any] | None = None) -> SpeechLease:
        actor = user_token.get()
        profiles = self.voices() if options.profile_id is not None else []
        with self._lock:
            if generation is not None and generation != self._generation:
                raise RuntimeError("配音渠道或登录配置已变化，请重新核对")
            if options.profile_id is not None:
                selected = next((p for p in profiles if p["id"] == options.profile_id), None)
                service = self._account_providers.get(options.clone_route or "")
                if not selected or not service:
                    raise ValueError("所选账户音色或复刻渠道不可用，请重新选择")
                model = "volcengine-icl-v1" if options.clone_route == "icl_v1" else "seed-icl-2.0"
                selected_identity = {**selected, "clone_route": options.clone_route}
            elif options.provider == "runninghub":
                service, model = self._reference_clone, "indextts2-zeroshot"
                if service is None or not service.is_configured():
                    raise RuntimeError("参考音频克隆服务尚未配置")
                selected_identity = {k: v for k, v in options.selection().items() if k.startswith("reference_")}
            else:
                if options.provider not in self._providers or not self._readiness[options.provider]():
                    raise RuntimeError("所选配音服务不可用，请检查设置或选择已安装的本地声音")
                service, model = self._providers[options.provider], self._models[options.provider]
                selected_identity = {"voice": options.voice}
            if identity is not None and selected_identity != identity:
                raise RuntimeError("所选音色身份或参考范围已变化，请重新报价")
            lease = SpeechLease(self._generation, actor, service, model, selected_identity, options.selection())
        self.ensure_current(lease)
        return lease

    def ensure_current(self, lease: SpeechLease) -> None:
        with self._lock:
            if lease.generation != self._generation or user_token.get() != lease.actor:
                raise RuntimeError("配音期间账号或服务配置已变化，未采用旧账号产物")

    def verify_owned_voice(self, lease: SpeechLease) -> None:
        self.ensure_current(lease)
        if lease.options.get("profile_id") is not None:
            expected = {k: v for k, v in lease.identity.items() if k != "clone_route"}
            if expected not in self.voices():
                raise RuntimeError("所选账户音色权限或身份已变化，未切换其他声音")
        self.ensure_current(lease)

    def quote_selection(self, options: SpeechOptions, text: str) -> dict[str, Any]:
        from services.billing_client import rmb_to_credits
        lease = self.lease(options)
        chars = len(text)
        calls = sum(bool(chunk.strip()) for chunk in utterances(text))
        if options.voice != "clone":
            result = self.quote(options.provider, chars)
            kind, unit = "tts", "per_1k_chars"
        else:
            kind = "voice_clone"
            model = "indextts2-zeroshot" if options.provider == "runninghub" else "volcengine-mega-tts-inference"
            rate = (self._pricing.voice_clone_rmb() if options.provider == "runninghub"
                    else self._pricing.per_1k_chars_rmb(kind, options.provider, model))
            if type(rate) not in (int, float) or not math.isfinite(rate) or rate < 0:
                raise ValueError("克隆配音价格无效，尚未预扣或调用")
            # RunningHub is charged per request, including credit rounding per
            # call, as in the existing voiceover clone pipeline.
            credits = calls * max(1, rmb_to_credits(rate)) if options.provider == "runninghub" else rmb_to_credits(chars / 1000 * rate)
            unit = "per_call" if options.provider == "runninghub" else "per_1k_chars"
            result = {"provider": options.provider, "model": lease.model, "pricing_model": model,
                      "chars": chars, "estimated_credits": credits, "unit_price_rmb": rate}
        self.ensure_current(lease)
        return {**result, "service_kind": kind, "pricing_unit": unit, "request_count": calls,
                "generation": lease.generation, "voice_identity": lease.identity}

    def prepare_reference(self, reference: MotionAsset, options: SpeechOptions, directory: Path,
                          cancel: threading.Event) -> Path:
        from motion.build import file_sha256
        executable = shutil.which("ffmpeg")
        if executable is None:
            raise RuntimeError("参考音频核验需要 FFmpeg")
        ffmpeg = Path(executable).resolve()
        directory.mkdir(parents=True, exist_ok=True)
        source = directory / ("reference-source" + Path(reference.filename).suffix.lower())
        shutil.copyfile(reference.path, source)
        if file_sha256(source) != reference.sha256:
            raise ValueError("参考素材在封存时发生变化，尚未调用克隆服务")
        assert options.reference_start_ms is not None and options.reference_end_ms is not None
        duration = options.reference_end_ms - options.reference_start_ms
        clipped = directory / "voice-reference.wav"
        environment = child_environment(work=directory, executables=[ffmpeg], runtime=directory)
        run_command([str(ffmpeg), "-y", "-nostdin", "-i", str(source), "-ss", str(options.reference_start_ms / 1000),
            "-t", str(duration / 1000), "-map", "0:a:0", "-vn", "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(clipped)],
            cwd=directory, env=environment, cancel_event=cancel, log_path=directory / "reference-decode.log", timeout=120)
        with wave.open(str(clipped), "rb") as wav:
            count = wav.getnframes(); samples = array("h", wav.readframes(count))
        if abs(count - duration * 24) > 1 or not samples or max(abs(v) for v in samples) == 0:
            raise ValueError("参考片段越界、空音频或静音，尚未预扣或调用克隆服务")
        return clipped

    def quote(self, provider: str, chars: int) -> dict[str, Any]:
        from services.billing_client import rmb_to_credits
        if provider not in self._providers or not self._readiness[provider]():
            raise RuntimeError("所选配音服务不可用，请检查设置或选择已安装的本地声音")
        pricing_model = {"volcengine": "volcengine-tts-v3", "gemini": "gemini-tts", "local_say": "macos-say"}[provider]
        credits = 0 if provider == "local_say" else rmb_to_credits(chars / 1000 * self._pricing.per_1k_chars_rmb("tts", provider, pricing_model))
        return {"provider": provider, "model": self._models[provider], "pricing_model": pricing_model,
                "chars": chars, "estimated_credits": credits}

    def prepare(self, text: str, options: SpeechOptions, directory: Path,
                cancel: threading.Event, *, lease: SpeechLease | None = None,
                reference: Path | None = None, reference_sha256: str | None = None) -> dict[str, Any]:
        lease = lease or self.lease(options)
        self.ensure_current(lease)
        executable = shutil.which("ffmpeg")
        if executable is None:
            raise RuntimeError("配音核验需要 FFmpeg")
        ffmpeg = Path(executable).resolve()
        directory.mkdir(parents=True, exist_ok=True)
        environment = child_environment(work=directory, executables=[ffmpeg], runtime=directory)
        source = directory / "script.txt"
        atomic_write_text(source, text)
        audio = directory / "narration.wav"
        boundaries: list[dict[str, Any]] = []
        vendor_calls: list[dict[str, Any]] = []
        frames = 0
        with wave.open(str(audio), "wb") as joined:
            joined.setnchannels(1); joined.setsampwidth(2); joined.setframerate(24000)
            for index, chunk in enumerate(utterances(text)):
                if cancel.is_set():
                    raise RuntimeError("配音准备已取消")
                if not chunk.strip():
                    continue
                self.verify_owned_voice(lease)
                arguments = {"text": chunk, "out_dir": directory, "basename": f"utterance-{index:04d}"}
                if options.provider == "runninghub":
                    if reference is None:
                        raise ValueError("未核验克隆参考片段，尚未调用")
                    result = lease.service.synthesize_clone(**arguments, reference_audio_path=reference)
                elif options.profile_id is not None:
                    if options.clone_route == "icl_v1":
                        result = lease.service.synthesize(**arguments, voice_type=lease.identity["speaker_id"],
                            cluster="volcano_icl", model_type=lease.identity["model_type"])
                    else:
                        result = lease.service.synthesize(**arguments, voice="zh_female_warm", custom_speaker_id=lease.identity["speaker_id"])
                else:
                    result = lease.service.synthesize(**arguments, voice=options.voice)
                vendor_calls.append({"index": index, "chars": len(chunk), "provider_job_id": result.get("provider_job_id"),
                                     "consume_coins": result.get("consume_coins")})
                atomic_write_text(directory / "vendor-calls.json", json.dumps(vendor_calls, ensure_ascii=False, indent=2, allow_nan=False))
                self.verify_owned_voice(lease)
                path = Path(result["audio_path"])
                if path.is_symlink() or not path.resolve().is_relative_to(directory.resolve()) or not path.is_file():
                    raise ValueError("配音服务返回了工程外路径或缺失音频")
                decoded = directory / f"decoded-{index:04d}.wav"
                run_command([str(ffmpeg), "-y", "-nostdin", "-i", str(path), "-map", "0:a:0", "-vn",
                    "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(decoded)], cwd=directory, env=environment,
                    cancel_event=cancel, log_path=directory / f"decode-{index:04d}.log", timeout=120)
                with wave.open(str(decoded), "rb") as wav:
                    count = wav.getnframes()
                    if count > 24000 * 600:
                        raise ValueError("单次配音返回异常长音频，未作为完整配音采用")
                    pcm = wav.readframes(count)
                samples = array("h", pcm)
                if sys.byteorder != "little":
                    samples.byteswap()
                if not count or not samples or max(abs(sample) for sample in samples) == 0:
                    raise ValueError("配音返回静音或空音频，未作为真实配音采用")
                boundaries.append({"id": f"utterance-{index}", "text": chunk,
                    "start_sample": frames, "end_sample": frames + count})
                joined.writeframesraw(pcm); frames += count
        self.ensure_current(lease)
        if cancel.is_set() or not frames:
            raise RuntimeError("配音准备已取消或没有可用音频")
        evidence = directory / "speech-evidence.json"
        atomic_write_text(evidence, json.dumps({"schema_version": 1, "sample_rate": 24000,
            "time_basis": "decoded_tts_samples", "word_timing_source": "none", "script_sha256": hashlib.sha256(text.encode()).hexdigest(),
            "provider": options.provider, "model": lease.model, "voice": options.voice,
            "voice_identity": lease.identity, "reference_sha256": reference_sha256, "vendor_calls": vendor_calls,
            "utterances": boundaries, "samples": frames}, ensure_ascii=False, indent=2, allow_nan=False))
        assets: list[dict[str, Any]] = []
        targets = [(source, "tts_script"), (audio, "tts_audio"), (evidence, "tts_evidence")]
        if reference is not None:
            targets.append((reference, "voice_reference"))
        for target, kind in targets:
            digest = hashlib.sha256(target.read_bytes()).hexdigest()
            assets.append(asdict(MotionAsset("mts_" + directory.parent.name + "_" + kind + "_" + digest[:16], str(target), target.name, digest,
                target.stat().st_size, kind, duration_ms=round(frames / 24) if kind == "tts_audio" else None)))
        return {"assets": assets, "audio_asset_id": assets[1]["asset_id"], "evidence_asset_id": assets[2]["asset_id"],
                "script_sha256": hashlib.sha256(text.encode()).hexdigest(), "duration_ms": round(frames / 24),
                "samples": frames, "sample_rate": 24000, "provider": options.provider, "voice": options.voice,
                "model": lease.model, "voice_identity": lease.identity, "vendor_calls": vendor_calls,
                "reference_sha256": reference_sha256, "timing_source": "decoded_tts_samples"}
