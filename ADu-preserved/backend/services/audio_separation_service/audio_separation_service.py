"""人声/伴奏分离 — 智能配乐场景下"去除原素材 BGM"的底层能力。

封装 ``demucs-onnx``(HT-Demucs 跑在 onnxruntime + numpy 上，**不依赖 torch**）。
2026-06 从 ``audio-separator``(bs_roformer，硬依赖 torch + ~2GB CUDA 栈）迁移到
demucs-onnx：目标用户是普通内容创作者(无 GPU)，移除 torch 让默认安装从 ~2GB
降到 ~50MB，分离仍**本地 / 免费 / 离线**。质量从 bs_roformer(SOTA)降一档到
HT-Demucs(官方声明与 PyTorch fp32 输出 parity)，对"去 BGM / 留环境声"够用。

设计要点：
  • 默认 ``htdemucs``(单模型，一次推理出 4 轨)——比 ``htdemucs_ft``(4 个
    专家模型，4× 下载 + 4× 推理)轻得多，CPU 上响应更快。要更高质量可传
    ``model="htdemucs_ft"``。
  • 我们只要 2 轨：``vocals``(人声) + ``instrumental``(drums+bass+other 混合，
    即"BGM/环境声")。靠 demucs-onnx 的 ``mix_stems`` 直接产出 instrumental。
  • 输入可能是**视频**(mp4/mov)或压缩音频(mp3)。demucs-onnx 经 soundfile 读取，
    不解视频容器，故先用 ffmpeg 统一抽成 44.1kHz 立体声 wav 再分离。
  • 缓存 key = sha1(absolute_path + mtime + model) → 两个 wav 文件
    放在 ``cache_dir/<digest>/{vocals,instrumental}.wav``
  • 模型权重首次使用时由 demucs-onnx 自动从 HuggingFace 下载到 ``model_dir``
    （不打包进 DMG，节省安装体积）
"""

from __future__ import annotations

import hashlib
import logging
import os
import platform
import shutil
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

_logger = logging.getLogger(__name__)

# HT-Demucs single-bag model: 一个 .onnx 文件出 drums/bass/other/vocals 四轨。
# 比 htdemucs_ft(4 个专家模型)下载小、推理快，更适合 CPU 上的普通用户。
_DEFAULT_MODEL = "htdemucs"

# demucs SOURCES = (drums, bass, other, vocals)。instrumental = 非人声三轨之和。
_INSTRUMENTAL_STEMS = ("drums", "bass", "other")

# soundfile 能直接读的容器；其它(mp4/mov/mp3/m4a…)先 ffmpeg 抽音轨。
_AUDIO_EXTS = {".wav", ".flac", ".ogg", ".aiff", ".aif"}


class AudioDecodeError(Exception):
    """媒体无法解码(ffmpeg 抽音轨失败)—— 输入问题(损坏/不支持格式),
    不是服务故障。路由层应映射为 400,而非 generic 500/503。独立于
    AudioSeparationError(那是服务侧故障:ffmpeg 未装 / demucs 推理挂)。"""


class AudioSeparationError(RuntimeError):
    """模型加载 / 推理 / IO 失败时抛。"""


@dataclass(frozen=True)
class SeparationResult:
    vocals_path: Path        # 仅人声（也可能含一些音效，模型不完美）
    instrumental_path: Path  # 仅伴奏 / 背景音乐（"BGM 部分"，配乐时丢弃）
    model: str               # 实际用的模型名，便于调试


class AudioSeparationService(Protocol):
    def separate(
        self,
        media_path: Path,
        *,
        model: str | None = None,
    ) -> SeparationResult: ...


class AudioSeparationServiceImpl:
    """demucs-onnx backed implementation（onnxruntime，无 torch）。

    懒加载策略：第一次 ``separate()`` 时才 import demucs_onnx + 下载模型
    —— 避免应用启动时就吃内存/磁盘（很多用户根本不用这个功能）。
    """

    def __init__(
        self,
        *,
        cache_dir: Path | None = None,
        model_dir: Path | None = None,
        default_model: str = _DEFAULT_MODEL,
    ) -> None:
        self._cache_dir = cache_dir
        self._model_dir = model_dir
        self._default_model = default_model
        if cache_dir is not None:
            cache_dir.mkdir(parents=True, exist_ok=True)
        if model_dir is not None:
            model_dir.mkdir(parents=True, exist_ok=True)

    def separate(
        self,
        media_path: Path,
        *,
        model: str | None = None,
    ) -> SeparationResult:
        if not media_path.is_file():
            raise AudioSeparationError(f"media file not found: {media_path}")
        chosen_model = model or self._default_model

        cached = self._cache_lookup(media_path, chosen_model)
        if cached is not None:
            return cached

        out_dir = self._cache_out_dir(media_path, chosen_model)
        if out_dir is None:
            raise AudioSeparationError("cache_dir 未配置，无法写入分离结果")
        out_dir.mkdir(parents=True, exist_ok=True)

        # demucs-onnx 经 soundfile 读取，不解视频/压缩容器 → 先 ffmpeg 统一抽音轨。
        with tempfile.TemporaryDirectory(prefix="audiosep_") as tmp:
            tmp_dir = Path(tmp)
            audio_in = self._prepare_audio_input(media_path, tmp_dir)
            self._run_demucs(audio_in, tmp_dir, chosen_model)
            vocals_src, instrumental_src = _identify_stems(tmp_dir)

            vocals_dst = out_dir / "vocals.wav"
            instrumental_dst = out_dir / "instrumental.wav"
            shutil.move(str(vocals_src), vocals_dst)
            shutil.move(str(instrumental_src), instrumental_dst)

        return SeparationResult(
            vocals_path=vocals_dst,
            instrumental_path=instrumental_dst,
            model=chosen_model,
        )

    # ── inference ─────────────────────────────────────────────────────

    def _run_demucs(self, audio_path: Path, out_dir: Path, model: str) -> None:
        try:
            import demucs_onnx  # type: ignore[import-untyped]
        except ImportError as exc:
            raise AudioSeparationError(
                "demucs-onnx 未安装。运行 `uv sync` 后重试。"
            ) from exc

        # ⚠️ 不要传 ``stems=['vocals']`` —— demucs-onnx 的 ``wanted`` 会据此过滤
        # 产出的轨,而 ``mix_stems`` 需要 drums/bass/other 在产出集里,否则报
        # "mix_stems references stems we did not produce"。故让它产出全部 4 轨,
        # 由 ``_identify_stems`` 从写出的文件里挑 vocals + instrumental 两个。
        kwargs: dict[str, object] = {
            "output_dir": str(out_dir),
            "model": model,
            "mix_stems": list(_INSTRUMENTAL_STEMS),
            "mix_output_name": "instrumental",
            "output_format": "wav",
            "progress": False,
        }
        if self._model_dir is not None:
            kwargs["cache_dir"] = str(self._model_dir)
        if _prefer_cpu_provider(audio_path):
            # 长音频在 Apple Silicon CoreML 上会占用大量连续内存，已实测约
            # 6 分钟素材可能在最后阶段 prediction failure。长片直接走 CPU，
            # 短片仍保留 CoreML 加速。
            kwargs["providers"] = "cpu"
        try:
            demucs_onnx.separate(str(audio_path), **kwargs)  # type: ignore[no-untyped-call]
        except Exception as exc:
            if _should_retry_with_cpu(exc):
                # demucs-onnx 的 auto provider 在 Apple Silicon 会优先 CoreML。
                # CoreML 对较长输入偶发在中途报 prediction error；同一个 ONNX
                # 模型改走 CPU 可稳定完成。清掉半成品再重试，避免 stem 识别误取。
                _logger.warning(
                    "demucs CoreML 执行失败，自动回退 CPU provider: %s", exc,
                )
                for partial in out_dir.glob("*.wav"):
                    partial.unlink(missing_ok=True)
                cpu_kwargs = {**kwargs, "providers": "cpu"}
                try:
                    demucs_onnx.separate(  # type: ignore[no-untyped-call]
                        str(audio_path), **cpu_kwargs,
                    )
                except Exception as cpu_exc:
                    raise AudioSeparationError(
                        f"demucs-onnx failed after CoreML→CPU fallback: {cpu_exc}"
                    ) from cpu_exc
            else:
                raise AudioSeparationError(f"demucs-onnx failed: {exc}") from exc

    # ── audio extraction ──────────────────────────────────────────────

    def _prepare_audio_input(self, media_path: Path, tmp_dir: Path) -> Path:
        """soundfile 读不了视频/mp3 → 用 ffmpeg 抽成 44.1kHz 立体声 wav。
        已是 wav/flac 等可直读格式则原样返回。"""
        if media_path.suffix.lower() in _AUDIO_EXTS:
            return media_path
        ffmpeg = os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")
        if not ffmpeg:
            raise AudioSeparationError(
                "ffmpeg 未安装 — 分离视频/压缩音频需要 ffmpeg(`brew install ffmpeg`)"
            )
        wav_path = tmp_dir / "input.wav"
        cmd = [
            ffmpeg, "-nostdin", "-y", "-i", str(media_path),
            "-vn", "-ac", "2", "-ar", "44100", "-f", "wav", str(wav_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0 or not wav_path.is_file():
            tail = (proc.stderr or "").strip().splitlines()[-3:]
            # ffmpeg 无法解码该文件 = 输入损坏/不支持格式(client error),
            # 用 AudioDecodeError 让路由映射 400(非 generic 500)。
            raise AudioDecodeError(
                f"ffmpeg 抽音轨失败 (rc={proc.returncode}): {' | '.join(tail)}"
            )
        return wav_path

    # ── cache ─────────────────────────────────────────────────────────

    def _cache_out_dir(self, media_path: Path, model: str) -> Path | None:
        if self._cache_dir is None:
            return None
        try:
            mtime = int(media_path.stat().st_mtime)
        except OSError:
            return None
        key = f"{media_path.resolve()}:{mtime}:{model}"
        digest = hashlib.sha1(key.encode("utf-8")).hexdigest()
        return self._cache_dir / digest

    def _cache_lookup(self, media_path: Path, model: str) -> SeparationResult | None:
        out_dir = self._cache_out_dir(media_path, model)
        if out_dir is None:
            return None
        vocals = out_dir / "vocals.wav"
        instrumental = out_dir / "instrumental.wav"
        if vocals.is_file() and instrumental.is_file():
            return SeparationResult(
                vocals_path=vocals,
                instrumental_path=instrumental,
                model=model,
            )
        return None


def _identify_stems(out_dir: Path) -> tuple[Path, Path]:
    """从 demucs-onnx 写出的文件里挑出 vocals + instrumental 两个 wav。
    文件名含 stem 名（如 ``*_vocals.wav`` / ``instrumental.wav``）；其它输出
    （drums/bass/other）忽略。"""
    vocals: Path | None = None
    instrumental: Path | None = None
    for p in sorted(out_dir.glob("*.wav")):
        name_lower = p.name.lower()
        if "vocal" in name_lower and vocals is None:
            vocals = p
        elif (
            "instrumental" in name_lower or "no_vocals" in name_lower
        ) and instrumental is None:
            instrumental = p
    if vocals is None or instrumental is None:
        found = [p.name for p in out_dir.glob("*.wav")]
        raise AudioSeparationError(
            f"未能从 demucs-onnx 输出识别出 vocals + instrumental: {found}"
        )
    return vocals, instrumental


def _should_retry_with_cpu(exc: Exception) -> bool:
    """仅 Apple Silicon 的 CoreML 执行错误回退；下载/输入/CPU 错误不盲重试。"""
    if platform.system() != "Darwin" or platform.machine() not in {"arm64", "aarch64"}:
        return False
    message = str(exc).lower()
    return "coreml" in message and (
        "error executing model" in message
        or "unable to compute the prediction" in message
        or "executionprovider" in message
    )


def _prefer_cpu_provider(audio_path: Path, *, threshold_sec: float = 180.0) -> bool:
    """Apple Silicon 上 >=3 分钟的 WAV 预先走 CPU，避免 CoreML 长片尾段崩溃。"""
    if platform.system() != "Darwin" or platform.machine() not in {"arm64", "aarch64"}:
        return False
    if audio_path.suffix.lower() != ".wav":
        return False
    try:
        with wave.open(str(audio_path), "rb") as wav:
            rate = wav.getframerate()
            duration = wav.getnframes() / rate if rate > 0 else 0.0
    except (OSError, EOFError, wave.Error):
        return False
    return duration >= threshold_sec
