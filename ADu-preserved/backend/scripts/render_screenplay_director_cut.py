#!/usr/bin/env python3
"""Render a screenplay director-cut EDL into one reviewable MP4 + SRT.

The app timeline remains the editable source of truth. This script is the
headless export verifier: it resolves the exact selected ShotCards, enforces
real media duration/audio constraints, normalizes every clip to a 16:9 1080p
hard-cut master, evens dialogue loudness, and burns platform-safe subtitles.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from PIL import Image, ImageDraw, ImageFont


@dataclass(frozen=True)
class Segment:
    order: int
    shot_id: str
    path: Path
    duration: float
    dialogue: str
    start: float


@dataclass(frozen=True)
class Cue:
    text: str
    start: float
    end: float


@dataclass(frozen=True)
class BgmCue:
    path: Path
    start: float
    end: float
    source_offset: float
    volume: float
    fade_in: float
    fade_out: float
    loop: bool


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="导出短剧导演粗剪 MP4 + SRT")
    parser.add_argument("--snapshot", type=Path, required=True)
    parser.add_argument("--project", required=True)
    parser.add_argument("--edl", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    parser.add_argument("--font", type=Path, default=Path("/System/Library/Fonts/Hiragino Sans GB.ttc"))
    parser.add_argument(
        "--dialogue-mix-output",
        type=Path,
        help="把入选镜头原声按 EDL 拼成一条 WAV，供标准人声分离服务整片处理",
    )
    parser.add_argument(
        "--dialogue-only",
        action="store_true",
        help="只生成 --dialogue-mix-output，不渲染视频",
    )
    parser.add_argument(
        "--bgm-mix-output",
        type=Path,
        help="按 EDL audioPlan.timelineCues 预混一条等长 BGM WAV，供可编辑时间线落轨",
    )
    parser.add_argument(
        "--clean-dialogue",
        type=Path,
        help="已用 AudioSeparationService 提取的整片 vocals WAV；提供后不再混入源素材配乐",
    )
    parser.add_argument("--dry-run", action="store_true")
    return parser.parse_args()


def _local_path(card: dict[str, Any]) -> Path:
    raw = card.get("videoPath")
    if isinstance(raw, str) and raw:
        return Path(raw)
    url = card.get("videoUrl")
    if not isinstance(url, str) or not url.startswith("file:"):
        raise ValueError(f"镜头 {card.get('id')} 没有本地视频路径")
    return Path(unquote(urlparse(url).path))


def _is_selected_take_stale(card: dict[str, Any]) -> bool:
    """Whether the selected generated take predates the latest prompt edit."""
    history = card.get("videoHistory")
    if not isinstance(history, list) or not history:
        return False
    selected_index = card.get("selectedVideoIndex")
    if not isinstance(selected_index, int) or selected_index < 0:
        selected_index = len(history) - 1
    if selected_index >= len(history) or not isinstance(history[selected_index], dict):
        return False
    created_at = history[selected_index].get("createdAt")
    prompt_updated_at = card.get("promptUpdatedAt")
    return (
        isinstance(created_at, (int, float))
        and isinstance(prompt_updated_at, (int, float))
        and prompt_updated_at > created_at
    )


def _load_segments(
    snapshot_path: Path,
    project_id: str,
    edl_path: Path,
) -> tuple[list[Segment], str, list[BgmCue]]:
    projects = json.loads(snapshot_path.read_text(encoding="utf-8"))
    edl = json.loads(edl_path.read_text(encoding="utf-8"))
    project = next((item for item in projects if item.get("id") == project_id), None)
    if project is None:
        raise ValueError(f"快照中找不到工程 {project_id}")
    if edl.get("projectId") not in (None, project_id):
        raise ValueError(f"EDL 属于 {edl.get('projectId')}，不是 {project_id}")
    cards = {
        card.get("id"): card
        for card in project.get("popcut", {}).get("shotCards", [])
        if isinstance(card, dict)
    }
    items = edl.get("items")
    if not isinstance(items, list) or not items:
        raise ValueError("EDL items 不能为空")

    seen: set[str] = set()
    cursor = 0.0
    segments: list[Segment] = []
    for item in items:
        shot_id = item.get("shot_id")
        if not isinstance(shot_id, str) or shot_id in seen:
            raise ValueError(f"EDL shot_id 缺失或重复: {shot_id}")
        seen.add(shot_id)
        card = cards.get(shot_id)
        if card is None:
            raise ValueError(f"工程中找不到镜头 {shot_id}")
        if card.get("videoStatus") != "done":
            raise ValueError(f"第 {int(card.get('order', -1)) + 1} 镜未完成")
        if _is_selected_take_stale(card) and item.get("accept_stale_take") is not True:
            raise ValueError(
                f"第 {int(card.get('order', -1)) + 1} 镜的选中视频早于最新提示词；"
                "请重生成或在导演审片后显式设置 accept_stale_take=true"
            )
        duration = float(item.get("duration", card.get("durationSec", 0)))
        if duration < 0.5:
            raise ValueError(f"镜头 {shot_id} 使用时长不能小于 0.5 秒")
        segments.append(Segment(
            order=int(card.get("order", item.get("order", -1))),
            shot_id=shot_id,
            path=_local_path(card),
            duration=duration,
            dialogue=str(card.get("dialogue") or "").strip(),
            start=cursor,
        ))
        cursor += duration
    bgm_cues: list[BgmCue] = []
    audio_plan = edl.get("audioPlan")
    raw_cues = audio_plan.get("timelineCues", []) if isinstance(audio_plan, dict) else []
    if not isinstance(raw_cues, list):
        raise ValueError("audioPlan.timelineCues 必须是数组")
    total_duration = cursor
    for index, raw in enumerate(raw_cues):
        if not isinstance(raw, dict):
            raise ValueError(f"第 {index + 1} 条 BGM cue 不是对象")
        path = Path(str(raw.get("path") or ""))
        start = float(raw.get("start", 0))
        end = float(raw.get("end", total_duration))
        if not path.is_file():
            raise FileNotFoundError(f"第 {index + 1} 条 BGM 不存在: {path}")
        if start < 0 or end <= start or end > total_duration + 0.01:
            raise ValueError(f"第 {index + 1} 条 BGM 时段非法: {start}-{end}")
        bgm_cues.append(BgmCue(
            path=path,
            start=start,
            end=end,
            source_offset=max(0.0, float(raw.get("sourceOffset", 0))),
            volume=max(0.0, min(1.0, float(raw.get("volume", 0.16)))),
            fade_in=max(0.0, float(raw.get("fadeIn", 0.8))),
            fade_out=max(0.0, float(raw.get("fadeOut", 0.8))),
            loop=bool(raw.get("loop", False)),
        ))
    return segments, str(edl.get("name") or project.get("name") or "导演粗剪"), bgm_cues


def _probe(path: Path, ffprobe: str) -> tuple[float, bool]:
    proc = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", str(path)],
        check=True,
        capture_output=True,
        text=True,
    )
    payload = json.loads(proc.stdout)
    duration = float(payload.get("format", {}).get("duration", 0))
    has_audio = any(stream.get("codec_type") == "audio" for stream in payload.get("streams", []))
    return duration, has_audio


def _caption_chunks(text: str, max_chars: int = 22) -> list[str]:
    text = text.strip().replace("?", "？").replace("!", "！").replace(",", "，")
    # 分镜台词里的空格常来自 ASR/旧 SRT 断句（例：“拿好 明天记得…”）。
    # 汉字之间的空格应成为可读停顿，不能在烧录字幕时直接粘成一句；英文空格保留。
    text = re.sub(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])", "，", text)
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"，{2,}", "，", text).strip("，")
    if len(text) <= max_chars:
        return [text]
    tokens = re.findall(r"[^，。！？；]+[，。！？；]?", text)
    chunks: list[str] = []
    current = ""
    for token in tokens:
        if current and len(current) + len(token) > max_chars:
            chunks.append(current.rstrip("，；"))
            current = token.lstrip("，；")
        else:
            current += token
        while len(current) > max_chars:
            chunks.append(current[:max_chars].rstrip("，；"))
            current = current[max_chars:].lstrip("，；")
    if current:
        chunks.append(current)
    # 固定宽度兜底可能把末尾 1–3 个字单独甩成一条极短字幕。允许上一条
    # 轻微超过 max_chars，把孤字并回去，避免 0.x 秒闪屏。
    while len(chunks) > 1:
        tail_len = len(re.sub(r"[，。！？；\s]", "", chunks[-1]))
        merged = chunks[-2].rstrip("，；") + chunks[-1].lstrip("，；")
        if tail_len >= 4 or len(merged) > max_chars + 4:
            break
        chunks[-2:] = [merged]
    # 一条字幕在完整问句/感叹句后只多挂 1–3 个字时（“你就是清清吧？走”），
    # 这些字通常是下一句的起始动作，应移到下一条，避免语义断在错误一侧。
    for index in range(len(chunks) - 1):
        match = re.match(r"^(.*[。！？])([^，。！？；]{1,3})$", chunks[index])
        if match is None:
            continue
        prefix, carry = match.groups()
        chunks[index] = prefix
        chunks[index + 1] = f"{carry.rstrip('，；')}，{chunks[index + 1].lstrip('，；')}"
    return [chunk for chunk in chunks if chunk]


def _build_cues(segments: list[Segment]) -> list[Cue]:
    cues: list[Cue] = []
    for segment in segments:
        if not segment.dialogue:
            continue
        pad = min(0.25, segment.duration * 0.08)
        start = segment.start + pad
        end = segment.start + segment.duration - pad
        chunks = _caption_chunks(segment.dialogue)
        weights = [max(1, len(re.sub(r"[，。！？；]", "", chunk))) for chunk in chunks]
        weight_sum = sum(weights)
        cursor = start
        for index, (chunk, weight) in enumerate(zip(chunks, weights, strict=True)):
            chunk_end = end if index == len(chunks) - 1 else cursor + (end - start) * weight / weight_sum
            cues.append(Cue(chunk, cursor, chunk_end))
            cursor = chunk_end
    return cues


def _srt_time(seconds: float) -> str:
    millis = max(0, round(seconds * 1000))
    hours, millis = divmod(millis, 3_600_000)
    minutes, millis = divmod(millis, 60_000)
    secs, millis = divmod(millis, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def _write_srt(path: Path, cues: list[Cue]) -> None:
    blocks = [
        f"{index}\n{_srt_time(cue.start)} --> {_srt_time(cue.end)}\n{cue.text}"
        for index, cue in enumerate(cues, start=1)
    ]
    path.write_text("\n\n".join(blocks) + "\n", encoding="utf-8")


def _write_caption_card(path: Path, text: str, font_path: Path) -> None:
    width, height = 1700, 132
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(font_path), 50)
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=2)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]
    left = max(20, (width - text_width) // 2 - 28)
    right = min(width - 20, (width + text_width) // 2 + 28)
    top = max(8, (height - text_height) // 2 - 16)
    bottom = min(height - 8, (height + text_height) // 2 + 16)
    draw.rounded_rectangle((left, top, right, bottom), radius=18, fill=(0, 0, 0, 158))
    draw.text(
        ((width - text_width) / 2, (height - text_height) / 2 - bbox[1]),
        text,
        font=font,
        fill=(255, 255, 255, 255),
        stroke_width=2,
        stroke_fill=(0, 0, 0, 230),
    )
    image.save(path)


def _write_dialogue_mix(ffmpeg: str, segments: list[Segment], output: Path) -> None:
    """按 EDL 拼源原声，整片只跑一次 HT-Demucs，避免逐镜重复加载模型。"""
    output.parent.mkdir(parents=True, exist_ok=True)
    command = [ffmpeg, "-y", "-hide_banner"]
    for segment in segments:
        command.extend(["-i", str(segment.path)])
    filters: list[str] = []
    inputs: list[str] = []
    for index, segment in enumerate(segments):
        duration = f"{segment.duration:.3f}"
        filters.append(
            f"[{index}:a]atrim=duration={duration},asetpts=PTS-STARTPTS,"
            f"aresample=44100,apad=whole_dur={duration},atrim=duration={duration}[a{index}]"
        )
        inputs.append(f"[a{index}]")
    filters.append(f"{''.join(inputs)}concat=n={len(segments)}:v=0:a=1[dialogue_mix]")
    command.extend([
        "-filter_complex", ";".join(filters),
        "-map", "[dialogue_mix]", "-c:a", "pcm_s16le", "-ar", "44100", "-ac", "2",
        str(output),
    ])
    subprocess.run(command, check=True)


def _write_bgm_mix(ffmpeg: str, cues: list[BgmCue], total_duration: float, output: Path) -> None:
    if not cues:
        raise ValueError("EDL 没有 audioPlan.timelineCues，无法预混 BGM")
    output.parent.mkdir(parents=True, exist_ok=True)
    command = [ffmpeg, "-y", "-hide_banner"]
    for cue in cues:
        if cue.loop:
            command.extend(["-stream_loop", "-1"])
        command.extend(["-i", str(cue.path)])
    filters: list[str] = []
    labels: list[str] = []
    for index, cue in enumerate(cues):
        duration = cue.end - cue.start
        fade_out_start = max(0.0, duration - min(cue.fade_out, duration / 2))
        delay_ms = round(cue.start * 1000)
        label = f"bgm{index}"
        filters.append(
            f"[{index}:a]atrim=start={cue.source_offset:.3f}:duration={duration:.3f},"
            "asetpts=PTS-STARTPTS,aresample=48000,"
            f"volume={cue.volume:.4f},afade=t=in:st=0:d={min(cue.fade_in, duration / 2):.3f},"
            f"afade=t=out:st={fade_out_start:.3f}:d={min(cue.fade_out, duration / 2):.3f},"
            f"adelay={delay_ms}|{delay_ms},apad=whole_dur={total_duration:.3f},"
            f"atrim=duration={total_duration:.3f}[{label}]"
        )
        labels.append(f"[{label}]")
    filters.append(
        f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,"
        f"atrim=duration={total_duration:.3f}[bgm_mix]"
    )
    command.extend([
        "-filter_complex", ";".join(filters), "-map", "[bgm_mix]",
        "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(output),
    ])
    subprocess.run(command, check=True)


def _ffmpeg_command(
    ffmpeg: str,
    segments: list[Segment],
    cues: list[Cue],
    cards: list[Path],
    output: Path,
    title: str,
    clean_dialogue: Path | None,
    bgm_cues: list[BgmCue],
) -> list[str]:
    command = [ffmpeg, "-y", "-hide_banner"]
    for segment in segments:
        command.extend(["-i", str(segment.path)])
    for card in cards:
        command.extend(["-loop", "1", "-framerate", "30", "-i", str(card)])
    clean_dialogue_index: int | None = None
    if clean_dialogue is not None:
        clean_dialogue_index = len(segments) + len(cards)
        command.extend(["-i", str(clean_dialogue)])
    bgm_input_indexes: list[int] = []
    next_input_index = len(segments) + len(cards) + (1 if clean_dialogue is not None else 0)
    for cue in bgm_cues:
        if cue.loop:
            command.extend(["-stream_loop", "-1"])
        command.extend(["-i", str(cue.path)])
        bgm_input_indexes.append(next_input_index)
        next_input_index += 1

    filters: list[str] = []
    video_inputs: list[str] = []
    audio_inputs: list[str] = []
    for index, segment in enumerate(segments):
        duration = f"{segment.duration:.3f}"
        fade_out = f"{max(0, segment.duration - 0.05):.3f}"
        filters.append(
            f"[{index}:v]trim=duration={duration},setpts=PTS-STARTPTS,settb=AVTB,"
            "scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,"
            "pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p"
            f"[v{index}]"
        )
        video_inputs.append(f"[v{index}]")
        if clean_dialogue is None:
            filters.append(
                f"[{index}:a]atrim=duration={duration},asetpts=PTS-STARTPTS,"
                f"afade=t=in:st=0:d=0.03,afade=t=out:st={fade_out}:d=0.05,"
                "aresample=48000,"
                f"apad=whole_dur={duration},atrim=duration={duration}[a{index}]"
            )
            audio_inputs.append(f"[a{index}]")
    filters.append(f"{''.join(video_inputs)}concat=n={len(segments)}:v=1:a=0[vbase]")

    total_duration = sum(segment.duration for segment in segments)
    if clean_dialogue_index is None:
        filters.append(f"{''.join(audio_inputs)}concat=n={len(segments)}:v=0:a=1[dialogue]")
    else:
        filters.append(
            f"[{clean_dialogue_index}:a]atrim=duration={total_duration:.3f},asetpts=PTS-STARTPTS,"
            "volume=0.70,highpass=f=70,lowpass=f=15000,"
            "acompressor=threshold=0.08:ratio=2.5:attack=10:release=120,"
            "aresample=48000[dialogue]"
        )

    video_label = "vbase"
    image_offset = len(segments)
    for index, cue in enumerate(cues):
        output_label = f"vsub{index}"
        filters.append(
            f"[{video_label}][{image_offset + index}:v]"
            f"overlay=(W-w)/2:H-h-76:enable='between(t,{cue.start:.3f},{cue.end:.3f})':"
            f"eof_action=pass:shortest=1[{output_label}]"
        )
        video_label = output_label
    if bgm_cues:
        bgm_labels: list[str] = []
        for index, (cue, input_index) in enumerate(zip(bgm_cues, bgm_input_indexes, strict=True)):
            cue_duration = cue.end - cue.start
            fade_out_start = max(0.0, cue_duration - min(cue.fade_out, cue_duration / 2))
            delay_ms = round(cue.start * 1000)
            label = f"bgm{index}"
            filters.append(
                f"[{input_index}:a]atrim=start={cue.source_offset:.3f}:duration={cue_duration:.3f},"
                "asetpts=PTS-STARTPTS,aresample=48000,"
                f"volume={cue.volume:.4f},afade=t=in:st=0:d={min(cue.fade_in, cue_duration / 2):.3f},"
                f"afade=t=out:st={fade_out_start:.3f}:d={min(cue.fade_out, cue_duration / 2):.3f},"
                f"adelay={delay_ms}|{delay_ms},apad=whole_dur={total_duration:.3f},"
                f"atrim=duration={total_duration:.3f}[{label}]"
            )
            bgm_labels.append(f"[{label}]")
        filters.append(
            f"{''.join(bgm_labels)}amix=inputs={len(bgm_labels)}:normalize=0:duration=longest[bgmall]"
        )
        filters.append("[dialogue]asplit=2[dialogue_sc][dialogue_out]")
        filters.append(
            "[bgmall][dialogue_sc]sidechaincompress=threshold=0.018:ratio=8:attack=12:release=320:makeup=1[bgm_duck]"
        )
        filters.append("[dialogue_out][bgm_duck]amix=inputs=2:normalize=0:duration=longest[premaster]")
    else:
        filters.append("[dialogue]anull[premaster]")
    # Final mobile mix: stable dialogue, restrained dynamics and AAC-safe peak.
    filters.append(
        "[premaster]loudnorm=I=-15:LRA=9:TP=-1.5,"
        "alimiter=limit=0.794:attack=5:release=50:level=false[aout]"
    )
    command.extend([
        "-filter_complex", ";".join(filters),
        "-map", f"[{video_label}]", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "18",
        "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-t", f"{total_duration:.3f}",
        "-metadata", f"title={title}",
        "-stats_period", "5", str(output),
    ])
    return command


def main() -> int:
    args = _parse_args()
    segments, title, bgm_cues = _load_segments(args.snapshot, args.project, args.edl)
    total_duration = sum(segment.duration for segment in segments)

    for segment in segments:
        if not segment.path.is_file():
            raise FileNotFoundError(segment.path)
        source_duration, has_audio = _probe(segment.path, args.ffprobe)
        if source_duration + 0.03 < segment.duration:
            raise ValueError(
                f"第 {segment.order + 1} 镜素材仅 {source_duration:.3f}s，EDL 请求 {segment.duration:.3f}s"
            )
        if not has_audio:
            raise ValueError(f"第 {segment.order + 1} 镜没有音轨")

    if args.clean_dialogue is not None and not args.clean_dialogue.is_file():
        raise FileNotFoundError(f"clean dialogue 不存在: {args.clean_dialogue}")
    if args.dialogue_only and args.dialogue_mix_output is None and args.bgm_mix_output is None:
        raise ValueError("--dialogue-only 必须提供 --dialogue-mix-output 或 --bgm-mix-output")
    if args.dialogue_mix_output is not None and not args.dry_run:
        print(f"dialogue_mix={args.dialogue_mix_output}")
        _write_dialogue_mix(args.ffmpeg, segments, args.dialogue_mix_output)
    if args.bgm_mix_output is not None and not args.dry_run:
        print(f"bgm_mix={args.bgm_mix_output}")
        _write_bgm_mix(args.ffmpeg, bgm_cues, total_duration, args.bgm_mix_output)
    if args.dialogue_only:
        return 0

    cues = _build_cues(segments)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    srt_path = args.output.with_suffix(".srt")
    _write_srt(srt_path, cues)
    print(json.dumps({
        "status": "validated",
        "shots": len(segments),
        "duration": total_duration,
        "subtitles": len(cues),
        "srt": str(srt_path),
    }, ensure_ascii=False))
    if args.dry_run:
        return 0

    if not args.font.is_file():
        raise FileNotFoundError(f"字幕字体不存在: {args.font}")
    with tempfile.TemporaryDirectory(prefix="adudir-director-cut-") as tmp:
        temp_dir = Path(tmp)
        cards: list[Path] = []
        for index, cue in enumerate(cues):
            card_path = temp_dir / f"subtitle-{index:03d}.png"
            _write_caption_card(card_path, cue.text, args.font)
            cards.append(card_path)
        command = _ffmpeg_command(
            args.ffmpeg,
            segments,
            cues,
            cards,
            args.output,
            title,
            args.clean_dialogue,
            bgm_cues,
        )
        print(f"rendering={args.output}")
        subprocess.run(command, check=True)

    print(json.dumps({
        "status": "complete",
        "output": str(args.output),
        "srt": str(srt_path),
        "shots": len(segments),
        "duration": total_duration,
        "subtitles": len(cues),
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
