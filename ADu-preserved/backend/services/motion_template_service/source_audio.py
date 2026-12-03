"""Explicit evidence audio on compiled video clocks; no per-group mastering."""
from __future__ import annotations

import json
import math
from pathlib import Path
import threading
from typing import Any, cast

from motion.build import file_sha256
from motion.media_edit import validate_binding
from .process import run_command

SAMPLE_RATE = 48000


def source_audio_plan(groups: list[dict[str, Any]], macro_plan: dict[str, Any],
                      assets: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    if macro_plan.get("fps") != 60:
        raise ValueError("展示原声需要当前模板的 60fps 输出时钟")
    scenes = {scene["id"]: scene for scene in macro_plan["scenes"]}
    result: list[dict[str, Any]] = []
    for group in groups:
        for slot_id, value in group.get("slots", {}).items():
            if not isinstance(value, dict):
                continue
            value = cast(dict[str, Any], value)
            if not value.get("original_audio_enabled"):
                continue
            asset = assets.get(str(value.get("asset_id", "")))
            if not asset:
                raise ValueError("采用原声的展示视频未登记")
            binding = validate_binding(value, asset_id=asset["asset_id"], kind=asset["kind"], duration_ms=asset.get("duration_ms"))
            clocks = [clock for clock in scenes.get(group["id"], {}).get("mediaClocks", []) if clock["slot"] == slot_id]
            if len(clocks) != 1:
                raise ValueError("采用原声需要该展示位置唯一的实际模板播放窗口")
            clock = clocks[0]
            first, last, rate = clock["startFrame"], clock["endFrame"], clock["rate"]
            if (type(first) is not int or type(last) is not int or not 0 <= first < last <= macro_plan["end_frame"]
                    or isinstance(rate, bool) or not isinstance(rate, (int, float)) or not math.isfinite(rate) or not 0 < rate <= 16
                    or clock.get("clock") != "output" or clock.get("loop") is not False):
                raise ValueError("原声只能跟随有效、无循环的模板视频时钟")
            edit = binding.get("media_edit")
            start = clock["offset"] + (edit["source_start_frame"] / 60 if edit else 0)
            duration = asset.get("duration_ms")
            if type(duration) is not int or duration <= 0:
                raise ValueError("采用原声的展示视频缺少有效时长")
            stop = edit["source_end_frame"] / 60 if edit else duration / 1000
            needed = (last - first) / 60 * rate
            stop = min(stop, start + needed)
            if not math.isfinite(start) or start < 0 or stop <= start:
                raise ValueError("展示原声的所选素材区间无效")
            options = binding["source_audio"]
            result.append({"id": group["id"] + ":" + slot_id, "group_instance_id": group["id"], "slot_id": slot_id,
                "asset_id": asset["asset_id"], "source_sha256": asset["sha256"], "start_frame": first, "end_frame": last,
                "source_start_sample": round(start * SAMPLE_RATE), "source_end_sample": round(stop * SAMPLE_RATE),
                "rate": rate, "gain": options["gain"], "priority": options["priority"],
                "terminal_hold_seconds": clock.get("terminalHoldSeconds", 0), "origin": "user_adopted"})
    return result


def tempo_filters(rate: float) -> list[str]:
    filters: list[str] = []
    while rate > 2:
        filters.append("atempo=2"); rate /= 2
    while rate < .5:
        filters.append("atempo=0.5"); rate *= 2
    if rate != 1:
        filters.append(f"atempo={rate}")
    return filters


def prepare_source_audio(plan: list[dict[str, Any]], paths: dict[str, Path], project: Path, attempt: Path, total: int,
                         *, ffmpeg: Path, ffprobe: Path, env: dict[str, str], cancel: threading.Event) -> dict[str, Any]:
    """Route selected PCM into two full-length stems, then one final mixer."""
    work = attempt / "source-audio"
    work.mkdir(exist_ok=False)
    def run(name: str, argv: list[str]) -> Path:
        log = work / (name + ".log")
        run_command(argv, cwd=work, env=env, cancel_event=cancel, log_path=log)
        return log
    def probe(path: Path, name: str) -> dict[str, Any]:
        log = run(name, [str(ffprobe), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)])
        return json.loads(log.read_text())
    def samples(path: Path, name: str) -> int:
        data = probe(path, name)
        stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "audio"), None)
        if not stream or int(stream["sample_rate"]) != SAMPLE_RATE or int(stream["channels"]) != 2:
            raise ValueError("展示原声制备未得到 48kHz 双声道 PCM")
        return round(float(stream["duration"]) * SAMPLE_RATE)
    records: list[dict[str, Any]] = []
    buses: dict[str, list[tuple[Path, int, int]]] = {"under_narration": [], "foreground": []}
    for index, entry in enumerate(plan):
        source = paths[entry["asset_id"]]
        metadata = probe(source, f"source-{index}")
        video = next((s for s in metadata.get("streams", []) if s.get("codec_type") == "video"), None)
        audio = next((s for s in metadata.get("streams", []) if s.get("codec_type") == "audio"), None)
        if not video or not audio:
            raise ValueError("已采用的展示视频没有原声音轨，请更换素材或明确关闭原声")
        origin = float(metadata.get("format", {}).get("start_time") or 0)
        delta = float(audio.get("start_time") or origin) - float(video.get("start_time") or origin)
        if not math.isfinite(delta) or abs(delta) > 1 / 60:
            raise ValueError("展示素材音画起点不一致，请先校准素材再采用原声")
        first, last = entry["source_start_sample"], entry["source_end_sample"]
        raw = work / f"source-{index}.wav"
        run(f"extract-{index}", [str(ffmpeg), "-n", "-v", "error", "-i", str(source), "-map", "0:a:0", "-vn",
            "-af", f"aresample=48000:first_pts=0,atrim=start_sample={first}:end_sample={last},asetpts=PTS-STARTPTS",
            "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(raw)])
        raw_count = samples(raw, f"raw-{index}")
        if raw_count != last - first:
            raise ValueError("所选展示片段缺少完整原声，未循环或补造声音")
        expected = min((entry["end_frame"] - entry["start_frame"]) * 800, round(raw_count / entry["rate"]))
        stretched = work / f"tempo-{index}.wav"
        run(f"tempo-{index}", [str(ffmpeg), "-n", "-v", "error", "-i", str(raw), "-af",
            ",".join([*tempo_filters(entry["rate"]), f"volume={entry['gain']}"]) or "anull",
            "-ar", "48000", "-ac", "2", "-c:a", "pcm_f32le", str(stretched)])
        count = samples(stretched, f"tempo-probe-{index}")
        if abs(count - expected) > 1600:
            raise ValueError("原声变速后的长度误差超过两帧，请调整展示窗口或素材")
        buses[entry["priority"]].append((stretched, entry["start_frame"] * 800, expected))
        records.append({**entry, "raw_samples": raw_count, "tempo_samples": count, "output_samples": expected,
            "tempo_padding_samples": max(0, expected - count), "method": "pitch-preserving-atempo",
            "tempo_sha256": file_sha256(stretched), "av_start_delta_seconds": delta})
    stems: dict[str, dict[str, Any]] = {}
    for priority, clips in buses.items():
        if not clips:
            continue
        destination = project / ("showaudio.wav" if priority == "under_narration" else "foreground-audio.wav")
        argv = [str(ffmpeg), "-n", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
        graph = [f"[0:a]atrim=end_sample={total*800}[zero]"]
        labels = ["[zero]"]
        for i, (clip, delay, length) in enumerate(clips, 1):
            argv.extend(["-i", str(clip)])
            graph.append(f"[{i}:a]apad=whole_len={length},atrim=end_sample={length},adelay={delay}S:all=1[e{i}]")
            labels.append(f"[e{i}]")
        graph.append("".join(labels) + f"amix=inputs={len(labels)}:normalize=0:duration=first:dropout_transition=0,atrim=end_sample={total*800}[out]")
        run("route-" + priority, [*argv, "-filter_complex", ";".join(graph), "-map", "[out]", "-c:a", "pcm_f32le", str(destination)])
        if samples(destination, "probe-" + priority) != total * 800:
            raise ValueError("展示原声轨未对齐整片样本时钟")
        stems[priority] = {"path": destination.name, "sha256": file_sha256(destination), "samples": total * 800}
    return {"schema_version": 1, "sample_rate": SAMPLE_RATE, "fps": 60, "total_frames": total,
        "events": records, "stems": stems, "policy": "explicit adoption; compiled playback clocks; no loops; silent terminal holds",
        "mastering": "No per-group normalization or compression; one whole-film final mixer"}
