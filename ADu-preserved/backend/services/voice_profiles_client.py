from __future__ import annotations

"""拉取**当前账号绑定的克隆音色** (admin-panel ``GET /voice-profiles/me``)。

账号级数据存在 admin-panel(和积分一样),app 用当前账号 user JWT 拉取。带短缓存
(音色极少变,避免每次 TTS 都打网络)+ 账号切换自动失效。**未登录 / 网络失败 / 无绑定
→ 返回 []**,调用方回退写死的默认音色(非破坏)。

取代写死的 ``S_Bal4QUd12`` + env ``VOLCENGINE_TTS_MODEL_TYPE_MAP``:
  • ``default_clone_speaker()`` → 账号默认克隆音色 speaker_id(替换写死回退)
  • ``model_type_for_speaker(sid)`` → 该音色的火山效果档(逐音色,替换 env map)
"""

import json
import os
import time
import urllib.error
import urllib.request
from typing import Any, cast

import user_token
from services.home_http import home_urlopen

# 同 billing_client 的 admin-panel base(可 env 覆盖做本地/staging)。
_ADMIN_BASE = os.environ.get("ADUDIR_ADMIN_BASE", "https://adudir.com/api")
# 这是 TTS 热路径上的辅助拉取(clone_speaker_id_source 会调),网络抖动时**宁可快速失败
# 回退写死默认**也别阻塞配音/扣费流程,故超时短(5s)、失败即回退、不重试。
_TIMEOUT_SEC = 5.0
_CACHE_TTL = 60.0  # 音色极少变;60s 缓存避免每次 TTS 打网络

_cache: list[dict[str, Any]] | None = None
_cache_at = 0.0
_cache_token: str | None = None


def fetch_my_voices(*, force: bool = False, strict: bool = False) -> list[dict[str, Any]]:
    """当前账号绑定的克隆音色(ready)。带 60s 缓存 + 账号(token)切换失效。
    默认失败返回同账号旧缓存或 []，保留旧调用方行为。
    strict=True 始终读取服务器，未登录或失败抛异常，禁止缓存回退。"""
    global _cache, _cache_at, _cache_token
    token = (user_token.get() or "").strip()
    if not token:
        if strict:
            raise user_token.NotAuthenticatedError("请登录后读取账户克隆音色")
        return []
    now = time.monotonic()
    if not (force or strict) and _cache is not None and _cache_token == token and (now - _cache_at) < _CACHE_TTL:
        return _cache
    url = f"{_ADMIN_BASE.rstrip('/')}/voice-profiles/me"
    req = urllib.request.Request(
        url,
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
        method="GET",
    )
    try:
        with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
            raw = resp.read()
            data: Any = json.loads(raw.decode("utf-8")) if raw else []
        if not isinstance(data, list) or not all(isinstance(item, dict) for item in cast("list[Any]", data)):
            raise ValueError("音色目录格式无效")
        # A late response must not repopulate another account's cache. No
        # network IO occurs while holding this bounded account guard.
        with user_token.unchanged(token):
            _cache = list(cast("list[dict[str, Any]]", data))
            _cache_at = now
            _cache_token = token
            return _cache
    except user_token.SessionChangedError:
        if strict:
            raise
        return []
    except (urllib.error.URLError, OSError, ValueError) as exc:
        if strict:
            raise RuntimeError("账户音色目录读取失败，请刷新后重新选择") from exc
        # 网络 / 401 / 解析失败 —— 不缓存;有同账号旧缓存就用,否则空。
        if _cache is not None and _cache_token == token and user_token.get() == token:
            return _cache
    return []


def default_clone_voice() -> dict[str, Any] | None:
    """账号默认克隆音色:``is_default`` 优先,否则第一个。无绑定 → None。"""
    voices = fetch_my_voices()
    if not voices:
        return None
    for v in voices:
        if v.get("is_default"):
            return v
    return voices[0]


def default_clone_speaker() -> str:
    """账号默认克隆音色的 speaker_id;无绑定 → ""(调用方回退写死默认)。"""
    v = default_clone_voice()
    sid = (v or {}).get("speaker_id")
    return sid.strip() if isinstance(sid, str) else ""


def model_type_for_speaker(speaker_id: str) -> int | None:
    """某 speaker 的火山效果档(逐音色)。找不到 / 无绑定 → None(回退 env/默认)。"""
    if not speaker_id:
        return None
    for v in fetch_my_voices():
        if v.get("speaker_id") == speaker_id:
            mt = v.get("model_type")
            return int(mt) if isinstance(mt, (int, float)) else None
    return None


def set_default(speaker_id: str) -> list[dict[str, Any]]:
    """把某克隆音色设为账号默认(admin-panel ``PUT /voice-profiles/me/default``)。
    成功后刷新缓存并返回最新列表。未登录 → NotAuthenticated;失败 → 抛 RuntimeError。"""
    token = (user_token.get() or "").strip()
    if not token:
        raise RuntimeError("需要登录")
    url = f"{_ADMIN_BASE.rstrip('/')}/voice-profiles/me/default"
    payload = json.dumps({"speaker_id": speaker_id}).encode("utf-8")
    req = urllib.request.Request(
        url, data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="PUT",
    )
    try:
        with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
            raw = resp.read()
            data: Any = json.loads(raw.decode("utf-8")) if raw else []
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            detail = json.loads(exc.read().decode("utf-8")).get("detail", "")
        except Exception:  # noqa: BLE001
            pass
        raise RuntimeError(detail or f"set-default failed: {exc.code}") from exc
    except (urllib.error.URLError, OSError) as exc:
        raise RuntimeError(f"admin-panel unreachable: {exc}") from exc
    reset_cache()
    if not isinstance(data, list):
        return []
    return list(cast("list[dict[str, Any]]", data))


def reset_cache() -> None:
    """登出 / 账号切换时清缓存(可选;fetch 本身也按 token 失效)。"""
    global _cache, _cache_at, _cache_token
    _cache = None
    _cache_at = 0.0
    _cache_token = None
