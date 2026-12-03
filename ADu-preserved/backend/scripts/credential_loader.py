"""Memory-only credential bootstrap for trusted ADuDir maintenance scripts.

Desktop builds no longer persist ``startup-config.json`` because it contained
raw provider credentials. Standalone verification/production scripts can use
the same authenticated Admin endpoints without recreating that disk cache.

Resolution order is deliberate:
1. Explicit provider environment variables (local/CI override).
2. ``ADUDIR_USER_ACCESS_TOKEN`` against ``/client/startup-config``.
3. ``ADMIN_SERVICE_TOKEN`` against the legacy batch endpoint (controlled
   maintenance only; never bundled into a formal desktop release).
"""

from __future__ import annotations

import json
import logging
import os
import urllib.request
from collections.abc import Mapping, MutableMapping, Sequence
from typing import cast

_logger = logging.getLogger(__name__)

_DEFAULT_ADMIN_BASE = "https://adudir.com/api"
_DEFAULT_GEMINI_RELAY_BASE = "https://relay.openaicut.com"

_PROVIDER_ENV: dict[str, tuple[str, ...]] = {
    "anthropic-api-key": ("ANTHROPIC_API_KEY",),
    "chatgpt-proxy-api-key": ("CHATGPT_PROXY_API_KEY",),
    "chatgpt-proxy-base-url": ("CHATGPT_PROXY_BASE_URL",),
    "elevenlabs": ("ELEVENLABS_API_KEY",),
    "fal": ("FAL_API_KEY",),
    "freesound-client-secret": ("FREESOUND_TOKEN",),
    "gemini": ("GEMINI_API_KEY",),
    "jimeng-api-key": ("JIMENG_API_KEY",),
    "kling": ("KLING_API_KEY",),
    "lipsync-tokyo-upload-base": ("LIPSYNC_TOKYO_UPLOAD_BASE",),
    "lipsync-tokyo-upload-token": ("LIPSYNC_TOKYO_UPLOAD_TOKEN",),
    "omnihuman-ak": ("OMNIHUMAN_AK",),
    "omnihuman-sk": ("OMNIHUMAN_SK",),
    "pexels": ("PEXELS_API_KEY",),
    "pixabay": ("PIXABAY_API_KEY",),
    "runninghub-api-key": ("RUNNINGHUB_API_KEY",),
    "siliconflow": ("SILICONFLOW_API_KEY",),
    "unsplash": ("UNSPLASH_ACCESS_KEY",),
    "vidu-api-key": ("VIDU_API_KEY",),
    "volcengine-ak": ("VOLCENGINE_AK",),
    "volcengine-clone-speaker-id": ("VOLCENGINE_CLONE_SPEAKER_ID",),
    "volcengine-sk": ("VOLCENGINE_SK",),
    "volcengine-tts-access-token": ("VOLCENGINE_TTS_ACCESS_TOKEN",),
    "volcengine-tts-api-key": ("VOLCENGINE_TTS_API_KEY",),
    "volcengine-tts-app-id": ("VOLCENGINE_TTS_APP_ID",),
    "wavespeed-api-key": ("WAVESPEED_API_KEY",),
    "xai": ("XAI_API_KEY",),
}


def _string_map(value: object) -> dict[str, str]:
    if not isinstance(value, dict):
        return {}
    raw_map = cast(dict[object, object], value)
    result: dict[str, str] = {}
    for raw_key, raw_value in raw_map.items():
        if not isinstance(raw_key, str) or not isinstance(raw_value, str):
            continue
        normalized = raw_value.strip()
        if normalized:
            result[raw_key] = normalized
    return result


def fetch_provider_keys(
    *,
    admin_base: str | None = None,
    user_access_token: str | None = None,
    service_token: str | None = None,
    timeout: float = 8.0,
) -> dict[str, str]:
    """Fetch provider keys into process memory; return empty on no auth/failure."""
    base = (
        admin_base
        or os.environ.get("ADUDIR_ADMIN_BASE_URL", "")
        or _DEFAULT_ADMIN_BASE
    ).rstrip("/")
    user_token = (
        user_access_token
        if user_access_token is not None
        else os.environ.get("ADUDIR_USER_ACCESS_TOKEN", "")
    ).strip()
    legacy_token = (
        service_token
        if service_token is not None
        else os.environ.get("ADMIN_SERVICE_TOKEN", "")
    ).strip()

    if user_token:
        url = f"{base}/client/startup-config"
        headers = {
            "Accept": "application/json",
            "Authorization": f"Bearer {user_token}",
        }
    elif legacy_token:
        url = f"{base}/api-keys/batch"
        headers = {
            "Accept": "application/json",
            "X-Service-Token": legacy_token,
        }
    else:
        return {}

    try:
        request = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload: object = json.loads(response.read())
        if not isinstance(payload, dict):
            return {}
        payload_map = cast(dict[object, object], payload)
        return _string_map(payload_map.get("api_keys"))
    except Exception as exc:  # noqa: BLE001 — callers retain explicit env fallbacks
        _logger.warning("Authenticated provider bootstrap failed: %s", exc)
        return {}


def load_provider_keys(
    *,
    provider_env: Mapping[str, Sequence[str]] | None = None,
    admin_base: str | None = None,
    user_access_token: str | None = None,
    service_token: str | None = None,
    timeout: float = 8.0,
) -> dict[str, str]:
    """Load remote keys, then let explicit provider env vars override them."""
    keys = fetch_provider_keys(
        admin_base=admin_base,
        user_access_token=user_access_token,
        service_token=service_token,
        timeout=timeout,
    )
    env_map = provider_env if provider_env is not None else _PROVIDER_ENV
    for platform, env_names in env_map.items():
        for env_name in env_names:
            value = os.environ.get(env_name, "").strip()
            if value:
                keys[platform] = value
                break
    return keys


def resolve_provider_key(platform: str, *extra_env_names: str) -> str:
    """Resolve one key with optional script-specific environment aliases."""
    env_names = (*extra_env_names, *_PROVIDER_ENV.get(platform, ()))
    for env_name in env_names:
        value = os.environ.get(env_name, "").strip()
        if value:
            return value
    return fetch_provider_keys().get(platform, "")


def resolve_gemini_credential() -> tuple[str, str]:
    """Return a direct key, user JWT relay credential, or legacy fetched key."""
    direct = os.environ.get("GEMINI_API_KEY", "").strip()
    if direct:
        return direct, "GEMINI_API_KEY"
    user_token = os.environ.get("ADUDIR_USER_ACCESS_TOKEN", "").strip()
    if user_token:
        return user_token, "ADUDIR_USER_ACCESS_TOKEN (relay)"
    legacy_key = fetch_provider_keys(user_access_token="").get("gemini", "")
    if legacy_key:
        return legacy_key, "authenticated legacy bootstrap"
    return "", "none"


def configure_gemini_relay_for_user_token(
    env: MutableMapping[str, str] | None = None,
) -> bool:
    """Route JWT-backed scripts through the relay before app imports.

    ``gemini_endpoint`` caches its base URL at import time, so callers invoke
    this near the top of standalone scripts. Explicit operator configuration
    is always preserved.
    """
    target = os.environ if env is None else env
    if not target.get("ADUDIR_USER_ACCESS_TOKEN", "").strip():
        return False
    if target.get("GEMINI_BASE_URL", "").strip():
        return False
    target["GEMINI_BASE_URL"] = _DEFAULT_GEMINI_RELAY_BASE
    return True
