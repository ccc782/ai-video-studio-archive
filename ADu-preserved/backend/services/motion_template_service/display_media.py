"""Materialize explicit display edits from sealed inputs, before official sampling."""
from __future__ import annotations

from fractions import Fraction
import json
import math
from pathlib import Path
import threading
from typing import Any

from motion.build import file_sha256
from motion.media_edit import crop_geometry, validate_edit
from motion.timebase import source_clock_duration_ms
from .process import run_command


def prepare_display_video(source: Path, destination: Path, settings: dict[str, Any], *,
                          ffmpeg: Path, ffprobe: Path, env: dict[str, str], cancel: threading.Event) -> dict[str, Any]:
    """Return exactly the selected 60fps interval, without audio, loops or padding."""
    def probe(path: Path, name: str, *, count: bool = False) -> dict[str, Any]:
        log = destination.parent / (name + ".log")
        structured = destination.parent / (name + ".json")
        argv = [str(ffprobe), "-v", "error", "-show_streams", "-show_format", "-of", "json"]
        if count:
            argv.append("-count_frames")
        run_command([*argv, str(path)], cwd=destination.parent, env=env, cancel_event=cancel,
                    log_path=log, stdout_path=structured)
        return json.loads(structured.read_text())
    metadata = probe(source, destination.stem + "-source")
    video = next((s for s in metadata.get("streams", []) if s.get("codec_type") == "video"), None)
    if not video:
        raise ValueError("展示素材没有视频轨")
    duration = float(video.get("duration") or metadata.get("format", {}).get("duration") or 0)
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("展示视频时长无效")
    edit = validate_edit(settings, source_clock_duration_ms(duration))
    count = edit["source_end_frame"] - edit["source_start_frame"]
    width, height = int(video.get("width", 0)), int(video.get("height", 0))
    rotation = next((int(round(float(row["rotation"]))) % 360 for row in video.get("side_data_list", []) if "rotation" in row),
                    int(float(video.get("tags", {}).get("rotate", 0))) % 360)
    if rotation in (90, 270):
        width, height = height, width
    filters = ["setpts=PTS-STARTPTS", "fps=60:start_time=0",
               f"trim=start_frame={edit['source_start_frame']}:end_frame={edit['source_end_frame']}", "setpts=PTS-STARTPTS"]
    geometry = crop_geometry(width, height, edit["crop"]) if edit.get("crop") else None
    if geometry:
        filters.append(f"crop={geometry['width']}:{geometry['height']}:{geometry['x']}:{geometry['y']}")
    # Odd source dimensions are made codec-compatible, without aspect-changing
    # rescale. No tpad/apad/loop may extend the user-selected interval.
    filters.append("scale=ceil(iw/2)*2:ceil(ih/2)*2")
    run_command([str(ffmpeg), "-n", "-v", "error", "-i", str(source), "-map", "0:v:0", "-an",
                 "-vf", ",".join(filters), "-frames:v", str(count), "-c:v", "libx264", "-crf", "18",
                 "-pix_fmt", "yuv420p", "-r", "60", "-metadata:s:v:0", "rotate=0", str(destination)],
                cwd=destination.parent, env=env, cancel_event=cancel, log_path=destination.with_suffix(".log"))
    output = probe(destination, destination.stem + "-prepared", count=True)
    empty_stream: dict[str, Any] = {}
    stream: dict[str, Any] = next((s for s in output.get("streams", []) if s.get("codec_type") == "video"), empty_stream)
    decoded_frames = int(stream.get("nb_read_frames", 0))
    if decoded_frames != count:
        raise ValueError(f"展示选段要求 {count} 帧，实际只解码出 {decoded_frames} 帧。"
                         "文件头时长可能包含不可解码的尾部；请核对原片并缩短选段终点，不会自动补帧或循环。")
    if (Fraction(stream.get("avg_frame_rate", "0/1")) != 60
            or any(s.get("codec_type") == "audio" for s in output.get("streams", []))
            or abs(float(stream.get("duration", 0)) - count / 60) > 1e-5):
        raise ValueError("展示片段制备未通过帧数、时长或静音检查")
    return {"source_sha256": file_sha256(source), "prepared_sha256": file_sha256(destination), "settings": edit,
            "source_dimensions": [width, height], "crop_pixels": geometry,
            "prepared_dimensions": [stream["width"], stream["height"]], "frames": count, "fps": 60, "audio_included": False}
