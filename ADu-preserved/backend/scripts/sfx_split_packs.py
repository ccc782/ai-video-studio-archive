"""把完整音效库拆成「基本音效」（随安装包）与「全部音效」（服务器下载包）。

输入：sfx_build_bundle.py 产出的完整库目录（catalog.json + audio/）。
输出：
  --basic-out  基本音效目录（进仓库 resources/sfx-library）：catalog.json + audio 子集 + packs.json
  --pack-out   全部音效下载包目录：sfx-full-<sha256>.zip（可复现：固定排序、固定时间戳、STORED）

基本音效选取（与 docs/SFX_BUNDLED_LIBRARY.md 一致）：
  · sfx-kit 全部（为视频制作精选、同步点精确）与 ADuDir 自制（adudir）全部；
  · 其它来源中 sfx-kit 没覆盖或覆盖少的细分类，取 quality≥4、每组变体只取 1 条：
    sfx-kit 已有 ≥6 条的细分类补 2 条，其余补 8 条；不收 weapons/game。

packs.json 的下载地址 = --base-url + 文件名；不给 --base-url 时 url 为空，表示尚未发布（应用显示「暂未上线」）。

用法：
  python scripts/sfx_split_packs.py --full <完整库目录> --basic-out ../resources/sfx-library \\
      --pack-out <下载包目录> [--base-url https://<公开域名>/sfx/v1/]
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import shutil
import sys
import zipfile
from pathlib import Path
from typing import Any

SCHEMA = "adudir.sfx-packs/1"
_FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)
_BASIC_SKIP_SUBCATEGORIES = {"weapons", "game"}


def select_basic(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    # sfx-kit 和 ADuDir 自制（adudir，由 sfx-kit 素材叠制，如盖章）全部进基本音效
    kit = [e for e in entries if e["source"] in ("sfx-kit", "adudir")]
    kit_sub = collections.Counter(e.get("subcategory", "") for e in kit)
    by_sub: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    for e in entries:
        if e["source"] not in ("sfx-kit", "adudir") and int(e.get("quality") or 0) >= 4 and e.get("subcategory") not in _BASIC_SKIP_SUBCATEGORIES:
            by_sub[e.get("subcategory", "")].append(e)
    extra: list[dict[str, Any]] = []
    for sub, rows in sorted(by_sub.items()):
        cap = 2 if kit_sub.get(sub, 0) >= 6 else 8
        families: set[str] = set()
        for e in sorted(rows, key=lambda r: (-int(r.get("quality") or 0), float(r.get("duration_sec") or 0), r["id"])):
            if e.get("family") in families:
                continue
            families.add(e.get("family", ""))
            extra.append(e)
            if len(families) >= cap:
                break
    return kit + extra


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _catalog(entries: list[dict[str, Any]], pack: str, base: dict[str, Any]) -> bytes:
    rows = [{**e, "pack": pack} for e in entries]
    payload = {**{k: v for k, v in base.items() if k != "entries"}, "pack": pack, "entries": rows}
    return json.dumps(payload, ensure_ascii=False, indent=1).encode("utf-8")


def write_full_zip(full_dir: Path, catalog: dict[str, Any], out_dir: Path) -> tuple[Path, str, int, int]:
    """确定性 zip：成员按路径排序、固定时间戳、STORED（音频本身已压缩）。返回 (文件, sha256, 字节, 解包字节)。"""
    out_dir.mkdir(parents=True, exist_ok=True)
    tmp = out_dir / "sfx-full.zip.part"
    entries = catalog["entries"]
    unpacked = 0
    with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_STORED) as zf:
        data = _catalog(entries, "full", catalog)
        info = zipfile.ZipInfo("catalog.json", date_time=_FIXED_ZIP_TIME)
        info.external_attr = 0o644 << 16
        zf.writestr(info, data)
        unpacked += len(data)
        for rel in sorted({e["file"] for e in entries}):
            src = full_dir / rel
            info = zipfile.ZipInfo(rel, date_time=_FIXED_ZIP_TIME)
            info.external_attr = 0o644 << 16
            blob = src.read_bytes()
            zf.writestr(info, blob)
            unpacked += len(blob)
    digest = _sha256(tmp)
    final = out_dir / f"sfx-full-{digest}.zip"
    tmp.replace(final)
    return final, digest, final.stat().st_size, unpacked


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--full", type=Path, required=True)
    ap.add_argument("--basic-out", type=Path, required=True)
    ap.add_argument("--pack-out", type=Path, required=True)
    ap.add_argument("--base-url", default="", help="公开下载目录（https，以 / 结尾）；为空表示未发布")
    a = ap.parse_args(argv)
    if a.base_url and (not a.base_url.startswith("https://") or not a.base_url.endswith("/")):
        raise SystemExit("--base-url 必须是 https:// 开头、/ 结尾")

    catalog = json.loads((a.full / "catalog.json").read_text(encoding="utf-8"))
    entries: list[dict[str, Any]] = catalog["entries"]
    basic = select_basic(entries)

    # 基本音效：全新目录，避免残留旧文件
    if a.basic_out.exists():
        shutil.rmtree(a.basic_out)
    for e in basic:
        dst = a.basic_out / e["file"]
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(a.full / e["file"], dst)
    (a.basic_out / "catalog.json").write_bytes(_catalog(basic, "basic", catalog))

    zpath, digest, size, unpacked = write_full_zip(a.full, catalog, a.pack_out)
    manifest = {
        "schema": SCHEMA,
        "packs": {
            "full": {
                "title": "全部音效",
                "url": f"{a.base_url}{zpath.name}" if a.base_url else "",
                "sha256": digest,
                "bytes": size,
                "unpacked_bytes": unpacked,
                "count": len(entries),
            }
        },
    }
    (a.basic_out / "packs.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    basic_bytes = sum((a.basic_out / e["file"]).stat().st_size for e in basic)
    print(f"基本音效 {len(basic)} 条 {basic_bytes / 1e6:.1f} MB -> {a.basic_out}")
    print(f"全部音效 {len(entries)} 条 包 {size / 1e6:.1f} MB sha256={digest} -> {zpath}")
    print("下载地址:", manifest["packs"]["full"]["url"] or "（未发布）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
