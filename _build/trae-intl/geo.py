"""Bind browser locale/timezone/geolocation to the exit IP.

A signup that claims zh-TW + Asia/Taipei from a Frankfurt residential IP is the
single cheapest thing a risk engine can flag. Every identity therefore starts
from the proxy's real location, not from a constant.
"""
import os
import re

import requests

LOOKUP = "http://ip-api.com/json/?fields=status,message,query,country,countryCode,timezone,lat,lon"

# country -> (locale, Accept-Language). Anything unlisted falls back to en-US.
LOCALE = {
    "US": "en-US", "GB": "en-GB", "CA": "en-CA", "AU": "en-AU", "NZ": "en-NZ",
    "IE": "en-IE", "SG": "en-SG", "DE": "de-DE", "FR": "fr-FR", "NL": "nl-NL",
    "ES": "es-ES", "IT": "it-IT", "PT": "pt-PT", "JP": "ja-JP", "KR": "ko-KR",
    "TW": "zh-TW", "HK": "zh-HK", "CN": "zh-CN", "BR": "pt-BR", "MX": "es-MX",
    "IN": "en-IN", "ID": "id-ID", "TR": "tr-TR", "PL": "pl-PL", "SE": "sv-SE",
    "NO": "nb-NO", "DK": "da-DK", "FI": "fi-FI", "CH": "de-CH", "AT": "de-AT",
    "AE": "en-AE", "IL": "he-IL", "ZA": "en-ZA", "RU": "ru-RU", "UA": "uk-UA",
}

FALLBACK = {
    "timezone": "America/New_York",
    "locale": "en-US",
    "lat": 40.7128,
    "lon": -74.0060,
    "country": "US",
    "ip": None,
    "source": "fallback",
}


def _proxies(proxy):
    if not proxy:
        return None
    return {"http": proxy, "https": proxy}


def detect(proxy=None, timeout=12):
    """Return {ip, country, timezone, locale, accept_language, lat, lon, source}."""
    explicit_tz = (os.getenv("BROWSER_TIMEZONE") or "").strip()
    explicit_locale = (os.getenv("BROWSER_LOCALE") or "").strip()

    info = dict(FALLBACK)
    try:
        resp = requests.get(LOOKUP, proxies=_proxies(proxy), timeout=timeout)
        data = resp.json()
        if data.get("status") == "success":
            cc = (data.get("countryCode") or "").upper()
            locale = LOCALE.get(cc, "en-US")
            info.update({
                "ip": data.get("query"),
                "country": cc or data.get("country"),
                "timezone": data.get("timezone") or FALLBACK["timezone"],
                "locale": locale,
                "lat": data.get("lat", FALLBACK["lat"]),
                "lon": data.get("lon", FALLBACK["lon"]),
                "source": "ip-api",
            })
        else:
            info["source"] = f"ip-api:{data.get('message', 'error')}"
    except Exception as exc:
        info["source"] = f"error:{type(exc).__name__}"

    # An operator override wins, but it is still reported so a mismatch is visible.
    if explicit_tz:
        info["timezone"] = explicit_tz
        info["source"] += "+env_tz"
    if explicit_locale:
        info["locale"] = explicit_locale
        info["source"] += "+env_locale"

    lang = info["locale"]
    primary = lang.split("-")[0]
    info["accept_language"] = f"{lang},{primary};q=0.9,en-US;q=0.8,en;q=0.7"
    info["consistent"] = (info["source"] == "ip-api")
    return info


def tz_offset_minutes(tz_name):
    """Best-effort fixed offset for the timezone, used to sanity-check Date headers."""
    try:
        from zoneinfo import ZoneInfo
        from datetime import datetime
        return int(datetime.now(ZoneInfo(tz_name)).utcoffset().total_seconds() // 60)
    except Exception:
        return None