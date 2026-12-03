"""Sealed single-event sound preparation using the frozen collector identity."""
from __future__ import annotations

import json
import math
from pathlib import Path
import subprocess
import threading
from typing import Any

from motion.build import file_sha256
from motion.contracts import canonical_digest
from motion.sfx import event_id, overrides, sound_shape
from .process import run_command


def probe_audio(path: Path, ffprobe: Path) -> dict[str, Any]:
    result = subprocess.run([str(ffprobe), "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30, shell=False)
    if result.returncode:
        raise ValueError("无法读取替换音效，请检查素材")
    data = json.loads(result.stdout)
    streams = [stream for stream in data.get("streams", []) if stream.get("codec_type") == "audio"]
    if len(streams) != 1:
        raise ValueError("替换素材需要唯一可识别的声音轨；无声或多音轨素材请先处理")
    stream = streams[0]
    duration = float(stream.get("duration") or data.get("format", {}).get("duration", 0))
    start = float(stream.get("start_time", 0))
    container_start = float(data.get("format", {}).get("start_time", 0))
    if not math.isfinite(duration) or duration <= 0 or not math.isfinite(start) or not math.isfinite(container_start):
        raise ValueError("替换音效缺少有效时长")
    if abs(start - container_start) > 1 / 60:
        raise ValueError("音轨起点与素材播放时间不一致，请先导出独立音频再作为替换音效")
    return {"duration_ms": math.floor(duration * 1000), "sample_rate": int(stream["sample_rate"]),
            "channels": int(stream["channels"]), "audio_start_seconds": start}


def prepare_sfx_inputs(snapshot: dict[str, Any], project: Path, attempt: Path, paths: dict[str, Path],
                       assets: dict[str, dict[str, Any]], *, ffmpeg: Path, ffprobe: Path,
                       env: dict[str, str], cancel: threading.Event) -> dict[str, Any]:
    observed = json.loads((project / "sfx-identities.json").read_text())["events"]
    cues = json.loads((project / "sfx.json").read_text())["sfx"]
    macro = json.loads((project / "macro_plan.json").read_text())
    groups = {g["id"] for g in snapshot["film_plan"]["groups"]}
    events: list[dict[str, Any]] = []
    if len(observed) != len(cues):
        raise ValueError("模板音效身份未完整覆盖实际合成事件")
    for identity, cue in zip(observed, cues, strict=True):
        group = identity["group_instance_id"]
        index = identity["source_event_index"]
        if group not in groups or type(index) is not int or index < 0 or macro["scenes"][identity["group_index"]]["id"] != group:
            raise ValueError("音效身份不属于本次分镜编排")
        events.append({"event_id": event_id(group, index), "group_instance_id": group, "source_event_index": index,
                       "source_cue_sha256": canonical_digest(identity["source_cue"]),
                       "start_frame": round(cue["t"] * macro["fps"]), "start_sample": round(cue["t"] * 44100)})
    if len({event["event_id"] for event in events}) != len(events):
        raise ValueError("模板音效身份重复")
    event_map = {event["event_id"]: event for event in events}
    adopted = overrides(snapshot["film_plan"]["audio_plan"])
    for row in adopted:
        event = event_map.get(row["event_id"])
        if not event or event["source_cue_sha256"] != row["source_cue_sha256"]:
            raise ValueError("已采用的单音效对应动作已变化，请恢复该音效默认后重新制备")
        options = row["options"]
        if options["mode"] != "replace":
            continue
        asset_id = options["asset_id"]
        if assets[asset_id]["kind"] not in ("audio", "video"):
            raise ValueError("替换音效只接受已登记音频或视频素材")
        info = probe_audio(paths[asset_id], ffprobe)
        if options["source_end_ms"] > info["duration_ms"]:
            raise ValueError("替换片段超出实际音轨时长")
        # Audio-relative selection, not container/video timestamps. Preserve
        # sample pitch and duration, with no looping, fade or template reverb.
        start = options["source_start_ms"] * 44100 // 1000
        end = options["source_end_ms"] * 44100 // 1000
        if end - start > macro["end_frame"] / macro["fps"] * 44100 - event["start_sample"] and not options["trim_at_film_end"]:
            raise ValueError("替换音效超过整片结尾，请缩短片段或明确允许结尾裁切")
        key = canonical_digest({"sha256": assets[asset_id]["sha256"], "start": start, "end": end})
        destination = attempt / "sfx-replacements" / (key + ".wav")
        destination.parent.mkdir(exist_ok=True)
        if not destination.is_file():
            graph = f"aresample=44100,asetpts=PTS-STARTPTS,atrim=start_sample={start}:end_sample={end},asetpts=PTS-STARTPTS"
            run_command([str(ffmpeg), "-n", "-v", "error", "-i", str(paths[asset_id]), "-map", "0:a:0", "-af", graph,
                         "-ac", "2", "-ar", "44100", "-c:a", "pcm_f32le", str(destination)], cwd=attempt, env=env,
                        cancel_event=cancel, log_path=attempt / ("sfx-replacement-" + key + ".log"))
            check = probe_audio(destination, ffprobe)
            if abs(check["duration_ms"] - (end - start) * 1000 / 44100) > 2:
                raise ValueError("替换音效实际解码长度与选段不符，不填充静音掩盖差异")
        row.update(prepared_path=str(destination), source_sha256=assets[asset_id]["sha256"], prepared_sha256=file_sha256(destination))
    return {"schema_version": 1, "shape_sha256": sound_shape(snapshot), "events": events, "overrides": adopted}
