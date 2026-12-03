"""Stage 1 编排:跑 ASR + 全局视觉分析,合并成 ``ReferenceAnalysis``。

无状态纯函数 + 显式 service 注入。把所有可替换的边界(VLM / ASR / 抽帧 /
抽音轨)都做成参数,handler/route 层负责把真实 service 注进来,测试用
fake 替换。

ASR 失败不阻断:旁白/台词缺失只是降级到"纯视觉理解",VLM 仍然能给出
故事线/角色清单,质量稍打折但流程跑通。VLM 失败才是真错(没法继续)。

Phase 1.2 commit 范围:只此编排 + 路由,Stage 2/3 还没接进来。前端 V2
modal 也还没写,所以本路由暂时只能用 curl/httpie 测。
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Callable

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from services.reference_video_analysis_service import (
        ReferenceAnalysis,
        ReferenceVideoAnalysisService,
    )
    from services.subtitle_service import MultilangAsrService
    from services.video_probe_service import VideoProbeService

_logger = logging.getLogger(__name__)


def analyze_reference_video(
    video_path: Path,
    *,
    analysis_service: "ReferenceVideoAnalysisService",
    multilang_asr: "MultilangAsrService",
    probe: "VideoProbeService",
    audio_extractor: Callable[[Path, Path], Path],
    progress_cb: Callable[[str, float], None] | None = None,
) -> "ReferenceAnalysis":
    """编排:抽音轨 → ASR → 全局视觉分析。

    Args:
        video_path: 用户上传的参考视频(已经在
            ``/reference-video/upload`` 落到磁盘,这里复用同一目录)。
        analysis_service: ``ReferenceVideoAnalysisService`` 实现。生产
            走 ``GeminiReferenceVideoAnalysisService``;测试走 fake。
        multilang_asr: ``MultilangAsrService``。生产走 Gemini multilang;
            测试走 ``FakeMultilangAsrService``。
        probe: 给 ``transcribe_chunked`` 用(VAD chunking 内部 probe 时长)。
        audio_extractor: ``(video_path, out_path) -> out_path``。把视频
            音轨抽出来,生产是 ``VideoProbeService.extract_audio``,
            FakeProbe 也已实现。
        progress_cb: 可选,``(stage_label, fraction) -> None`` 在 ASR
            chunking 进度 + 主流程切换时回调。前端轮询或 SSE 用。

    Returns:
        ``ReferenceAnalysis`` — 结构化输出,后续 Stage 2/3 的输入。

    Raises:
        ReferenceVideoAnalysisError: VLM 调用失败(致命)。
        FileNotFoundError: video_path 不存在。
    """
    # Lazy + submodule-direct imports to bypass the ``services.subtitle_service``
    # package ``__init__.py``, which transitively imports ``state`` →
    # ``app_handler`` → ``subtitle_handler`` → back into this same package.
    # Importing through ``audio_chunking`` directly skips ``__init__.py``
    # entirely, breaking the cycle. Run-time lazy is just for safety —
    # once we're inside the function, every module is fully loaded.
    from dataclasses import replace
    from services.reference_video_analysis_service import (
        NarrationSegment,
        ReferenceVideoAnalysisError,
    )
    from services.subtitle_service.audio_chunking import transcribe_chunked

    if not video_path.is_file():
        raise FileNotFoundError(f"video file not found: {video_path}")

    if progress_cb is not None:
        progress_cb("asr_start", 0.0)

    # ── Step 1: 抽音轨 + ASR ──────────────────────────────────────────
    # 用户上传的视频通常已经压缩好,音轨未必是单独文件,先抽出来再 ASR。
    # 失败不阻断 — 视觉分析仍能跑;ASR 文本只用于丰富全局理解上下文。
    asr_text = ""
    narration_segments: list[NarrationSegment] = []
    audio_dir = video_path.parent / ".reference_v2_audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    audio_path = audio_dir / f"{video_path.stem}.m4a"
    try:
        audio_extractor(video_path, audio_path)
        # transcribe_chunked 自带 VAD + chunking,长视频自动切片串行 ASR。
        # 这条管道是 subtitle 模块工业级跑通过的,扛长短剧没问题。
        asr_result = transcribe_chunked(
            audio_path,
            asr=multilang_asr,
            progress_cb=lambda ev: (
                progress_cb(
                    "asr_chunk",
                    _safe_div(ev.chunks_done, ev.chunks_total) * 0.5,
                )
                if progress_cb else None
            ),
        )
        # narration_segments — 程序用,带精确时间戳。Stage 2 切 dialogue
        # / Phase 3 配音 TTS 时间对齐都吃这个。
        narration_segments = [
            NarrationSegment(start_ms=s.start_ms, end_ms=s.end_ms, text=s.text.strip())
            for s in asr_result.segments if s.text.strip()
        ]
        # narration_full_text — 人类阅读 + Stage 1 VLM 上下文用。
        asr_text = "\n".join(
            f"[{_fmt_ms(s.start_ms)}] {s.text.strip()}"
            for s in asr_result.segments if s.text.strip()
        )
        _logger.info(
            "[RefV2] ASR ok segments=%d total_chars=%d",
            len(narration_segments), len(asr_text),
        )
    except Exception as exc:
        _logger.warning(
            "[RefV2] ASR failed (continuing without narration): %s", exc,
        )
        asr_text = ""
        narration_segments = []

    if progress_cb is not None:
        progress_cb("vlm_start", 0.5)

    # ── Step 2: 全局视觉分析 ──────────────────────────────────────────
    try:
        analysis = analysis_service.analyze(
            video_path,
            asr_text=asr_text,
        )
    except ReferenceVideoAnalysisError:
        # 致命错,bubble 上去。route 层 catch 翻成 500 + 人话。
        raise
    except Exception as exc:
        # 兜底 — 任何意料外异常都包成同一类型,简化上层 try/except。
        raise ReferenceVideoAnalysisError(
            f"全局视觉分析未知错误:{exc}"
        ) from exc

    # ``ReferenceVideoAnalysisService`` 不接触 ASR segments(只看视觉),
    # 这里把 narration_segments 注入进去,让下游 stage 拿到一份完整对象。
    analysis = replace(analysis, narration_segments=narration_segments)

    if progress_cb is not None:
        progress_cb("done", 1.0)

    _logger.info(
        "[RefV2] analyze done — chars=%d scenes=%d props=%d shots≈%d narr_segs=%d",
        len(analysis.characters), len(analysis.scenes),
        len(analysis.props), analysis.estimated_shot_count,
        len(analysis.narration_segments),
    )
    return analysis


def _safe_div(a: int, b: int) -> float:
    return a / b if b else 0.0


def _fmt_ms(ms: int) -> str:
    s_total = ms // 1000
    return f"{s_total // 60:02d}:{s_total % 60:02d}"


__all__ = ["analyze_reference_video"]
