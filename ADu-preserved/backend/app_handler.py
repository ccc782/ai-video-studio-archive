"""Application state composition root and dependency wiring."""

from __future__ import annotations

from services.home_http import home_urlopen
from services.reference_video_service import ReferenceVideoService
from services.video_probe_service.video_probe_service import VideoProbeService
from services.voiceover_asr_service.voiceover_asr_service import VoiceoverAsrService

import logging
import os
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, cast

_logger = logging.getLogger(__name__)

# Admin panel base URL for startup-config lookup
_ADMIN_BASE = "https://adudir.com/api"

# In-memory cache of the full startup-config payload
_startup_config_cache: dict[str, object] | None = None
_startup_config_fetched_at: float = 0.0
_CACHE_TTL_SECONDS = 300  # 5 minutes

# Architect P1: cold-start optimization. _fetch_startup_config can block up
# to 8s × 2 retries on slow networks; that's the dominant slice of the
# 7s cold-start. Architect proposed lazy-init handlers — too invasive for
# a minimal change. Instead, on FIRST sync call we kick off a background
# fetch + return an empty payload immediately; handler init proceeds with
# empty keys, services are wired with key CALLBACKS that re-read on actual
# API call (after the bg fetch settles, ~1-2s post-init the cache is
# populated and all subsequent calls hit it). Net: cold start no longer
# waits on adudir.com network round-trip.
import threading as _threading
_startup_config_warmup_lock = _threading.Lock()
_startup_config_generation = 0
_startup_config_warmup_generation: int | None = None


def _start_startup_config_warmup() -> None:
    """Kick off a single background thread that pre-fetches startup config
    so the foreground caller can return immediately. Idempotent — multiple
    calls during the first second of init still spawn only one thread."""
    global _startup_config_warmup_generation
    with _startup_config_warmup_lock:
        generation = _startup_config_generation
        if _startup_config_warmup_generation == generation:
            return
        _startup_config_warmup_generation = generation

    def _worker() -> None:
        try:
            _fetch_startup_config_blocking(_expected_generation=generation)
        except Exception as exc:
            _logger.warning("[startup-config] background warmup failed: %s", exc)
        finally:
            global _startup_config_warmup_generation
            with _startup_config_warmup_lock:
                if _startup_config_warmup_generation == generation:
                    _startup_config_warmup_generation = None

    t = _threading.Thread(target=_worker, name="startup-config-warmup", daemon=True)
    t.start()


def _fetch_startup_config() -> dict[str, object]:
    """Non-blocking entry: returns the cached payload immediately, kicking
    off a background warmup if the cache is empty AND no warmup has been
    started yet. Net effect: ``_fetch_startup_config()`` never blocks the
    cold-start path; cache populates ~1-2s later for subsequent calls.

    Callers that REQUIRE a freshly-fetched payload (e.g. an explicit
    "refresh keys" admin action) can call ``_fetch_startup_config_blocking``
    directly.
    """
    import time
    if (
        _startup_config_cache is not None
        and (time.monotonic() - _startup_config_fetched_at) < _CACHE_TTL_SECONDS
    ):
        return _startup_config_cache
    _start_startup_config_warmup()
    return _startup_config_cache or {}


def _startup_config_disk_cache_path() -> "Path | None":
    """Path used by builds before authenticated bootstrap was introduced."""
    import os
    from pathlib import Path
    base = os.environ.get("ADUDIR_APP_DATA_DIR", "").strip()
    if not base:
        return None
    return Path(base) / "config-cache" / "startup-config.json"

def _remove_legacy_startup_config_disk_cache() -> None:
    """Delete old plaintext provider-key caches left by previous builds."""
    p = _startup_config_disk_cache_path()
    if p is None:
        return
    try:
        p.unlink(missing_ok=True)
    except Exception as exc:
        _logger.debug("[startup-config] legacy disk cache removal failed: %s", exc)


def invalidate_startup_config_cache() -> None:
    """Clear credential state after login, logout, or account rotation.

    The generation prevents an in-flight request for the previous user from
    repopulating memory after the token has changed.
    """
    global _startup_config_cache, _startup_config_fetched_at, _startup_config_generation
    with _startup_config_warmup_lock:
        _startup_config_generation += 1
        _startup_config_cache = None
        _startup_config_fetched_at = 0.0
    _remove_legacy_startup_config_disk_cache()


def _store_startup_config(
    payload: dict[str, object],
    *,
    fetched_at: float,
    generation: int,
) -> bool:
    global _startup_config_cache, _startup_config_fetched_at
    with _startup_config_warmup_lock:
        if generation != _startup_config_generation:
            return False
        _startup_config_cache = payload
        _startup_config_fetched_at = fetched_at
        return True


def _fetch_startup_config_blocking(*, _expected_generation: int | None = None, force_refresh: bool = False) -> dict[str, object]:
    """Fetch all API keys + config from the admin panel in a single request.

    Replaces the former per-platform loop (6 serial round-trips → 1). Result is
    cached for 5 minutes; explicit service connection may use force_refresh
    to bypass a missing-credential cache. On network failure the last cached payload (if any)
    is returned so a transient outage doesn't break the running app.

    Provider credentials are memory-only. Older builds persisted this payload
    in plaintext; that legacy file is deleted before every authenticated fetch.

    **Negative caching**: failures populate the cache with an empty result
    and a ``_NEG_CACHE_TTL_SECONDS`` TTL. Without this, every subsequent
    ``_get_api_key`` call during init (there are ~10) would re-run the full
    retry loop, adding 30s+ apiece. One failed fetch → empty cache for one
    minute → startup doesn't wedge.

    Response shape:
        {"api_keys": {platform: key, ...}, "config": {...}}
    """
    import time
    import urllib.request
    import urllib.error
    import json as _json
    import os

    generation = _startup_config_generation if _expected_generation is None else _expected_generation
    if generation != _startup_config_generation:
        return _startup_config_cache or {}

    now = time.monotonic()
    if not force_refresh and _startup_config_cache is not None and (now - _startup_config_fetched_at) < _CACHE_TTL_SECONDS:
        return _startup_config_cache

    _remove_legacy_startup_config_disk_cache()
    import user_token as _user_token
    user_access_token = _user_token.get() or ""
    service_token = os.environ.get("ADMIN_SERVICE_TOKEN", "").strip()
    if not user_access_token and not service_token:
        _logger.warning(
            "No user session is available for startup-config; cloud provider keys remain unavailable."
        )
        _store_startup_config({}, fetched_at=now, generation=generation)
        return {}

    def _headers() -> dict[str, str]:
        headers = {"Accept": "application/json"}
        if user_access_token:
            headers["Authorization"] = f"Bearer {user_access_token}"
        else:
            headers["X-Service-Token"] = service_token
        return headers

    # This is a DESKTOP app — blocking startup on a network call is not
    # acceptable. Fail-fast (1 attempt, 2s budget). On any failure we
    # populate the cache with an empty payload + timestamp so the other ~10
    # synchronous ``_get_api_key`` callers during init hit the cache branch
    # at the top of this function and return instantly. User stares at a
    # 2-second spinner at worst; UI then opens with whatever local-only
    # features are available (offline mode).
    # Previous settings (2s timeout, 1 attempt) caused flaky "Gemini Key 未配置"
    # errors whenever the user's proxy was slow or the SSL handshake alone took
    # close to 2s. Raise the ceiling: 8s timeout + 2 attempts with a short
    # backoff. A transient 3-5s hiccup now succeeds on retry instead of
    # pushing every API call into "offline mode" for a full minute.
    max_retries = 2
    last_exc: Exception | None = None
    for attempt in range(max_retries):
        try:
            url = (
                f"{_ADMIN_BASE}/client/startup-config"
                if user_access_token
                else f"{_ADMIN_BASE}/api-keys/batch"
            )
            req = urllib.request.Request(url, headers=_headers())
            with home_urlopen(req, timeout=8) as resp:
                raw: object = _json.loads(resp.read())
                data: dict[str, object] = {}
                if isinstance(raw, dict):
                    for k, v in raw.items():  # type: ignore[reportUnknownVariableType]
                        if isinstance(k, str):
                            data[k] = v
                if not _store_startup_config(data, fetched_at=now, generation=generation):
                    return _startup_config_cache or {}
                api_keys_loaded = data.get("api_keys")
                key_count = len(api_keys_loaded) if isinstance(api_keys_loaded, dict) else 0  # type: ignore[reportUnknownArgumentType]
                _logger.info("Admin panel startup-config fetched: %d keys loaded", key_count)
                return data
        except urllib.error.HTTPError as exc:
            last_exc = exc
            # 404 means the admin panel is an older deployment without /batch —
            # fall back to per-platform fetches below. Other HTTP errors still retry.
            if exc.code == 404 and not user_access_token:
                _logger.info("Admin panel has no /api-keys/batch — falling back to per-platform fetch")
                break
            if attempt < max_retries - 1:
                time.sleep(0.5)
                continue
        except Exception as exc:
            last_exc = exc
            if attempt < max_retries - 1:
                time.sleep(0.5)
                continue

    # Fallback path: per-platform loop via legacy /api-keys/by-platform/{platform}.
    # Only runs if the /batch endpoint is missing or the retries above all failed.
    if (
        not user_access_token
        and isinstance(last_exc, urllib.error.HTTPError)
        and last_exc.code == 404
    ):
        api_keys: dict[str, object] = {}
        platforms = ("gemini", "jimeng-api-key", "volcengine-ak", "volcengine-sk", "siliconflow", "kling")
        for platform in platforms:
            try:
                url = f"{_ADMIN_BASE}/api-keys/by-platform/{platform}"
                req = urllib.request.Request(url, headers=_headers())
                with home_urlopen(req, timeout=4) as resp:
                    body: object = _json.loads(resp.read())
                    if isinstance(body, dict):
                        key_value = body.get("key_value")  # type: ignore[reportUnknownMemberType]
                        if isinstance(key_value, str) and key_value:
                            api_keys[platform] = key_value
            except Exception as fallback_exc:
                _logger.debug("Per-platform fetch for %s failed: %s", platform, fallback_exc)
                continue
        data = {"api_keys": api_keys, "config": {}}
        if not _store_startup_config(data, fetched_at=now, generation=generation):
            return _startup_config_cache or {}
        _logger.info("Admin panel per-platform fallback fetched %d keys", len(api_keys))
        return data

    _logger.warning("Admin panel startup-config fetch failed: %s (offline mode)", last_exc)
    if generation == _startup_config_generation and _startup_config_cache is not None:
        _logger.warning("Using stale cached startup-config")
        return _startup_config_cache
    # Negative cache: populate with an empty payload so the ~10 other
    # _get_api_key callers during init don't each re-run the full retry
    # loop. After the TTL elapses a later call will try the network again
    # — good for users whose network comes back mid-session.
    empty: dict[str, object] = {"api_keys": {}, "config": {}}
    _store_startup_config(empty, fetched_at=now, generation=generation)
    return empty


def _get_api_key(platform: str, startup: dict[str, object] | None = None) -> str:
    """Look up a single platform key from the cached startup-config payload."""
    cfg = startup if startup is not None else _fetch_startup_config()
    keys = cfg.get("api_keys")
    if not isinstance(keys, dict):
        return ""
    val = keys.get(platform)  # type: ignore[reportUnknownMemberType]
    if isinstance(val, str):
        return val.strip()
    return ""


def _provider_key(
    platform: str,
    env_var: str,
    startup: dict[str, object] | None = None,
) -> str:
    """Resolve one provider credential from an explicit config snapshot.

    Passing ``{}`` intentionally disables remote credentials while preserving
    an explicit local-development environment override. Passing ``None`` keeps
    the historical lazy cache lookup.
    """
    return _get_api_key(platform, startup) or os.environ.get(env_var, "").strip()


def _make_video_ingest_service() -> Any:
    """Real ingest service; TikHub key resolved lazily per download."""
    from services.video_ingest_service.video_ingest_service_impl import VideoIngestServiceImpl

    return VideoIngestServiceImpl(
        tikhub_api_key=lambda: _provider_key("tikhub-api-key", "TIKHUB_API_KEY"),
    )


def _account_model_type_for_speaker(speaker_id: str) -> "int | None":
    """某克隆音色的火山效果档(逐音色,来自账号绑定)。找不到 → None(回退 env)。"""
    try:
        from services import voice_profiles_client  # noqa: PLC0415
        return voice_profiles_client.model_type_for_speaker(speaker_id)
    except Exception:  # noqa: BLE001
        return None


def _gemini_credential_source() -> str:
    """Resolve the credential to send on Gemini-bound requests.

    Phase 2: every Gemini call goes through ``relay.openaicut.com``. The
    relay Worker accepts the end-user's JWT (in either ``Authorization``
    or ``x-goog-api-key``) and injects the server-side Gemini API key on
    its way upstream. So Python services send the JWT — never the raw
    Gemini key — even though it lands in the same header slot the SDK
    normally uses for the API key.

    Returns empty string when no user is logged in. Gemini calls then
    fail with the upstream's 401, which app routes translate into a
    clean ``HTTPError(401, "需要登录")`` for the frontend's login modal.
    """
    import user_token  # delayed to avoid circular import at module load
    return user_token.get() or ""


def _build_photo_avatar_services(
    startup: dict[str, object] | None = None,
) -> "dict[str, Any]":
    """构建**已配置可用**的数字人渠道表(key→service),供用户在灵感创作里选。
    只放有 key 的真实渠道(wavespeed / runninghub);火山 OmniHuman 尚未接入代码故不在列。
    Fake 不进表(它是无 key 时的进程级兜底,不作为用户可选项)。"""
    out: "dict[str, Any]" = {}
    from services.photo_avatar_service import (  # noqa: PLC0415
        OmniHumanPhotoAvatarService,
        RunningHubPhotoAvatarService,
        WaveSpeedPhotoAvatarService,
    )
    ws_key = _provider_key("wavespeed-api-key", "WAVESPEED_API_KEY", startup)
    if ws_key:
        out["wavespeed"] = WaveSpeedPhotoAvatarService(api_key=ws_key)
    rh_key = _provider_key("runninghub-api-key", "RUNNINGHUB_API_KEY", startup)
    if rh_key:
        out["runninghub"] = RunningHubPhotoAvatarService(api_key=rh_key)
    # 火山 OmniHuman(智能视觉服务/CV):鉴权是 **AK/SK V4 签名**(官方文档确认,非 Ark 单 key)。
    # 需要火山「访问密钥(Access Key)」的 AK + SK 一对。优先专用 omnihuman-ak/sk;回退火山
    # 视觉通用 volcengine-ak/sk(即梦/Ark 的单 jimeng-api-key 不是这套,别用)。
    oh_ak = (
        _provider_key("omnihuman-ak", "OMNIHUMAN_AK", startup)
        or _provider_key("volcengine-ak", "VOLCENGINE_AK", startup)
    )
    oh_sk = (
        _provider_key("omnihuman-sk", "OMNIHUMAN_SK", startup)
        or _provider_key("volcengine-sk", "VOLCENGINE_SK", startup)
    )
    if oh_ak and oh_sk:
        out["omnihuman"] = OmniHumanPhotoAvatarService(access_key=oh_ak, secret_key=oh_sk)
        _src = (
            "omnihuman-ak/sk"
            if _provider_key("omnihuman-ak", "OMNIHUMAN_AK", startup)
            else "volcengine-ak/sk"
        )
        _logger.info("[photo_avatar] OmniHuman credentials loaded from %s", _src)
    _logger.info("[photo_avatar] 可选渠道: %s", list(out.keys()) or "(无,仅默认/Fake)")
    return out


def _build_motion_speech_providers(startup: dict[str, object] | None = None) -> dict[str, Any]:
    """Freeze credentials by value; Motion never enters the legacy TTS router."""
    from services.tts_service.volcengine_tts_service import VolcengineTtsService
    from services.tts_service.volcengine_tts_v1_service import VolcengineTtsV1Service
    from services.tts_service.gemini_tts_service import GeminiTtsService
    from services.tts_service.say_tts_service import SayTtsService, is_available
    from services.voice_clone_service.runninghub_voice_clone_service import RunningHubVoiceCloneService
    from services.voice_profiles_client import fetch_my_voices
    app = _provider_key("volcengine-tts-app-id", "VOLCENGINE_TTS_APP_ID", startup)
    token = _provider_key("volcengine-tts-access-token", "VOLCENGINE_TTS_ACCESS_TOKEN", startup)
    key = _provider_key("volcengine-tts-api-key", "VOLCENGINE_TTS_API_KEY", startup)
    providers: dict[str, Any] = {}
    readiness: dict[str, Any] = {}
    models: dict[str, str] = {}
    account: dict[str, Any] = {}
    if key or (app and token):
        args = {"app_id": app, "access_token": token, "api_key": key}
        providers["volcengine"] = VolcengineTtsService(**args)
        readiness["volcengine"] = lambda: True
        models["volcengine"] = "volcengine-tts-v3"
        account["icl_v1"] = VolcengineTtsV1Service(**args)
        account["icl2_v3"] = VolcengineTtsService(**args, resource_id="seed-icl-2.0")
    gemini_key = _gemini_credential_source()
    if gemini_key:
        gemini = GeminiTtsService(api_key=gemini_key)
        providers["gemini"] = gemini
        readiness["gemini"] = lambda: True
        models["gemini"] = gemini.model
    if is_available():
        providers["local_say"] = SayTtsService()
        readiness["local_say"] = is_available
        models["local_say"] = "macos-say"
    rh_key = _provider_key("runninghub-api-key", "RUNNINGHUB_API_KEY", startup)
    return {"providers": providers, "readiness": readiness, "models": models, "account_providers": account,
            "reference_clone": RunningHubVoiceCloneService(api_key=rh_key) if rh_key else None,
            "profiles_reader": lambda: fetch_my_voices(force=True, strict=True)}


def _build_motion_presenter_providers(startup: dict[str, object] | None = None) -> list[Any]:
    """Explicit real-channel registry, with no legacy Fake/default fallback."""
    from services.motion_presenter_service import PresenterProvider
    from services.lipsync_service.vidu_lipsync_service import ViduLipsyncService
    from services.lipsync_service.runninghub_infinitetalk_service import RunningHubInfiniteTalkService
    photos = _build_photo_avatar_services(startup)
    models = {"runninghub": "wanvideo-2.1-multitalk", "wavespeed": "wavespeed-ai/infinitetalk", "omnihuman": "jimeng_realman_avatar_picture_omni_v15"}
    profiles = [PresenterProvider("photo", provider, models[provider], service,
        1280 if provider == "wavespeed" else 1920 if provider == "omnihuman" else 0,
        720 if provider == "wavespeed" else 1080 if provider == "omnihuman" else 0)
        for provider, service in photos.items()]
    rh_key = _provider_key("runninghub-api-key", "RUNNINGHUB_API_KEY", startup)
    if rh_key:
        profiles.append(PresenterProvider("video", "runninghub", "infinitetalk-workflow-1967963475878248449",
            RunningHubInfiniteTalkService(api_key=rh_key)))
    vidu_key = _provider_key("vidu-api-key", "VIDU_API_KEY", startup)
    base = _provider_key("lipsync-tokyo-upload-base", "LIPSYNC_TOKYO_UPLOAD_BASE", startup)
    token = _provider_key("lipsync-tokyo-upload-token", "LIPSYNC_TOKYO_UPLOAD_TOKEN", startup)
    presigned = os.environ.get("LIPSYNC_PRESIGNED_BASE")
    # Motion does not silently upload a private presenter to public Litterbox.
    if vidu_key and ((base and token) or presigned):
        profiles.append(PresenterProvider("video", "vidu", "vidu-lip-sync-v2", ViduLipsyncService(
            api_key=vidu_key, presigned_base=presigned, tokyo_upload_base=base or None, tokyo_upload_token=token or None)))
    return profiles




# ── Remote prompt overrides — disk-persistent, version-gated ──────────────────
# No TTL: prompts are cached to disk forever and only refreshed when the server
# reports a new agents_version (max updated_at across all agents in the DB).
# agents_version comes from the authenticated startup-config response, which is
# already fetched for provider configuration — zero extra round-trips normally.

_remote_prompt_overrides: dict[str, str] = {}
_remote_prompt_lock = _threading.Lock()


def _publish_remote_prompts(
    prompts: dict[str, str],
    *,
    generation: int,
) -> dict[str, str]:
    """Refresh the shared prompt map unless its auth generation is stale."""
    with _remote_prompt_lock:
        if generation != _startup_config_generation:
            return _remote_prompt_overrides
        _remote_prompt_overrides.clear()
        _remote_prompt_overrides.update(prompts)
        return _remote_prompt_overrides


def _clear_user_scoped_runtime_caches(*, generation: int) -> None:
    """Remove account-scoped memory before a replacement session is fetched."""
    _publish_remote_prompts({}, generation=generation)

    from services import voice_profiles_client
    from services.video_ingest_service.video_ingest_service_impl import (
        clear_admin_cookie_cache,
    )

    voice_profiles_client.reset_cache()
    clear_admin_cookie_cache()

def _agents_cache_path() -> Path:
    from services.app_paths import app_data_root
    cache_dir = app_data_root() / "cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    return cache_dir / "agents_prompts.json"


def _load_agents_disk_cache() -> tuple[str, dict[str, str]]:
    """Return (version, prompts) from disk cache. ("", {}) if absent/corrupt."""
    import json as _json
    try:
        path = _agents_cache_path()
        if path.exists():
            data: object = _json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                version = data.get("version", "")  # type: ignore[reportUnknownMemberType]
                prompts = data.get("prompts", {})  # type: ignore[reportUnknownMemberType]
                if isinstance(version, str) and isinstance(prompts, dict):
                    return version, prompts  # type: ignore[return-value]
    except Exception as exc:
        _logger.debug("Agents disk cache read failed: %s", exc)
    return "", {}


def _save_agents_disk_cache(version: str, prompts: dict[str, str]) -> None:
    import json as _json
    try:
        _agents_cache_path().write_text(
            _json.dumps({"version": version, "prompts": prompts}, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception as exc:
        _logger.debug("Agents disk cache write failed: %s", exc)


def _fetch_remote_prompts(
    *,
    _expected_generation: int | None = None,
) -> dict[str, str]:
    """Return agent system-prompt overrides from admin panel.

    Uses a disk-persistent cache keyed by agents_version (= max updated_at of
    all agents).  No TTL — only refetches when the version string changes.
    Falls back to disk cache (then empty dict) on any network error.
    """
    import urllib.request
    import json as _json

    generation = (
        _startup_config_generation
        if _expected_generation is None
        else _expected_generation
    )
    if generation != _startup_config_generation:
        return _remote_prompt_overrides

    import user_token as _user_token
    user_access_token = _user_token.get() or ""
    service_token = os.environ.get("ADMIN_SERVICE_TOKEN", "").strip()
    if not user_access_token and not service_token:
        return _publish_remote_prompts({}, generation=generation)

    # agents_version piggybacks on the already-fetched startup-config — no extra
    # round-trip when nothing has changed.
    cfg = _fetch_startup_config()
    server_version_raw = cfg.get("agents_version")  # type: ignore[reportUnknownMemberType]
    server_version: str = server_version_raw if isinstance(server_version_raw, str) else ""

    cached_version, cached_prompts = _load_agents_disk_cache()

    if server_version and server_version == cached_version:
        _logger.debug("Agent prompts up-to-date (version: %s)", server_version)
        return _publish_remote_prompts(cached_prompts, generation=generation)

    if not server_version:
        # Offline or old server deployment without agents_version — use disk cache.
        _logger.debug("agents_version unavailable; using disk cache (%d agents)", len(cached_prompts))
        return _publish_remote_prompts(cached_prompts, generation=generation)

    # Version changed (or first run) — fetch full agent list.
    try:
        url = (
            f"{_ADMIN_BASE}/client/agents"
            if user_access_token
            else f"{_ADMIN_BASE}/app/agents"
        )
        _headers = {"Accept": "application/json"}
        if user_access_token:
            _headers["Authorization"] = f"Bearer {user_access_token}"
        elif service_token:
            _headers["X-Service-Token"] = service_token
        else:
            return _publish_remote_prompts(cached_prompts, generation=generation)
        req = urllib.request.Request(url, headers=_headers)
        with home_urlopen(req, timeout=5) as resp:
            body: object = _json.loads(resp.read())
            result: dict[str, str] = {}
            if isinstance(body, dict):
                agents_raw = body.get("agents")  # type: ignore[reportUnknownMemberType]
                if isinstance(agents_raw, list):
                    for a in agents_raw:  # type: ignore[reportUnknownVariableType]
                        if isinstance(a, dict):
                            name = a.get("name")  # type: ignore[reportUnknownMemberType]
                            prompt = a.get("system_prompt")  # type: ignore[reportUnknownMemberType]
                            if isinstance(name, str) and isinstance(prompt, str) and name and prompt:
                                result[name] = prompt
                            # Skill 行 → "skill:<skill名>" 键,与 agent prompt 共用一个
                            # overrides dict / 磁盘缓存。当前消费者:popcut/craft 模块
                            # (admin 建名为 craft-* 的 Skill 即可热更新编剧方法论)。
                            skills_raw = a.get("skills") if isinstance(a, dict) else None  # type: ignore[reportUnknownMemberType]
                            if isinstance(skills_raw, list):
                                for s in skills_raw:  # type: ignore[reportUnknownVariableType]
                                    if isinstance(s, dict):
                                        s_name = s.get("name")  # type: ignore[reportUnknownMemberType]
                                        s_content = s.get("content")  # type: ignore[reportUnknownMemberType]
                                        if (isinstance(s_name, str) and isinstance(s_content, str)
                                                and s_name and s_content):
                                            result[f"skill:{s_name}"] = s_content
            published = _publish_remote_prompts(result, generation=generation)
            if generation != _startup_config_generation:
                return published
            _save_agents_disk_cache(server_version, result)
            _logger.info("Agent prompts refreshed: %d agents (version: %s)", len(result), server_version)
            return published
    except Exception as exc:
        _logger.warning("Agent prompts fetch failed, using disk cache: %s", exc)
        return _publish_remote_prompts(cached_prompts, generation=generation)


from state.app_settings import AppSettings
from handlers import (
    PopcutHandler,
    HealthHandler,
    ProjectBridgeHandler,
    PromptOptimizeHandler,
    SettingsHandler,
    SubtitleHandler,
    VlogHandler,
)
from handlers.speech_tools_handler import SpeechToolsHandler
from runtime_config.runtime_config import RuntimeConfig
from services.billing_client import BillingClient
from services.interfaces import (
    HTTPClient,
    TaskRunner,
)
from state.app_state_types import AppState


class AppHandler:
    """Composition-only state service exposing typed domain handlers."""

    def __init__(
        self,
        config: RuntimeConfig,
        default_settings: AppSettings,
        http: HTTPClient,
        task_runner: TaskRunner,
        voiceover_asr: VoiceoverAsrService | None = None,
        video_probe: VideoProbeService | None = None,
        reference_video_service: ReferenceVideoService | None = None,
    ) -> None:
        self.config = config
        self._voiceover_asr_override = voiceover_asr
        self._video_probe_override = video_probe

        # Exposed for tests and diagnostics.
        self.http = http
        self.task_runner = task_runner

        self._lock = threading.RLock()

        self.state = AppState(
            app_settings=default_settings.model_copy(deep=True),
        )

        # ProductionRun is global runtime state, not a voiceover-owned detail.
        # Restore it before routes can accept work so project-level single-flight
        # and retry semantics do not depend on the asynchronous tier-1 startup.
        from services.app_paths import projects_root as _production_projects_root
        from services.creation_runtime.timeline_subtitle_projector import (
            TimelineSubtitleProductionProjector,
        )
        from state.production_run_state import load_all_runs

        production_projects_root = _production_projects_root()
        try:
            restored_runs = load_all_runs(production_projects_root)
            self.state.production_runs.update(restored_runs)
            if restored_runs:
                _logger.info(
                    "[production-run] restored %d run(s) from disk",
                    len(restored_runs),
                )
        except Exception as exc:  # noqa: BLE001 - history cannot block app startup
            _logger.warning("[production-run] disk restore failed: %s", exc)

        from handlers.reference_video_handler import ReferenceVideoHandler
        self.reference_video = ReferenceVideoHandler(
            self.state.production_runs, task_runner, reference_video_service,
        )

        self.timeline_subtitle_production_projector = (
            TimelineSubtitleProductionProjector(
                runs=self.state.production_runs,
                projects_root=production_projects_root,
            )
        )
        interrupted_timeline_subtitles = (
            self.timeline_subtitle_production_projector.recover_interrupted_runs()
        )
        if interrupted_timeline_subtitles:
            _logger.info(
                "[production-run] marked %d interrupted timeline subtitle run(s)",
                interrupted_timeline_subtitles,
            )

        # ============================================================
        # Handlers (wired in dependency order)
        # ============================================================

        self.settings = SettingsHandler(
            state=self.state,
            lock=self._lock,
            config=config,
        )
        self.settings.load_settings(default_settings)

        self.health = HealthHandler()

        # Phase 2: every Gemini call goes through relay.openaicut.com which
        # holds the real key server-side. Handlers receive the end-user's
        # JWT (which the relay swaps for the Gemini key on the way upstream).
        # See _gemini_credential_source() above.
        _gemini_api_key_source = _gemini_credential_source

        self.prompt_optimize = PromptOptimizeHandler(
            state=self.state,
            lock=self._lock,
            config=config,
            http=http,
            gemini_key_source=_gemini_api_key_source,
        )

        # 阿杜导演 live bridge —— 外部 agent ⇄ renderer 的打磨信箱(纯内存,自带锁)。
        self.project_bridge = ProjectBridgeHandler()

        # 阿杜接活：外部助手(MCP/命令行)经窄门派活，复用同一信箱；授权记录在 App 私有目录。
        from handlers.assistant_gateway_handler import AssistantGatewayHandler
        from services.app_paths import app_data_root
        self.assistant_gateway = AssistantGatewayHandler(
            self.project_bridge, state_dir=app_data_root() / "assistant-gateway")

        # Agent 驾驶模式 —— CLI 接管期间界面上锁 + 实时进度可视化(纯内存,自带锁)。
        from handlers.agent_session_handler import AgentSessionHandler
        self.agent_session = AgentSessionHandler()

        # AI-native creation intake exists before a project is materialized.
        # Keep it in app-owned state so an interrupted conversation can resume
        # without depending on the user's project media root.
        from handlers.creation_session_handler import CreationSessionHandler
        from services.app_paths import app_data_root as _creation_app_data_root
        from state.conversation_database import ConversationDatabase
        conversation_db = ConversationDatabase(
            _creation_app_data_root() / "conversations.sqlite3",
            legacy_root=_creation_app_data_root() / "creation-sessions",
        )
        conversation_db.recover_interrupted()
        self.creation_sessions = CreationSessionHandler(
            conversation_db, journal=conversation_db,
        )



        # ── BGM 音乐库 (跨工程共享 catalog + 文件) ───────────────────────────
        # 单例,所有路由 (timeline-ai 推荐 + bgm-library CRUD) 共享同一份 catalog
        # 缓存。文件落到 app_data_root()/bgm-library/。无 GPU / 模型依赖,
        # 启动开销 < 5ms,放在最前面初始化没影响其它路径。
        from services.bgm_library_service import BgmLibraryServiceImpl
        self.bgm_library = BgmLibraryServiceImpl()

        # SFX 音效库 — 镜像 BGM 但分类轴是 category（动作类型）。catalog
        # 落 app_data_root()/sfx-library/，初始 curated.json 30 条覆盖 9
        # 类（impact/whoosh/ui/foley/ambient_short/vocal/tech/magic/transition）。
        from services.sfx_library_service import SfxLibraryServiceImpl
        self.sfx_library = SfxLibraryServiceImpl()

        # ── v2.1 §B-1 — 横向 AI service（6 个）─────────────────────────────
        # Stateless / cache-only 的 5 个：立刻实例化，无 key 也能 init（is_
        # configured() 返回 False，UI 显示"未启用"）。startup_cfg 拉到后由
        # _wire_v21_services_credentials() 注入 key。
        # 不阻塞 __init__，cold-start 零开销。
        from services.app_paths import app_data_root  # type: ignore[import-untyped]
        from services.pexels_service import PexelsServiceImpl
        from services.pixabay_service import PixabayServiceImpl
        from services.visual_similarity_service import VisualSimilarityServiceImpl
        from services.beat_detection_service import BeatDetectionServiceImpl
        from services.loudness_measure_service import LoudnessMeasureServiceImpl
        from services.silence_detect_service import SilenceDetectServiceImpl
        _v21_media_cache = app_data_root() / "media-cache"
        self.pexels = PexelsServiceImpl(cache_dir=_v21_media_cache / "pexels")
        self.pixabay = PixabayServiceImpl(cache_dir=_v21_media_cache / "pixabay")
        self.visual_similarity = VisualSimilarityServiceImpl()
        self.beat_detection = BeatDetectionServiceImpl()
        # 最后一公里·统一响度的测量端(ffmpeg loudnorm)。纯 DSP,构造不跑 ffmpeg,
        # 仅 measure() 时 spawn。路由 /finishing/loudness-scan 走 getattr 兜底。
        self.loudness_measure = LoudnessMeasureServiceImpl()
        # 最后一公里·内容感知去废话的检测端(ffmpeg silencedetect)。纯阈值 DSP,构造不跑
        # ffmpeg,仅 measure() 解码音轨。路由 /finishing/silence-scan 走 getattr 兜底。
        self.silence_detect = SilenceDetectServiceImpl()
        # Humanizer 依赖 LLMService — 延迟到 startup_cfg 拉到后构造（需要
        # claude/anthropic api_key）。先放 None，_init_popcut_handler 里 wire。
        self.humanizer = None  # type: ignore[assignment]

        # ── Tier-1 handlers (popcut / media+Motion / subtitle / vlog) ──
        # 这几个 init 加起来 ~5s,且其中 _init_popcut_handler 还会做
        # _fetch_startup_config_blocking() 网络请求(1-16s)。它们都属于
        # "进入对应项目类型才需要"的 tier-1 — 启动时同步跑会让 Electron 探测
        # "Server running on..." 至少多等 5-10s,体验是"正在启动后端服务"
        # banner 长时间转。
        #
        # 改成 daemon thread 后台串行跑(必须串行 — vlog/subtitle 共享
        # _init_media_services 创建的 _video_probe_service)。AppHandler.__init__ 立刻
        # 返回,uvicorn 拿到 socket 即开始服务。Tier-1 路由用 getattr None
        # 检查 + 503 兜底(跟 bgm_library 同套模式),首屏 Home 不依赖
        # tier-1(cover 走 localStorage cache)。
        #
        # 同步等待场景:调用方需要确保 tier-1 就绪时调
        # ``self.wait_for_tier1_ready(timeout=...)``。
        self.popcut = None  # type: ignore[assignment]
        self.speech_tools: SpeechToolsHandler | None = None
        self.motion = None  # type: ignore[assignment]
        self.subtitle = None  # type: ignore[assignment]
        self.creation_translation = None  # type: ignore[assignment]
        self.creation_motion = None  # type: ignore[assignment]
        self.vlog = None  # type: ignore[assignment]
        self._provider_refresh_lock = threading.RLock()
        self._tier1_ready_event = threading.Event()
        self._tier1_init_error: BaseException | None = None
        threading.Thread(
            target=self._init_tier1_background,
            name="adudir-tier1-init",
            daemon=True,
        ).start()

    def _init_tier1_background(self) -> None:
        """Serially init the tier-1 handlers in the right order
        (vlog/subtitle depend on the media services for the shared video probe).
        Errors are captured so ``wait_for_tier1_ready`` can surface them
        rather than silently hanging routes."""
        import time as _time
        t0 = _time.time()
        try:
            self._init_popcut_handler()
            self._init_media_services()
            self._init_subtitle_handler()
            self._init_vlog_handler()
            # Login may race tier-1 construction. Re-publish the latest cached
            # credentials after every credential-bound handler exists; an auth
            # refresh thread that finishes later will perform the same step.
            self._apply_runtime_provider_config(_fetch_startup_config())
            _logger.info(
                "[startup] tier-1 handlers ready in %.2fs",
                _time.time() - t0,
            )
            self._init_telemetry()
        except BaseException as exc:   # noqa: BLE001 — record + re-raise via event
            self._tier1_init_error = exc
            _logger.exception("[startup] tier-1 handler init failed")
        finally:
            self._tier1_ready_event.set()

    def _init_telemetry(self) -> None:
        """启动 app→admin 运营遥测上报(心跳/健康/作业/错误)。best-effort,
        失败不影响启动。后端状态固定 alive
        (能跑到这里说明 tier-1 起来了)。"""
        try:
            import platform as _platform
            from services.telemetry_client.telemetry_client import init_telemetry

            init_telemetry(
                app_version=os.environ.get("ADUDIR_APP_VERSION", "1.3.5"),
                platform=f"{_platform.system()} {_platform.machine()}",
                backend_status_fn=lambda: "alive",
            )
        except Exception as exc:  # noqa: BLE001 — telemetry must never break startup
            _logger.warning("[telemetry] init skipped: %s", exc)

    def wait_for_tier1_ready(self, timeout: float = 30.0) -> bool:
        """Block until ``_init_tier1_background`` finishes (or timeout).

        Returns True if init completed (success OR captured failure — caller
        should check ``self.popcut is None`` etc. to distinguish), False on
        timeout. Use sparingly — most routes can just check the attr for
        None and return 503 to let the frontend retry."""
        return self._tier1_ready_event.wait(timeout)

    _ensure_video_gen_lock = _threading.Lock()

    def _apply_runtime_provider_config(
        self,
        startup_cfg: dict[str, object],
        *,
        expected_generation: int | None = None,
    ) -> bool:
        """Rebuild every live service that stores a provider key by value.

        Dynamic/callback-backed services need no replacement because they read
        ``_get_api_key`` or ``user_token`` per call. This method covers the
        remaining PopCut, stock-media, avatar, lipsync, music, and SFX clients.
        An explicit empty config means logout/account transition: only local
        environment overrides remain available.
        """
        if (
            expected_generation is not None
            and expected_generation != _startup_config_generation
        ):
            return False

        jimeng_api_key = _provider_key("jimeng-api-key", "JIMENG_API_KEY", startup_cfg)
        seedance2_key = os.environ.get("JIMENG_SEEDANCE2_API_KEY", "").strip()
        volcengine_ak = _provider_key("volcengine-ak", "VOLCENGINE_AK", startup_cfg)
        volcengine_sk = _provider_key("volcengine-sk", "VOLCENGINE_SK", startup_cfg)
        siliconflow_key = _provider_key("siliconflow", "SILICONFLOW_API_KEY", startup_cfg)
        kling_key = _provider_key("kling", "KLING_API_KEY", startup_cfg)
        pexels_key = _provider_key("pexels", "PEXELS_API_KEY", startup_cfg)
        pixabay_key = _provider_key("pixabay", "PIXABAY_API_KEY", startup_cfg)

        from services.image_gen_service.ark_image_gen_service import ArkImageGenService
        from services.image_gen_service.jimeng_image_gen_service import JimengImageGenService
        from services.image_gen_service.siliconflow_image_gen_service import (
            SiliconFlowImageGenService,
        )
        from services.video_gen_service.jimeng_video_gen_service import JimengVideoGenService
        from services.video_gen_service.kling_video_gen_service import KlingVideoGenService

        if jimeng_api_key:
            image_gen = ArkImageGenService(api_key=jimeng_api_key)
        elif volcengine_ak and volcengine_sk:
            image_gen = JimengImageGenService(
                access_key=volcengine_ak,
                secret_key=volcengine_sk,
            )
        else:
            image_gen = ArkImageGenService(api_key="")

        video_gen = None
        if jimeng_api_key or seedance2_key:
            video_gen = JimengVideoGenService(
                api_key=jimeng_api_key or seedance2_key,
                seedance2_api_key=seedance2_key or jimeng_api_key,
            )
        elif kling_key:
            video_gen = KlingVideoGenService(api_key=kling_key)

        siliconflow = (
            SiliconFlowImageGenService(api_key=siliconflow_key)
            if siliconflow_key
            else None
        )
        kling = KlingVideoGenService(api_key=kling_key) if kling_key else None

        motion_presenters = _build_motion_presenter_providers(startup_cfg) if getattr(self, "motion", None) is not None else None
        motion_speech = _build_motion_speech_providers(startup_cfg) if getattr(self, "motion", None) is not None else None

        with self._provider_refresh_lock:
            if (
                expected_generation is not None
                and expected_generation != _startup_config_generation
            ):
                return False

            self.pexels.set_api_key(pexels_key or None)
            self.pixabay.set_api_key(pixabay_key or None)

            if self.popcut is not None:
                self.popcut.attach_image_gen(image_gen)
                self.popcut.attach_video_gen(video_gen)
                self.popcut.set_extra_image_provider("siliconflow", siliconflow)
                self.popcut.set_extra_video_provider("kling", kling)
                # Grok is lazy and callback-backed, but a previously-created
                # instance embeds the old key. Drop it so the next call resolves
                # against the current account. Local Dreamina and Veo remain.
                self.popcut.set_extra_video_provider("grok", None)

            motion = getattr(self, "motion", None)
            if motion is not None and motion_presenters is not None:
                motion.replace_presenter_providers(motion_presenters)
            if motion is not None and motion_speech is not None:
                motion.replace_speech_providers(**motion_speech)

        _logger.info(
            "[provider-refresh] applied generation=%s short_drama=%s motion=%s",
            expected_generation if expected_generation is not None else "current",
            self.popcut is not None,
            getattr(self, "motion", None) is not None,
        )
        return True

    def on_user_auth_changed(self) -> "_threading.Thread | None":
        """Clear the previous account immediately, then hydrate the new JWT."""
        import user_token as _user_token

        invalidate_startup_config_cache()
        generation = _startup_config_generation
        token = _user_token.get()
        _clear_user_scoped_runtime_caches(generation=generation)

        # Never keep the previous account's by-value clients alive while the
        # replacement request is in flight (or after logout).
        self._apply_runtime_provider_config({}, expected_generation=generation)
        if not token:
            return None

        def _worker() -> None:
            try:
                startup_cfg = _fetch_startup_config_blocking(
                    _expected_generation=generation,
                )
                if (
                    generation != _startup_config_generation
                    or _user_token.get() != token
                ):
                    return
                self._apply_runtime_provider_config(
                    startup_cfg,
                    expected_generation=generation,
                )
                _fetch_remote_prompts(_expected_generation=generation)
            except Exception as exc:  # noqa: BLE001 — auth hydration is best-effort
                _logger.warning("[provider-refresh] authenticated refresh failed: %s", exc)

        thread = _threading.Thread(
            target=_worker,
            name="provider-auth-refresh",
            daemon=True,
        )
        thread.start()
        return thread

    def ensure_video_gen(self) -> bool:
        """Self-heal the video-gen service when it failed to build at startup.

        ``_init_popcut_handler`` constructs ``video_gen`` ONCE from a single
        blocking startup-config fetch. If that fetch timed out (slow proxy /
        VPN) or ran before the end-user session reached Python, ``video_gen``
        stays ``None`` for the WHOLE session with no recovery — and the user
        sees "视频生成 API key 未下发" even after logging in.

        This lazily re-fetches the key (busting any negative cache from the
        failed cold-start) and rebuilds ``video_gen`` + a real-keyed
        ``image_gen`` in place. Idempotent + cheap once healed (early-returns
        when a service already exists). Returns True if video-gen is available
        after the attempt. Never touches billing.
        """
        if self.popcut is None:
            return False
        if self.popcut.video_gen is not None:
            return True

        with self._ensure_video_gen_lock:
            # Re-check under lock — a concurrent caller may have healed it.
            if self.popcut.video_gen is not None:
                return True

            # Bust the (possibly empty / negative) cache so we hit the network
            # fresh instead of replaying the failed cold-start result.
            invalidate_startup_config_cache()
            generation = _startup_config_generation
            startup_cfg = _fetch_startup_config_blocking(
                _expected_generation=generation,
            )
            self._apply_runtime_provider_config(
                startup_cfg,
                expected_generation=generation,
            )
            available = self.popcut.video_gen is not None
            if not available:
                _logger.warning(
                    "[ensure_video_gen] no video provider after authenticated refresh"
                )
            return available

    def _init_popcut_handler(self) -> None:
        """Lazily import and wire PopCut services so heavy deps don't break tests.

        Key resolution order (highest priority wins):
          1. Admin panel API (https://adudir.com/api/api-keys/by-platform/{platform})
          2. Environment variables (backend/.env)
        """
        import os
        from dotenv import load_dotenv
        load_dotenv()  # reads backend/.env when running locally

        # --- Resolve keys (admin panel takes priority over .env) ---
        import user_token as _user_token
        _logger.info(
            "[短剧制作] Fetching startup-config from admin panel (auth=%s)...",
            "user-session" if _user_token.get() else (
                "legacy-service" if os.environ.get("ADMIN_SERVICE_TOKEN") else "missing"
            ),
        )
        # NOTE: popcut needs the keys SYNCHRONOUSLY at init time because
        # video_gen / image_gen services are constructed by VALUE (not by
        # callback) — see the ``ArkImageGenService(api_key=jimeng_api_key)``
        # / ``JimengVideoGenService(api_key=jimeng_api_key)`` patterns
        # below. The default ``_fetch_startup_config`` returns an empty
        # payload during the cold-start warmup window (~1.8s on first
        # boot) which would leave video_gen=None forever for this session.
        # Use the blocking variant here to guarantee freshness; users
        # accept a one-time ~1.8s init delay over silent "video gen not
        # configured" errors mid-session.
        startup_cfg = _fetch_startup_config_blocking()
        # Phase 2: Gemini credentials are not pulled from startup-config —
        # the relay holds the server-side key. We register Gemini services
        # unconditionally; they'll fail at call-time when no user is logged
        # in (clean 401 → frontend login modal).
        jimeng_api_key = _get_api_key("jimeng-api-key", startup_cfg) or os.environ.get("JIMENG_API_KEY", "")
        # Seedance 2.0 uses a separate key (coexists with jimeng_api_key; see backend/.env).
        # Admin panel routing intentionally not wired — env-only for now.
        jimeng_seedance2_key = os.environ.get("JIMENG_SEEDANCE2_API_KEY", "")
        volcengine_ak = _get_api_key("volcengine-ak", startup_cfg) or os.environ.get("VOLCENGINE_AK", "")
        volcengine_sk = _get_api_key("volcengine-sk", startup_cfg) or os.environ.get("VOLCENGINE_SK", "")
        siliconflow_key = _get_api_key("siliconflow", startup_cfg) or os.environ.get("SILICONFLOW_API_KEY", "")
        kling_key = _get_api_key("kling", startup_cfg) or os.environ.get("KLING_API_KEY", "")

        # ── v2.1 §B-1g — wire 横向 service 凭据 ───────────────────────────
        # Pexels / Pixabay / Freesound 走 admin panel `provider_credentials`，
        # Edge TTS 无需 key（已 init），Humanizer 走 claude llm。
        pexels_key = _get_api_key("pexels", startup_cfg) or os.environ.get("PEXELS_API_KEY", "")
        pixabay_key = _get_api_key("pixabay", startup_cfg) or os.environ.get("PIXABAY_API_KEY", "")
        self.pexels.set_api_key(pexels_key or None)
        self.pixabay.set_api_key(pixabay_key or None)
        _logger.info(
            "[v2.1] media keys: pexels=%s pixabay=%s",
            "found" if pexels_key else "EMPTY",
            "found" if pixabay_key else "EMPTY",
        )
        _gemini_base_url_diag = os.environ.get("GEMINI_BASE_URL", "").strip() or "DEFAULT(google)"
        _logger.info("[短剧制作] GEMINI_BASE_URL=%s", _gemini_base_url_diag)
        _logger.info(
            "[短剧制作] keys: gemini=via-relay jimeng=%s jimeng_seedance2=%s volcengine=%s siliconflow=%s kling=%s",
            "found" if jimeng_api_key else "EMPTY",
            "found" if jimeng_seedance2_key else "EMPTY",
            "found" if (volcengine_ak and volcengine_sk) else "EMPTY",
            "found" if siliconflow_key else "EMPTY",
            "found" if kling_key else "EMPTY",
        )

        from services.llm_service.gemini_llm_service import GeminiLLMService
        from services.image_gen_service.ark_image_gen_service import ArkImageGenService
        from services.image_gen_service.jimeng_image_gen_service import JimengImageGenService
        from services.image_gen_service.siliconflow_image_gen_service import SiliconFlowImageGenService
        from services.video_gen_service.jimeng_video_gen_service import JimengVideoGenService
        from services.video_gen_service.kling_video_gen_service import KlingVideoGenService

        # 即梦 WEB（jimeng-web）路线 2026-04 起因 ret=4010 风控彻底失效，
        # 2026-05 删除整套 service + 2K 超分能力（唯一靠 web upscale 端点撑）。
        # 用户走 Seedance API（火山 Ark）/ Jimeng CLI / Veo / Grok 替代。

        # Image gen: prefer Ark Seedream, fallback to 即梦 HMAC
        if jimeng_api_key:
            image_gen = ArkImageGenService(api_key=jimeng_api_key)
            _logger.info("[短剧制作] Image gen: ArkImageGenService (Seedream)")
        elif volcengine_ak and volcengine_sk:
            image_gen = JimengImageGenService(access_key=volcengine_ak, secret_key=volcengine_sk)
            _logger.info("[短剧制作] Image gen: JimengImageGenService (HMAC fallback)")
        else:
            image_gen = ArkImageGenService(api_key="")
            _logger.warning("[短剧制作] Image gen: ArkImageGenService with EMPTY key — image generation will fail")

        # Video gen: prefer Seedance API, fallback to Kling.
        video_gen = None
        if jimeng_api_key:
            video_gen = JimengVideoGenService(
                api_key=jimeng_api_key,
                seedance2_api_key=jimeng_seedance2_key,
            )
        elif jimeng_seedance2_key:
            # Only the 2.0 key is set — still functional for Seedance 2.0 model IDs.
            video_gen = JimengVideoGenService(
                api_key=jimeng_seedance2_key,
                seedance2_api_key=jimeng_seedance2_key,
            )
        elif kling_key:
            video_gen = KlingVideoGenService(api_key=kling_key)

        # Extra providers for per-request routing
        extra_image_providers: dict[str, object] = {}
        if siliconflow_key:
            extra_image_providers["siliconflow"] = SiliconFlowImageGenService(api_key=siliconflow_key)
        # Gemini image generation (Nano Banana). Phase 2: registered
        # unconditionally; calls require a logged-in user (Worker rejects
        # otherwise). The api_key callable returns the user JWT, which
        # the relay swaps for the server-side Gemini key.
        from services.image_gen_service.gemini_image_gen_service import GeminiImageGenService
        extra_image_providers["gemini"] = GeminiImageGenService(
            api_key=_gemini_credential_source,
        )

        # GPT image gen — 通过 ADuDir API 通路
        # 调 gpt-image-2 / gpt-image-1.5。registered unconditionally；缺 base_url/api_key 时
        # text_to_image() 在 call-time 抛 ChatGPTImageGenError，frontend 收
        # 到清晰的 500 而不是路由直接 fall-through 到 Ark。
        from services.image_gen_service.chatgpt_image_gen_service import ChatGPTImageGenService
        # Lazy lookups shared by the image + LLM ChatGPT services — same proxy.
        _chatgpt_base_src = lambda: (  # noqa: E731 — local helper
            _get_api_key("chatgpt-proxy-base-url")
            or os.environ.get("CHATGPT_PROXY_BASE_URL", "https://codex.adudir.com/api/v1")
        )
        _chatgpt_key_src = lambda: (  # noqa: E731 — local helper
            _get_api_key("chatgpt-proxy-api-key")
            or os.environ.get("CHATGPT_PROXY_API_KEY", "")
        )
        extra_image_providers["chatgpt"] = ChatGPTImageGenService(
            base_url=_chatgpt_base_src,
            api_key=_chatgpt_key_src,
        )

        # ChatGPT LLM (gpt-5.6-* / codex-auto-review) — 同一个 ADuDir Codex
        # API 通路,POST /api/v1/chat/completions。跟图片服务共享 base_url/api_key 配置项。
        # 注册到 LLMRouter("chatgpt"); PopcutHandler 通过 router 按 model
        # 前缀(gpt-*) 路由到这里，普通对话默认走 GPT。
        from services.llm_service.chatgpt_llm_service import ChatGPTLLMService
        from services.llm_service.model_policy import EXECUTION_MODEL
        from services.llm_service.llm_router import LLMRouter
        _gemini_llm_default = GeminiLLMService(api_key=_gemini_credential_source)
        # Anthropic Claude 暂停接入 —— api.anthropic.com 在 CN 被墙，未挂自有 relay。
        # 仍把 "anthropic" 注册到 router 但用 raise 桩，遗留代码（如旧 project
        # 文件指定 claude-* model）触发时给清晰错误而不是静默 fall-through 到 Gemini。
        # 恢复路径：把 _ClaudeDisabledStub 替换回 ClaudeLLMService + base 改成 relay。
        class _ClaudeDisabledStub:
            def chat(self, **_kwargs: Any) -> str:
                raise RuntimeError(
                    "Anthropic Claude 暂停服务 —— 未挂自有 relay（api.anthropic.com 在 CN 被墙）。"
                    "请改用 Gemini 或 ChatGPT 模型。"
                )

        _chatgpt_llm_default = ChatGPTLLMService(
            base_url=_chatgpt_base_src, api_key=_chatgpt_key_src,
            model=EXECUTION_MODEL,
        )
        llm_router = LLMRouter(
            default=_chatgpt_llm_default,
            providers={
                "chatgpt": _chatgpt_llm_default,
                "gemini": _gemini_llm_default,
                "anthropic": _ClaudeDisabledStub(),
            },
        )
        from handlers.creation_discussion_handler import CreationDiscussionHandler
        self.creation_discussion = CreationDiscussionHandler(
            sessions=self.creation_sessions,
            llm_router=llm_router,
        )
        # Humanizer is part of the same model-routing surface as every other
        # text operation. Claude is intentionally disabled in this build, so
        # binding this service directly to Claude silently skipped polishing
        # every generated voiceover shot. Reuse the live router and its Gemini
        # relay instead; HumanizerService still preserves the original text if
        # the routed call fails.
        from services.humanizer_service import HumanizerServiceImpl
        from services.llm_service.motiongit_chat_llm import MotionGitPreferredLLM, motiongit_chat_from_env
        # 总指挥 11-15（免登录）：关联了 MotionGit Key 时，字幕「AI 润色」走 MotionGit 的 Aripu
        self.humanizer = HumanizerServiceImpl(
            llm=MotionGitPreferredLLM(motiongit_chat_from_env(), llm_router),
            model="gemini-flash-latest",
        )

        extra_video_providers: dict[str, object] = {}
        if kling_key:
            extra_video_providers["kling"] = KlingVideoGenService(api_key=kling_key)

        chatgpt_proxy_url = (
            _get_api_key("chatgpt-proxy-base-url")
            or os.environ.get("CHATGPT_PROXY_BASE_URL", "https://codex.adudir.com/api/v1")
        )
        _logger.info(
            "[短剧制作] Service init: gemini=via-relay jimeng_api=%s kling=%s siliconflow=%s chatgpt_proxy=%s video_gen=%s",
            "OK" if jimeng_api_key else "MISSING",
            "OK" if kling_key else "MISSING",
            "OK" if siliconflow_key else "MISSING",
            "OK" if chatgpt_proxy_url else "MISSING",
            type(video_gen).__name__ if video_gen else "None",
        )

        # settings_ref = self.settings  # unused while 即梦 WEB 路线暂停
        # Use a lambda so the LLM service reads the live settings value on each call —
        # users who add the Gemini key via the settings UI after startup don't need to restart.
        # Reference video V2 + V3 stack — 翻拍线路独立于 V0 路径。注意此时
        # ``_init_media_services`` 还没跑,``self._video_probe_service``
        # 尚未赋值,所以这里**自己** new 一个 ``VideoProbeServiceImpl``,
        # 不跟 media services 那个共享实例(probe 是无状态服务,多实例无害)。
        # 这样 popcut 完全不依赖后续 handler 的初始化顺序。
        from services.reference_video_analysis_service import (
            GeminiReferenceVideoAnalysisService,
        )
        from services.shot_plan_service import GeminiShotPlanService
        from services.story_understanding_service import (
            GeminiStoryUnderstandingService,
        )
        from services.subtitle_service import GeminiMultilangAsrService as _RefV2Asr
        from services.video_probe_service import VideoProbeServiceImpl as _RefV2Probe

        _ref_v2_probe = _RefV2Probe()

        # ASR 走 multilang Flash(短剧旁白通常单语,Flash 够;Pro 留给主转写)
        _ref_v2_asr = _RefV2Asr(
            api_key=_gemini_credential_source,
            model=lambda: "gemini-flash-latest",
        )
        _ref_v2_analysis = GeminiReferenceVideoAnalysisService(
            api_key=_gemini_credential_source,
            probe=_ref_v2_probe,
        )

        # V4：Stage A 故事理解 + Stage B 叙事级分镜规划。两个 Pro 服务
        # 都是 best-effort 单次调用 — 用户没登录或配额不够时方法会抛
        # 人话错误，PopcutHandler.process_reference_video_v4 翻成 503。
        _v4_story_understanding = GeminiStoryUnderstandingService(
            api_key=_gemini_credential_source,
        )
        _v4_shot_plan = GeminiShotPlanService(
            api_key=_gemini_credential_source,
        )

        # Stash on AppHandler so the /api/llm/models endpoint (Phase 2) can
        # ask which providers are actually wired up at runtime.
        self.llm_router = llm_router

        # 启动 LLM catalog 后台 refresh — 拉 admin-panel /api/llm-models
        # 覆盖硬编码列表。新模型(GPT-5.5 等)admin 那边加一行,这里 5 分钟
        # 内同步,picker 不用发新版客户端就能看到。失败保持本地兜底,不阻塞.
        from services.llm_service.model_registry import start_background_refresh
        start_background_refresh()
        from services.app_paths import projects_root as _projects_root
        from services.creation_runtime.screenplay_video_projector import (
            ScreenplayVideoProductionProjector,
        )
        from services.creation_runtime.screenplay_asset_projector import (
            ScreenplayAssetProductionProjector,
        )
        self.screenplay_video_production_projector = ScreenplayVideoProductionProjector(
            runs=self.state.production_runs,
            projects_root=_projects_root(),
        )
        self.screenplay_asset_production_projector = ScreenplayAssetProductionProjector(
            runs=self.state.production_runs,
            projects_root=_projects_root(),
        )
        self.popcut = PopcutHandler(
            llm=_chatgpt_llm_default,
            image_gen=image_gen,
            video_gen=video_gen,
            extra_image_providers=extra_image_providers,
            extra_video_providers=extra_video_providers,
            llm_router=llm_router,
            prompt_overrides=_fetch_remote_prompts(),
            billing_client=BillingClient(),
            reference_v2_analysis_service=_ref_v2_analysis,
            multilang_asr=_ref_v2_asr,
            video_probe=_ref_v2_probe,
            audio_extractor=lambda src, dst: _ref_v2_probe.extract_audio(src, dst),
            audio_separation_service=None,   # 媒体服务就绪后回填(见 _init_media_services)
            story_understanding_service=_v4_story_understanding,
            shot_plan_service=_v4_shot_plan,
            video_run_projector=self.screenplay_video_production_projector,
            asset_run_projector=self.screenplay_asset_production_projector,
            video_ingest_service=_make_video_ingest_service(),
        )

    def _init_media_services(self) -> None:
        """Wire the shared speech and media services, then Motion.

        TTS (preview and Motion's AI 配音), ASR (timeline subtitles, Motion
        transcription), the shared video probe, quality scan, audio separation
        and video captions. The old 口播 (voiceover) project handler that used to
        own this wiring was removed on 11-14; its project files stay on disk.
        """
        import os

        from services.tts_service.fake_tts_service import FakeTtsService
        from services.tts_service.gemini_tts_service import GeminiTtsService
        from services.tts_service.tts_service import TtsError
        from services.tts_service.volcengine_tts_service import VolcengineTtsService
        from services.tts_service.volcengine_tts_v1_service import VolcengineTtsV1Service
        from services.audio_separation_service import AudioSeparationServiceImpl
        from services.video_caption_service import VideoCaptionServiceImpl
        from services.video_probe_service import VideoProbeServiceImpl
        from services.video_quality_service import VideoQualityServiceImpl
        from services.voiceover_asr_service import (
            GeminiVoiceoverAsrService,
            VoiceoverAsrError,
            VolcengineVoiceoverAsrService,
        )
        from services.app_paths import projects_root
        data_root = projects_root()

        # Volcengine 大模型 TTS (openspeech.bytedance.com) has ITS OWN credential
        # pair — an ``app_id`` and an ``access_token`` — that are distinct from
        # the Ark Bearer token used for Seedance (``jimeng-api-key``). The two
        # services share a vendor but not an auth system, so we read two
        # separate admin-panel entries here. Env-var fallbacks follow the
        # historical names for local dev convenience.
        def _volc_tts_app_id() -> str:
            return (
                _get_api_key("volcengine-tts-app-id")
                or os.environ.get("VOLCENGINE_TTS_APP_ID", "")
            )

        def _volc_tts_access_token() -> str:
            return (
                _get_api_key("volcengine-tts-access-token")
                or os.environ.get("VOLCENGINE_TTS_ACCESS_TOKEN", "")
            )
        def _volc_tts_api_key() -> str:
            # New-console single API Key; supersedes the app_id + token
            # pair when present. Pulled from admin-panel.
            return _get_api_key("volcengine-tts-api-key") or os.environ.get("VOLCENGINE_TTS_API_KEY", "")
        volcengine_tts = VolcengineTtsService(
            app_id=_volc_tts_app_id,
            access_token=_volc_tts_access_token,
            api_key=_volc_tts_api_key,
        )
        # 声音复刻 2.0「高质量」客户端:resource_id=seed-icl-2.0 走 V3 大模型 TTS。
        # 火山 2025-10 发布的 Doubao-Seed-ICL 2.0(相似度 97.5%、带情感理解)音质显著高于
        # 旧 V1 /api/v1/tts + cluster=volcano_icl(ICL 1.0)。克隆音色(阿杜)优先走这条;
        # 账号未开通 seed-icl-2.0 资源时,调用方自动回退到 V1(下方 _TtsRouter),非破坏。
        # 备注:克隆已按 ICL 2.0(model_type=1)训练,与 seed-icl-2.0 合成资源匹配。
        volcengine_tts_icl2 = VolcengineTtsService(
            app_id=_volc_tts_app_id,
            access_token=_volc_tts_access_token,
            api_key=_volc_tts_api_key,
            resource_id="seed-icl-2.0",
        )
        # Secondary client for cloned-voice synthesis. Uses V1
        # /api/v1/tts with ``app.cluster = volcano_icl`` — the route
        # Volcengine recommends for 声音复刻 playback when the V3
        # seed-icl-* resource isn't provisioned on the account.
        volcengine_tts_v1 = VolcengineTtsV1Service(
            api_key=_volc_tts_api_key,
            access_token=_volc_tts_access_token,
            app_id=_volc_tts_app_id,
            # 逐音色效果档来自账号绑定(voice_profiles.model_type);取代写死 env map。
            model_type_source=_account_model_type_for_speaker,
        )
        # 短剧配音 = 库存 bigtts 音色（无克隆），走已开通的 V3 seed-tts-1.0
        # （与 voiceover / 音色 demo 同一条通路）。原 V1 /api/v1/tts 很多账号未开通
        # tts.sync.level1 → 403 code 3001，故配音不再用 V1。事后注入（同 _audio_separation）。
        from services.tts_service.volcengine_dubbing_tts_service import VolcengineDubbingTtsService
        cast(Any, self.popcut)._dubbing_tts = VolcengineDubbingTtsService(volcengine_tts)  # noqa: SLF001
        _ = volcengine_tts_v1  # V1 复刻 TTS 仍保留给声音复刻播放，配音不再用
        # ru/ko 火山无音色 → Gemini TTS（复用账号 Gemini key，与 LLM/ASR 同源）。
        from services.tts_service.gemini_dubbing_tts_service import GeminiDubbingTtsService
        cast(Any, self.popcut)._dubbing_tts_gemini = GeminiDubbingTtsService(  # noqa: SLF001
            api_key=_gemini_credential_source,
        )
        # Gemini TTS shares the Gemini API key with the LLM/ASR services —
        # no extra admin-panel entry.
        gemini_tts = GeminiTtsService(api_key=_gemini_credential_source)
        fake_tts = FakeTtsService()
        # 本地真音轨回退:云端 TTS 无凭据/未登录时,用 macOS ``say`` 出真中文语音
        # (双人账号逐镜可切男女声),取代静音 Fake。非 macOS / 无 say 时仍用 Fake。
        from services.tts_service.say_tts_service import SayTtsService, is_available as _say_available
        local_tts: Any = SayTtsService() if _say_available() else fake_tts
        if _say_available():
            _logger.info("[voiceover] 本地 say TTS 可用 — 无云端凭据时回退到真中文音轨")

        class _TtsRouter:
            """Dispatch to the provider selected by ``app_settings.voiceover_tts_provider``.

            Semantics per provider:
              • ``volcengine`` — try Volcengine; on missing creds or TtsError
                fall back to silent Fake audio (preserves v0.1 behavior).
              • ``gemini``     — try Gemini (uses the shared Gemini API key);
                on missing key or TtsError fall back to Fake.

            Fake fallback is intentional so dev environments without any
            credentials still produce audio sized from narration length,
            keeping Reviewer Agent pacing logic exercisable offline.

            The Playground TTS preview endpoint uses ``provider_override``
            to force a specific backend regardless of the app-level setting
            (users want to compare outputs between providers without
            flipping a global toggle).
            """
            def __init__(self, state: AppState) -> None:
                self._state = state

            def synthesize(
                self,
                *,
                provider_override: str | None = None,
                custom_speaker_id: str | None = None,
                speech_rate: int | None = None,
                pitch_rate: int | None = None,
                emotion_text: str | None = None,
                **kw: object,
            ):  # type: ignore[no-untyped-def]
                provider = provider_override or self._state.app_settings.voiceover_tts_provider
                # A custom speaker_id only makes sense on Volcengine 声音复刻.
                # If someone sends one while asking for Gemini, upgrade to
                # Volcengine silently rather than dropping the reference voice.
                if custom_speaker_id and provider != "volcengine":
                    provider = "volcengine"
                # Rate / pitch overrides are Volcengine-only; upgrade provider
                # so user-specified prosody actually takes effect.
                if (speech_rate or pitch_rate) and provider != "volcengine":
                    provider = "volcengine"
                if provider == "gemini":
                    if not _gemini_credential_source():
                        _logger.warning(
                            "[voiceover] Gemini TTS selected but no user JWT — "
                            "user is not logged in. Falling back to silent Fake audio."
                        )
                        return local_tts.synthesize(**kw)  # type: ignore[arg-type]
                    try:
                        return gemini_tts.synthesize(**kw)  # type: ignore[arg-type]
                    except TtsError as exc:
                        _logger.warning("[voiceover] Gemini TTS failed, using Fake: %s", exc)
                        return local_tts.synthesize(**kw)  # type: ignore[arg-type]
                # Default: Volcengine. Accept either the new single API Key
                # or the legacy app_id + access_token pair.
                has_api_key = bool(_volc_tts_api_key())
                has_legacy = bool(_volc_tts_app_id() and _volc_tts_access_token())
                if not (has_api_key or has_legacy):
                    _logger.warning(
                        "[voiceover] Volcengine TTS credentials missing "
                        "(expect volcengine-tts-api-key for new console, "
                        "or volcengine-tts-app-id + volcengine-tts-access-token "
                        "for legacy) — falling back to silent Fake audio."
                    )
                    return local_tts.synthesize(**kw)  # type: ignore[arg-type]
                # Cloned voices (声音复刻, speaker_id prefix "S_") use the
                # V1 /api/v1/tts + cluster=volcano_icl route. The V3
                # unidirectional endpoint rejects these unless the
                # seed-icl-* resource is specifically enabled.
                if custom_speaker_id and custom_speaker_id.strip().startswith("S_"):
                    _clone_id = custom_speaker_id.strip()
                    # ① 高质量优先:声音复刻 2.0(seed-icl-2.0)走 V3 大模型 TTS。
                    _logger.info(
                        "[voiceover] 克隆声 %s → 走火山「高质量」豆包声音复刻 2.0 "
                        "(V3 seed-icl-2.0);失败才回退 V1 volcano_icl。",
                        _clone_id,
                    )
                    try:
                        return volcengine_tts_icl2.synthesize(
                            **kw,  # type: ignore[arg-type]
                            custom_speaker_id=_clone_id,
                            speech_rate=speech_rate,
                            pitch_rate=pitch_rate,
                            emotion_text=emotion_text,
                        )
                    except TtsError as exc_hq:
                        _logger.info(
                            "[voiceover] 声音复刻 2.0(seed-icl-2.0)不可用,回退 V1 volcano_icl: %s",
                            exc_hq,
                        )
                    # ② 回退:旧 V1 /api/v1/tts + volcano_icl(ICL 1.0,部分账号只开通这条)。
                    try:
                        speed_ratio = 1.0
                        if speech_rate:
                            # Map V3 speech_rate (-50..100, percent) → V1
                            # speed_ratio (roughly 0.5 .. 2.0).
                            speed_ratio = max(0.5, min(2.0, 1.0 + float(speech_rate) / 100.0))
                        return volcengine_tts_v1.synthesize(
                            text=cast("str", kw.get("text", "")),
                            voice_type=_clone_id,
                            out_dir=cast("Path", kw.get("out_dir")),
                            basename=cast("str", kw.get("basename", "clip")),
                            speed_ratio=speed_ratio,
                        )
                    except TtsError as exc:
                        _logger.warning("[voiceover] Volcengine 克隆 TTS(2.0+V1)都失败,using Fake: %s", exc)
                        return local_tts.synthesize(**kw)  # type: ignore[arg-type]
                try:
                    return volcengine_tts.synthesize(
                        **kw,  # type: ignore[arg-type]
                        custom_speaker_id=custom_speaker_id,
                        speech_rate=speech_rate,
                        pitch_rate=pitch_rate,
                        emotion_text=emotion_text,
                    )
                except TtsError as exc:
                    _logger.warning("[voiceover] Volcengine TTS failed, using Fake: %s", exc)
                    return local_tts.synthesize(**kw)  # type: ignore[arg-type]
        tts = _TtsRouter(self.state)

        # Standalone synth for the Playground TTS preview tab — no shot,
        # no project context. Same router so provider selection + Fake
        # fallback logic stays DRY.
        def _tts_preview(
            text: str, voice: str, out_dir: Path, basename: str,
            provider_override: str | None,
            custom_speaker_id: str | None = None,
            speech_rate: int | None = None,
            pitch_rate: int | None = None,
        ) -> tuple[str, int]:
            result = tts.synthesize(
                text=text,
                voice=voice,
                out_dir=out_dir,
                basename=basename,
                provider_override=provider_override,
                custom_speaker_id=custom_speaker_id,
                speech_rate=speech_rate,
                pitch_rate=pitch_rate,
            )
            return (result["audio_path"], result["duration_ms"])

        # Uploaded-video pipeline services. Probe requires ffmpeg/ffprobe on
        # PATH; ASR providers are picked at call time based on app_settings.
        real_probe_service = VideoProbeServiceImpl()
        probe_service = self._video_probe_override or real_probe_service
        # 暴露 probe 给 timeline_ai / popcut 路由使用（参考视频翻拍需要抽
        # 缩略图 + 关键帧）
        self._video_probe_service = real_probe_service

        # Asset-quality AI 精剪 — opencv-based black-frame / blur / static
        # detection. Cache per (path, mtime) under app_data so re-scanning
        # the same timeline is instant.
        from services.app_paths import app_data_root as _quality_app_root
        self._video_quality_service = VideoQualityServiceImpl(
            cache_dir=_quality_app_root() / "cache" / "video_quality",
        )

        # 智能配乐 "去除原 BGM" — Mel-Roformer / UVR vocal-instrumental
        # separation via audio-separator. Models download lazily on first
        # use; cached separation results live alongside other AI caches.
        self._audio_separation_service = AudioSeparationServiceImpl(
            cache_dir=_quality_app_root() / "cache" / "audio_separation",
            model_dir=_quality_app_root() / "cache" / "audio_separation_models",
        )
        # Backfill 给 popcut — popcut 在 media services init 之前就构造好了(顺序原因),
        # 那时 audio_separation 还没实例化,只能事后写进 popcut 的字段(V4 翻拍和配音的 BGM 分离用)。
        cast(Any, self.popcut)._audio_separation_service = self._audio_separation_service  # noqa: SLF001

        # 参考视频翻拍 — Gemini Flash 看关键帧反推 AIGC 提示词。
        # api_key 用 callable 注入（运行时换 key 不用重启）；模型固定
        # gemini-flash-latest（便宜快足够好）。
        self._video_caption_service = VideoCaptionServiceImpl(
            api_key=_gemini_credential_source,
            probe=probe_service,
        )
        gemini_asr = GeminiVoiceoverAsrService(api_key=_gemini_credential_source)
        # Volcengine ASR shares the same API key as Volcengine TTS — the
        # 新控制台 single API Key authorizes BOTH 大模型 TTS 和 ASR resources,
        # so we read one admin-panel entry rather than provisioning two.
        volcengine_asr = VolcengineVoiceoverAsrService(
            api_key=lambda: _get_api_key("volcengine-tts-api-key") or os.environ.get("VOLCENGINE_TTS_API_KEY", ""),
        )

        # Expose the real ASR service instances so timeline_ai routes can
        # pick by ``app_settings.voiceover_asr_provider`` and call
        # ``.transcribe()`` directly.
        self._voiceover_gemini_asr = gemini_asr
        self._voiceover_volcengine_asr = volcengine_asr
        # C10：关联了 MotionGit 账户 Key 时，时间线字幕的口播识别改走 MotionGit mg-asr（只扣 MotionGit 积分）。
        # Electron 启动后端时传入 Key 文件路径；这里每次现读，账户切换立即生效。
        from services.app_paths import app_data_root as _asr_app_data_root
        from services.voiceover_asr_service.motiongit_asr_service import (
            MotionGitAsrService, motiongit_base_url, read_motiongit_key_file,
        )
        self._voiceover_motiongit_asr = MotionGitAsrService(
            lambda: read_motiongit_key_file(os.environ.get("ADUDIR_MOTIONGIT_KEY_FILE")),
            base_url=motiongit_base_url(os.environ.get("ADUDIR_MOTIONGIT_BASE_URL")),
            client_version=os.environ.get("ADUDIR_APP_VERSION", "backend"),
            orders_dir=_asr_app_data_root() / "motiongit-asr-orders",
        )

        def _extract_audio(video_path: Path, out_path: Path) -> Path:
            """Demux audio track for the transcribe step. Propagates
            VideoProbeError unchanged so the handler can surface its
            Chinese-language messages (e.g. "视频无音轨") through the
            route's ValueError → 400 mapping."""
            return probe_service.extract_audio(video_path, out_path)

        def _transcribe(
            media_path: Path,
            language_hint: str | None,
            provider: str,
        ) -> dict[str, object]:
            # The route freezes the provider when it creates the durable run.
            # Do not read mutable settings again during the paid vendor call.
            chosen = self._voiceover_asr_override or (volcengine_asr if provider == "volcengine" else gemini_asr)
            try:
                r = chosen.transcribe(media_path, language_hint=language_hint)
            except VoiceoverAsrError:
                raise
            return {
                "language": r.language,
                "full_text": r.full_text,
                "segments": [
                    {
                        "start_ms": s.start_ms,
                        "end_ms": s.end_ms,
                        "text": s.text,
                        "words": [
                            {"text": w.text, "start_ms": w.start_ms, "end_ms": w.end_ms}
                            for w in s.words
                        ],
                    }
                    for s in r.segments
                ],
            }

        # 总指挥 11-15（免登录）：关联了 MotionGit Key 时，字幕翻译和配乐情绪选择走 MotionGit 的 Aripu
        from services.llm_service.motiongit_chat_llm import motiongit_chat_from_env
        self.speech_tools = SpeechToolsHandler(
            data_root=data_root,
            tts_preview_synthesizer=_tts_preview,
            llm_router=self.llm_router,
            billing_client=BillingClient(),
            motiongit_llm=motiongit_chat_from_env(),
        )

        # Motion has its own state, paths and task identities. Reuse stateless
        # media/ASR and the shared billing/task infrastructure, never legacy
        # project mutation or the Remotion/SFX production path.
        from handlers.motion_handler import MotionHandler
        from services.motion_template_service.service import MotionTemplateService
        from services.motion_director_service import MotionDirectorService
        from services.motion_speech_service import MotionSpeechService
        from services.motion_presenter_service import MotionPresenterService
        from services.pricing_client import get_pricing_client as _motion_pricing
        from state.creation_session_state import CreationMessageArtifact
        from state.motion_state import MotionProject as _MotionProject
        from time import time as _motion_now
        from services.app_paths import app_data_root as _motion_app_root
        def _record_motion_director(project: _MotionProject, entry: dict[str, Any]) -> None:
            self.creation_sessions.ensure_bound_project(project.project_id, project_type="motion", route_id="motion.authored-film")
            candidate = entry["director_candidate"]
            self.creation_sessions.append_project_exchange(project.project_id, user_text=entry["instructions"],
                assistant_text=candidate["reply"], idempotency_key=f"motion-director:{entry['run_id']}",
                module_id="motion", surface_id="motion.director",
                capability_id="motion.script-preparation" if entry.get("phase") == "script" else "motion.semantic-plan",
                assistant_artifacts=[CreationMessageArtifact(id=f"motion-director:{entry['run_id']}:candidate",
                    schema="adudir.motion.director-candidate.v1", created_at=_motion_now(), payload={
                        "run_id": entry["run_id"], "base_revision": entry["base_revision"], "mode": candidate["mode"],
                        "status": entry["status"], "stale": bool(entry.get("stale")),
                        "actual_provider": candidate["actual_provider"], "actual_model": candidate["actual_model"], "applied": False})])
            for action, timestamp in (("adopt", entry.get("adopted_at")), ("undo", entry.get("undone_at"))):
                if timestamp:
                    self.creation_sessions.append_project_message_artifacts(project.project_id,
                        exchange_idempotency_key=f"motion-director:{entry['run_id']}",
                        artifacts=[CreationMessageArtifact(id=f"motion-director:{entry['run_id']}:{action}",
                            schema="adudir.motion.director-receipt.v1", created_at=timestamp,
                            payload={"run_id": entry["run_id"], "action": action, "recorded_at": timestamp})])
        self.motion = MotionHandler(
            data_root=data_root, task_runner=self.task_runner,
            production_runs=self.state.production_runs,
            template_service=MotionTemplateService(),
            allowed_import_roots=[_motion_app_root() / "creation-sessions", _motion_app_root() / "uploads"],
            video_probe=probe_service, transcriber=_transcribe,
            audio_extractor=_extract_audio, billing_client=BillingClient(),
            director_service=MotionDirectorService(self.llm_router),
            speech_service=MotionSpeechService(**_build_motion_speech_providers(), pricing=_motion_pricing()),
            presenter_service=MotionPresenterService(providers=_build_motion_presenter_providers(), pricing=_motion_pricing()),
            billing_account_factory=lambda: BillingClient().for_current_account(),
            conversation_recorder=_record_motion_director,
        )
        self.motion.recover_interrupted()

        # ProductionRun 已在全局组合根恢复。这里仅协调依赖 tier-1 业务
        # 状态的中断任务，避免后台初始化覆盖启动后新建的任务账本。
        try:
            asset_projector = getattr(self, "screenplay_asset_production_projector", None)
            if asset_projector is not None:
                interrupted = asset_projector.recover_interrupted_runs()
                if interrupted:
                    _logger.info(
                        "[production-run] marked %d interrupted screenplay asset batch(es)",
                        interrupted,
                    )
        except Exception as exc:  # noqa: BLE001
            _logger.warning("[production-run] interrupted run recovery failed: %s", exc)

    def _init_subtitle_handler(self) -> None:
        """Wire the Subtitle Studio (翻译助手) handler.

        Independent from the media wiring — own Gemini multilang ASR client
        and own Gemini LLM client. Reuses ``self._video_probe_service``
        already constructed in ``_init_media_services`` for video probe
        + audio extraction (closures around the same probe instance, so
        no duplicate ffmpeg invocations or cache fragmentation).
        """
        from pathlib import Path as _Path

        from services.app_paths import projects_root
        from services.llm_service.gemini_llm_service import GeminiLLMService
        from services.subtitle_service import GeminiMultilangAsrService
        from services.video_probe_service import VideoProbeError

        data_root = projects_root()
        probe_service = self._video_probe_service

        def _probe(video_path: _Path) -> dict[str, object]:
            try:
                r = probe_service.probe(video_path)
            except VideoProbeError:
                raise
            return {
                "duration_ms": r.duration_ms,
                "width": r.width,
                "height": r.height,
                "fps": r.fps,
                "has_audio": r.has_audio,
                "codec": r.codec,
            }

        def _extract_audio(video_path: _Path, out_path: _Path) -> _Path:
            return probe_service.extract_audio(video_path, out_path)

        def _extract_preview_frame(video_path: _Path, out_path: _Path, width: int) -> _Path:
            return probe_service.extract_preview_frame(video_path, out_path, width=width)

        # Model picker reads ``app_settings.subtitle_asr_model`` at call
        # time so users can swap Flash ↔ Pro from the UI without a restart.
        # Default falls back to Flash (cheap, fast) when settings haven't
        # been initialized.
        def _subtitle_model_source() -> str:
            try:
                return self.state.app_settings.subtitle_asr_model
            except Exception:
                return "gemini-flash-latest"

        multilang_asr = GeminiMultilangAsrService(
            api_key=_gemini_credential_source, model=_subtitle_model_source,
        )
        # Subtitle translation reuses the same Gemini LLM the voiceover
        # translation pipeline uses; we instantiate a fresh client here to
        # keep the subtitle wiring independent of voiceover internals.
        gemini_llm = GeminiLLMService(api_key=_gemini_credential_source)

        from services.creation_runtime.translation_projector import (
            TranslationProductionProjector,
        )
        self.translation_production_projector = TranslationProductionProjector(
            runs=self.state.production_runs,
            projects_root=data_root,
        )

        transcript_billing_client = BillingClient()
        self.subtitle = SubtitleHandler(
            data_root=data_root,
            multilang_asr=multilang_asr,
            llm=gemini_llm,
            video_prober=_probe,
            audio_extractor=_extract_audio,
            preview_frame_extractor=_extract_preview_frame,
            billing_client=transcript_billing_client,
            project_persisted=self.translation_production_projector.sync_project,
        )

        # Creation intake reuses the same probe service and credential lifecycle.
        # Translation materializes through its existing handler.
        from handlers.creation_translation_handler import CreationTranslationHandler
        from services.creation_runtime.translation_adapter import (
            LocalAttachmentInspector,
            SubtitleTranslationLaunchPort,
            TranslationCreationAdapter,
        )
        from services.app_paths import app_data_root
        from services.subtitle_service import probe_duration_s

        def _translation_model_work_available() -> bool:
            try:
                return bool(_gemini_credential_source())
            except Exception:
                return False

        creation_root = app_data_root() / "creation-sessions"
        attachment_inspector = LocalAttachmentInspector(
            allowed_roots=[creation_root, app_data_root() / "uploads"],
            video_probe=probe_service,
            audio_duration_probe=probe_duration_s,
        )
        creation_adapter = TranslationCreationAdapter(attachment_inspector)
        self.creation_translation = CreationTranslationHandler(
            sessions=self.creation_sessions,
            adapter=creation_adapter,
            launch_port=SubtitleTranslationLaunchPort(self.subtitle),
            model_work_available=_translation_model_work_available,
        )
        from handlers.creation_motion_handler import CreationMotionHandler
        from services.creation_runtime.motion_adapter import MotionCreationAdapter
        if self.motion is None:
            raise RuntimeError("Motion handler must be ready before creation runtime")
        self.creation_motion = CreationMotionHandler(
            sessions=self.creation_sessions, motion=self.motion,
            adapter=MotionCreationAdapter(allowed_roots=[creation_root, app_data_root() / "uploads"],
                                          inspector=attachment_inspector),
        )

    def _init_vlog_handler(self) -> None:
        """Wire the VLOG 工坊 handler.

        Reuses ``self._video_probe_service`` (set in _init_media_services) for the
        ffprobe pass. ASR is ElevenLabs Scribe — falls back to FakeScribe
        when ``ELEVENLABS_API_KEY`` is missing so the rest of the UI stays
        navigable (transcribe routes will return canned text + log a warning).
        """
        from os import environ as _env
        from pathlib import Path as _Path

        from services.app_paths import projects_root
        from services.elevenlabs_scribe_service import (
            FakeScribeService, GeminiScribeAdapter,
            RealElevenLabsScribeService, ScribeService,
        )
        from services.llm_service.gemini_llm_service import GeminiLLMService
        from services.subtitle_service import GeminiMultilangAsrService
        from services.video_probe_service import VideoProbeError

        data_root = projects_root()
        probe_service = self._video_probe_service

        def _vlog_probe(video_path: _Path) -> dict[str, object]:
            try:
                r = probe_service.probe(video_path)
            except VideoProbeError:
                raise
            return {
                "duration_s": r.duration_ms / 1000.0,
                "duration_ms": r.duration_ms,
                "width": r.width,
                "height": r.height,
                "fps": r.fps,
                "has_audio": r.has_audio,
                "codec": r.codec,
                # iPhone / Android footage often carries a rotation tag.
                # Without this hint, FinishingStudio canvas renders the
                # frame raw and the user sees it sideways / upside-down.
                "rotation": r.rotation,
            }

        def _vlog_extract_audio(video_path: _Path, out_path: _Path) -> _Path:
            """Demux audio for Scribe upload — same ffmpeg call subtitle uses.

            Uploading video files to ElevenLabs was the dominant cost (a 10s
            MOV could take 30-50s round-trip). Audio-only upload drops that
            to a few seconds per clip on typical voice content.
            """
            return probe_service.extract_audio(video_path, out_path)

        # Wire ALL ASR engines available in this environment so per-project
        # selection works (``VlogGoal.asr_engine``). Users pick "gemini" or
        # "elevenlabs" in the Analysis tab; if the key for a given engine
        # isn't around, it's simply omitted from the registry and the UI
        # hides that option. ``VLOG_ASR_ENGINE`` env still overrides the
        # default at handler init.
        import logging as _logging
        _vlog_log = _logging.getLogger(__name__)

        def _subtitle_asr_model_source() -> str:
            try:
                return self.state.app_settings.subtitle_asr_model
            except Exception:
                return "gemini-flash-latest"

        scribes: dict[str, ScribeService] = {}

        # Local whisper.cpp (A1) — Tier-0 ASR. Free + offline; handles clean
        # zh/en monologue well (~72% local-keep on real 理小路 zh dialogue).
        # Wired first so it can be the preferred default when the binary +
        # model are present. Multilang / noisy / music clips still escalate to
        # a cloud engine. See docs/VLOG_ASSISTANT_COST_QUALITY_UPGRADE_2026-06.md.
        try:
            from services.local_whisper_scribe_service import (
                LocalWhisperScribeService,
            )
            local_whisper = LocalWhisperScribeService()
            if local_whisper.available():
                scribes["whisper"] = local_whisper
                _vlog_log.info("[vlog] ASR wired: whisper (local whisper.cpp)")
            else:
                _vlog_log.info("[vlog] local whisper not available (binary/model missing) — skipped")
        except Exception as exc:  # noqa: BLE001
            _vlog_log.warning("[vlog] local whisper not wired: %s", exc)

        # Gemini multilang — primary default. Strong zh + per-segment lang.
        try:
            gemini_multilang = GeminiMultilangAsrService(
                api_key=_gemini_credential_source,
                model=_subtitle_asr_model_source,
            )
            scribes["gemini"] = GeminiScribeAdapter(gemini_multilang)
            _vlog_log.info("[vlog] ASR wired: gemini (multilang)")
        except Exception as exc:  # noqa: BLE001
            _vlog_log.warning("[vlog] Gemini ASR not wired: %s", exc)

        # ElevenLabs Scribe. Two transports:
        #   · explicit env override (ELEVENLABS_API_KEY / _ENDPOINT /
        #     _BASE_URL) → DIRECT api.elevenlabs.io with the real key
        #     (dev / CLI runs).
        #   · default → the relay Worker, which validates the END-USER's
        #     JWT and injects the server-side ElevenLabs key upstream. So
        #     the credential here is the JWT source — NOT the ElevenLabs
        #     key. (Passing the EL key got 401 "missing credentials" from
        #     the relay — in-app retry bug, 2026-06-13.)
        env_el_key = _env.get("ELEVENLABS_API_KEY")
        env_el_endpoint = _env.get("ELEVENLABS_ENDPOINT") or _env.get("ELEVENLABS_BASE_URL")
        if env_el_key or env_el_endpoint:
            direct_key = env_el_key or _get_api_key("elevenlabs")
            if direct_key:
                scribes["elevenlabs"] = RealElevenLabsScribeService(api_key=direct_key)
                _vlog_log.info("[vlog] ASR wired: elevenlabs (direct/env)")
        else:
            scribes["elevenlabs"] = RealElevenLabsScribeService(
                api_key=_gemini_credential_source,
            )
            _vlog_log.info("[vlog] ASR wired: elevenlabs (relay + user JWT)")

        # NOTE: FakeScribe is intentionally NOT registered in the app —
        # it's a test double, and exposing it in the engine picker let
        # users "transcribe" a real project into demo gibberish
        # (2026-06-13 user report). Tests inject it via the constructor.

        # Pick default engine for projects with no per-project setting:
        # env override → gemini → elevenlabs.
        # Default preference: env override → local whisper (free/offline) →
        # gemini → elevenlabs. Whisper leads so routine transcription stays
        # local and only escalates difficult clips (per the降本 plan A1).
        env_pick = (_env.get("VLOG_ASR_ENGINE") or "").strip().lower()
        default_engine = (
            env_pick if env_pick in scribes
            else "whisper" if "whisper" in scribes
            else "gemini" if "gemini" in scribes
            else "elevenlabs" if "elevenlabs" in scribes
            else ""
        )
        if not default_engine:
            # No engine could be wired at all (no JWT path, no keys) —
            # degrade to FakeScribe so the handler still constructs;
            # transcription will produce placeholder text until login.
            scribes["fake"] = FakeScribeService()
            default_engine = "fake"
        scribe = scribes[default_engine]
        _vlog_log.info("[vlog] ASR default engine: %s", default_engine)

        gemini_llm = GeminiLLMService(api_key=_gemini_credential_source)

        def _vlog_vision_chat(
            frames: "list[Path]", system_prompt: str, user_text: str,
        ) -> str:
            """P0-V — Gemini vision for the VLOG visual-analysis agent.

            Same credential + relay path as every other Gemini call (the
            JWT goes through relay.openaicut.com; see
            _gemini_credential_source). Client is built per call so a
            token refresh mid-session is picked up. Flash tier: per-clip
            frame batches are small (≤12 × 480px JPEG) and the JSON task
            is classification-shaped — pro adds latency, not accuracy.
            """
            from google.genai import types as _genai_types
            from gemini_client_factory import make_gemini_client as _mk
            cred = _gemini_credential_source()
            if not cred:
                raise RuntimeError("需要登录 — VLOG 视觉分析要求账号登录后才能使用。")
            client = _mk(cred)
            contents: list[Any] = [user_text]
            for fp in frames:
                contents.append(_genai_types.Part.from_bytes(
                    data=fp.read_bytes(), mime_type="image/jpeg",
                ))
            resp: Any = client.models.generate_content(
                model="gemini-flash-latest",
                contents=contents,
                config=_genai_types.GenerateContentConfig(
                    system_instruction=system_prompt,
                ),
            )
            return str(resp.text or "")

        # 分享剪辑脚本链接 — uploads HTML to adudir.com (the admin panel's
        # /api/shares endpoints) using the logged-in user's JWT, same source
        # the Gemini relay uses. _ADMIN_BASE already points at adudir.com/api.
        from services.share_service import RealShareService
        share_service = RealShareService(
            admin_base=_ADMIN_BASE,
            token_source=_gemini_credential_source,
        )

        from services.creation_runtime.vlog_planning_projector import (
            VlogPlanningProductionProjector,
        )
        self.vlog_planning_production_projector = VlogPlanningProductionProjector(
            runs=self.state.production_runs,
            projects_root=data_root,
        )

        self.vlog = VlogHandler(
            data_root=data_root,
            scribe=scribe,
            scribes=scribes,
            llm=gemini_llm,
            # Per-call provider switch (Gemini / GPT / Claude) via the
            # shared router. ``llm`` arg is still required for back-compat
            # tests that don't pass a router.
            llm_router=self.llm_router,
            video_prober=_vlog_probe,
            audio_extractor=_vlog_extract_audio,
            scene_detector=probe_service.detect_scenes,
            frame_extractor=probe_service.extract_frame_tonemapped,
            vision_chat=_vlog_vision_chat,
            billing_client=BillingClient(),
            share_service=share_service,
            project_persisted=self.vlog_planning_production_projector.sync_project,
            music_fetch=self.bgm_library.ensure_local,
        )
        recovered = self.vlog_planning_production_projector.recover_interrupted_runs(
            self.vlog.get,
        )
        if recovered:
            _vlog_log.info(
                "[production-run] coordinated %d interrupted VLOG planning run(s)",
                recovered,
            )


@dataclass
class ServiceBundle:
    http: HTTPClient
    task_runner: TaskRunner
    voiceover_asr: VoiceoverAsrService | None = None
    video_probe: VideoProbeService | None = None
    reference_video_service: ReferenceVideoService | None = None


def build_default_service_bundle() -> ServiceBundle:
    """Build real runtime services with lazy imports isolated from tests."""
    from services.http_client.http_client_impl import HTTPClientImpl
    from services.task_runner.threading_runner import ThreadingRunner

    return ServiceBundle(
        http=HTTPClientImpl(),
        task_runner=ThreadingRunner(),
    )


def build_initial_state(
    config: RuntimeConfig,
    default_settings: AppSettings,
    service_bundle: ServiceBundle | None = None,
) -> AppHandler:
    bundle = service_bundle or build_default_service_bundle()

    return AppHandler(
        config=config,
        default_settings=default_settings,
        http=bundle.http,
        task_runner=bundle.task_runner,
        voiceover_asr=bundle.voiceover_asr,
        video_probe=bundle.video_probe,
        reference_video_service=bundle.reference_video_service,
    )
