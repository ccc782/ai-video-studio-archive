"""Exactly one final mixer with finite numeric App gain controls."""
from __future__ import annotations

import math
import re
from typing import Any, cast

DEFAULT_SETTINGS = {"music_enabled": True, "sfx_enabled": True,
                    "music_gain": 1.0, "voice_gain": 1.0, "sfx_gain": 1.0}


def effective_settings(value: object | None) -> dict[str, Any]:
    choice_keys = {"music_asset_id", "music_offset_seconds"}
    if value is not None and (not isinstance(value, dict) or set(cast(dict[str, Any], value)) - (set(DEFAULT_SETTINGS) | choice_keys)):
        raise ValueError("Unknown whole-film audio setting")
    settings = {**DEFAULT_SETTINGS, **cast(dict[str, Any], value or {})}
    for key, item in settings.items():
        if key in choice_keys:
            continue
        if key.endswith("_enabled"):
            if type(item) is not bool:
                raise ValueError("Music and SFX enable controls must be boolean")
        elif isinstance(item, bool) or not isinstance(item, (float, int)) or not math.isfinite(item) or not 0 <= item <= 4:
            raise ValueError("Voice, music and SFX gains must be finite numbers from 0 through 4")
    identity = settings.get("music_asset_id")
    offset = settings.get("music_offset_seconds", 0)
    if identity is not None and (not isinstance(identity, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,200}", identity)):
        raise ValueError("背景音乐必须选择本工程已登记的音频素材")
    if isinstance(offset, bool) or not isinstance(offset, (int, float)) or not math.isfinite(offset) or not 0 <= offset <= 86400:
        raise ValueError("背景音乐起点应为 0–86400 秒的有限数字")
    if identity is None:
        if offset != 0:
            raise ValueError("请先选择背景音乐，再设置取用起点")
        settings.pop("music_asset_id", None)
        settings.pop("music_offset_seconds", None)
    else:
        settings["music_offset_seconds"] = offset
    return settings


def final_mix_graph(total_frames: int, fps: int, value: dict[str, Any] | None = None, *,
                    foreground: bool = False) -> tuple[str, dict[str, Any]]:
    if type(total_frames) is not int or type(fps) is not int or total_frames <= 0 or fps <= 0:
        raise ValueError("Final mixer needs a positive integer frame clock")
    settings = effective_settings(value)
    music = 0.5 * settings["music_gain"] if settings["music_enabled"] else 0.0
    sfx = 0.5 * settings["sfx_gain"] if settings["sfx_enabled"] else 0.0
    # Keep the upstream narration processing; only nondefault voice gain
    # inserts a numeric filter. All three voice branches originate from ONE input;
    # two branches are sidechain controls, not duplicated narration outputs.
    voice_filter = "" if settings["voice_gain"] == 1 else f",volume={float(settings['voice_gain'])}"
    voice = "[0:a]apad,highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=5:release=120,loudnorm=I=-16:TP=-1.5:LRA=9" + voice_filter
    foreground_prefix = ""
    if foreground:
        foreground_prefix = "[4:a]asplit=2[fg][fgsc];"
    voice_branches = ",asplit=3[v0][vsc][vsc2];[v0][fgsc]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350[v];" if foreground else ",asplit=3[v][vsc][vsc2];"
    graph = (foreground_prefix + voice + voice_branches +
             "[1:a]volume=1.0[sh0];[sh0][vsc2]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350[sh];"
             f"[2:a]volume={music}[b];[b][vsc]sidechaincompress=threshold=0.05:ratio=3:attack=30:release=450[bd];"
             f"[3:a]volume={sfx},highpass=f=60[s];[v][sh][bd][s]" + ("[fg]" if foreground else "")
             + f"amix=inputs={5 if foreground else 4}:normalize=0:duration=longest,atrim=0:"
             # Leave 0.5dB PCM headroom for measured AAC inter-sample overshoot.
             + str(total_frames / fps) + ",alimiter=limit=0.92:level=false,loudnorm=I=-15.5:TP=-1.7:LRA=9,aresample=48000[out]")
    return graph, {"settings": settings, "effectiveVoiceGain": float(settings["voice_gain"]),
                   "effectiveMusicVolume": music, "effectiveSfxVolume": sfx, "mixerCount": 1,
                   **({"foregroundSourceAudio": "evidence un-ducked; narration sidechain-ducked"} if foreground else {})}
