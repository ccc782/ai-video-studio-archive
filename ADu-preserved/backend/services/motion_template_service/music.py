"""Bind explicitly registered music to the frozen engine's own track decoder.

No implicit loop, stretch, pad or copied old score; the macro synthesis keeps
its own score envelope and action-SFX normalization.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any
import wave

from motion.build import file_sha256, project_relative_file
from motion.runtime_identity import runtime_profile


def selected_music(settings: dict[str, Any], assets: dict[str, dict[str, Any]]) -> str | None:
    if not settings["music_enabled"]:
        return None
    identity = settings.get("music_asset_id")
    if identity is None:
        raise ValueError("旧模板合成配乐已停用，请从素材库选择替代背景音乐；也可自行关闭音乐")
    asset = assets.get(identity)
    if not asset or asset.get("kind") != "audio" or not asset.get("sha256"):
        raise ValueError("背景音乐必须是本工程已登记并带摘要的音频素材")
    return identity


def macro_music(settings: dict[str, Any], assets: dict[str, dict[str, Any]], paths: dict[str, Path],
                *, engine_version: str) -> dict[str, Any]:
    """Bind only the selected sealed track."""
    runtime_profile(engine_version)
    identity = selected_music(settings, assets)
    if identity is None:
        return {"mode": "none"}
    source = paths[identity]
    if source.is_symlink() or not source.is_file() or file_sha256(source) != assets[identity]["sha256"]:
        raise ValueError("新版配乐必须使用本次已封存且摘要一致的曲目")
    offset = settings.get("music_offset_seconds", 0)
    if isinstance(offset, bool) or not isinstance(offset, (int, float)) or not math.isfinite(offset) or not 0 <= offset <= 86400:
        raise ValueError("背景音乐取用起点无效")
    return {"mode": "track", "path": str(source), "offset": offset, "sha256": assets[identity]["sha256"]}


def verified_macro_music(project: Path, *, source: Path | None, source_sha256: str | None,
                         offset_seconds: object, total_frames: int, fps: int) -> dict[str, Any]:
    """Preserve the candidate's actual score envelope/hits, without replacing it."""
    if fps != 60 or type(total_frames) is not int or total_frames <= 0:
        raise ValueError("背景音乐需要已确认的 60fps 整片时钟")
    if isinstance(offset_seconds, bool) or not isinstance(offset_seconds, (int, float)) or not math.isfinite(offset_seconds) or not 0 <= offset_seconds <= 86400:
        raise ValueError("背景音乐取用起点无效")
    binding_path = project_relative_file(project, "macro_music.json")
    report_path = project_relative_file(project, "macro_audio_report.json")
    target = project_relative_file(project, "bgm.wav")
    binding = json.loads(binding_path.read_text())
    report = json.loads(report_path.read_text())
    expected_mode = "track" if source is not None else "none"
    if (binding.get("mode") != expected_mode or binding.get("policy") != "adu-episode-music/1"
            or report.get("mode") != expected_mode or report.get("musicPolicy") != "adu-episode-music/1"
            or report.get("sampleRate") != 44100 or report.get("duration") != total_frames / fps
            or report.get("trackSha256") != source_sha256 or report.get("bgmSha256") != file_sha256(target)):
        raise ValueError("新版模板配乐回执与本期曲目、整片时钟或实际声音不一致")
    if source is not None:
        if source.is_symlink() or not source.is_file() or file_sha256(source) != source_sha256:
            raise ValueError("所选背景音乐在制备期间改变")
        copied = project_relative_file(project, binding["path"])
        if binding.get("offset") != offset_seconds or binding.get("sha256") != source_sha256 or file_sha256(copied) != source_sha256:
            raise ValueError("模板没有采用本期明确选择的曲目与取用起点")
    elif any(key in binding for key in ("path", "offset", "sha256")):
        raise ValueError("明确关闭音乐时不能保留忽略的曲目绑定")
    samples = total_frames * 735
    with wave.open(str(target), "rb") as output:
        if (output.getnframes(), output.getframerate(), output.getnchannels(), output.getsampwidth()) != (samples, 44100, 2, 2):
            raise ValueError("新版模板配乐实际 PCM 长度与整片时钟不一致")
        if source is None:
            while data := output.readframes(65536):
                if any(data):
                    raise ValueError("关闭配乐时模板仍输出了非静音背景音乐")
    return {"policy": "registered-music-upstream-v2", "source_sha256": source_sha256,
            "offset_seconds": offset_seconds if source is not None else 0,
            "output_sha256": file_sha256(target), "sample_rate": 44100, "samples_per_channel": samples,
            "retired_macro_synth_not_mixed": True,
            "selection": "registered-track" if source is not None else "explicitly-disabled",
            "looped": False, "retimed": False, "upstream_score_preserved": True,
            "decode_padding_policy": "frozen upstream track decoder; no additional App padding",
            "macro_audio_report_sha256": file_sha256(report_path), "macro_music_sha256": file_sha256(binding_path)}

