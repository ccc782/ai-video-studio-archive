"""P2b — 把一目录音频批量 ingest 进**共享音效库**(带 per-clip license 元数据)。

用途:一次性把 Sonniss GDC / Kenney / OpenGameArt(CC0)等**免署名可商用**种子素材并入
共享 catalog,时间线 + 视觉模版共用。内容指纹去重(`add_file._mint_id`),重复跑安全。
真·GB 级下载是运维一次性任务,下载解压后跑本脚本 ingest 即可。

红线(见 docs/SFX_UPGRADE_PLAN.md §5):SFX 库当内部混音调色板,只混入成片不暴露原始
clip 下载;ingest 一律存 license 元数据(source/license/author/commercial_ok/…)留审计。

用法:
  cd backend
  PYTHONPATH=. uv run python scripts/ingest_sfx_seeds.py <dir> \
      --source sonniss --license royalty-free --author "Sonniss GDC" \
      --category-default ui [--commercial-ok] [--dry-run]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

from services.sfx_library_service.sfx_library_service import (
    ALLOWED_AUDIO_EXTS,
    CATEGORY_VOCAB,
)


def ingest_dir(
    lib: Any,
    src_dir: Path,
    *,
    source: str,
    license: str = "royalty-free",
    author: str = "",
    category_default: str = "ui",
    commercial_ok: bool = True,
    redistribution_standalone_ok: bool = False,
    source_url: str = "",
    dry_run: bool = False,
) -> dict[str, int]:
    """递归 ingest src_dir 下所有支持的音频。返回 {scanned, added, skipped}。
    文件名 stem 作 title + tag,category 取 category_default(CC0/Sonniss 多为混合,
    后续可在 admin 改)。内容指纹去重 → 重复内容只入一条。"""
    if category_default not in CATEGORY_VOCAB:
        raise ValueError(f"category-default 非法: {category_default}(可选 {', '.join(CATEGORY_VOCAB)})")
    scanned = added = skipped = 0
    for p in sorted(src_dir.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in ALLOWED_AUDIO_EXTS:
            continue
        scanned += 1
        if dry_run:
            continue
        stem = p.stem.replace("_", " ").replace("-", " ").strip()
        before = len(lib.list_entries())
        try:
            lib.add_file(
                src_path=p, original_filename=p.name, title=stem[:60] or p.name,
                category=category_default, tags=[t for t in stem.lower().split() if t][:8],
                license=license, note=f"seed:{source}",
                source=source, author=author, commercial_ok=commercial_ok,
                redistribution_standalone_ok=redistribution_standalone_ok, source_url=source_url,
            )
        except Exception as exc:  # noqa: BLE001 — 单文件失败不阻断整批
            print(f"  跳过 {p.name}: {exc}", file=sys.stderr)
            skipped += 1
            continue
        if len(lib.list_entries()) > before:
            added += 1
        else:
            skipped += 1  # 内容指纹去重命中
    return {"scanned": scanned, "added": added, "skipped": skipped}


def main() -> int:
    ap = argparse.ArgumentParser(description="批量 ingest 种子音效进共享库")
    ap.add_argument("dir", help="音频目录(递归)")
    ap.add_argument("--source", required=True, help="来源标签:sonniss/cc0/kenney/…")
    ap.add_argument("--license", default="royalty-free")
    ap.add_argument("--author", default="")
    ap.add_argument("--category-default", default="ui")
    ap.add_argument("--source-url", default="")
    ap.add_argument("--commercial-ok", action="store_true", default=True)
    ap.add_argument("--redistribution-ok", action="store_true", default=False)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    src = Path(args.dir)
    if not src.is_dir():
        print(f"目录不存在: {src}", file=sys.stderr)
        return 2
    from services.sfx_library_service.sfx_library_service import SfxLibraryServiceImpl
    lib = SfxLibraryServiceImpl()
    stats = ingest_dir(
        lib, src, source=args.source, license=args.license, author=args.author,
        category_default=args.category_default, commercial_ok=args.commercial_ok,
        redistribution_standalone_ok=args.redistribution_ok, source_url=args.source_url,
        dry_run=args.dry_run,
    )
    print(f"{'[dry-run] ' if args.dry_run else ''}扫描 {stats['scanned']} · "
          f"新增 {stats['added']} · 跳过/去重 {stats['skipped']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
