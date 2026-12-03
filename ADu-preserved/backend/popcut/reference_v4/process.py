"""V4 端到端编排：Stage A 故事理解 → Stage B 分镜规划 → Stage C 切片+ASR+BGM → Stage D 聚合。

无状态纯函数 + 显式 service 注入。失败容错策略：
  • Stage A 必须成功 — 没有故事理解 V4 整体没法走
  • Stage B 必须成功 — 没有分镜规划没东西可切
  • Stage C 切片必须成功（boundaries 来自 Stage B 必定合法）
  • ASR 失败 → 全片无 ASR text，每镜 asr_dialogue 留空
  • BGM 提取失败 → bgm_path None，前端不展示 BGM 卡

跟 V3 ``process_reference_video_v3`` 的差别：
  • V3 stage 2 是 N 段独立 VLM（4-way 并发），V4 stage A+B 是 2 次 Pro 串行
  • V3 物理切镜驱动一切，V4 叙事规划驱动一切（切片只服务于切素材）
  • V3 没有 reference_frames 概念，V4 显式抽 visual_anchor_ts 帧给 AssetEntry
"""

from __future__ import annotations

import logging
import subprocess
import shutil
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, TYPE_CHECKING

from services.shot_plan_service import PlannedShot, ShotPlan
from services.story_understanding_service import StoryUnderstanding

if TYPE_CHECKING:
    from services.audio_separation_service.audio_separation_service import (
        AudioSeparationService,
    )
    from services.shot_plan_service import ShotPlanService
    from services.story_understanding_service import StoryUnderstandingService
    from services.subtitle_service import MultilangAsrService
    from services.video_probe_service import VideoProbeService


_logger = logging.getLogger(__name__)


# ── 输出数据类型 ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class ProcessV4Shot:
    """Stage B PlannedShot + Stage C 切片产物。

    ``plan.prompt`` 是给 Seedance 的最终 prompt（300-600 字）。``clip_path``
    会落到 ``shotCard.videoReferenceVideoPaths[0]``，出片时 Seedance 全能参考
    模式自动用上。``asr_dialogue`` 是 ASR 对齐的 verbatim 台词，跟
    ``plan.dialogue``（Gemini 转写）做对照。
    """

    plan: PlannedShot
    clip_path: Path
    thumbnail_path: Path | None
    asr_dialogue: str   # ASR 对齐的逐字台词，可能为空（ASR 失败 / 无对白）


@dataclass(frozen=True)
class V4ReferenceFrame:
    """visual_anchor_ts 处抽出的参考帧 — 落到 AssetEntry.referenceImages[0]。

    ``entity_kind`` 区分主配角 / recurring vs oneshot 场景 / 道具，前端用它
    决定 isProtagonist / lockConsistency 等 flag。``entity_id`` 跟 Stage A
    的 id 一致，前端 apply 时按 id 关联到具体 entity。
    """

    entity_kind: str  # "protagonist" / "supporting" / "scene_recurring" / "scene_oneshot" / "prop"
    entity_id: str
    entity_name: str
    frame_path: Path | None


@dataclass(frozen=True)
class ProcessV4Result:
    """V4 编排的完整产物。前端 apply 把它落到 popcut state。

    ``story`` 是 Stage A 全部产物（含 inferred_script_md / narrative_beats），
    前端可用 ``story.inferred_script_md`` 设置 popcut.scriptContent。
    ``shots`` 转 ShotCard 一对一；``reference_frames`` 转 AssetEntry。
    """

    story: StoryUnderstanding
    shots: list[ProcessV4Shot]
    reference_frames: list[V4ReferenceFrame]
    bgm_path: Path | None
    asr_full_text: str


class ProcessV4Cancelled(Exception):
    """用户在拆解进行中点了"取消处理" —— 管线在阶段边界协作退出。"""


# ── 编排主函数 ────────────────────────────────────────────────────────


def process_reference_video_v4(
    video_path: Path,
    *,
    out_dir: Path,
    story_understanding: "StoryUnderstandingService",
    shot_plan: "ShotPlanService",
    multilang_asr: "MultilangAsrService",
    audio_separator: "AudioSeparationService | None",
    probe: "VideoProbeService",
    audio_extractor: Callable[[Path, Path], Path],
    progress_cb: Callable[[str, float], None] | None = None,
    cancel_check: "Callable[[], bool] | None" = None,
    ffmpeg_binary: str = "ffmpeg",
) -> ProcessV4Result:
    """V4 完整流水线。

    Args:
        video_path: 用户上传的参考视频。
        out_dir: 切片 + ASR 中间产物 + BGM + anchor 帧都落到这下面的子目录。
        story_understanding: Stage A service（生产 Gemini Pro，测试 Fake）。
        shot_plan: Stage B service。
        multilang_asr: ASR（复用 subtitle 模块）。
        audio_separator: BGM 分离 service，None 则跳过。
        probe: 抽帧 + 兜底 probe。
        audio_extractor: ``(video, out) -> out``，从视频抽 m4a 给 ASR。
        progress_cb: ``(stage_label, fraction) -> None`` 进度回调。
        ffmpeg_binary: ffmpeg 可执行路径。

    Returns:
        ``ProcessV4Result`` — 完整管线产物。

    Raises:
        StoryUnderstandingError: Stage A 失败（无 fallback，整体失败）。
        ShotPlanError: Stage B 失败。
        ClipExtractError: ffmpeg 不在 PATH / 切片失败。
    """
    if not video_path.is_file():
        raise FileNotFoundError(f"video file not found: {video_path}")
    if shutil.which(ffmpeg_binary) is None:
        raise RuntimeError(
            f"{ffmpeg_binary!r} not on PATH — install ffmpeg (e.g. `brew install ffmpeg`)"
        )

    out_dir.mkdir(parents=True, exist_ok=True)

    # ── Stage 0：上传前预压缩 ────────────────────────────────────────
    # >18MB 的源视频走 Gemini Files API 上传 + ACTIVE 轮询 — 实测一段
    # 639MB 的 4K 短剧片段单单上传就要 5-10 分钟，Stage A 都没开始。
    # 而 Gemini 看视频做"故事理解 / 分镜规划"只需要中等画质就够（VLM
    # 不在意 4K 分辨率，看主体动作 + 情绪 + 镜头语言即可），所以我们先
    # 用 ffmpeg 把视频转码到 480p / 1Mbps，落到 ~10-15MB 走 inline 路径，
    # Stage A + B 总耗时从 "上传 5min + 推理 3min" 变成 "压缩 30s + 推理 3min"。
    #
    # 关键约束：**Stage C 切片仍用原片**，不用压缩版 — 切片要丢给 Seedance
    # 全能参考做"复制运动+构图"，画质直接影响出片质量。压缩版只服务 Stage A/B/ASR/BGM。
    # 阶段边界协作取消:用户点"取消处理"后,下一个边界检查到即抛 ProcessV4Cancelled 退出
    # (不强杀线程,避免半写产物;ffmpeg/LLM 单步内不打断,粒度=阶段)。
    def _ck() -> None:
        if cancel_check and cancel_check():
            raise ProcessV4Cancelled()

    _ck()
    if progress_cb:
        progress_cb("prepare_video", 0.0)
    gemini_video_path = _prepare_video_for_gemini(
        video_path, out_dir=out_dir, ffmpeg_binary=ffmpeg_binary,
    )
    if gemini_video_path != video_path:
        _logger.info(
            "[V4] Stage 0 视频预压缩 OK: %s (%.1fMB) → %s (%.1fMB)",
            video_path.name, video_path.stat().st_size / 1024 / 1024,
            gemini_video_path.name, gemini_video_path.stat().st_size / 1024 / 1024,
        )

    # ── Stage A：故事理解（必须成功）─────────────────────────────────
    # 同时并发跑 ASR + BGM（都是 best-effort，跟 Stage A 不互依赖）
    if progress_cb:
        progress_cb("stage_a_start", 0.05)

    asr_full_text = ""
    asr_segments: list[tuple[int, int, str]] = []
    bgm_path: Path | None = None

    def _run_asr() -> tuple[str, list[tuple[int, int, str]]]:
        # ASR 也用压缩版 — transcribe_chunked 只听音频不看画面；用 480p
        # 视频抽 m4a 跟用 4K 抽 m4a 是同一份音频。降低 audio_extractor
        # 解码负担同时让 ASR 早点起来。
        return _run_asr_or_skip(
            gemini_video_path,
            multilang_asr=multilang_asr,
            audio_extractor=audio_extractor,
            out_dir=out_dir,
        )

    def _run_bgm() -> Path | None:
        # BGM 分离同理，audio-separator 只看音频。
        return _extract_bgm_or_none(
            gemini_video_path, audio_separator=audio_separator, out_dir=out_dir,
        )

    # 显式 ThreadPoolExecutor 不用 with — 这样 Stage A 抛错时其它任务能立刻
    # 取消，不用等 ASR/BGM 跑完（with __exit__ 会 wait=True）
    pool = ThreadPoolExecutor(max_workers=3, thread_name_prefix="v4-stage")
    fut_story = pool.submit(story_understanding.understand, gemini_video_path)
    fut_asr = pool.submit(_run_asr)
    fut_bgm = pool.submit(_run_bgm)

    try:
        story = fut_story.result()
        _logger.info(
            "[V4] Stage A 故事理解 OK: protagonists=%d recurring_scenes=%d "
            "beats=%d script_chars=%d",
            len(story.protagonists),
            len(story.recurring_scenes),
            len(story.narrative_beats),
            len(story.inferred_script_md),
        )
    except BaseException:
        pool.shutdown(wait=False, cancel_futures=True)
        raise

    _ck()
    if progress_cb:
        progress_cb("stage_b_start", 0.4)

    # ── Stage B：叙事级分镜规划（必须成功）─────────────────────────
    # Stage B 也用压缩版 — Gemini 看 480p 视频识别"主体动作 + 镜头景别 +
    # 运镜方向"完全够用，跟 4K 没显著差别（PoC 实测）。
    plan: ShotPlan = shot_plan.plan(gemini_video_path, story)
    _logger.info("[V4] Stage B 分镜规划 OK: shots=%d", len(plan.shots))

    _ck()
    if progress_cb:
        progress_cb("stage_c_start", 0.75)

    # ── Stage C：物理切片 + anchor 帧 + 等 ASR/BGM 收尾 ───────────────
    shots: list[ProcessV4Shot] = []
    clips_dir = out_dir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)

    # 先等 ASR/BGM 结束（Stage A 跑了 80s+，正常情况它们已经完成）
    try:
        asr_full_text, asr_segments = fut_asr.result(timeout=30)
    except Exception as exc:
        _logger.warning("[V4] ASR 收尾失败/超时: %s", exc)

    try:
        bgm_path = fut_bgm.result(timeout=30)
    except Exception as exc:
        _logger.warning("[V4] BGM 收尾失败/超时: %s", exc)

    pool.shutdown(wait=True)

    # 按 Stage B 的 time_range 切片（不再用 PSD）
    sorted_shots = sorted(plan.shots, key=lambda s: s.shot_idx)
    total = len(sorted_shots)
    for i, p in enumerate(sorted_shots):
        if progress_cb:
            progress_cb("clip", 0.75 + (0.15 * (i / max(1, total))))
        start_ms = int(p.time_range[0] * 1000)
        end_ms = int(p.time_range[1] * 1000)
        if end_ms <= start_ms:
            _logger.warning("[V4] shot %d 时间区间无效 [%dms-%dms]，跳过",
                            p.shot_idx, start_ms, end_ms)
            continue

        clip_path = clips_dir / f"shot_{p.shot_idx:02d}.mp4"
        thumb_path = clips_dir / f"shot_{p.shot_idx:02d}.jpg"

        try:
            _ffmpeg_cut(video_path, clip_path,
                        start_ms=start_ms, end_ms=end_ms,
                        ffmpeg_binary=ffmpeg_binary)
        except Exception as exc:
            _logger.warning("[V4] shot %d 切片失败: %s", p.shot_idx, exc)
            continue

        thumb: Path | None = None
        try:
            mid_ms = (start_ms + end_ms) // 2
            probe.extract_keyframe(video_path, mid_ms, thumb_path)
            thumb = thumb_path
        except Exception as exc:
            _logger.warning("[V4] shot %d 缩略图抽取失败: %s", p.shot_idx, exc)

        asr_dialogue = _slice_narration(asr_segments, start_ms, end_ms)

        shots.append(ProcessV4Shot(
            plan=p,
            clip_path=clip_path,
            thumbnail_path=thumb,
            asr_dialogue=asr_dialogue,
        ))

    if progress_cb:
        progress_cb("anchor_frames", 0.92)

    # anchor 帧：每个 protagonist / supporting / scene / prop 抽一张
    anchor_dir = out_dir / "anchors"
    anchor_dir.mkdir(parents=True, exist_ok=True)
    reference_frames: list[V4ReferenceFrame] = []
    reference_frames.extend(_extract_anchor_frames(
        video_path,
        kind="protagonist",
        entities=[(p.id, p.name, p.visual_anchor_ts) for p in story.protagonists],
        anchor_dir=anchor_dir,
        probe=probe,
    ))
    reference_frames.extend(_extract_anchor_frames(
        video_path,
        kind="supporting",
        entities=[(p.id, p.name, p.visual_anchor_ts) for p in story.supporting_cast],
        anchor_dir=anchor_dir,
        probe=probe,
    ))
    reference_frames.extend(_extract_anchor_frames(
        video_path,
        kind="scene_recurring",
        entities=[(s.id, s.name, s.visual_anchor_ts) for s in story.recurring_scenes],
        anchor_dir=anchor_dir,
        probe=probe,
    ))
    reference_frames.extend(_extract_anchor_frames(
        video_path,
        kind="scene_oneshot",
        entities=[(s.id, s.name, s.visual_anchor_ts) for s in story.oneshot_scenes],
        anchor_dir=anchor_dir,
        probe=probe,
    ))
    reference_frames.extend(_extract_anchor_frames(
        video_path,
        kind="prop",
        entities=[(p.id, p.name, p.visual_anchor_ts) for p in story.key_props],
        anchor_dir=anchor_dir,
        probe=probe,
    ))

    if progress_cb:
        progress_cb("done", 1.0)

    _logger.info(
        "[V4] 编排完成: shots=%d ref_frames=%d bgm=%s asr_chars=%d",
        len(shots), len(reference_frames),
        "yes" if bgm_path else "no", len(asr_full_text),
    )

    return ProcessV4Result(
        story=story,
        shots=shots,
        reference_frames=reference_frames,
        bgm_path=bgm_path,
        asr_full_text=asr_full_text,
    )


# ── helpers ───────────────────────────────────────────────────────────


# Gemini File API inline blob 上限 18MB；超过就要走 resumable upload + ACTIVE
# 轮询，单段大视频上传可能 5-10 分钟。我们把阈值定在 15MB 给点余量，避免
# 压缩后刚好踩边界（ffmpeg 输出 ±5% 浮动）触发 File API 慢路径。
_GEMINI_INLINE_TARGET_MB = 15.0
# 480p 短边足以让 VLM 识别"动作 + 表情 + 镜头语言"，再低就丢字幕字了
_GEMINI_VIDEO_HEIGHT = 480
# 1 Mbps + 96 kbps audio：90s 视频 ~12MB，180s ~25MB（180s+ 要再降码率，
# 但当前 V4 PoC 实测目标场景都在 60-180s 范围，1Mbps 是甜点）
_GEMINI_VIDEO_BITRATE = "1000k"
_GEMINI_AUDIO_BITRATE = "96k"


def _prepare_video_for_gemini(
    video_path: Path,
    *,
    out_dir: Path,
    ffmpeg_binary: str,
) -> Path:
    """如果源视频 ≤ 15MB 直接返回 video_path（走 Gemini inline blob 快路径）；
    否则用 ffmpeg 转码到 480p / 1Mbps 落到 ``out_dir/gemini_input.mp4`` 走
    inline 路径。

    转码参数选择理由见 _GEMINI_* 常量上面的注释。Stage A/B/ASR/BGM 用返回
    路径，Stage C 切片仍用原 ``video_path`` 保留高质量给 Seedance 全能参考。

    转码失败时静默退回原 video_path —— 上传慢比整体失败强，调用方上层会自然
    走 File API 慢路径完成 V4。
    """
    try:
        size_mb = video_path.stat().st_size / 1024 / 1024
    except OSError:
        return video_path  # 探测不了大小就不动，让上层自己决定

    if size_mb <= _GEMINI_INLINE_TARGET_MB:
        _logger.info(
            "[V4/prepare] 源视频 %.1fMB ≤ %dMB，跳过预压缩走 inline 路径",
            size_mb, int(_GEMINI_INLINE_TARGET_MB),
        )
        return video_path

    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "gemini_input.mp4"
    if out_path.is_file():
        # 已经压过（重试场景）→ 复用，省 30s
        _logger.info("[V4/prepare] 复用现有压缩版 %s", out_path.name)
        return out_path

    cmd = [
        ffmpeg_binary,
        "-y",
        "-i", str(video_path),
        # 缩放：保持纵横比，短边到 480；scale 表达式用 -2 让宽度自动适配偶数像素
        "-vf", f"scale=-2:{_GEMINI_VIDEO_HEIGHT}",
        "-c:v", "libx264", "-b:v", _GEMINI_VIDEO_BITRATE,
        "-preset", "veryfast",     # encode 时间 vs 文件大小折衷 — veryfast 让 1min 视频压在 ~15s 内
        "-c:a", "aac", "-b:a", _GEMINI_AUDIO_BITRATE,
        "-movflags", "+faststart", # mp4 元数据前置，Gemini 读完全文件前能开始解析
        "-loglevel", "error",
        str(out_path),
    ]
    _logger.info(
        "[V4/prepare] 开始压缩 %s (%.1fMB) → 480p/1Mbps",
        video_path.name, size_mb,
    )
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=600)
    except subprocess.TimeoutExpired:
        _logger.warning("[V4/prepare] 压缩超时（10min），退回原视频走 File API")
        return video_path
    if proc.returncode != 0:
        _logger.warning(
            "[V4/prepare] ffmpeg 失败 (exit %d): %s — 退回原视频走 File API",
            proc.returncode, proc.stderr.strip()[:200],
        )
        return video_path
    if not out_path.is_file():
        _logger.warning("[V4/prepare] ffmpeg 返回 0 但输出文件不存在 — 退回原视频")
        return video_path

    new_size_mb = out_path.stat().st_size / 1024 / 1024
    # 极端情况：源视频码率比 1Mbps 还低（已经是低码率素材），压缩后反而更大
    # → 用原视频。
    if new_size_mb >= size_mb:
        _logger.info(
            "[V4/prepare] 压缩后 %.1fMB ≥ 源 %.1fMB（源已低码率），退回原视频",
            new_size_mb, size_mb,
        )
        try:
            out_path.unlink()
        except OSError:
            pass
        return video_path

    return out_path


def _ffmpeg_cut(
    video_path: Path,
    out_path: Path,
    *,
    start_ms: int,
    end_ms: int,
    ffmpeg_binary: str,
) -> None:
    """``ffmpeg -ss ... -i ... -t ... -c copy out.mp4``。

    跟 V3 ``clip_extract._cut_clip`` 同一形状 —— ``-ss`` 在 ``-i`` 之前是
    "输入级 seek"，对 ``-c copy`` 友好（跳到最近关键帧）。``-c copy`` 不
    重编码所以快，代价是切点可能比预期偏 0.1-0.5s 到最近 keyframe，对
    Seedance 全能参考完全够用。
    """
    duration_s = (end_ms - start_ms) / 1000.0
    if duration_s <= 0:
        raise RuntimeError(f"non-positive duration: {duration_s}s")
    cmd = [
        ffmpeg_binary,
        "-y",
        "-ss", f"{start_ms / 1000.0:.3f}",
        "-i", str(video_path),
        "-t", f"{duration_s:.3f}",
        "-c", "copy",
        "-avoid_negative_ts", "make_zero",
        "-loglevel", "error",
        str(out_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(
            f"ffmpeg cut failed (exit {proc.returncode}): {proc.stderr.strip()[:200]}"
        )
    if not out_path.is_file():
        raise RuntimeError(f"ffmpeg ran OK but output missing: {out_path}")


def _extract_anchor_frames(
    video_path: Path,
    *,
    kind: str,
    entities: list[tuple[str, str, float]],
    anchor_dir: Path,
    probe: "VideoProbeService",
) -> list[V4ReferenceFrame]:
    """对每个 entity 在 visual_anchor_ts 处抽一帧，失败 frame_path=None 不阻断。"""
    frames: list[V4ReferenceFrame] = []
    for entity_id, name, ts_sec in entities:
        if not entity_id:
            continue
        safe_name = entity_id.replace("/", "_")
        frame_path = anchor_dir / f"{kind}_{safe_name}.jpg"
        try:
            anchor_ms = max(0, int(ts_sec * 1000))
            probe.extract_keyframe(video_path, anchor_ms, frame_path)
            frames.append(V4ReferenceFrame(
                entity_kind=kind, entity_id=entity_id, entity_name=name,
                frame_path=frame_path,
            ))
        except Exception as exc:
            _logger.warning(
                "[V4] anchor 帧抽取失败 kind=%s id=%s ts=%.2fs: %s",
                kind, entity_id, ts_sec, exc,
            )
            frames.append(V4ReferenceFrame(
                entity_kind=kind, entity_id=entity_id, entity_name=name,
                frame_path=None,
            ))
    return frames


def _run_asr_or_skip(
    video_path: Path,
    *,
    multilang_asr: "MultilangAsrService",
    audio_extractor: Callable[[Path, Path], Path],
    out_dir: Path,
) -> tuple[str, list[tuple[int, int, str]]]:
    """全片 ASR。失败返回 ``("", [])`` 不阻断。返回
    ``(full_text, [(start_ms, end_ms, text), ...])``。跟 V3 ``_run_asr_or_skip``
    同实现，复用 subtitle 模块的 transcribe_chunked。"""
    audio_dir = out_dir / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    audio_path = audio_dir / f"{video_path.stem}.m4a"
    try:
        audio_extractor(video_path, audio_path)
    except Exception as exc:
        _logger.warning("[V4] audio extract 失败，跳过 ASR: %s", exc)
        return "", []
    try:
        from services.subtitle_service.audio_chunking import transcribe_chunked
        asr_result = transcribe_chunked(audio_path, asr=multilang_asr)
    except Exception as exc:
        _logger.warning("[V4] ASR 失败: %s", exc)
        return "", []
    segments = [
        (s.start_ms, s.end_ms, s.text.strip())
        for s in asr_result.segments
        if s.text.strip()
    ]
    full_text = "\n".join(f"[{s[0] // 1000}s] {s[2]}" for s in segments)
    return full_text, segments


def _extract_bgm_or_none(
    video_path: Path,
    *,
    audio_separator: "AudioSeparationService | None",
    out_dir: Path,
) -> Path | None:
    """BGM 分离失败不阻断，返回 None 调用方判断。"""
    if audio_separator is None:
        return None
    bgm_dir = out_dir / "bgm"
    bgm_dir.mkdir(parents=True, exist_ok=True)
    try:
        result = audio_separator.separate(video_path)
        return Path(result.instrumental_path)
    except Exception as exc:
        _logger.warning("[V4] BGM 分离失败: %s", exc)
        return None


def _slice_narration(
    segments: list[tuple[int, int, str]],
    start_ms: int,
    end_ms: int,
) -> str:
    """切 ASR segments 在 [start_ms, end_ms] 时间窗内的文本。≥30% 重叠就算入。
    跟 V3 同实现。"""
    if not segments:
        return ""
    parts: list[str] = []
    for s_start, s_end, s_text in segments:
        seg_dur = max(1, s_end - s_start)
        overlap_start = max(s_start, start_ms)
        overlap_end = min(s_end, end_ms)
        overlap = max(0, overlap_end - overlap_start)
        if overlap / seg_dur >= 0.3:
            parts.append(s_text)
    return "\n".join(parts)


__all__ = [
    "process_reference_video_v4",
    "ProcessV4Result",
    "ProcessV4Shot",
    "V4ReferenceFrame",
]
