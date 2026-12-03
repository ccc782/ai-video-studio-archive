"""CLI: 刷新 curated BGM catalog。

用法:
    cd backend
    uv run python -m scripts.refresh_bgm_catalog [--target 400] [--no-validate]

产物落 ``services/bgm_library_service/curated_catalog.json``,被服务启动
时自动 ingest 到用户 catalog。

刷库时机:
  • 新发版前(确保用户拿到最新有效链接)
  • 接到用户反馈"某些 BGM 404"(快速刷一遍清掉失效条目)
  • 加新 fetcher 时(扩库)

输出包含:
  • version: 从命令行 --version 指定,或自动 +1
  • generated_at: 时间戳
  • entries: 全部校验通过的条目
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser(
        description="刷新 ADuDir 的 curated BGM catalog(多源采集 + 校验)",
    )
    parser.add_argument(
        "--target", type=int, default=200,
        help="每个源的目标拉取数(默认 200;多源 + 去重后实际 ≥ 200-300)",
    )
    parser.add_argument(
        "--no-validate", action="store_true",
        help="跳过 URL 校验(开发时省 30-60s,生产应当开)",
    )
    parser.add_argument(
        "--out", type=str, default="",
        help="输出 JSON 路径。空 = 默认写到 services/bgm_library_service/curated_catalog.json",
    )
    parser.add_argument(
        "--version", type=int, default=0,
        help="catalog 版本号。0 = 在现有 version 基础上 +1;手动指定时直接用",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    # 确保 backend/ 在 sys.path 头(从 scripts/ 子目录运行时需要)
    here = Path(__file__).resolve()
    backend_root = here.parent.parent
    if str(backend_root) not in sys.path:
        sys.path.insert(0, str(backend_root))

    from services.bgm_library_service.catalog_refresher import (
        refresh_catalog, write_catalog_json,
    )

    # 进度条 — 简单 stderr 打点,免依赖 tqdm
    last_stage = {"name": ""}

    def progress(stage: str, current: int, total: int) -> None:
        if stage != last_stage["name"]:
            print(f"\n[{stage}] ", end="", file=sys.stderr)
            last_stage["name"] = stage
        print(f".", end="", flush=True, file=sys.stderr)

    out_path = args.out or str(
        backend_root / "services" / "bgm_library_service" / "curated_catalog.json"
    )

    # 决定 version
    new_version: int = args.version
    if new_version <= 0:
        new_version = _next_version(out_path)

    print(
        f"刷新 BGM catalog: target_per_source={args.target}, "
        f"validate={not args.no_validate}, out={out_path}, "
        f"version={new_version}",
        file=sys.stderr,
    )

    entries = refresh_catalog(
        target_per_source=args.target,
        validate=not args.no_validate,
        progress_cb=progress,
    )

    if not entries:
        print(
            "\nERROR: 拉到 0 条 entry — 网络问题 / fetcher 全失败。"
            "不写入空 JSON 避免覆盖已有数据。", file=sys.stderr,
        )
        return 1

    write_catalog_json(entries, out_path=out_path, version=new_version)
    print(
        f"\n✓ 写入 {len(entries)} 条 entry 到 {out_path} (version={new_version})",
        file=sys.stderr,
    )
    return 0


def _next_version(catalog_path: str) -> int:
    """读现有 JSON 的 version + 1,文件不存在或损坏从 1 开始。"""
    if not os.path.isfile(catalog_path):
        return 1
    try:
        with open(catalog_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return int(data.get("version", 0)) + 1
    except (OSError, json.JSONDecodeError, TypeError, ValueError):
        return 1


if __name__ == "__main__":
    sys.exit(main())
