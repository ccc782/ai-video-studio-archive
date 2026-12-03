"""Jamendo API client — 抓 CC BY / CC0 音乐入 BGM 库。

Jamendo 是开源音乐平台，公开 API 免费用（需注册 client_id）。
Free Music 区里 CC BY / CC BY-SA / CC0 协议的曲子可以商业用（部分协议
需署名）。本 client 专挑可商用部分用作 ADuDir BGM 库的曲源。

API 文档：https://developer.jamendo.com/v3.0
注册 client_id：https://devportal.jamendo.com（免费、无信用卡）

设计：
  • 只取 CC BY + CC0（排除 NC/ND/SA — 商业用风险）
  • 按 tag/style 分桶抓 → 风格覆盖全（cinematic / ambient / electronic / ...）
  • 单页 max 200（Jamendo 上限）、自动分页直到达 count
  • duration 30-300s — 排除 < 30s 短样本与 > 5min 长曲
  • 出 BgmLibraryService.add_remote_entry 直接可吃的 dict 形态
"""

from __future__ import annotations

import logging
import time
import urllib.parse
import urllib.request
import json
from typing import Any

_logger = logging.getLogger(__name__)

JAMENDO_BASE_URL = "https://api.jamendo.com/v3.0"

# Jamendo 内部 license 字符串 → 我们 catalog 用的简写
_LICENSE_MAP = {
    "by": "CC BY",
    "by-sa": "CC BY-SA",
    "cc0": "CC0",
    # NC / ND 拒绝
}

# Style → mood_tags 推断（Jamendo 用 tag 描述风格，我们 mood 词汇有限）
# 见 BgmLibraryService.MOOD_VOCAB
_STYLE_TAG_TO_MOOD: dict[str, list[str]] = {
    "cinematic":  ["epic", "dramatic"],
    "ambient":    ["calm", "contemplative"],
    "electronic": ["uplifting", "energetic"],
    "rock":       ["energetic", "powerful"],
    "pop":        ["uplifting", "happy"],
    "jazz":       ["calm", "sophisticated"],
    "classical":  ["epic", "dramatic"],
    "lounge":     ["calm", "sophisticated"],
    "chill":      ["calm", "contemplative"],
    "soundtrack": ["epic", "cinematic"],
}

# 抓取的风格桶（覆盖 BGM 主要场景）
DEFAULT_STYLE_QUERIES: list[tuple[str, str]] = [
    # (style key 写入 catalog, Jamendo tag 用于搜索)
    ("ambient",    "ambient"),
    ("cinematic",  "cinematic"),
    ("electronic", "electronic"),
    ("acoustic",   "acoustic"),
    ("orchestral", "orchestral"),
    ("lounge",     "lounge"),
    ("folk",       "folk"),
    ("jazz",       "jazz"),
]


def _http_get_json(url: str, timeout: int = 15) -> dict[str, Any]:
    """简易 GET → JSON，避免引 requests（保持脚本零依赖）。"""
    req = urllib.request.Request(url, headers={"User-Agent": "ADuDir/2.1 (BGM seed)"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 — public API
        return json.loads(resp.read().decode("utf-8"))


def fetch_tracks(
    *,
    client_id: str,
    style_queries: list[tuple[str, str]] | None = None,
    per_style: int = 60,
    licenses: tuple[str, ...] = ("by", "cc0"),
    duration_min: int = 30,
    duration_max: int = 300,
) -> list[dict[str, Any]]:
    """抓 Jamendo 音乐入 seed JSON 形态。

    Args:
      client_id: Jamendo API client_id（admin panel jamendo 槽或 env 拿）
      style_queries: [(本地 style 写入 catalog, Jamendo 搜索 tag)]；
        None 时用 DEFAULT_STYLE_QUERIES（8 种风格 × per_style ≈ 480-500）
      per_style: 每种风格抓多少首
      licenses: 接受的 license 短码，默认 ("by", "cc0")
      duration_min/max: 秒数过滤

    Returns:
      [{title, remote_url, mood_tags, style, bpm, duration_sec, license, note}, ...]
      可直接拼到 bgm_seed_baseline.json 或传入 add_remote_entry。

    Raises:
      RuntimeError: client_id 为空 / Jamendo 返非 200
    """
    if not client_id or not client_id.strip():
        raise RuntimeError("Jamendo client_id required — register at devportal.jamendo.com")

    styles = style_queries or DEFAULT_STYLE_QUERIES
    out: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for (local_style, jamendo_tag) in styles:
        page_size = min(200, per_style)  # Jamendo 单页上限 200
        fetched_for_style = 0
        offset = 0
        while fetched_for_style < per_style:
            params = {
                "client_id": client_id,
                "format": "json",
                "limit": min(page_size, per_style - fetched_for_style),
                "offset": offset,
                "tags": jamendo_tag,
                "audioformat": "mp31",
                "ccurl": "true",  # 必须有 CC URL（即 CC-licensed）
                "include": "musicinfo licenses",  # 拿 BPM / duration / license 元数据
                "audiodlformat": "mp32",  # 下载流式 mp3
            }
            url = f"{JAMENDO_BASE_URL}/tracks/?{urllib.parse.urlencode(params)}"
            try:
                resp = _http_get_json(url)
            except Exception as exc:  # noqa: BLE001
                _logger.warning("[jamendo] HTTP failed style=%s offset=%d: %s",
                                local_style, offset, exc)
                break

            headers = resp.get("headers", {})
            if headers.get("status") != "success":
                _logger.warning("[jamendo] API error style=%s: %s", local_style,
                                headers.get("error_message", "?"))
                break

            results = resp.get("results", [])
            if not results:
                break

            for track in results:
                track_id = str(track.get("id", ""))
                if not track_id or track_id in seen_ids:
                    continue
                seen_ids.add(track_id)

                # License 过滤 — Jamendo 用 license_ccurl 字符串描述协议
                license_url = track.get("license_ccurl", "")
                license_short = _parse_license_short(license_url)
                if license_short not in licenses:
                    continue

                # duration 过滤
                duration = int(track.get("duration", 0))
                if duration < duration_min or duration > duration_max:
                    continue

                # 下载 URL（mp32 = 流式 mp3 320kbps）
                audio_url = track.get("audiodownload") or track.get("audio")
                if not audio_url:
                    continue

                # BPM（musicinfo 子对象里）
                musicinfo = track.get("musicinfo")
                bpm: int | None = None
                if isinstance(musicinfo, dict):
                    musicinfo_d: dict[str, Any] = musicinfo  # type: ignore[assignment]
                    raw_bpm = musicinfo_d.get("bpm")
                    if isinstance(raw_bpm, (int, float)) and raw_bpm > 0:
                        bpm = int(raw_bpm)

                title = str(track.get("name", "Untitled")).strip()
                artist = str(track.get("artist_name", "Unknown")).strip()

                out.append({
                    "title": f"{title} - {artist}",
                    "remote_url": audio_url,
                    "mood_tags": _STYLE_TAG_TO_MOOD.get(local_style, ["calm"]),
                    "style": local_style,
                    "bpm": bpm,
                    "duration_sec": duration,
                    "license": _LICENSE_MAP.get(license_short, "CC BY"),
                    "note": f"Jamendo track #{track_id} by {artist} | {license_url}",
                })
                fetched_for_style += 1

            offset += page_size
            if len(results) < page_size:
                break  # 没下一页了

            # rate-limit 礼貌：300/min 上限，60/sec 已经远低于
            time.sleep(0.1)

        _logger.info("[jamendo] style=%s fetched=%d (target %d)",
                     local_style, fetched_for_style, per_style)

    return out


def _parse_license_short(license_url: str) -> str:
    """从 Jamendo license_ccurl 中提取 'by' / 'by-sa' / 'cc0' / 'by-nc' 等短码。

    例：
      https://creativecommons.org/licenses/by-sa/3.0/ → "by-sa"
      https://creativecommons.org/publicdomain/zero/1.0/ → "cc0"
      https://creativecommons.org/licenses/by-nc-sa/3.0/ → "by-nc-sa"
    """
    if not license_url:
        return ""
    url_low = license_url.lower()
    if "/publicdomain/zero/" in url_low:
        return "cc0"
    if "/licenses/" in url_low:
        # extract path segment after /licenses/
        try:
            tail = url_low.split("/licenses/", 1)[1]
            short = tail.split("/", 1)[0]
            return short
        except IndexError:
            return ""
    return ""
