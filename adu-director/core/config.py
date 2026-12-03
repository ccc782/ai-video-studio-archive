# -*- coding: utf-8 -*-
"""本地配置：模型 API Key、语音、输出偏好。存在 data/config.json。"""
import os, json, copy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "data", "config.json")

DEFAULT = {
    "provider": "mock",
    "models": {
        "ark": "doubao-seedance-1-0-pro-250528",
        "dashscope": "wan2.5-t2v-preview",
        "minimax": "video-01",
        "kling": "kling-v1-6",
    },
    "keys": {
        "ark": "",
        "dashscope": "",
        "minimax": "",
        "minimax_group": "",
        "kling_ak": "",
        "kling_sk": "",
    },
    "tts": {"voice": "", "rate": 0, "volume": 100},
    "render": {"height": 1080, "fps": 24, "crf": 18, "font": "Microsoft YaHei"},
}


def _merge(base, over):
    out = copy.deepcopy(base)
    for k, v in (over or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def load():
    os.makedirs(os.path.dirname(PATH), exist_ok=True)
    if not os.path.isfile(PATH):
        save(DEFAULT)
        return copy.deepcopy(DEFAULT)
    try:
        with open(PATH, "r", encoding="utf-8") as f:
            return _merge(DEFAULT, json.load(f))
    except Exception:
        return copy.deepcopy(DEFAULT)


def save(cfg):
    os.makedirs(os.path.dirname(PATH), exist_ok=True)
    tmp = PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    os.replace(tmp, PATH)
    return cfg


def masked(cfg):
    """给前端看的时候把 key 打码，只留后 4 位。"""
    out = copy.deepcopy(cfg)
    for k, v in list(out.get("keys", {}).items()):
        if v and len(v) > 8:
            out["keys"][k] = "••••••••" + v[-4:]
        elif v:
            out["keys"][k] = "••••"
    return out