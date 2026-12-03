"""素材自带的拍摄事实:什么时候拍的(当地时间)、在哪拍的(纬度、经度、海拔)。

旅行风格把它们做成「DAY 1」卡片和「海拔 2690m」地点标签,逐句稿也按天分组给专家看。只读文件自己的元数据,不联网:

- 视频(iPhone / 大疆等 QuickTime 容器):``com.apple.quicktime.creationdate``(带时区,取当地时间)、
  ``com.apple.quicktime.location.ISO6709``(``+31.5211+102.9929+2689.77/``);没有就退回 ``creation_time``(UTC)。
- 照片:EXIF 的 ``DateTimeOriginal``(本来就是当地时间)和 GPS。

读不到就返回空,不抛错:这些只是锦上添花。
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

_ISO6709 = re.compile(r"^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)?")
_STILLS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".avif", ".tif", ".tiff"}
HEIC_EXTS = {".heic", ".heif"}
# iPhone 的 HEIC 照片:浏览器(片子引擎)画不了,Mac 自带的 sips 转成 JPEG(EXIF 的拍摄时间、GPS、方向都留着)
HEIC_OK = sys.platform == "darwin" and shutil.which("sips") is not None


@dataclass(frozen=True)
class CaptureMeta:
    shot_at: str = ""  # 当地时间 "2026-06-10T14:32:05"
    geo: tuple[float, ...] | None = None  # (纬度, 经度[, 海拔米])


def parse_iso6709(text: str) -> tuple[float, ...] | None:
    m = _ISO6709.match((text or "").strip())
    if not m:
        return None
    lat, lon = float(m.group(1)), float(m.group(2))
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return (lat, lon, float(m.group(3))) if m.group(3) else (lat, lon)


def local_time(text: str) -> str:
    """``2026-06-10T11:16:29+0800`` → ``2026-06-10T11:16:29``(写的就是当地时间,丢掉时区);UTC 的 ``Z`` 结尾原样去掉 Z。"""
    m = re.match(r"^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)", (text or "").strip())
    return f"{m.group(1)}T{m.group(2)}" if m else ""


def _utc_to_local(text: str) -> str:
    """容器里只有 UTC 的 ``creation_time``(很多运动相机 / 剪映导出):换成这台电脑所在时区的当地时间(多数是在拍摄地剪)。"""
    from datetime import datetime  # noqa: PLC0415

    m = re.match(r"^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})", (text or "").strip())
    if not m:
        return ""
    try:
        utc = datetime.fromisoformat(f"{m.group(1)}T{m.group(2)}+00:00")
    except ValueError:
        return ""
    return utc.astimezone().strftime("%Y-%m-%dT%H:%M:%S")


def _video_meta(path: Path) -> CaptureMeta:
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags", "-of", "json", str(path)],
                             capture_output=True, text=True, timeout=15).stdout
        tags: dict[str, Any] = (json.loads(out or "{}").get("format") or {}).get("tags") or {}
    except (OSError, ValueError, subprocess.SubprocessError):
        return CaptureMeta()
    shot = local_time(str(tags.get("com.apple.quicktime.creationdate") or "")) or _utc_to_local(str(tags.get("creation_time") or ""))
    geo = parse_iso6709(str(tags.get("com.apple.quicktime.location.ISO6709") or tags.get("location") or ""))
    return CaptureMeta(shot_at=shot, geo=geo)


def _rational(v: Any) -> float:
    try:
        return float(v[0]) / float(v[1]) if isinstance(v, tuple) else float(v)
    except (TypeError, ValueError, ZeroDivisionError):
        return 0.0


def _still_meta(path: Path) -> CaptureMeta:
    try:
        from PIL import Image  # noqa: PLC0415 — only stills need it

        with Image.open(path) as im:
            exif = im.getexif()
            shot = ""
            raw = exif.get_ifd(0x8769).get(0x9003) or exif.get(0x0132)  # DateTimeOriginal / DateTime
            if isinstance(raw, str):
                m = re.match(r"^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})", raw)
                shot = f"{m.group(1)}-{m.group(2)}-{m.group(3)}T{m.group(4)}" if m else ""
            gps = exif.get_ifd(0x8825)
            geo: tuple[float, ...] | None = None
            if gps.get(2) and gps.get(4):
                lat = sum(_rational(x) / 60 ** i for i, x in enumerate(gps[2]))
                lon = sum(_rational(x) / 60 ** i for i, x in enumerate(gps[4]))
                lat = -lat if gps.get(1) == "S" else lat
                lon = -lon if gps.get(3) == "W" else lon
                alt = _rational(gps.get(6)) * (-1 if gps.get(5) == 1 else 1) if gps.get(6) is not None else None
                geo = (lat, lon, alt) if alt is not None else (lat, lon)
            return CaptureMeta(shot_at=shot, geo=geo)
    except Exception:  # noqa: BLE001 — unreadable or a format PIL cannot open (HEIC): no facts, not an error
        return CaptureMeta()


def still_proxy(path: str | Path, cache_dir: Path, *, longest: int = 2400) -> Path | None:
    """HEIC 照片的 JPEG 替身(长边 ≤ ``longest``),按文件路径 + 大小 + 修改时间缓存;不是 HEIC、或这台机器转不了时 None。"""
    p = Path(path)
    if p.suffix.lower() not in HEIC_EXTS or not HEIC_OK or not p.is_file():
        return None
    st = p.stat()
    key = hashlib.sha1(f"{p.resolve()}|{st.st_size}|{st.st_mtime_ns}|{longest}".encode()).hexdigest()[:20]
    out = cache_dir / f"{p.stem}-{key}.jpg"
    if out.is_file() and out.stat().st_size > 0:
        return out
    cache_dir.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".part.jpg")
    try:
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "88", "-Z", str(longest), str(p), "--out", str(tmp)],
                       capture_output=True, timeout=60, check=True)
        tmp.replace(out)
    except (OSError, subprocess.SubprocessError):
        tmp.unlink(missing_ok=True)
        return None
    return out


def read_capture_meta(path: str | Path, cache_dir: Path | None = None) -> CaptureMeta:
    p = Path(path)
    if not p.is_file():
        return CaptureMeta()
    if p.suffix.lower() in HEIC_EXTS:
        proxy = still_proxy(p, cache_dir) if cache_dir is not None else None
        return _still_meta(proxy) if proxy else CaptureMeta()
    return _still_meta(p) if p.suffix.lower() in _STILLS else _video_meta(p)
