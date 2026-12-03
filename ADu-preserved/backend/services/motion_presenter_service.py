"""Real presenter adapters with exact-channel quotes and verified local media.

Production registration includes only configured real services. Test providers
are injected explicitly; no fake or alternate provider is selected on failure.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from fractions import Fraction
import json
import math
from pathlib import Path
import shutil
import threading
from typing import Any, Literal
import uuid
import wave

from pydantic import BaseModel, ConfigDict, Field

from motion.build import file_sha256
from services.motion_template_service.process import child_environment, run_command
from state.motion_state import MotionAsset


class PresenterOptions(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mode: Literal["photo", "video"]
    provider: Literal["runninghub", "vidu", "wavespeed", "omnihuman"]
    reference_asset_id: str = Field(min_length=1, max_length=200)


@dataclass(frozen=True)
class PresenterProvider:
    mode: str
    provider: str
    model: str
    service: Any
    width: int = 0
    height: int = 0


@dataclass(frozen=True)
class PresenterLease:
    generation: str
    profile: PresenterProvider


class MotionPresenterService:
    def __init__(self, *, providers: list[PresenterProvider], pricing: Any) -> None:
        self._lock = threading.Lock()
        self._pricing = pricing
        self.replace_providers(providers)

    def replace_providers(self, providers: list[PresenterProvider]) -> None:
        with self._lock:
            self._providers = {(p.mode, p.provider): p for p in providers}
            self._generation = uuid.uuid4().hex

    def catalog(self) -> list[dict[str, Any]]:
        with self._lock:
            return [{"mode": p.mode, "provider": p.provider, "model": p.model}
                    for p in self._providers.values() if p.service.is_configured()]

    def lease(self, options: PresenterOptions, *, generation: str | None = None) -> PresenterLease:
        with self._lock:
            profile = self._providers.get((options.mode, options.provider))
            if not profile or not profile.service.is_configured() or (generation is not None and generation != self._generation):
                raise RuntimeError("人物渠道或登录配置已变化，请重新核对")
            return PresenterLease(self._generation, profile)

    def ensure_current(self, lease: PresenterLease) -> None:
        with self._lock:
            if lease.generation != self._generation:
                raise RuntimeError("人物制作期间登录或服务配置已变化，未采用旧账号产物")

    def quote(self, options: PresenterOptions, duration_ms: int) -> dict[str, Any]:
        from services.billing_client import rmb_to_credits
        lease = self.lease(options)
        p = lease.profile
        kind = "photo_avatar" if p.mode == "photo" else "lipsync"
        vendor = self._pricing.presenter_rmb(kind, p.provider, p.model, duration_ms, width=p.width, height=p.height)
        self.ensure_current(lease)
        return {"service_kind": kind, "provider": p.provider, "model": p.model, "duration_ms": duration_ms,
                "vendor_rmb": vendor, "estimated_credits": rmb_to_credits(vendor), "generation": lease.generation}

    def prepare(self, *, lease: PresenterLease, reference: MotionAsset, audio: MotionAsset,
                speech: dict[str, Any], directory: Path, cancel: threading.Event) -> dict[str, Any]:
        self.ensure_current(lease)
        ffmpeg_name, ffprobe_name = shutil.which("ffmpeg"), shutil.which("ffprobe")
        if not ffmpeg_name or not ffprobe_name:
            raise RuntimeError("人物视频核验需要 FFmpeg 和 FFprobe")
        ffmpeg, ffprobe = Path(ffmpeg_name).resolve(), Path(ffprobe_name).resolve()
        environment = child_environment(work=directory, executables=[ffmpeg, ffprobe], runtime=directory)
        refs = directory / "inputs"; refs.mkdir(exist_ok=False)
        # Inputs were already verified against the owning project's registry.
        sealed_reference = refs / ("reference" + Path(reference.filename).suffix.lower())
        sealed_audio = refs / "narration.wav"
        for asset, target in ((reference, sealed_reference), (audio, sealed_audio)):
            shutil.copyfile(asset.path, target)
            if file_sha256(target) != asset.sha256:
                raise ValueError("人物参考或配音在封存时发生变化，尚未调用渠道")
        with wave.open(str(sealed_audio), "rb") as wav:
            if (wav.getnframes(), wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) != (speech["samples"], 24000, 1, 2):
                raise ValueError("人物配音与已采用样本时钟不一致")
        self.ensure_current(lease)
        if cancel.is_set():
            raise RuntimeError("人物视频准备已取消")
        p = lease.profile
        if p.mode == "photo":
            vendor = p.service.generate(photo_path=sealed_reference, audio_path=sealed_audio,
                out_dir=directory, basename="vendor", audio_duration_ms=speech["duration_ms"])
        else:
            vendor = p.service.generate(reference_video_path=sealed_reference, audio_path=sealed_audio,
                out_dir=directory, basename="vendor", quality="standard", audio_duration_ms=speech["duration_ms"])
        self.ensure_current(lease)
        output = Path(vendor["output_path"])
        if output.is_symlink() or not output.is_file() or not output.resolve().is_relative_to(directory.resolve()):
            raise ValueError("人物服务返回了缺失文件或工程外路径")
        output = output.resolve()
        def run(name: str, argv: list[str]) -> Path:
            log = directory / f"{name}.log"
            run_command(argv, cwd=directory, env=environment, cancel_event=cancel, log_path=log, timeout=600)
            return log
        def probe(path: Path, name: str) -> dict[str, Any]:
            log = run(name, [str(ffprobe), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)])
            return json.loads(log.read_text())
        raw_info = probe(output, "vendor-probe")
        video = next((s for s in raw_info.get("streams", []) if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")), None)
        if not video or min(int(video.get("width", 0)), int(video.get("height", 0))) < 32:
            raise ValueError("人物产物没有可用视频画面")
        rate = float(Fraction(video["avg_frame_rate"]))
        duration = float(video.get("duration", raw_info.get("format", {}).get("duration", 0)))
        start = float(video.get("start_time", 0))
        expected = speech["samples"] / 24000
        if not all(math.isfinite(v) for v in (rate, duration, start)) or not 1 <= rate <= 120 or abs(start) > .001:
            raise ValueError("人物产物缺少有效画面时钟或从非零时间开始")
        # Only native frame quantization is tolerated. Never pad/loop/retime a
        # shorter reply, or silently accept a truncated whole script.
        if abs(duration - expected) > max(1 / rate, 1 / 60) + .002:
            raise ValueError("人物产物时长与完整配音不一致，未裁切、补帧或采用")
        frame_log = run("vendor-frames", [str(ffprobe), "-v", "error", "-select_streams", "v:0", "-show_frames",
            "-show_entries", "frame=best_effort_timestamp_time,duration_time", "-of", "csv=p=0", str(output)])
        frame_count = 0
        for line in frame_log.read_text().splitlines():
            if not line.strip():
                continue
            timestamp = float(line.split(",", 1)[0])
            if not math.isfinite(timestamp) or abs(timestamp - frame_count / rate) > .001:
                raise ValueError("人物视频的实际解码帧时钟不连续，未补帧或变速采用")
            frame_count += 1
        if not frame_count or abs(frame_count / rate - expected) > max(1 / rate, 1 / 60) + .002:
            raise ValueError("人物视频实际解码帧未覆盖完整配音")
        canonical = directory / "presenter.mov"
        run("presenter-mux", [str(ffmpeg), "-y", "-nostdin", "-xerror", "-i", str(output), "-i", str(sealed_audio),
            "-map", "0:v:0", "-map", "1:a:0", "-fps_mode", "passthrough", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "pcm_s16le",
            "-movflags", "+faststart", str(canonical)])
        run("presenter-decode", [str(ffmpeg), "-nostdin", "-v", "error", "-xerror", "-i", str(canonical),
            "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"])
        decoded = directory / "verified-audio.wav"
        run("audio-verify", [str(ffmpeg), "-nostdin", "-v", "error", "-i", str(canonical), "-map", "0:a:0",
            "-c:a", "pcm_s16le", str(decoded)])
        with wave.open(str(decoded), "rb") as wav, wave.open(str(sealed_audio), "rb") as narration:
            if wav.getparams()[:4] != narration.getparams()[:4]:
                raise ValueError("人物视频未保留已采用的完整配音样本")
            while block := narration.readframes(48000):
                if block != wav.readframes(48000):
                    raise ValueError("人物视频未保留已采用的完整配音样本")
        final = probe(canonical, "presenter-probe")
        final_duration_ms = round(float(final["format"]["duration"]) * 1000)
        assets: list[dict[str, Any]] = []
        for path, kind in ((output, "presenter_vendor_video"), (canonical, "video")):
            digest = file_sha256(path)
            assets.append(asdict(MotionAsset("mtp_" + directory.parent.name + "_" + kind + "_" + digest[:16], str(path), path.name,
                digest, path.stat().st_size, kind, duration_ms=final_duration_ms if kind == "video" else round(duration * 1000))))
        return {"assets": assets, "output_asset_id": assets[1]["asset_id"], "vendor_asset_id": assets[0]["asset_id"],
                "reference_asset_id": reference.asset_id, "reference_sha256": reference.sha256,
                "audio_asset_id": audio.asset_id, "audio_sha256": audio.sha256, "script_sha256": speech["script_sha256"],
                "duration_ms": final_duration_ms, "audio_samples": speech["samples"], "audio_sample_rate": 24000,
                "mode": p.mode, "provider": p.provider, "model": p.model,
                "provider_job_id": vendor.get("provider_job_id"), "consume_coins": vendor.get("consume_coins"),
                "video_duration_ms": round(duration * 1000), "video_fps": rate,
                "decoded_video_frames": frame_count,
                "audio_policy": "adopted_pcm_exact", "quality_review": "required", "word_timing_source": "none"}
