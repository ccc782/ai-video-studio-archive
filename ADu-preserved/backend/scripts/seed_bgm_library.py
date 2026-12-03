"""v2.1 BGM library 批量 seed 脚本 — JSON 驱动。

为什么不直接抓 Pixabay：
  • Pixabay /api/music/ 早已废弃（2022 年下线）
  • Freesound 主要是 SFX 不是 BGM 轨；YouTube Audio Library 无公共 API
  • → 唯一可靠路径：人工挑曲 → 写 JSON → 本脚本批量录入 catalog

JSON 形态（在仓库 bundled 一份 baseline，用户可自行扩）：
  [
    {
      "title": "Slow Piano Reflection",
      "remote_url": "https://example.com/path/to/cc0.mp3",
      "mood_tags": ["sad", "contemplative"],
      "style": "ambient",
      "bpm": 72,
      "duration_sec": 142,
      "license": "CC0",
      "note": "Source: archive.org/details/xxx"
    },
    ...
  ]

调用：
  python -m backend.scripts.seed_bgm_library
  python -m backend.scripts.seed_bgm_library --file path/to/custom.json
  python -m backend.scripts.seed_bgm_library --dry-run

策略 — add_remote_entry 只写 catalog 不下载（几 KB / entry），用户实际
选用某曲时 ensure_local() 才触发下载。所以这里 30 / 300 首一样快。
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

# Resolve repo root so script can be invoked as either:
#   python -m backend.scripts.seed_bgm_library
#   python backend/scripts/seed_bgm_library.py
ROOT = Path(__file__).resolve().parents[2]
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from services.app_paths import app_data_root  # noqa: E402
from services.bgm_library_service import BgmLibraryServiceImpl, BgmLibraryError  # noqa: E402

_logger = logging.getLogger(__name__)

DEFAULT_SEED_FILE = ROOT / "backend" / "scripts" / "bgm_seed_baseline.json"


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed BGM library from JSON or external API")
    parser.add_argument("--file", type=Path, default=DEFAULT_SEED_FILE,
                        help=f"JSON seed file (default: {DEFAULT_SEED_FILE})")
    parser.add_argument("--source", choices=["json", "jamendo"], default="json",
                        help="Where to pull track metadata from")
    parser.add_argument("--count", type=int, default=500,
                        help="Total target tracks when --source=jamendo (split across styles)")
    parser.add_argument("--jamendo-client-id", default=None,
                        help="Jamendo API client_id (or env JAMENDO_CLIENT_ID)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Parse + validate without writing to library")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="[seed-bgm] %(message)s")

    entries: list[dict[str, object]]
    if args.source == "jamendo":
        import os
        from services.bgm_library_service.jamendo_source import (
            fetch_tracks, DEFAULT_STYLE_QUERIES,
        )
        client_id = args.jamendo_client_id or os.environ.get("JAMENDO_CLIENT_ID", "")
        if not client_id:
            _logger.error("Jamendo client_id required — pass --jamendo-client-id or set JAMENDO_CLIENT_ID env. Register: https://devportal.jamendo.com")
            return 2
        per_style = max(10, args.count // len(DEFAULT_STYLE_QUERIES))
        _logger.info("[jamendo] fetching ~%d tracks (%d per style × %d styles)",
                     args.count, per_style, len(DEFAULT_STYLE_QUERIES))
        try:
            entries = fetch_tracks(client_id=client_id, per_style=per_style)
        except Exception as exc:  # noqa: BLE001
            _logger.error("Jamendo fetch failed: %s", exc)
            return 2
        _logger.info("[jamendo] fetched %d tracks (CC0 + CC BY only)", len(entries))
    else:
        if not args.file.exists():
            _logger.error("seed file not found: %s", args.file)
            return 2
        try:
            raw = json.loads(args.file.read_text(encoding="utf-8"))
            if not isinstance(raw, list):
                _logger.error("seed file root must be a JSON list, got %s", type(raw).__name__)
                return 2
            entries = [dict(x) for x in raw if isinstance(x, dict)]  # type: ignore[arg-type]
        except json.JSONDecodeError as exc:
            _logger.error("seed file JSON parse error: %s", exc)
            return 2

    if args.source == "json":
        _logger.info("loaded %d seed entries from %s", len(entries), args.file)
    else:
        _logger.info("loaded %d entries from source=%s", len(entries), args.source)

    # Validate shape — fail fast if any entry is malformed
    required = {"title", "remote_url", "style"}
    for i, e in enumerate(entries):
        missing = required - set(e.keys())
        if missing:
            _logger.error("entry #%d (title=%r) missing required fields: %s",
                          i, e.get("title", "?"), sorted(missing))
            return 2

    if args.dry_run:
        _logger.info("dry-run OK — %d entries valid, not writing", len(entries))
        return 0

    # Library lives under app_data_root (~/Library/Application Support/ADuDir/)
    catalog_dir = app_data_root() / "bgm-library"
    catalog_dir.mkdir(parents=True, exist_ok=True)
    service = BgmLibraryServiceImpl(root_dir=catalog_dir)

    added = 0
    deduped = 0
    failed = 0
    for e in entries:
        title = str(e.get("title", "?"))
        try:
            before_ids = {x.id for x in service.list_entries()}
            mood_tags_raw = e.get("mood_tags", [])
            mood_tags: list[str] = (
                [str(t) for t in mood_tags_raw]  # type: ignore[union-attr]
                if isinstance(mood_tags_raw, list) else []
            )
            entry = service.add_remote_entry(
                remote_url=str(e["remote_url"]),
                title=str(e["title"]),
                mood_tags=mood_tags,
                style=str(e["style"]),
                bpm=int(e["bpm"]) if isinstance(e.get("bpm"), (int, float)) else None,  # type: ignore[arg-type]
                duration_sec=float(e.get("duration_sec", 0.0) or 0.0),  # type: ignore[arg-type]
                license=str(e.get("license", "CC0")),
                note=str(e.get("note", "")),
            )
            if entry.id in before_ids:
                deduped += 1
            else:
                added += 1
        except BgmLibraryError as exc:
            _logger.warning("entry %r failed: %s", title, exc)
            failed += 1
        except Exception as exc:  # noqa: BLE001
            _logger.error("entry %r raised: %s", title, exc)
            failed += 1

    _logger.info("done — added=%d, deduped=%d, failed=%d, total in lib=%d",
                 added, deduped, failed, len(service.list_entries()))
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
